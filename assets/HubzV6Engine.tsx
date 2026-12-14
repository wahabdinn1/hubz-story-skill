import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import {
  Img,
  continueRender,
  delayRender,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

/**
 * Preload all PNG sprite/backdrop textures with Remotion delayRender().
 * IMPORTANT: Always call OUTSIDE <ThreeCanvas> (in the top-level Composition component)
 * and gate `{allLoaded && <ThreeCanvas>}` so every texture is guaranteed ready on frame 0.
 */
export function useSpriteTextures(names: string[]): Record<string, THREE.Texture> {
  const [textures, setTextures] = useState<Record<string, THREE.Texture>>({});

  useEffect(() => {
    const handle = delayRender("Loading B6+ v4.1 textures");
    const loader = new THREE.TextureLoader();
    let cancelled = false;

    Promise.all(
      names.map(
        (name) =>
          new Promise<[string, THREE.Texture]>((resolve, reject) => {
            loader.load(
              staticFile(`art/${name}.png`),
              (tex) => {
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.minFilter = THREE.LinearMipmapLinearFilter;
                tex.magFilter = THREE.LinearFilter;
                tex.needsUpdate = true;
                resolve([name, tex]);
              },
              undefined,
              reject
            );
          })
      )
    )
      .then((entries) => {
        if (!cancelled) {
          setTextures(Object.fromEntries(entries));
          continueRender(handle);
        }
      })
      .catch((err) => {
        console.error("Texture load failed:", err);
        continueRender(handle);
      });

    return () => {
      cancelled = true;
    };
  }, [names.join(",")]);

  return textures;
}

/**
 * Stride-to-Speed Lock helper (anti foot-skating):
 * Returns world-units/sec travel speed matched to character height and 8-frame cycle FPS.
 * Typical strideRatio: ~0.65 for walk, ~1.05 for run.
 */
export function calcStrideSpeed(
  height: number,
  strideRatio = 0.65,
  cycleFps = 12.0,
  cycleFrames = 8
): number {
  return height * strideRatio * (cycleFps / cycleFrames);
}

/**
 * Deterministic horizontal position for a walking/running actor along +X or -X.
 */
export function walkXAt(
  startX: number,
  elapsedSec: number,
  speed: number,
  flipX = false
): number {
  const dir = flipX ? -1 : 1;
  return startX + dir * speed * Math.max(0, elapsedSec);
}

/**
 * Curved 3D panoramic cyclorama for painted 16:9 Flow backdrops.
 * Height 22.0 at y=2.6 eliminates sky slivers and horizon bars.
 */
export const PanoramicBackdrop3D: React.FC<{
  texture?: THREE.Texture;
  radius?: number;
  height?: number;
  y?: number;
  zCenter?: number;
  arcAngle?: number;
  rotationY?: number;
}> = ({
  texture,
  radius = 18,
  height = 22.0,
  y = 2.6,
  zCenter = 4.5,
  arcAngle = Math.PI * 0.72,
  rotationY = 0,
}) => {
  if (!texture) return null;
  const thetaStart = Math.PI - arcAngle / 2;
  return (
    <mesh position={[0, y, zCenter]} rotation={[0, rotationY, 0]}>
      <cylinderGeometry args={[radius, radius, height, 48, 1, true, thetaStart, arcAngle]} />
      <meshBasicMaterial map={texture} side={THREE.BackSide} fog={false} />
    </mesh>
  );
};

/**
 * Invisible shadow-catcher plane: characters cast soft real 3D shadows directly
 * onto the hand-drawn painted ground with zero artificial floor polygon seam.
 */
export const MatchedGround3D: React.FC<{
  y?: number;
  z?: number;
  width?: number;
  depth?: number;
  opacity?: number;
}> = ({ y = 0, z = 0, width = 28, depth = 24, opacity = 0.28 }) => {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, z]} receiveShadow>
      <planeGeometry args={[width, depth]} />
      <shadowMaterial transparent opacity={opacity} />
    </mesh>
  );
};

/**
 * Foreground parallax framing prop (z = +3.1..+3.6).
 * Keep inner edges hugging the outer 15% of the 9:16 frustum.
 */
