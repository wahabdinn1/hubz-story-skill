/**
 * Hubz Story (`v1.7.0`): Reusable Lemo-Opuscar 3D Craft & Shader Pack (`HubzOpuscar3DFX.tsx`)
 *
 * Adapted from `lemomo-ai/lemo-opuscar` (MIT License) for Three.js r186 + React Three Fiber + Remotion:
 * 1. `createXRayThicknessMaterial` & `HubzXRayColorizerShader` (`security-xray`):
 *    True volumetric dual-energy X-ray thickness pass (organic orange, mixed green, metal blue, dense black).
 * 2. `createCutawayDyeMaterial` (`precise-mechanism`):
 *    World-space clipping plane + non-swimming 45° world-space section hatching + spherical dye-by-system spread.
 * 3. `createWhiteModelProjMaterial` (`white-model`):
 *    Matte-white massing model with directional projector light painting data directly onto facades.
 * 4. `HubzDataStack3D` (`data-physical`):
 *    Single-draw-call `InstancedMesh` stacking countable 3D physical units (sugar cubes, bottles, coins, boxes).
 * 5. `createCelGradientMap` & `warmUmberShade` (`isometric-picture-book` + `threejs-materials`):
 *    Crisp 3-step `MeshToonMaterial` linear gradient map & warm-umber shadow tint (no muddy grey/violet).
 * 6. `createBlueprintMorphMaterial` (`opuscar98 #11 Titanic`):
 *    Prussian-blue `#12306B` architectural blueprint with crisp world-space contours morphing via `uProgress` (`0..1`) into warm-lit 3D color.
 * 7. `createUnderwaterCausticsMaterial` (`opuscar98 #14 Shape of Water`):
 *    Single-pass dual-wave projected underwater caustics + depth-teal red-first attenuation driven deterministically by `uTime`.
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

// ============================================================================
// 1. 3D VOLUMETRIC DUAL-ENERGY X-RAY (`security-xray`)
// ============================================================================

export type XRayClass = "organic" | "mixed" | "metal";

const XRAY_CLASS_VEC: Record<XRayClass, [number, number, number]> = {
  organic: [1, 0, 0], // orange (organs, food, liquids, cloth)
  mixed: [0, 1, 0],   // green (bone, glass, plastics, composite)
  metal: [0, 0, 1],   // blue (metal, dense minerals, electronics)
};

/**
 * Closed-mesh thickness accumulation material for dual-energy X-ray rendering.
 * Render into a HalfFloat render target with AdditiveBlending and depthTest=false:
 * front faces subtract view-space distance, back faces add it -> pixel holds exact path thickness.
 * Rule: Every mesh MUST be closed (cap tube ends, never mirror with negative scale).
 */
export function createXRayThicknessMaterial(
  matClass: XRayClass = "organic",
  density = 1.0
): THREE.ShaderMaterial {
  const cv = XRAY_CLASS_VEC[matClass];
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uClass: { value: new THREE.Vector3(cv[0], cv[1], cv[2]) },
      uDensity: { value: density },
    },
    vertexShader: `
      varying float vDepth;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uClass;
      uniform float uDensity;
      varying float vDepth;
      void main() {
        float signDir = gl_FrontFacing ? -1.0 : 1.0;
        gl_FragColor = vec4(uClass * (signDir * vDepth * uDensity), 1.0);
      }
    `,
  });
}

/**
 * Dual-energy X-ray colouriser shader (`security-xray`):
 * Converts accumulated (R=organic, G=mixed, B=metal) path length into authentic checkpoint X-ray hues
 * with edge enhancement and thickness darkening (thick metal -> dark blue / opaque black).
 */