export const ForegroundParallax3D: React.FC<{
  texture?: THREE.Texture;
  aspect: number;
  height: number;
  position: [number, number, number];
  flipX?: boolean;
  tint?: string;
  emissiveBoost?: number;
  swayAmp?: number;
}> = ({
  texture,
  aspect,
  height,
  position,
  flipX = false,
  tint = "#B8A692",
  emissiveBoost = 0.34,
  swayAmp = 0.012,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!texture) return null;
  const t = frame / fps;
  const rotZ = Math.sin(t * 1.4) * swayAmp;
  const width = height * aspect;

  return (
    <group position={position} rotation={[0, 0, rotZ]} scale={[flipX ? -1 : 1, 1, 1]}>
      <mesh position={[0, height / 2, 0]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial
          map={texture}
          emissiveMap={texture}
          emissive={tint}
          emissiveIntensity={emissiveBoost}
          color={tint}
          roughness={0.95}
          metalness={0.0}
          transparent
          alphaTest={0.38}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
};

const WIND_SWAY_VERT = `
uniform float uTime;
uniform float uSpeed;
uniform float uStrength;
uniform float uFreq;
uniform float uPhase;
uniform float uStiffBase;
uniform float uFlutter;
uniform int uAnchorMode;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 pos = position;

  // 0 = bottom anchored (trees, wheat, bushes, robes)
  // 1 = top anchored (hanging drapes, banners, lanterns)
  // 2 = left anchored (flags, wind-blown cloth)
  float weight = uv.y;
  if (uAnchorMode == 1) {
    weight = 1.0 - uv.y;
  } else if (uAnchorMode == 2) {
    weight = uv.x;
  }
  float mask = smoothstep(uStiffBase, 1.0, weight);
  float bend = mask * mask;

  // Unified natural breeze arc (low uFreq for woody trees, higher for cloth)
  float primary = sin(uTime * uSpeed + weight * uFreq + uPhase);
  float gust = sin(uTime * (uSpeed * 0.43) + uPhase * 1.3) * 0.35;
  float leafFlutter = sin(uTime * (uSpeed * 2.1) + uv.x * (uFreq * 1.35 + 1.2) + uPhase * 1.7) * uFlutter;
  float wave = (primary + gust + leafFlutter) * uStrength * bend;

  if (uAnchorMode == 2) {
    pos.z += wave * 0.9;
    pos.y += wave * 0.35;
  } else {
    pos.x += wave;
    pos.z += wave * 0.16;
  }

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const WIND_SWAY_FRAG = `
uniform sampler2D uTexture;
uniform vec3 uTint;
uniform float uOpacity;
varying vec2 vUv;

void main() {
  vec4 texColor = texture2D(uTexture, vUv);
  if (texColor.a < 0.35) discard;
  gl_FragColor = vec4(texColor.rgb * uTint, texColor.a * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * B6+ v4.1 Deterministic 30fps GLSL Vertex Wind-Sway Mesh:
 * Smoothly bends swaying trees (use stiffBase=0.40+, frequency=0.35, strength=0.045, flutter=0.04)
 * or hanging curtains/flags (stiffBase=0.08, frequency=1.4, strength=0.085, flutter=0.14).
 */
export const WindSwayMesh3D: React.FC<{
  texture?: THREE.Texture;
  aspect: number;
  height: number;
  position: [number, number, number];
  anchor?: "bottom" | "top" | "left";
  speed?: number;
  strength?: number;
  frequency?: number;
  stiffBase?: number;
  flutter?: number;
  phase?: number;
  flipX?: boolean;
  tint?: string;
  opacity?: number;
}> = ({
  texture,
  aspect,
  height,
  position,
  anchor = "bottom",
  speed = 1.1,
  strength = 0.055,
  frequency = 0.45,
  stiffBase = 0.35,
  flutter = 0.05,
  phase = 0,
  flipX = false,
  tint = "#ffffff",
  opacity = 1.0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const anchorMode = anchor === "top" ? 1 : anchor === "left" ? 2 : 0;
  const tintColor = useMemo(() => new THREE.Color(tint), [tint]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSpeed: { value: speed },
      uStrength: { value: strength },
      uFreq: { value: frequency },
      uPhase: { value: phase },
      uStiffBase: { value: stiffBase },
      uFlutter: { value: flutter },
      uAnchorMode: { value: anchorMode },
      uTexture: { value: texture ?? null },
      uTint: { value: tintColor },
      uOpacity: { value: opacity },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [texture]
  );

  if (!texture) return null;

  const t = frame / fps;
  if (matRef.current) {
    matRef.current.uniforms.uTime.value = t;
    matRef.current.uniforms.uSpeed.value = speed;
    matRef.current.uniforms.uStrength.value = strength;
    matRef.current.uniforms.uFreq.value = frequency;
    matRef.current.uniforms.uPhase.value = phase;
    matRef.current.uniforms.uStiffBase.value = stiffBase;
    matRef.current.uniforms.uFlutter.value = flutter;
    matRef.current.uniforms.uAnchorMode.value = anchorMode;
    matRef.current.uniforms.uTexture.value = texture;
    matRef.current.uniforms.uTint.value = tintColor;
    matRef.current.uniforms.uOpacity.value = opacity;
  } else {
    uniforms.uTime.value = t;
  }

  const width = height * aspect;

  return (
    <group position={position} scale={[flipX ? -1 : 1, 1, 1]}>
      <mesh position={[0, height / 2, 0]}>
        <planeGeometry args={[width, height, 12, 16]} />
        <shaderMaterial
          ref={matRef}
          uniforms={uniforms}
          vertexShader={WIND_SWAY_VERT}
          fragmentShader={WIND_SWAY_FRAG}
          transparent
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
};

const LIVING_FLAME_VERT = `
uniform float uTime;
uniform float uSway;
uniform float uBaseLock;
uniform float uPhase;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 pos = position;

  // Keep lamp pedestal/base (uv.y <= uBaseLock) 100% locked rock-steady
  float mask = smoothstep(uBaseLock, 0.92, uv.y);
  float tipMask = mask * mask;

  // Upward-traveling convective flame curl (negative uv.y phase rises from wick to tip)
  float curl1 = sin(uTime * 5.0 - uv.y * 4.2 + uPhase);
  float curl2 = sin(uTime * 8.3 - uv.y * 6.8 + uPhase * 1.9) * 0.32;
  float breathY = sin(uTime * 6.2 + uPhase * 0.7) * 0.030 + sin(uTime * 10.7 + uPhase * 2.1) * 0.012;
  float pinchX = sin(uTime * 7.4 - uv.y * 4.8 + uPhase) * 0.024 * tipMask;

  pos.x += (curl1 + curl2) * uSway * tipMask;
  pos.x *= (1.0 + pinchX);
  pos.y += breathY * mask;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const LIVING_FLAME_FRAG = `
uniform sampler2D uTexture;
uniform float uTime;
uniform float uPhase;
uniform float uOpacity;
varying vec2 vUv;

void main() {
  vec4 texColor = texture2D(uTexture, vUv);
  if (texColor.a < 0.25) discard;
  float shimmer = 0.95 + 0.07 * sin(uTime * 9.0 + uPhase);
  float tipBoost = 1.0 + smoothstep(0.28, 0.85, vUv.y) * 0.08 * sin(uTime * 12.6 + uPhase * 1.5);
  gl_FragColor = vec4(texColor.rgb * shimmer * tipBoost, texColor.a * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const FLAME_HALO_FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;

void main() {
  vec2 d = vUv - vec2(0.5);
  float r2 = dot(d, d);
  float glow = exp(-r2 * 14.0);
  gl_FragColor = vec4(uColor, glow * uOpacity);
}
`;

const FLAME_HALO_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * B6+ v4.1 Zero-Glitch 30fps Living Flame Mesh:
 * Animates a single clean hero flame+lamp sprite smoothly with locked pedestal base,
 * upward-traveling convective curl, organic tip breath, and soft radial amber halo.
 */
export const LivingFlame3D: React.FC<{
  texture?: THREE.Texture;
  aspect: number;
  height: number;
  position: [number, number, number];
  sway?: number;
  baseLock?: number;
  phase?: number;
  opacity?: number;
  glowOpacity?: number;
  flipX?: boolean;
}> = ({
  texture,
  aspect,
  height,
  position,
  sway = 0.048,
  baseLock = 0.24,
  phase = 0,
  opacity = 1.0,
  glowOpacity = 0.26,
  flipX = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const haloRef = useRef<THREE.ShaderMaterial>(null);

  const glowColor = useMemo(() => new THREE.Color("#FFB347"), []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSway: { value: sway },
      uBaseLock: { value: baseLock },
      uPhase: { value: phase },
      uOpacity: { value: opacity },
      uTexture: { value: texture ?? null },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [texture]
  );

  const haloUniforms = useMemo(
    () => ({
      uColor: { value: glowColor },
      uOpacity: { value: glowOpacity },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [glowColor]
  );

  if (!texture) return null;

  const t = frame / fps;
  const haloPulse = glowOpacity * (0.86 + 0.14 * Math.sin(t * 7.2 + phase));

  if (matRef.current) {
    matRef.current.uniforms.uTime.value = t;
    matRef.current.uniforms.uSway.value = sway;
    matRef.current.uniforms.uBaseLock.value = baseLock;
    matRef.current.uniforms.uPhase.value = phase;
    matRef.current.uniforms.uOpacity.value = opacity;
    matRef.current.uniforms.uTexture.value = texture;
  } else {
    uniforms.uTime.value = t;
  }

  if (haloRef.current) {
    haloRef.current.uniforms.uOpacity.value = haloPulse;
  } else {
    haloUniforms.uOpacity.value = haloPulse;
  }

  const width = height * aspect;
  const haloSize = height * (1.25 - baseLock * 0.45);
  const haloCenterY = height * (baseLock + (1.0 - baseLock) * 0.52);

  return (
    <group position={position} scale={[flipX ? -1 : 1, 1, 1]}>
      {glowOpacity > 0 && (
        <mesh position={[0, haloCenterY, -0.05]}>
          <planeGeometry args={[haloSize, haloSize]} />
          <shaderMaterial
            ref={haloRef}
            uniforms={haloUniforms}
            vertexShader={FLAME_HALO_VERT}
            fragmentShader={FLAME_HALO_FRAG}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}
      <mesh position={[0, height / 2, 0]}>
        <planeGeometry args={[width, height, 10, 18]} />
        <shaderMaterial
          ref={matRef}
          uniforms={uniforms}
          vertexShader={LIVING_FLAME_VERT}
          fragmentShader={LIVING_FLAME_FRAG}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
};

/**
 * B6+ v4.1 Hand-Drawn VFX Sprite Loop Player (4f / 8f):
 * Plays looping fire/torches, water ripples/splashes, dust/smoke plumes, or sparkles
 * on twos (10-12 fps) while optional scale pulse runs smoothly on ones (30 fps).
 */
export const AnimatedFXSprite3D: React.FC<{
  frames: (THREE.Texture | undefined)[];
  aspect: number;
  height: number;
  position: [number, number, number];
  cycleFps?: number;
  phaseOffset?: number;
  flipX?: boolean;
  opacity?: number;
  additive?: boolean;
  scalePulse?: number;
  emissiveBoost?: number;
}> = ({
  frames,
  aspect,
  height,
  position,
  cycleFps = 10.0,
  phaseOffset = 0,
  flipX = false,
  opacity = 0.95,
  additive = false,
  scalePulse = 0.03,
  emissiveBoost = 0.9,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const valid = frames.filter((f): f is THREE.Texture => Boolean(f));
  if (valid.length === 0) return null;

  const stepFloat = t * cycleFps + phaseOffset;
  const idx = ((Math.floor(stepFloat) % valid.length) + valid.length) % valid.length;
  const tex = valid[idx];
  const pulse = 1.0 + Math.sin(t * 6.5 + phaseOffset) * scalePulse;
  const width = height * aspect;

  return (
    <group position={position} scale={[(flipX ? -1 : 1) * pulse, pulse, 1]}>
      <mesh position={[0, height / 2, 0]}>
        <planeGeometry args={[width, height]} />
        {additive ? (
          <meshBasicMaterial
            map={tex}
            transparent
            opacity={opacity}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        ) : (
          <meshStandardMaterial
            map={tex}
            emissiveMap={tex}
            emissive="#ffffff"
            emissiveIntensity={emissiveBoost}
            color="#ffffff"
            roughness={0.9}
            metalness={0.0}
            transparent
            opacity={opacity}
            alphaTest={0.22}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        )}
      </mesh>
    </group>
  );
};

/**
 * Dynamic 3D Cinema Camera Rig supporting FOV, handheld micro-drift (driftAmp),
 * camera shake (shakeAmp), and dutch roll angle (rollDeg).
 */
export const CameraRig3D: React.FC<{
  pos: [number, number, number];
  lookAt: [number, number, number];
  fov?: number;
  shakeAmp?: number;
  rollDeg?: number;
  driftAmp?: number;
}> = ({ pos, lookAt, fov = 39, shakeAmp = 0, rollDeg = 0, driftAmp = 0 }) => {
  const { camera } = useThree();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const dx = driftAmp > 0 ? Math.sin(t * 0.62) * driftAmp + Math.sin(t * 1.13 + 0.7) * driftAmp * 0.38 : 0;
  const dy = driftAmp > 0 ? Math.cos(t * 0.47 + 0.4) * driftAmp * 0.68 + Math.sin(t * 0.91) * driftAmp * 0.25 : 0;
  const sx = shakeAmp > 0 ? Math.sin(frame * 2.9) * shakeAmp : 0;
  const sy = shakeAmp > 0 ? Math.cos(frame * 3.5) * shakeAmp * 0.7 : 0;

  camera.position.set(pos[0] + dx + sx, pos[1] + dy + sy, pos[2]);
  if (camera instanceof THREE.PerspectiveCamera && camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.up.set(0, 1, 0);
  camera.lookAt(lookAt[0] + dx * 0.35 + sx * 0.4, lookAt[1] + dy * 0.35 + sy * 0.4, lookAt[2]);
  const totalRoll = rollDeg + (driftAmp > 0 ? Math.sin(t * 0.38) * driftAmp * 6.5 : 0);
  if (totalRoll !== 0) {
    camera.rotateZ((totalRoll * Math.PI) / 180);
  }
  return null;
};

/**
 * B6+ v4.1 Smooth 8-Frame 12fps Anatomical Walk/Run Rig:
 * Cycles 8 foot-aligned poses (Contact-Down-Passing-Up x2) with a continuous
 * sinusoidal head arc and heel-strike footstep dust.
 */
export const AnimatedWalkActor3D: React.FC<{
  frames: (THREE.Texture | undefined)[];
  aspect: number;
  height: number;
  position: [number, number, number];
  cycleFps?: number;
  phaseOffset?: number;
  flipX?: boolean;
  emissiveBoost?: number;
  showFootDust?: boolean;
}> = ({
  frames,
  aspect,
  height,
  position,
  cycleFps = 12.0,
  phaseOffset = 0,
  flipX = false,
  emissiveBoost = 0.52,
  showFootDust = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const valid = frames.filter((f): f is THREE.Texture => Boolean(f));
  if (valid.length === 0) return null;

  const stepFloat = t * cycleFps + phaseOffset;
  const idx = ((Math.floor(stepFloat) % valid.length) + valid.length) % valid.length;
  const tex = valid[idx];

  const cyclePhase = (((stepFloat % valid.length) + valid.length) % valid.length) / valid.length;
  const bobY = (Math.sin((cyclePhase - 0.125) * Math.PI * 4 - Math.PI / 2) * 0.5 + 0.5) * 0.052;
  const leanZ = (flipX ? 1 : -1) * 0.018 + Math.sin(cyclePhase * Math.PI * 2) * 0.012;
  const width = height * aspect;

  const isContact = valid.length === 8 ? idx === 0 || idx === 1 || idx === 4 || idx === 5 : idx % 2 === 0;
  const dustOp = showFootDust && isContact ? 0.50 : 0.08;

  return (
    <group position={[position[0], position[1] + bobY, position[2]]}>
      {dustOp > 0.18 && (
        <group position={[flipX ? 0.18 : -0.18, 0.06 - bobY, 0.06]}>
          <mesh position={[-0.14, 0.05, 0]}>
            <sphereGeometry args={[0.082, 7, 7]} />
            <meshBasicMaterial color="#E6C38A" transparent opacity={dustOp * 0.55} />
          </mesh>
          <mesh position={[0.10, 0.03, 0.04]}>
            <sphereGeometry args={[0.062, 7, 7]} />
            <meshBasicMaterial color="#F1D5A2" transparent opacity={dustOp * 0.45} />
          </mesh>
        </group>
      )}
      <group rotation={[0, 0, leanZ]} scale={[flipX ? -1 : 1, 1, 1]}>
        <mesh position={[0, height / 2, 0]} castShadow>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial
            map={tex}
            emissiveMap={tex}
            emissive="#ffffff"
            emissiveIntensity={emissiveBoost}
            color="#ffffff"
            roughness={0.92}
            metalness={0.0}
            transparent
            alphaTest={0.40}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
};

/**
 * B6+ v4.1 4-Frame Acting & Talking Rig (Snap-then-Hold + Living Idle):
 * Anchored at sandal baseline (y=0). Pass optional poseChangedAtSec to trigger
 * a crisp 2-frame snap squash/stretch settle on emotional beats.
 */
export const AnimatedActingActor3D: React.FC<{
  frames: (THREE.Texture | undefined)[];
  poseIndex: number;
  aspect: number;
  height: number;
  position: [number, number, number];
  flipX?: boolean;
  voAmp?: number;
  phase?: number;
  emissiveBoost?: number;
  poseChangedAtSec?: number;
  snapIntensity?: number;
}> = ({
  frames,
  poseIndex,
  aspect,
  height,
  position,
  flipX = false,
  voAmp = 0,
  phase = 0,
  emissiveBoost = 0.52,
  poseChangedAtSec,
  snapIntensity = 0.065,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const valid = frames.filter((f): f is THREE.Texture => Boolean(f));
  if (valid.length === 0) return null;
  const tex = valid[Math.max(0, Math.min(valid.length - 1, poseIndex))];

  let snapSquashY = 0;
  let snapSquashX = 0;
  if (poseChangedAtSec !== undefined && t >= poseChangedAtSec && t - poseChangedAtSec < 0.45) {
    const localF = Math.max(0, Math.round((t - poseChangedAtSec) * fps));
    const settle = spring({
      frame: localF,
      fps,
      config: { damping: 12, stiffness: 260, mass: 0.5 },
      from: 1,
      to: 0,
    });
    // Crisp overshoot stretch settling cleanly to 1.0 around sandal ground pivot
    snapSquashY = settle * snapIntensity;
    snapSquashX = -settle * snapIntensity * 0.55;
  }

  const breath = Math.sin(t * 2.2 + phase) * 0.014;
  const stretchY = 1.0 + breath + voAmp * 0.020 + snapSquashY;
  const stretchX = 1.0 - voAmp * 0.010 + snapSquashX;
  const rotZ = Math.sin(t * 1.5 + phase) * 0.012;
  const width = height * aspect;

  return (
    <group position={position}>
      <group rotation={[0, 0, rotZ]} scale={[(flipX ? -1 : 1) * stretchX, stretchY, 1]}>
        <mesh position={[0, height / 2, 0]} castShadow>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial
            map={tex}
            emissiveMap={tex}
            emissive="#ffffff"
            emissiveIntensity={emissiveBoost}
            color="#ffffff"
            roughness={0.92}
            metalness={0.0}
            transparent
            alphaTest={0.40}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
};

/**
 * Dignified back-view Adab silhouette or floating symbolic hero insert.
 */
export const PropOrSilhouette3D: React.FC<{
  texture?: THREE.Texture;
  aspect: number;
  height: number;
  position: [number, number, number];
  flipX?: boolean;
  floatAmp?: number;
  phase?: number;
  emissiveBoost?: number;
  castShadow?: boolean;
}> = ({
  texture,
  aspect,
  height,
  position,
  flipX = false,
  floatAmp = 0,
  phase = 0,
  emissiveBoost = 0.72,
  castShadow = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!texture) return null;

  const t = frame / fps;
  const dy = floatAmp > 0 ? Math.sin(t * 2.0 + phase) * floatAmp : 0;
  const breath = Math.sin(t * 1.8 + phase) * 0.012;
  const width = height * aspect;

  return (
    <group position={[position[0], position[1] + dy, position[2]]}>
      <group scale={[flipX ? -1 : 1, 1 + breath, 1]}>
        <mesh position={[0, height / 2, 0]} castShadow={castShadow}>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial
            map={texture}
            emissiveMap={texture}
            emissive="#ffffff"
            emissiveIntensity={emissiveBoost}
            color="#ffffff"
            roughness={0.92}
            metalness={0.0}
            transparent
            alphaTest={0.38}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
};

const SUNBEAM_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SUNBEAM_FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  // Soft Gaussian horizontal fade (0 at left/right edges — zero hard rectangle cuts)
  float dx = (vUv.x - 0.5) * 2.0;
  float edgeX = exp(-dx * dx * 4.5) * smoothstep(1.0, 0.72, abs(dx));
  // Smooth top & bottom melt well before touching the floor
  float fadeTop = smoothstep(1.0, 0.70, vUv.y);
  float fadeBot = smoothstep(0.0, 0.45, vUv.y);
  float a = edgeX * fadeTop * fadeBot * uOpacity;
  if (a < 0.002) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

const FeatheredPlane: React.FC<{
  width: number;
  height: number;
  position: [number, number, number];
  rotation?: [number, number, number];
  vertexShader: string;
  fragmentShader: string;
  color: THREE.Color;
  opacity: number;
  additive?: boolean;
}> = ({
  width,
  height,
  position,
  rotation = [0, 0, 0],
  vertexShader,
  fragmentShader,
  color,
  opacity,
  additive = true,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uColor: { value: color },
      uOpacity: { value: opacity },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [color]
  );

  if (matRef.current) {
    matRef.current.uniforms.uColor.value = color;
    matRef.current.uniforms.uOpacity.value = opacity;
  } else {
    uniforms.uOpacity.value = opacity;
  }

  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[width, height]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={additive ? THREE.AdditiveBlending : THREE.NormalBlending}
      />
    </mesh>
  );
};

/**
 * Volumetric GLSL feathered sunbeams (zero hard rectangular edges on sky or ground).
 */
export const SunbeamsFX: React.FC<{ color?: string; opacity?: number }> = ({
  color = "#FEF3C7",
  opacity = 0.24,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const beamColor = useMemo(() => new THREE.Color(color), [color]);

  const beams = useMemo(
    () => [
      { bx: -2.0, w: 1.55, rot: -0.20, z: -0.1 },
      { bx: -0.65, w: 1.85, rot: -0.17, z: -0.35 },
      { bx: 0.75, w: 1.65, rot: -0.14, z: -0.6 },
      { bx: 2.05, w: 1.55, rot: -0.11, z: -0.85 },
    ],
    []
  );

  return (
    <group position={[0, 3.85, -2.5]}>
      {beams.map((b, i) => {
        const sway = Math.sin(t * 0.35 + i * 1.3) * 0.22;
        const pulse = opacity * (0.82 + 0.18 * Math.sin(t * 0.55 + i * 1.1));
        return (
          <FeatheredPlane
            key={i}
            width={b.w}
            height={8.2}
            position={[b.bx + sway, 0, b.z]}
            rotation={[0, 0, b.rot]}
            vertexShader={SUNBEAM_VERT}
            fragmentShader={SUNBEAM_FRAG}
            color={beamColor}
            opacity={pulse}
          />
        );
      })}
    </group>
  );
};

const LIVING_SMOKE_VERT = `
uniform float uTime;
uniform float uSway;
uniform float uSpeed;
uniform float uPhase;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 pos = position;
  float hMask = smoothstep(0.05, 0.85, uv.y);
  float curl1 = sin(uTime * uSpeed - uv.y * 4.2 + uPhase);
  float curl2 = sin(uTime * (uSpeed * 1.55) - uv.y * 6.5 + uPhase * 1.7) * 0.32;
  pos.x += (curl1 + curl2) * uSway * hMask;
  pos.y += sin(uTime * (uSpeed * 0.7) + uPhase) * 0.03 * hMask;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const LIVING_SMOKE_FRAG = `
uniform sampler2D uTexture;
uniform float uTime;
uniform float uPhase;
uniform float uOpacity;
varying vec2 vUv;

void main() {
  vec4 texColor = texture2D(uTexture, vUv);
  if (texColor.a < 0.08) discard;
  float baseFade = smoothstep(0.0, 0.14, vUv.y);
  float breath = 0.88 + 0.12 * sin(uTime * 1.1 + uPhase);
  gl_FragColor = vec4(texColor.rgb, texColor.a * baseFade * breath * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * 30fps Smooth GLSL Rising Smoke/Mist (replaces jittery 4-frame smoke sprite loops).
 */
export const LivingSmoke3D: React.FC<{
  texture?: THREE.Texture;
  aspect: number;
  height: number;
  position: [number, number, number];
  sway?: number;
  speed?: number;
  phase?: number;
  opacity?: number;
  flipX?: boolean;
}> = ({
  texture,
  aspect,
  height,
  position,
  sway = 0.095,
  speed = 1.45,
  phase = 0,
  opacity = 0.88,
  flipX = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSway: { value: sway },
      uSpeed: { value: speed },
      uPhase: { value: phase },
      uOpacity: { value: opacity },
      uTexture: { value: texture ?? null },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [texture]
  );

  if (!texture) return null;
  const t = frame / fps;
  if (matRef.current) {
    matRef.current.uniforms.uTime.value = t;
    matRef.current.uniforms.uSway.value = sway;
    matRef.current.uniforms.uSpeed.value = speed;
    matRef.current.uniforms.uPhase.value = phase;
    matRef.current.uniforms.uOpacity.value = opacity;
    matRef.current.uniforms.uTexture.value = texture;
  } else {
    uniforms.uTime.value = t;
  }

  const width = height * aspect;
  return (
    <group position={position} scale={[flipX ? -1 : 1, 1, 1]}>
      <mesh position={[0, height / 2, 0]}>
        <planeGeometry args={[width, height, 10, 20]} />
        <shaderMaterial
          ref={matRef}
          uniforms={uniforms}
          vertexShader={LIVING_SMOKE_VERT}
          fragmentShader={LIVING_SMOKE_FRAG}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
};

/**
 * 30fps Continuous Downward Falling Leaves (never bounces up or teleports).
 */
export const DriftingLeaves3D: React.FC<{
  textures: (THREE.Texture | undefined)[];
  aspects: number[];
  count?: number;
  fallSpeed?: number;
  xSpread?: number;
  yTop?: number;
  yBottom?: number;
  zRange?: [number, number];
  leafScale?: number;
  opacity?: number;
}> = ({
  textures,
  aspects,
  count = 11,
  fallSpeed = 0.48,
  xSpread = 2.6,
  yTop = 4.6,
  yBottom = -0.15,
  zRange = [-0.6, 1.4],
  leafScale = 0.34,
  opacity = 0.94,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const valid = textures
    .map((tex, idx) => ({ tex, asp: aspects[idx] ?? 0.85 }))
    .filter((e): e is { tex: THREE.Texture; asp: number } => Boolean(e.tex));
  if (valid.length === 0) return null;

  const items = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const s1 = Math.sin(i * 12.9898 + 1.7) * 43758.5453;
        const r1 = s1 - Math.floor(s1);
        const s2 = Math.sin(i * 78.233 + 4.3) * 29431.1234;
        const r2 = s2 - Math.floor(s2);
        const s3 = Math.sin(i * 39.425 + 9.1) * 19283.7654;
        const r3 = s3 - Math.floor(s3);
        return {
          x0: (r1 - 0.5) * 2.0 * xSpread,
          phaseY: r2,
          z: zRange[0] + r3 * (zRange[1] - zRange[0]),
          speedMul: 0.78 + r1 * 0.44,
          swayAmp: 0.18 + r2 * 0.16,
          swayFreq: 0.72 + r3 * 0.42,
          scale: leafScale * (0.76 + r2 * 0.48),
          rotPhase: r3 * Math.PI * 2,
          texIdx: i % valid.length,
        };
      }),
    [count, xSpread, zRange[0], zRange[1], leafScale, valid.length]
  );

  const spanY = Math.max(1.0, yTop - yBottom);

  return (
    <group>
      {items.map((it, i) => {
        const v = valid[it.texIdx];
        const prog = (it.phaseY + (t * fallSpeed * it.speedMul) / spanY) % 1.0;
        const py = yTop - prog * spanY;
        const px = it.x0 + Math.sin(t * it.swayFreq + it.rotPhase) * it.swayAmp;
        const rotZ = Math.sin(t * (it.swayFreq * 1.15) + it.rotPhase) * 0.48 + (it.rotPhase - Math.PI) * 0.18;
        const rotY = Math.sin(t * 0.85 + it.rotPhase) * 0.45;
        const fadeIn = Math.min(1.0, prog / 0.16);
        const fadeOut = Math.min(1.0, (1.0 - prog) / 0.20);
        const alpha = opacity * fadeIn * fadeOut;
        const h = it.scale;
        const w = h * v.asp;

        return (
          <mesh key={i} position={[px, py, it.z]} rotation={[0, rotY, rotZ]}>
            <planeGeometry args={[w, h]} />
            <meshStandardMaterial
              map={v.tex}
              emissiveMap={v.tex}
              emissive="#ffffff"
              emissiveIntensity={0.62}
              color="#ffffff"
              roughness={0.9}
              metalness={0.0}
              transparent
              opacity={alpha}
              alphaTest={0.25}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        );
      })}
    </group>
  );
};

const RAIN_STREAK_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RAIN_STREAK_FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float dx = abs(vUv.x - 0.5) * 2.0;
  float core = smoothstep(1.0, 0.15, dx);
  // Soft teardrop taper: faint tail at top, brighter near bottom tip, soft tip
  float along = smoothstep(1.0, 0.25, vUv.y) * smoothstep(0.0, 0.14, vUv.y);
  float a = core * along * uOpacity;
  if (a < 0.005) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

/**
 * 30fps Full-Frame Gentle Drizzle (zero cropped rectangular sprite box, calm natural pace).
 */
export const SmoothRain3D: React.FC<{
  count?: number;
  speed?: number;
  slantRad?: number;
  color?: string;
  opacity?: number;
}> = ({
  count = 44,
  speed = 2.65,
  slantRad = -0.15,
  color = "#CFE2FF",
  opacity = 0.42,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const rainColor = useMemo(() => new THREE.Color(color), [color]);

  const drops = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const s1 = Math.sin(i * 19.19 + 0.5) * 43758.5453;
        const r1 = s1 - Math.floor(s1);
        const s2 = Math.sin(i * 47.73 + 2.1) * 31981.321;
        const r2 = s2 - Math.floor(s2);
        const s3 = Math.sin(i * 83.11 + 6.4) * 18471.912;
        const r3 = s3 - Math.floor(s3);
        return {
          x0: (r1 - 0.5) * 6.8,
          phaseY: r2,
          z: -1.8 + r3 * 3.8,
          len: 0.50 + r3 * 0.44,
          width: 0.021 + r3 * 0.013,
          speedMul: 0.82 + r1 * 0.36,
          opMul: 0.58 + r3 * 0.42,
        };
      }),
    [count]
  );

  const yTop = 5.4;
  const yBot = -0.4;
  const spanY = yTop - yBot;

  return (
    <group>
      {drops.map((d, i) => {
        const prog = (d.phaseY + (t * speed * d.speedMul) / spanY) % 1.0;
        const py = yTop - prog * spanY;
        const px = d.x0 + Math.sin(slantRad) * (yTop - py);
        const fadeTop = Math.min(1.0, prog / 0.12);
        const fadeBot = Math.min(1.0, (1.0 - prog) / 0.16);
        const alpha = opacity * d.opMul * fadeTop * fadeBot;
        return (
          <FeatheredPlane
            key={i}
            width={d.width}
            height={d.len}
            position={[px, py, d.z]}
            rotation={[0, 0, slantRad]}
            vertexShader={RAIN_STREAK_VERT}
            fragmentShader={RAIN_STREAK_FRAG}
            color={rainColor}
            opacity={alpha}
          />
        );
      })}
    </group>
  );
};

const SOFT_MOTE_FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  vec2 d = vUv - vec2(0.5);
  float r2 = dot(d, d);
  float glow = exp(-r2 * 22.0);
  float core = exp(-r2 * 95.0) * 0.55;
  float a = clamp(glow + core, 0.0, 1.0) * uOpacity;
  if (a < 0.005) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

/**
 * 30fps Ultra-Calm Slow Rising Golden Light Motes (zero frantic flickering/sparkling).
 */
export const SoftMercyMotes3D: React.FC<{
  count?: number;
  riseSpeed?: number;
  color?: string;
  opacity?: number;
  xSpread?: number;
  yBottom?: number;
  yTop?: number;
  zBase?: number;
}> = ({
  count = 16,
  riseSpeed = 0.14,
  color = "#FDE68A",
  opacity = 0.58,
  xSpread = 2.4,
  yBottom = 0.25,
  yTop = 3.85,
  zBase = -0.9,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const moteColor = useMemo(() => new THREE.Color(color), [color]);

  const motes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const s1 = Math.sin(i * 15.73 + 3.1) * 43758.5453;
        const r1 = s1 - Math.floor(s1);
        const s2 = Math.sin(i * 61.31 + 1.9) * 28173.441;
        const r2 = s2 - Math.floor(s2);
        const s3 = Math.sin(i * 91.17 + 7.2) * 19384.612;
        const r3 = s3 - Math.floor(s3);
        return {
          x0: (r1 - 0.5) * 2.0 * xSpread,
          phaseY: r2,
          z: zBase + (r3 - 0.5) * 1.4,
          size: 0.18 + r3 * 0.18,
          speedMul: 0.72 + r1 * 0.52,
          breathPhase: r2 * Math.PI * 2,
          swayAmp: 0.10 + r3 * 0.12,
        };
      }),
    [count, xSpread, zBase]
  );

  const spanY = Math.max(1.0, yTop - yBottom);

  return (
    <group>
      {motes.map((m, i) => {
        const prog = (m.phaseY + (t * riseSpeed * m.speedMul) / spanY) % 1.0;
        const py = yBottom + prog * spanY;
        const px = m.x0 + Math.sin(t * 0.55 + m.breathPhase) * m.swayAmp;
        const fadeIn = Math.min(1.0, prog / 0.22);
        const fadeOut = Math.min(1.0, (1.0 - prog) / 0.25);
        const breath = 0.65 + 0.35 * Math.sin(t * 0.90 + m.breathPhase);
        const alpha = opacity * fadeIn * fadeOut * breath;
        return (
          <FeatheredPlane
            key={i}
            width={m.size}
            height={m.size}
            position={[px, py, m.z]}
            vertexShader={SUNBEAM_VERT}
            fragmentShader={SOFT_MOTE_FRAG}
            color={moteColor}
            opacity={alpha}
          />
        );
      })}
    </group>
  );
};

const ROLLING_MIST_FRAG = `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
uniform float uSpeed;
varying vec2 vUv;

void main() {
  // Smooth organic drifting low-altitude mist ribbon (zero hard edges!)
  float edgeX = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
  float edgeY = smoothstep(0.0, 0.32, vUv.y) * smoothstep(1.0, 0.38, vUv.y);
  float w1 = 0.5 + 0.5 * sin(vUv.x * 7.5 - uTime * uSpeed + sin(vUv.y * 4.0));
  float w2 = 0.5 + 0.5 * sin(vUv.x * 13.0 + uTime * (uSpeed * 0.65) + vUv.y * 5.2);
  float cloud = mix(0.55, 1.0, w1 * 0.65 + w2 * 0.35);
  float a = edgeX * edgeY * cloud * uOpacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}
`;

/**
 * 30fps Smooth GLSL Rolling Valley Mist (adds rich atmospheric depth with zero cardboard seams).
 */
export const RollingMist3D: React.FC<{
  color?: string;
  opacity?: number;
  y?: number;
  z?: number;
  width?: number;
  height?: number;
  speed?: number;
}> = ({
  color = "#DCE7F5",
  opacity = 0.24,
  y = 0.75,
  z = -1.4,
  width = 10.5,
  height = 2.4,
  speed = 0.28,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const mistColor = useMemo(() => new THREE.Color(color), [color]);

  const uniforms = useMemo(
    () => ({
      uColor: { value: mistColor },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
      uSpeed: { value: speed },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mistColor]
  );

  if (matRef.current) {
    matRef.current.uniforms.uColor.value = mistColor;
    matRef.current.uniforms.uOpacity.value = opacity;
    matRef.current.uniforms.uTime.value = t;
    matRef.current.uniforms.uSpeed.value = speed;
  } else {
    uniforms.uTime.value = t;
  }

  return (
    <mesh position={[0, y, z]}>
      <planeGeometry args={[width, height]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={SUNBEAM_VERT}
        fragmentShader={ROLLING_MIST_FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
};

export const WindDustFX: React.FC<{ intensity?: number; color?: string }> = ({
  intensity = 1.0,
  color = "#F3D39C",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const ribbons = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => ({
        x0: -5.5 + i * 1.5,
        y: 0.5 + (i % 5) * 0.65,
        z: -2.6 + (i % 4) * 0.9,
        len: 1.3 + (i % 3) * 0.55,
        speed: (2.0 + (i % 4) * 0.65) * intensity,
      })),
    [intensity]
  );

  return (
    <group>
      {ribbons.map((rb, i) => {
        const px = (((rb.x0 + t * rb.speed) + 6.0) % 12.0) - 6.0;
        const py = rb.y + Math.sin(t * 2.2 + i) * 0.10;
        return (
          <mesh key={i} position={[px, py, rb.z]} rotation={[0, 0, 0.03]}>
            <planeGeometry args={[rb.len, 0.038]} />
            <meshBasicMaterial color={color} transparent opacity={0.24} />
          </mesh>
        );
      })}
    </group>
  );
};

/**
 * 5-Layer Cinema Stack Finisher:
 * Adds subtle warm color cohesion, deterministic subtle film grain (stepping on twos),
 * and soft edge vignette above the 3D canvas (place BELOW WordPopCaption / Dalil cards).
 */
export const CinemaFinishOverlay: React.FC<{
  vignetteOpacity?: number;
  grainOpacity?: number;
  tintColor?: string;
  tintOpacity?: number;
}> = ({
  vignetteOpacity = 0.28,
  grainOpacity = 0.035,
  tintColor = "#FFDF9E",
  tintOpacity = 0.04,
}) => {
  const frame = useCurrentFrame();
  const grainSeed = (Math.floor(frame / 2) * 37) % 100;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
      }}
    >
      {tintOpacity > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: tintColor,
            opacity: tintOpacity,
            mixBlendMode: "soft-light",
          }}
        />
      )}
      {grainOpacity > 0 && (
        <svg
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            opacity: grainOpacity,
            mixBlendMode: "overlay",
          }}
        >
          <filter id={`b6-grain-${grainSeed}`}>
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.72"
              numOctaves={2}
              seed={grainSeed}
              stitchTiles="stitch"
            />
          </filter>
          <rect width="100%" height="100%" filter={`url(#b6-grain-${grainSeed})`} />
        </svg>
      )}
      {vignetteOpacity > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `radial-gradient(ellipse at center, rgba(12,10,8,0) 56%, rgba(12,10,8,${vignetteOpacity}) 100%)`,
          }}
        />
      )}
    </div>
  );
};

export interface PopWord {
  word: string;
  start: number;
  end: number;
  line?: number;
}

/**
 * Hubz Story v6 Default Karaoke Phrase Caption (up to 3 words per chunk).
 * Groups up to `maxWords` (default 3) consecutive words on the same script line
 * without crossing punctuation or >0.35s breath pauses, keeping crisp spacing
 * and Gold #FFD700 active highlight with #1A1A2E stroke.
 */
export const SmartKaraokeCaption: React.FC<{
  words: PopWord[];
  accentWords?: Set<string>;
  maxWords?: number;
  maxChars?: number;
  bottomPx?: number;
}> = ({
  words,
  accentWords,
  maxWords = 3,
  maxChars = 24,
  bottomPx = 410,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const chunks = useMemo(() => {
    const out: Array<{ words: PopWord[]; start: number; end: number }> = [];
    let i = 0;
    while (i < words.length) {
      const group: PopWord[] = [words[i]];
      let charLen = words[i].word.length;
      while (
        group.length < maxWords &&
        i + group.length < words.length
      ) {
        const prev = group[group.length - 1];
        const next = words[i + group.length];
        if (/[.,?!;:]$/.test(prev.word)) break;
        if (prev.line !== undefined && next.line !== undefined && prev.line !== next.line) break;
        if (next.start - prev.end >= 0.35) break;
        if (charLen + 1 + next.word.length > maxChars) break;
        group.push(next);
        charLen += 1 + next.word.length;
      }
      out.push({
        words: group,
        start: group[0].start,
        end: group[group.length - 1].end + 0.08,
      });
      i += group.length;
    }
    return out;
  }, [words, maxWords, maxChars]);

  const active = chunks.find((c) => t >= c.start - 0.02 && t <= c.end);
  if (!active) return null;

  const totalChars = active.words.reduce((acc, w) => acc + w.word.length, 0) + (active.words.length - 1);
  const fontSize = totalChars > 22 ? 44 : totalChars > 17 ? 48 : 54;

  return (
    <div
      style={{
        position: "absolute",
        bottom: bottomPx,
        left: 44,
        right: 44,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        gap: 22,
        pointerEvents: "none",
        fontFamily: "'Arial Black', 'Segoe UI', system-ui, sans-serif",
      }}
    >
      {active.words.map((w, idx) => {
        const isCurrent = t >= w.start - 0.02 && t <= w.end + 0.05;
        const clean = w.word.toLowerCase().replace(/[^a-z0-9-]/g, "");
        const isGold = isCurrent || Boolean(accentWords?.has(clean));
        return (
          <span
            key={idx}
            style={{
              fontSize,
              fontWeight: 900,
              color: isGold ? "#FFD700" : "#FFFFFF",
              textShadow:
                "0 4px 12px rgba(0,0,0,0.92), -2px -2px 0 #1A1A2E, 2px -2px 0 #1A1A2E, -2px 2px 0 #1A1A2E, 2px 2px 0 #1A1A2E",
              transform: isCurrent ? "scale(1.03)" : "scale(1.0)",
              display: "inline-block",
              whiteSpace: "nowrap",
            }}
          >
            {w.word}
          </span>
        );
      })}
    </div>
  );
};

export const WordPopCaption: React.FC<{
  words: PopWord[];
  accentWords: Set<string>;
  bottomPx?: number;
}> = ({ words, accentWords, bottomPx = 300 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const active = words.find((w) => t >= w.start && t <= w.end + 0.07);
  if (!active) return null;

  const localFrame = Math.max(0, Math.round((t - active.start) * fps));
  const pop = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 290, mass: 0.45 },
    from: 0.85,
    to: 1.0,
  });

  const isAccent = accentWords.has(active.word);
  const fontSize = active.word.length > 13 ? 56 : active.word.length > 10 ? 68 : 82;

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: bottomPx,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        pointerEvents: "none",
      }}
    >
      <span
        style={{
          fontFamily: "'Archivo Black', 'Arial Black', sans-serif",
          fontSize,
          fontWeight: 900,
          letterSpacing: "0.02em",
          color: isAccent ? "#FFD84D" : "#FFFFFF",
          WebkitTextStroke: "13px #111318",
          paintOrder: "stroke fill",
          textShadow: "0 8px 18px rgba(0,0,0,0.52)",
          transform: `scale(${pop})`,
          display: "inline-block",
          lineHeight: 1.0,
        }}
      >
        {active.word}
      </span>
    </div>
  );
};