export const HubzXRayColorizerShader = {
  uniforms: {
    tThickness: { value: null as THREE.Texture | null },
    uGain: { value: 1.35 },
    uBgColor: { value: new THREE.Color("#080F1A") },
    uScanSplit: { value: 1.0 }, // 0..1 curtain reveal (left=colour, right=grey preview)
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tThickness;
    uniform float uGain;
    uniform vec3 uBgColor;
    uniform float uScanSplit;
    varying vec2 vUv;
    void main() {
      vec3 raw = max(texture2D(tThickness, vUv).rgb, vec3(0.0)) * uGain;
      float total = raw.r + raw.g + raw.b;
      if (total < 0.002) {
        gl_FragColor = vec4(uBgColor, 1.0);
        return;
      }
      vec3 w = raw / max(total, 0.0001);
      vec3 cOrg = vec3(1.00, 0.52, 0.10);
      vec3 cMix = vec3(0.45, 0.92, 0.20);
      vec3 cMet = vec3(0.18, 0.48, 1.00);
      vec3 hue = w.r * cOrg + w.g * cMix + w.b * cMet;
      // Brightness rises with thin walls, peaks, then falls toward dark opaque core
      float lum = smoothstep(0.0, 0.35, total) * exp(-max(0.0, total - 1.25) * 0.55);
      vec3 xrayCol = mix(uBgColor, hue * (0.35 + 0.95 * lum), clamp(total * 2.2, 0.0, 1.0));
      float grey = dot(xrayCol, vec3(0.299, 0.587, 0.114));
      vec3 outCol = vUv.x <= uScanSplit ? xrayCol : mix(uBgColor, vec3(grey * 0.85 + 0.08), 0.7);
      gl_FragColor = vec4(outCol, 1.0);
    }
  `,
};

// ============================================================================
// 2. 3D CUTAWAY WITH WORLD-SPACE 45° HATCHING & DYE-BY-SYSTEM (`precise-mechanism`)
// ============================================================================

export interface CutawayDyeOptions {
  /** Neutral grey colour before the system dye wave arrives (default "#DDD8CF"). */
  neutralColor?: string;
  /** Target system colour (e.g. energy "#E6B94F", transmission "#79B09F", accent "#E8472A"). */
  systemColor: string;
  /** World-space cut plane: fragments with dot(worldPos, cutNormal) > cutOffset are clipped. */
  cutNormal?: [number, number, number];
  cutOffset?: number;
  /** Spherical dye propagation origin & current radius (world units). */
  dyeOrigin?: [number, number, number];
  dyeRadius?: number;
  /** Hatching line frequency in world units (default 14.0). */
  hatchScale?: number;
}

/**
 * Clean 3-tone soft cel cutaway shader with:
 * - World-space clipping plane (cuts housing without moving geometry)
 * - World-space 45° section hatching on exposed back faces (never swims as camera orbits!)
 * - Spherical dye-by-system propagation front with crisp pale leading edge
 */
export function createCutawayDyeMaterial(opts: CutawayDyeOptions): THREE.ShaderMaterial {
  const n = opts.cutNormal ?? [0, 0, 1];
  const o = opts.dyeOrigin ?? [0, 0, 0];
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uNeutral: { value: new THREE.Color(opts.neutralColor ?? "#DDD8CF") },
      uSystem: { value: new THREE.Color(opts.systemColor) },
      uCutNormal: { value: new THREE.Vector3(n[0], n[1], n[2]).normalize() },
      uCutOffset: { value: opts.cutOffset ?? 999.0 },
      uDyeOrigin: { value: new THREE.Vector3(o[0], o[1], o[2]) },
      uDyeRadius: { value: opts.dyeRadius ?? 999.0 },
      uHatchScale: { value: opts.hatchScale ?? 14.0 },
      uLightDir: { value: new THREE.Vector3(0.45, 0.78, 0.42).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uNeutral;
      uniform vec3 uSystem;
      uniform vec3 uCutNormal;
      uniform float uCutOffset;
      uniform vec3 uDyeOrigin;
      uniform float uDyeRadius;
      uniform float uHatchScale;
      uniform vec3 uLightDir;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        if (dot(vWorldPos, uCutNormal) > uCutOffset) discard;
        float dist = distance(vWorldPos, uDyeOrigin);
        float dyeMask = 1.0 - smoothstep(uDyeRadius - 0.12, uDyeRadius, dist);
        float wetEdge = smoothstep(uDyeRadius - 0.14, uDyeRadius - 0.04, dist) * (1.0 - smoothstep(uDyeRadius - 0.04, uDyeRadius + 0.02, dist));
        vec3 base = mix(uNeutral, uSystem, dyeMask) + vec3(0.14) * wetEdge;

        if (!gl_FrontFacing) {
          // Exposed interior section: world-space 45° hatching (locked to object, zero camera swim)
          float stripe = fract((vWorldPos.x + vWorldPos.y + vWorldPos.z) * uHatchScale);
          float hatch = step(0.28, stripe);
          vec3 darkHatch = base * 0.56;
          gl_FragColor = vec4(mix(darkHatch, base * 0.90, hatch), 1.0);
          return;
        }
        // Soft 3-tone cel shading (lit / shade / turned-away)
        float ndl = dot(normalize(vWorldNormal), uLightDir);
        float shade = ndl > 0.25 ? 1.0 : (ndl > -0.15 ? 0.82 : 0.68);
        vec3 tinted = mix(base * vec3(0.95, 0.97, 1.02), base, smoothstep(-0.15, 0.25, ndl));
        gl_FragColor = vec4(tinted * shade, 1.0);
      }
    `,
  });
}

// ============================================================================
// 3. PROJECTION-MAPPED WHITE MODEL SHADER (`white-model`)
// ============================================================================

/**
 * Matte-white city/monument model where data is painted strictly as directional projector light.
 * Surfaces facing the projector brighten cleanly; turned-away facades stay matte shaded white.
 */
export function createWhiteModelProjMaterial(
  projColor = "#38BDF8",
  projIntensity = 0.0,
  projDir: [number, number, number] = [0.2, 0.92, 0.34]
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uModelWhite: { value: new THREE.Color("#F3F3F1") },
      uProjColor: { value: new THREE.Color(projColor) },
      uProjIntensity: { value: projIntensity },
      uProjDir: { value: new THREE.Vector3(projDir[0], projDir[1], projDir[2]).normalize() },
      uHouseLight: { value: 0.35 },
    },
    vertexShader: `
      varying vec3 vNormal;
      void main() {
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uModelWhite;
      uniform vec3 uProjColor;
      uniform float uProjIntensity;
      uniform vec3 uProjDir;
      uniform float uHouseLight;
      varying vec3 vNormal;
      void main() {
        float ndp = max(dot(normalize(vNormal), uProjDir), 0.0);
        vec3 base = uModelWhite * (0.28 + 0.72 * ndp) * uHouseLight;
        vec3 proj = uProjColor * (0.42 + 0.58 * ndp) * uProjIntensity;
        gl_FragColor = vec4(base + proj, 1.0);
      }
    `,
  });
}

// ============================================================================
// 4. DATA PHYSICALIZATION 3D UNIT STACK (`data-physical`)
// ============================================================================

export interface HubzDataStack3DProps {
  /** Total countable 3D physical units to stack (e.g. 38 water gallons, 180 sugar cubes, 260 boxes). */
  count: number;
  /** Number of units revealed at current frame (animate 0..count deterministically). */
  visibleCount: number;
  /** Columns x rows per horizontal layer before stacking upward in Y. */
  cols?: number;
  rows?: number;
  /** Unit shape: box (packets/sugar cubes/bricks), cylinder (gallons/cans/coins). */
  shape?: "box" | "cylinder";
  unitSize?: [number, number, number];
  gap?: number;
  color?: string;
  accentColor?: string;
  /** Highlight every Nth unit or last K units in accentColor. */
  accentFromIndex?: number;
  position?: [number, number, number];
  /** Dark studio pedestal base beneath the stack. */
  showPedestal?: boolean;
}

/**
 * Single-draw-call InstancedMesh turning abstract numbers into countable 3D physical objects
 * on a crafted studio base (`data-physical` style). Zero frustum-culling flicker (`frustumCulled={false}`).
 */