/**
 * Hubz Story corner brand watermark overlay:
 * Positioned cleanly in top-right safe zone (above Dalil cards at top:158px and
 * clear of platform bottom/right action rails) across YT Shorts, IG Reels, FB Reels & TikTok.
 */
export const BrandWatermarkOverlay: React.FC<{
  src?: string;
  sizePx?: number;
  topPx?: number;
  side?: "right" | "left";
  sidePx?: number;
  opacity?: number;
}> = ({
  src = "art/hubzstory-watermark-512.png",
  sizePx = 124,
  topPx = 56,
  side = "right",
  sidePx = 32,
  opacity = 0.74,
}) => {
  return (
    <div
      style={{
        position: "absolute",
        top: topPx,
        ...(side === "right" ? { right: sidePx } : { left: sidePx }),
        width: sizePx,
        height: sizePx,
        opacity,
        pointerEvents: "none",
        filter: "drop-shadow(0 4px 10px rgba(0, 0, 0, 0.35))",
      }}
    >
      <Img
        src={staticFile(src)}
        style={{ width: "100%", height: "100%", objectFit: "contain" }}
      />
    </div>
  );
};

const DEPTH_LAYER_FRAG = `
uniform sampler2D uTexture;
uniform vec3 uHazeColor;
uniform float uHazeAmount;
uniform float uOpacity;
varying vec2 vUv;

void main() {
  vec4 texColor = texture2D(uTexture, vUv);
  if (texColor.a < 0.36) discard;
  vec3 col = mix(texColor.rgb, uHazeColor, clamp(uHazeAmount, 0.0, 0.85));
  gl_FragColor = vec4(col, texColor.a * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * B6+ v5 Cinema Atmospheric Depth Plane (z = -5.5..-1.6):
 * Blends midground crowds, distant hills, or architecture softly into aerial haze
 * so Layer 3 story actors pop cleanly. Supports gentle breathing or slow marching drift.
 */
export const DepthLayer3D: React.FC<{
  texture?: THREE.Texture;
  aspect: number;
  height: number;
  position: [number, number, number];
  hazeAmount?: number;
  hazeColor?: string;
  opacity?: number;
  flipX?: boolean;
  marchSpeed?: number;
  startSec?: number;
  phase?: number;
}> = ({
  texture,
  aspect,
  height,
  position,
  hazeAmount = 0.20,
  hazeColor = "#C9D7E8",
  opacity = 1.0,
  flipX = false,
  marchSpeed = 0,
  startSec = 0,
  phase = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const hazeVec = useMemo(() => new THREE.Color(hazeColor), [hazeColor]);

  const uniforms = useMemo(
    () => ({
      uTexture: { value: texture ?? null },
      uHazeColor: { value: hazeVec },
      uHazeAmount: { value: hazeAmount },
      uOpacity: { value: opacity },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [texture]
  );

  if (!texture) return null;

  const t = frame / fps;
  const elapsed = Math.max(0, t - startSec);
  const dir = flipX ? -1 : 1;
  const dx = marchSpeed > 0 ? dir * marchSpeed * elapsed : 0;
  const bob =
    marchSpeed > 0
      ? Math.abs(Math.sin(t * 5.0 + phase)) * 0.026
      : Math.sin(t * 1.6 + phase) * 0.009;
  const breathY = 1.0 + Math.sin(t * 1.8 + phase) * 0.009;

  if (matRef.current) {
    matRef.current.uniforms.uTexture.value = texture;
    matRef.current.uniforms.uHazeColor.value = hazeVec;
    matRef.current.uniforms.uHazeAmount.value = hazeAmount;
    matRef.current.uniforms.uOpacity.value = opacity;
  } else {
    uniforms.uHazeColor.value = hazeVec;
    uniforms.uHazeAmount.value = hazeAmount;
    uniforms.uOpacity.value = opacity;
  }

  const width = height * aspect;
  return (
    <group position={[position[0] + dx, position[1] + bob, position[2]]}>
      <group scale={[flipX ? -1 : 1, breathY, 1]}>
        <mesh position={[0, height / 2, 0]}>
          <planeGeometry args={[width, height]} />
          <shaderMaterial
            ref={matRef}
            vertexShader={SUNBEAM_VERT}
            fragmentShader={DEPTH_LAYER_FRAG}
            uniforms={uniforms}
            transparent
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
};

/**
 * B6+ v5 Cinema Post-Processing Pipeline (Physical DoF + Optical Bloom):
 * Place inside <ThreeCanvas>. Animate `focus` for physical Rack Focus and `bloomStrength`
 * for warm dawn/flame halation without washing out painted storybook lines.
 */
export const CinemaPostFX3D: React.FC<{
  focus?: number;
  aperture?: number;
  maxCoc?: number;
  bloomStrength?: number;
  bloomThreshold?: number;
  bloomRadius?: number;
  enableDof?: boolean;
}> = ({
  focus = 6.0,
  aperture = 9.5,
  maxCoc = 7.0,
  bloomStrength = 0.20,
  bloomThreshold = 0.90,
  bloomRadius = 0.42,
  // DoF is off by default: enable only after lowering the aperture to f/2.8-4 and verifying a still.
  enableDof = false,
}) => {
  const { gl, scene, camera, size } = useThree();

  const pipeline = useMemo(() => {
    const composer = new EffectComposer(gl);
    composer.setSize(size.width, size.height);
    composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bokehPass = new BokehPass(scene, camera, {
      focus,
      aperture: aperture > 0.05 ? 0.0014 / Math.max(1.4, aperture) : aperture,
      maxblur: maxCoc > 0.15 ? Math.min(0.008, maxCoc * 0.00075) : maxCoc,
    });
    bokehPass.enabled = enableDof;
    composer.addPass(bokehPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(size.width, size.height),
      bloomStrength,
      bloomRadius,
      bloomThreshold
    );
    composer.addPass(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    return { composer, bokehPass, bloomPass };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera, size.width, size.height]);

  useEffect(() => {
    return () => {
      pipeline.composer.dispose();
    };
  }, [pipeline]);

  // Update optical parameters deterministically every frame before render
  const bokehUniforms = pipeline.bokehPass.uniforms as Record<string, THREE.IUniform>;
  const mappedAperture = aperture > 0.05 ? 0.0014 / Math.max(1.4, aperture) : aperture;
  const mappedMaxBlur = maxCoc > 0.15 ? Math.min(0.008, maxCoc * 0.00075) : maxCoc;
  pipeline.bokehPass.enabled = enableDof && mappedMaxBlur > 0.0001;
  if (bokehUniforms.focus) bokehUniforms.focus.value = focus;
  if (bokehUniforms.aperture) bokehUniforms.aperture.value = mappedAperture;
  if (bokehUniforms.maxblur) bokehUniforms.maxblur.value = mappedMaxBlur;

  pipeline.bloomPass.strength = bloomStrength;
  pipeline.bloomPass.threshold = bloomThreshold;
  pipeline.bloomPass.radius = bloomRadius;

  useFrame(() => {
    pipeline.composer.render();
  }, 1);

  return null;
};

export interface SceneTransitionCue {
  atSec: number;
  duration?: number;
  type: "fade-black" | "light-bloom" | "curtain-wipe";
  color?: string;
}

/**
 * B6+ v5 Cinema Scene Transition Overlay (place above <ThreeCanvas>, below Dalil cards/captions).
 * Supports `fade-black`, spiritual `light-bloom`, and architectural `curtain-wipe`.
 */
export const SceneTransitionOverlay: React.FC<{ cues: SceneTransitionCue[] }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  let activeCue: SceneTransitionCue | null = null;
  let prog = 0;

  for (const cue of cues) {
    const dur = cue.duration ?? 0.55;
    const half = dur / 2;
    if (t >= cue.atSec - half && t <= cue.atSec + half) {
      activeCue = cue;
      prog = (t - (cue.atSec - half)) / dur; // 0 -> 1, peak at 0.5
      break;
    }
  }

  if (!activeCue) return null;

  // Smooth bell curve peaking at 1.0 at prog = 0.5
  const bell = Math.sin(Math.max(0, Math.min(1, prog)) * Math.PI);
  const smoothBell = bell * bell;

  if (activeCue.type === "fade-black") {
    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: activeCue.color ?? "#0A0C12",
          opacity: smoothBell * 0.94,
          pointerEvents: "none",
        }}
      />
    );
  }

  if (activeCue.type === "light-bloom") {
    const coreColor = activeCue.color ?? "#FFF6D8";
    const scale = 0.72 + bell * 0.48;
    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background: `radial-gradient(ellipse at 50% 42%, ${coreColor} 0%, rgba(255, 232, 165, 0.88) 45%, rgba(255, 214, 120, 0.45) 100%)`,
          opacity: Math.min(0.95, smoothBell * 1.02),
          transform: `scale(${scale})`,
          mixBlendMode: "screen",
        }}
      />
    );
  }

  // curtain-wipe: soft dark horizontal sweep from right -> left across cut
  const wipeX = (1.0 - prog) * 220 - 110; // +110% -> -110%
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: `${wipeX}%`,
          width: "120%",
          background: `linear-gradient(90deg, rgba(10,12,18,0) 0%, ${activeCue.color ?? "rgba(10,12,18,0.96)"} 18%, ${activeCue.color ?? "rgba(10,12,18,0.96)"} 82%, rgba(10,12,18,0) 100%)`,
          opacity: Math.min(1, bell * 1.35),
        }}
      />
    </div>
  );
};


// ============================================================================
// HUBZ STORY v6 HYBRID ADDITIONS (2.5D Depth-Displaced, Y-Billboard, SourceCard)
// ============================================================================

const DEPTH_WORLD_VERT = `
uniform sampler2D uDepthMap;
uniform vec3 uCamOrigin;
uniform float uPullStrength;
varying vec2 vUv;
varying float vDepth;