export const HubzDataStack3D: React.FC<HubzDataStack3DProps> = ({
  count,
  visibleCount,
  cols = 6,
  rows = 5,
  shape = "box",
  unitSize = [0.24, 0.16, 0.24],
  gap = 0.04,
  color = "#E5E0D5",
  accentColor = "#F59E0B",
  accentFromIndex,
  position = [0, 0, 0],
  showPedestal = true,
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const safeCount = Math.max(1, Math.min(count, 1000));
  const perLayer = Math.max(1, cols * rows);
  const stepX = unitSize[0] + gap;
  const stepY = unitSize[1] + gap * 0.45;
  const stepZ = unitSize[2] + gap;

  const geo = useMemo(() => {
    return shape === "cylinder"
      ? new THREE.CylinderGeometry(unitSize[0] * 0.5, unitSize[0] * 0.5, unitSize[1], 14)
      : new THREE.BoxGeometry(unitSize[0], unitSize[1], unitSize[2]);
  }, [shape, unitSize[0], unitSize[1], unitSize[2]]);

  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.06 }), []);

  useEffect(() => () => {
    geo.dispose();
    mat.dispose();
  }, [geo, mat]);

  const baseCol = useMemo(() => new THREE.Color(color), [color]);
  const accCol = useMemo(() => new THREE.Color(accentColor), [accentColor]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const ox = -((cols - 1) * stepX) / 2;
    const oz = -((rows - 1) * stepZ) / 2;

    for (let i = 0; i < safeCount; i++) {
      const layer = Math.floor(i / perLayer);
      const rem = i % perLayer;
      const r = Math.floor(rem / cols);
      const c = rem % cols;
      const prog = Math.max(0, Math.min(1, visibleCount - i));
      if (prog <= 0.001) {
        dummy.scale.set(0, 0, 0);
        dummy.position.set(0, -10, 0);
      } else {
        const dropY = (1 - prog) * (1 - prog) * 0.65;
        const sc = 0.2 + 0.8 * prog;
        dummy.position.set(ox + c * stepX, unitSize[1] * 0.5 + layer * stepY + dropY, oz + r * stepZ);
        dummy.scale.set(sc, sc, sc);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, accentFromIndex !== undefined && i >= accentFromIndex ? accCol : baseCol);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [safeCount, visibleCount, cols, rows, perLayer, stepX, stepY, stepZ, unitSize[1], accentFromIndex, baseCol, accCol]);

  const pedW = cols * stepX + 0.5;
  const pedD = rows * stepZ + 0.5;

  return (
    <group position={position}>
      {showPedestal && (
        <mesh position={[0, -0.14, 0]} receiveShadow>
          <boxGeometry args={[pedW, 0.28, pedD]} />
          <meshStandardMaterial color="#252B33" roughness={0.86} />
        </mesh>
      )}
      <instancedMesh ref={meshRef} args={[geo, mat, safeCount]} castShadow receiveShadow frustumCulled={false} />
    </group>
  );
};

// ============================================================================
// 5. CRISP 3-STEP CEL GRADIENT MAP & WARM UMBER SHADING (`isometric-picture-book` + `threejs-materials`)
// ============================================================================

/**
 * Verified Three.js r186 `MeshToonMaterial` 3-step linear DataTexture (scalar data: keep default NoColorSpace).
 * Dispose on unmount via `useEffect(() => () => tex.dispose(), [tex])`.
 */