void main() {
  vUv = uv;
  float d = texture2D(uDepthMap, uv).r;
  vDepth = d;
  vec4 farWorld = modelMatrix * vec4(position, 1.0);
  vec3 ray = farWorld.xyz - uCamOrigin;
  float t = mix(1.0, 1.0 - uPullStrength, d);
  vec3 displacedWorld = uCamOrigin + ray * t;
  gl_Position = projectionMatrix * viewMatrix * vec4(displacedWorld, 1.0);
}
`;

const DEPTH_WORLD_FRAG = `
uniform sampler2D uColorMap;
uniform vec3 uHazeColor;
uniform float uHazeStrength;
varying vec2 vUv;
varying float vDepth;

void main() {
  vec4 tex = texture2D(uColorMap, vUv);
  float farMask = pow(1.0 - clamp(vDepth, 0.0, 1.0), 2.2);
  vec3 col = mix(tex.rgb, uHazeColor, farMask * uHazeStrength);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Hubz v6 Hybrid Ray-Projected 2.5D Depth-Displaced Painted World:
 * Takes a painted 16:9 backdrop + Depth Anything V2 grayscale depth map (from scripts/depth_map_gen.py)
 * and displaces vertices strictly along the canonical camera ray so center framing stays 100% distortion-free
 * while 3D camera moves unlock true parallax across foreground, midground, and distant ridges.
 */
export const DepthDisplacedPaintedWorld3D: React.FC<{
  colorMap?: THREE.Texture;
  depthMap?: THREE.Texture;
  pullStrength?: number;
  hazeColor?: string;
  hazeStrength?: number;
  camOrigin?: [number, number, number];
  position?: [number, number, number];
  width?: number;
  height?: number;
  segmentsX?: number;
  segmentsY?: number;
}> = ({
  colorMap,
  depthMap,
  pullStrength = 0.58,
  hazeColor = "#f4dfc0",
  hazeStrength = 0.06,
  camOrigin = [0.0, 1.45, 5.2],
  position = [0.0, 1.55, -8.8],
  width = 34.0,
  height = 19.125,
  segmentsX = 220,
  segmentsY = 130,
}) => {
  const mat = useMemo(() => {
    if (!colorMap || !depthMap) return null;
    depthMap.colorSpace = THREE.NoColorSpace;
    depthMap.needsUpdate = true;

    return new THREE.ShaderMaterial({
      vertexShader: DEPTH_WORLD_VERT,
      fragmentShader: DEPTH_WORLD_FRAG,
      uniforms: {
        uColorMap: { value: colorMap },
        uDepthMap: { value: depthMap },
        uCamOrigin: { value: new THREE.Vector3(camOrigin[0], camOrigin[1], camOrigin[2]) },
        uPullStrength: { value: pullStrength },
        uHazeColor: { value: new THREE.Color(hazeColor) },
        uHazeStrength: { value: hazeStrength },
      },
      side: THREE.FrontSide,
    });
  }, [colorMap, depthMap, camOrigin[0], camOrigin[1], camOrigin[2], pullStrength, hazeColor, hazeStrength]);

  if (!mat) return null;

  return (
    <mesh position={position} material={mat}>
      <planeGeometry args={[width, height, segmentsX, segmentsY]} />
    </mesh>
  );
};

/**
 * Hubz v6 Hybrid Y-Axis Cylindrical Billboarded 2D Character Sprite:
 * Rotates deterministically around Y toward active camPos so 2D White-Glove Stickmen never appear
 * paper-thin during 3D crane/orbit moves while casting true alpha-cutout shadows onto 3D ground.
 */
export const BillboardSprite3D: React.FC<{
  texture?: THREE.Texture;
  aspect: number;
  height: number;
  position: [number, number, number];
  camPos: [number, number, number];
  flipX?: boolean;
  scaleY?: number;
  emissiveBoost?: number;
  castShadow?: boolean;
  tintColor?: string;
  enterAtSec?: number;
  poseChangedAtSec?: number;
  contactShadow?: boolean;
}> = ({
  texture,
  aspect,
  height,
  position,
  camPos,
  flipX = false,
  scaleY = 1.0,
  emissiveBoost = 0.72,
  castShadow = true,
  tintColor = "#ffffff",
  enterAtSec,
  poseChangedAtSec,
  contactShadow = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const depthMat = useMemo(() => {
    if (!texture) return undefined;
    return new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: texture,
      alphaTest: 0.36,
    });
  }, [texture]);

  if (!texture) return null;

  // Anticipation -> settle entrance & pose-cut micro-squash (100% deterministic)
  let animSx = 1.0;
  let animSy = scaleY;
  let animDy = 0.0;
  if (enterAtSec !== undefined) {
    const dt = t - enterAtSec;
    if (dt >= 0 && dt < 0.32) {
      const p = spring({ frame: Math.round(dt * fps), fps, config: { damping: 13, stiffness: 260, mass: 0.65 } });
      animSx *= 0.88 + 0.12 * p;
      animSy *= 0.92 + 0.08 * p;
      animDy = (1 - p) * -0.06;
    }
  }
  if (poseChangedAtSec !== undefined) {
    const dt = t - poseChangedAtSec;
    if (dt >= 0 && dt < 0.24) {
      const pop = Math.sin((dt / 0.24) * Math.PI);
      animSx *= 1 - pop * 0.04;
      animSy *= 1 + pop * 0.045;
    }
  }

  const yaw = Math.atan2(camPos[0] - position[0], camPos[2] - position[2]);
  const width = height * aspect;

  return (
    <group position={[position[0], position[1] + animDy, position[2]]} rotation={[0, yaw, 0]}>
      {contactShadow && (
        <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[width * 0.42, width * 0.16, 1]}>
          <circleGeometry args={[1, 24]} />
          <meshBasicMaterial color="#0b0c14" transparent opacity={0.34} depthWrite={false} />
        </mesh>
      )}
      <group scale={[(flipX ? -1 : 1) * animSx, animSy, 1]}>
        <mesh
          position={[0, height / 2, 0]}
          castShadow={castShadow}
          receiveShadow={false}
          customDepthMaterial={depthMat}
        >
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial
            map={texture}
            emissiveMap={texture}
            emissive={tintColor}
            emissiveIntensity={emissiveBoost}
            color={tintColor}
            roughness={0.92}
            metalness={0.0}
            transparent
            alphaTest={0.36}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
};

export type HubzPillar = "sejarah" | "sains";

/**
 * Hubz v6 Season 2 Primary Source Citation Card (replaces DalilCard for History & Science):
 * Mobile-legible (>=28px), color-coded by pillar (Terracotta #b5502a for Sejarah Dunia,
 * Teal #0f766e for Sains Populer), with spring entrance (15-20f) and snappy exit (8-10f).
 */
export const SourceCard: React.FC<{
  pillar: HubzPillar;
  source: string;
  detail: string;
  startSec: number;
  endSec: number;
  note?: string;
  topPx?: number;
}> = ({ pillar, source, detail, startSec, endSec, note, topPx = 215 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const startF = Math.round(startSec * fps);
  const endF = Math.round(endSec * fps);

  if (frame < startF || frame > endF) return null;

  const enter = spring({
    frame: frame - startF,
    fps,
    config: { damping: 16, stiffness: 190, mass: 0.75 },
  });
  const exitFrames = 9;
  const exit =
    frame > endF - exitFrames
      ? Math.max(0, (endF - frame) / exitFrames)
      : 1.0;

  const vis = Math.min(enter, exit);
  // Locked on-screen channel branding: Hubz Story Gold (#FFD700) & Deep Navy (#1A1A2E)
  const accent = "#FFD700";
  const badgeBg = "#1A1A2E";
  const pillarLabel = pillar === "sejarah" ? "SUMBER SEJARAH" : "SUMBER SAINS";

  return (
    <div
      style={{
        position: "absolute",
        top: topPx,
        left: 52,
        right: 52,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        opacity: vis,
        transform: `translateY(${(1 - enter) * 18}px) scale(${0.96 + 0.04 * vis})`,
      }}
    >
      <div
        style={{
          background: "rgba(26, 26, 46, 0.90)",
          border: `2px solid ${accent}`,
          borderRadius: 18,
          padding: "16px 26px",
          maxWidth: 940,
          boxShadow: "0 12px 32px rgba(0, 0, 0, 0.52)",
          fontFamily: "'Segoe UI', system-ui, sans-serif",
          textAlign: "center",
        }}
      >
        <div
          style={{
            display: "inline-block",
            background: badgeBg,
            color: "#FFD700",
            border: "1.5px solid rgba(255, 215, 0, 0.72)",
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: "0.08em",
            padding: "4px 16px",
            borderRadius: 999,
            marginBottom: 8,
          }}
        >
          {pillarLabel} · {source}
        </div>
        <div
          style={{
            color: "#faf5ec",
            fontSize: 30,
            fontWeight: 700,
            lineHeight: 1.32,
          }}
        >
          {detail}
        </div>
        {note && (
          <div
            style={{
              color: accent,
              fontSize: 22,
              fontWeight: 600,
              marginTop: 6,
              opacity: 0.92,
            }}
          >
            {note}
          </div>
        )}
      </div>
    </div>
  );
};