export function createCelGradientMap(steps: [number, number, number] = [110, 195, 255]): THREE.DataTexture {
  const data = new Uint8Array(steps);
  const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shades a base hex colour toward warm umber (or lifts toward warm paper) instead of muddy grey/violet
 * (`isometric-picture-book` colour rule for warm Indonesian 3D rooms).
 */
export function warmUmberShade(hex: string, amount = 0.26): string {
  const c = new THREE.Color(hex);
  const target = amount >= 0 ? new THREE.Color("#3D2C1E") : new THREE.Color("#F6F1E6");
  c.lerp(target, Math.min(1, Math.abs(amount)));
  return `#${c.getHexString()}`;
}

// ============================================================================
// 6. BLUEPRINT-TO-3D MORPH SHADER (`opuscar98 #11 Titanic`)
// ============================================================================

export interface BlueprintMorphOptions {
  baseColor?: string;
  paperColor?: string;
  inkColor?: string;
  keyDir?: [number, number, number];
  gridScale?: number;
  contourStep?: number;
}

/**
 * Lightweight single-pass shader (`opuscar98 #11 Titanic`) that opens as crisp Prussian-blue
 * technical line work and develops along a warm sweep into lit 3D colour as `uniforms.uProgress.value` goes 0 -> 1.
 * Dispose material in `useEffect(() => () => mat.dispose(), [mat])`.
 */
export function createBlueprintMorphMaterial(opts: BlueprintMorphOptions = {}): THREE.ShaderMaterial {
  const baseColor = opts.baseColor ?? "#C8A97E";
  const paperColor = opts.paperColor ?? "#12306B";
  const inkColor = opts.inkColor ?? "#E8F1FF";
  const keyDir = opts.keyDir ?? [0.65, 0.72, 0.45];

  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0.0 },
      uOrigin: { value: new THREE.Vector3(0, 0, 0) },
      uPaperColor: { value: new THREE.Color(paperColor) },
      uInkColor: { value: new THREE.Color(inkColor) },
      uBaseColor: { value: new THREE.Color(baseColor) },
      uShadeColor: { value: new THREE.Color(warmUmberShade(baseColor, 0.30)) },
      uKeyDir: { value: new THREE.Vector3(keyDir[0], keyDir[1], keyDir[2]).normalize() },
      uGridScale: { value: opts.gridScale ?? 1.2 },
      uContourStep: { value: opts.contourStep ?? 0.55 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uProgress;
      uniform vec3 uOrigin;
      uniform vec3 uPaperColor;
      uniform vec3 uInkColor;
      uniform vec3 uBaseColor;
      uniform vec3 uShadeColor;
      uniform vec3 uKeyDir;
      uniform float uGridScale;
      uniform float uContourStep;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      float aaLine(float coord, float thickness) {
        float w = max(fwidth(coord), 0.0005);
        float d = abs(fract(coord - 0.5) - 0.5) / w;
        return 1.0 - smoothstep(0.0, thickness, d);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(uKeyDir);

        // Technical Prussian-blue blueprint with elevation contours & silhouette ink
        float contour = aaLine(vWorldPos.y / max(uContourStep, 0.05), 1.35);
        float gridX = aaLine(vWorldPos.x * uGridScale, 0.95) * 0.35;
        float gridZ = aaLine(vWorldPos.z * uGridScale, 0.95) * 0.35;
        float fresnel = smoothstep(0.45, 0.92, 1.0 - max(dot(N, V), 0.0));
        float bpInk = clamp(max(contour, fresnel) + max(gridX, gridZ), 0.0, 1.0);
        vec3 bpColor = mix(uPaperColor, uInkColor, bpInk);

        // Warm lit 3D surface look (3-step cel + soft rim)
        float ndl = dot(N, L);
        float lit = smoothstep(-0.12, 0.14, ndl) * 0.65 + smoothstep(0.42, 0.62, ndl) * 0.35;
        vec3 litColor = mix(uShadeColor, uBaseColor, lit);
        litColor += vec3(0.14, 0.11, 0.06) * pow(1.0 - max(dot(N, V), 0.0), 3.0);

        float distShift = clamp(length(vWorldPos - uOrigin) * 0.035, 0.0, 0.32);
        float p = clamp(uProgress * 1.32 - distShift, 0.0, 1.0);
        float edgeGlow = exp(-pow((p - 0.5) * 4.5, 2.0)) * smoothstep(0.02, 0.15, uProgress) * (1.0 - smoothstep(0.85, 0.99, uProgress));

        vec3 finalCol = mix(bpColor, litColor, smoothstep(0.0, 1.0, p));
        finalCol += vec3(0.95, 0.72, 0.35) * edgeGlow * 0.55;
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

// ============================================================================
// 7. UNDERWATER TEAL CAUSTICS SHADER (`opuscar98 #14 Shape of Water`)
// ============================================================================

export interface UnderwaterCausticsOptions {
  baseColor?: string;
  deepColor?: string;
  causticColor?: string;
  waterTopY?: number;
  causticStrength?: number;
  depthFadeDist?: number;
}

/**
 * Lightweight single-pass underwater shader (`opuscar98 #14 Shape of Water`):
 * projects drifting wave-interference caustics onto geometry and applies realistic
 * red-first teal water absorption over distance/depth. Drive `uniforms.uTime.value = sec`.
 */
export function createUnderwaterCausticsMaterial(opts: UnderwaterCausticsOptions = {}): THREE.ShaderMaterial {
  const baseColor = opts.baseColor ?? "#4D6E70";
  const deepColor = opts.deepColor ?? "#041414";
  const causticColor = opts.causticColor ?? "#7BE8D8";

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uBaseColor: { value: new THREE.Color(baseColor) },
      uDeepColor: { value: new THREE.Color(deepColor) },
      uCausticColor: { value: new THREE.Color(causticColor) },
      uSunDir: { value: new THREE.Vector3(0.24, 0.92, 0.30).normalize() },
      uWaterTopY: { value: opts.waterTopY ?? 4.0 },
      uCausticStrength: { value: opts.causticStrength ?? 0.85 },
      uDepthFadeDist: { value: opts.depthFadeDist ?? 16.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vViewDist;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec4 mv = viewMatrix * wp;
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform vec3 uDeepColor;
      uniform vec3 uCausticColor;
      uniform vec3 uSunDir;
      uniform float uWaterTopY;
      uniform float uCausticStrength;
      uniform float uDepthFadeDist;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vViewDist;

      float waveCell(vec2 p, float t) {
        float w1 = sin(p.x * 2.1 + sin(p.y * 1.4 + t * 0.9) + t * 1.1);
        float w2 = cos(p.y * 2.3 + cos(p.x * 1.6 - t * 0.8) - t * 0.95);
        float w3 = sin((p.x + p.y) * 1.5 - t * 0.7);
        float v = clamp(1.0 - abs(w1 + w2 + w3 * 0.5) * 0.45, 0.0, 1.0);
        return pow(v, 4.0);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunDir);

        // Underwater hemisphere bounce (#5fb3a6 top / #0c2a24 bottom) + directional fill
        vec3 hemi = mix(vec3(0.047, 0.165, 0.141), vec3(0.373, 0.702, 0.651), N.y * 0.5 + 0.5);
        float ndl = max(dot(N, L), 0.0);
        vec3 lit = uBaseColor * (hemi * 0.85 + vec3(0.45, 0.68, 0.65) * ndl);

        // Dual drifting caustic cells projected along light from surface
        vec2 cUv = vWorldPos.xz + vWorldPos.y * vec2(0.18, 0.24);
        float cA = waveCell(cUv * 1.35, uTime * 0.85);
        float cB = waveCell(cUv * 1.90 + vec2(3.1, 1.7), -uTime * 0.72);
        float depthBelow = max(0.0, uWaterTopY - vWorldPos.y);
        float depthAtten = exp(-depthBelow * 0.10);
        float upFacing = mix(0.22, 1.0, max(N.y, 0.0));
        float caustics = (cA * 0.62 + cB * 0.55) * depthAtten * upFacing * uCausticStrength;
        lit += uCausticColor * caustics;

        // Red-first underwater absorption fog toward deep teal #041414
        float dNorm = clamp(vViewDist / max(uDepthFadeDist, 1.0), 0.0, 2.0);
        vec3 atten = exp(-dNorm * vec3(2.2, 0.95, 0.85));
        vec3 finalCol = mix(uDeepColor, lit, atten);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}
