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
 *    Single-pass Prussian-blue `#12306B` contour shader morphing via `uProgress` (`0..1`) into warm-lit color.
 * 7. `createUnderwaterCausticsMaterial` (`opuscar98 #14 Shape of Water`):
 *    Single-pass dual-wave projected underwater caustics + depth-teal red-first attenuation driven by `uTime`.
 * 8. `<BlueprintTo3DReveal />` (`opuscar98 #11 Titanic` Full Cinema Quality):
 *    Real `THREE.EdgesGeometry` white lines + dashed hidden-lines (`GreaterDepth`) + Prussian-blue shell morphing cleanly into real PBR children.
 * 9. `<UnderwaterStage3D />` (`opuscar98 #14 Shape of Water` Full Cinema Quality):
 *    Deep `#041414` teal stage + rippled overhead water ceiling + 5 volumetric light shafts + 380 instanced bubbles/motes + warm practical gold accent.
 * 10. `<CinemaFireball3D />` (`opuscar98 #16 Oppenheimer` Full Cinema Quality):
 *    Turbulent fBM white-gold/orange plasma dome + rolling toroid + 1,800 instanced embers + dynamic warm rim lighting onto foreground characters.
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

// Shared deterministic LCG helper (zero Math.random)
function _lcg(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ============================================================================
// 8. FULL CINEMA QUALITY BLUEPRINT-TO-3D REVEAL (`opuscar98 #11 Titanic`)
// ============================================================================

export interface BlueprintTo3DRevealProps {
  /** Morph progress: 0 = pure Prussian-blue technical blueprint, 1 = full PBR 3D children. */
  progress: number;
  /** Optional world position / rotation / scale for the wrapped 3D assembly. */
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  /** Crease angle threshold (degrees) for `THREE.EdgesGeometry` (default 18). */
  edgeThreshold?: number;
  paperColor?: string;
  inkColor?: string;
  /** Show technical Prussian-blue drafting floor grid under the model (default true). */
  showFloorGrid?: boolean;
  gridSize?: number;
  children: React.ReactNode;
}

interface _BpLineMatSet {
  shellMat: THREE.MeshBasicMaterial;
  frontLineMat: THREE.LineBasicMaterial;
  hiddenLineMat: THREE.LineDashedMaterial;
}

/**
 * Full Cinema Quality `#11 Titanic` Blueprint-to-3D Reveal:
 * wraps any complex Three.js/R3F model hierarchy (temple, ship, machine, room), extracts real
 * `THREE.EdgesGeometry` + dashed hidden lines (`GreaterDepth`) + Prussian-blue `#12306B` shell,
 * and morphs cleanly into the untouched PBR 3D children underneath as `progress` goes `0 -> 1`.
 */
export const BlueprintTo3DReveal: React.FC<BlueprintTo3DRevealProps> = ({
  progress,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  edgeThreshold = 18,
  paperColor = "#12306B",
  inkColor = "#E8F1FF",
  showFloorGrid = true,
  gridSize = 16,
  children,
}) => {
  const sourceRef = useRef<THREE.Group>(null);
  const overlayRef = useRef<THREE.Group>(null);
  const matsRef = useRef<_BpLineMatSet | null>(null);
  const createdGeosRef = useRef<THREE.BufferGeometry[]>([]);

  useLayoutEffect(() => {
    const src = sourceRef.current;
    const ov = overlayRef.current;
    if (!src || !ov) return;

    // Clear previous overlay children & dispose previous generated resources
    while (ov.children.length > 0) ov.remove(ov.children[0]);
    for (const g of createdGeosRef.current) g.dispose();
    createdGeosRef.current = [];
    if (matsRef.current) {
      matsRef.current.shellMat.dispose();
      matsRef.current.frontLineMat.dispose();
      matsRef.current.hiddenLineMat.dispose();
    }

    const shellMat = new THREE.MeshBasicMaterial({
      color: paperColor,
      transparent: true,
      opacity: 1,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const frontLineMat = new THREE.LineBasicMaterial({
      color: inkColor,
      transparent: true,
      opacity: 0.96,
      depthTest: true,
    });
    const hiddenLineMat = new THREE.LineDashedMaterial({
      color: inkColor,
      transparent: true,
      opacity: 0.34,
      dashSize: 0.14,
      gapSize: 0.10,
      depthFunc: THREE.GreaterDepth,
      depthWrite: false,
    });
    matsRef.current = { shellMat, frontLineMat, hiddenLineMat };

    src.updateWorldMatrix(true, true);
    const invParent = new THREE.Matrix4().copy(src.matrixWorld).invert();
    const relMat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();

    src.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
      relMat.multiplyMatrices(invParent, obj.matrixWorld);
      relMat.decompose(pos, quat, scl);

      const shellMesh = new THREE.Mesh(obj.geometry, shellMat);
      shellMesh.position.copy(pos);
      shellMesh.quaternion.copy(quat);
      shellMesh.scale.copy(scl);
      ov.add(shellMesh);

      const edgesGeo = new THREE.EdgesGeometry(obj.geometry, edgeThreshold);
      createdGeosRef.current.push(edgesGeo);

      const frontLines = new THREE.LineSegments(edgesGeo, frontLineMat);
      frontLines.position.copy(pos);
      frontLines.quaternion.copy(quat);
      frontLines.scale.copy(scl);
      ov.add(frontLines);

      const hiddenLines = new THREE.LineSegments(edgesGeo, hiddenLineMat);
      hiddenLines.computeLineDistances();
      hiddenLines.position.copy(pos);
      hiddenLines.quaternion.copy(quat);
      hiddenLines.scale.copy(scl);
      ov.add(hiddenLines);
    });
  }, [edgeThreshold, paperColor, inkColor, children]);

  useLayoutEffect(() => {
    const src = sourceRef.current;
    const ov = overlayRef.current;
    const mats = matsRef.current;
    if (!src || !ov || !mats) return;

    const p = Math.max(0, Math.min(1, progress));
    const smoothP = p * p * (3 - 2 * p);
    const bpOpacity = 1 - smoothP;

    src.visible = p > 0.002;
    ov.visible = bpOpacity > 0.005;
    mats.shellMat.opacity = Math.max(0, 1 - smoothP * 1.15);
    mats.frontLineMat.opacity = 0.96 * bpOpacity;
    mats.hiddenLineMat.opacity = 0.34 * bpOpacity;
  }, [progress]);

  useEffect(() => {
    return () => {
      for (const g of createdGeosRef.current) g.dispose();
      createdGeosRef.current = [];
      if (matsRef.current) {
        matsRef.current.shellMat.dispose();
        matsRef.current.frontLineMat.dispose();
        matsRef.current.hiddenLineMat.dispose();
        matsRef.current = null;
      }
    };
  }, []);

  const gridOp = Math.max(0, 1 - Math.max(0, Math.min(1, progress)) * 1.35);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <group ref={sourceRef}>{children}</group>
      <group ref={overlayRef} />
      {showFloorGrid && gridOp > 0.01 && (
        <gridHelper
          args={[gridSize, Math.max(8, Math.round(gridSize * 1.5)), inkColor, "#244D8F"]}
          position={[0, -0.02, 0]}
        />
      )}
    </group>
  );
};

// ============================================================================
// 9. FULL CINEMA QUALITY UNDERWATER STAGE (`opuscar98 #14 Shape of Water`)
// ============================================================================

export interface UnderwaterStage3DProps {
  /** Deterministic Remotion timeline time in seconds (`frame / fps`). */
  sec: number;
  width?: number;
  height?: number;
  bubbleCount?: number;
  moteCount?: number;
  /** Position of the warm amber practical lamp for Del Toro teal-vs-gold contrast. */
  warmLampPos?: [number, number, number];
  children?: React.ReactNode;
}

/**
 * Complete `#14 Shape of Water` Full Cinema Underwater Environment:
 * `#041414` teal absorption fog + `#5fb3a6`/`#0c2a24` hemisphere bounce + rippled Snell-window
 * ceiling + 5 volumetric light shafts + 160 rising bubbles + 220 suspended motes + warm practical lamp.
 */
export const UnderwaterStage3D: React.FC<UnderwaterStage3DProps> = ({
  sec,
  width = 18,
  height = 8,
  bubbleCount = 160,
  moteCount = 220,
  warmLampPos = [-2.4, 1.4, -1.8],
  children,
}) => {
  const bubblesRef = useRef<THREE.InstancedMesh>(null);
  const motesRef = useRef<THREE.InstancedMesh>(null);

  const safeBubbles = Math.max(8, Math.min(500, bubbleCount));
  const safeMotes = Math.max(16, Math.min(600, moteCount));

  const resources = useMemo(() => {
    const surfGeo = new THREE.PlaneGeometry(width, width, 40, 40);
    const surfMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(p.x * 1.4 + uTime * 1.8) * 0.14 + cos(p.y * 1.7 - uTime * 1.4) * 0.12;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 c = vUv - 0.5;
          float d = length(c) * 2.0;
          float rip = sin(vUv.x * 26.0 + uTime * 2.1) * cos(vUv.y * 24.0 - uTime * 1.7);
          float snell = smoothstep(0.95, 0.05, d) * (0.65 + 0.35 * rip);
          vec3 col = mix(vec3(0.05, 0.24, 0.22), vec3(0.55, 0.94, 0.88), clamp(snell, 0.0, 1.0));
          float alpha = clamp(0.28 + snell * 0.62, 0.18, 0.92);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const shaftGeo = new THREE.CylinderGeometry(0.45, 2.15, height + 2.0, 20, 1, true);
    const shaftMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color("#7BE8D8") },
      },
      vertexShader: `
        varying vec2 vUv;
        varying float vRim;
        void main() {
          vUv = uv;
          vec3 n = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vec3 v = normalize(-mv.xyz);
          vRim = pow(abs(dot(n, v)), 1.6);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vRim;
        void main() {
          float vertFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float shimmer = 0.78 + 0.22 * sin(vUv.x * 18.0 + uTime * 1.15);
          float a = vRim * vertFade * shimmer * 0.16;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });

    const bubbleGeo = new THREE.SphereGeometry(0.045, 10, 8);
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: "#C4FFF7",
      emissive: "#48A89B",
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.72,
    });

    const moteGeo = new THREE.SphereGeometry(0.022, 6, 6);
    const moteMat = new THREE.MeshBasicMaterial({
      color: "#98ECE0",
      transparent: true,
      opacity: 0.55,
    });

    const rng = _lcg(199017);
    const bubbleSeeds = Array.from({ length: safeBubbles }, () => ({
      x: (rng() - 0.5) * width * 0.68,
      y0: rng() * height,
      z: -3.5 + rng() * 5.2,
      speed: 0.45 + rng() * 0.85,
      scale: 0.55 + rng() * 1.35,
      phase: rng() * Math.PI * 2,
    }));
    const moteSeeds = Array.from({ length: safeMotes }, () => ({
      x: (rng() - 0.5) * width * 0.72,
      y: -0.3 + rng() * (height * 0.88),
      z: -4.0 + rng() * 6.0,
      drift: 0.12 + rng() * 0.24,
      scale: 0.5 + rng() * 1.15,
      phase: rng() * Math.PI * 2,
    }));

    return { surfGeo, surfMat, shaftGeo, shaftMat, bubbleGeo, bubbleMat, moteGeo, moteMat, bubbleSeeds, moteSeeds };
  }, [width, height, safeBubbles, safeMotes]);

  useEffect(() => {
    return () => {
      resources.surfGeo.dispose();
      resources.surfMat.dispose();
      resources.shaftGeo.dispose();
      resources.shaftMat.dispose();
      resources.bubbleGeo.dispose();
      resources.bubbleMat.dispose();
      resources.moteGeo.dispose();
      resources.moteMat.dispose();
    };
  }, [resources]);

  const scratch = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    resources.surfMat.uniforms.uTime.value = sec;
    resources.shaftMat.uniforms.uTime.value = sec;

    const bm = bubblesRef.current;
    if (bm) {
      for (let i = 0; i < resources.bubbleSeeds.length; i++) {
        const s = resources.bubbleSeeds[i];
        const y = ((s.y0 + sec * s.speed) % height) - 0.4;
        const wob = Math.sin(sec * 2.3 + s.phase) * 0.12;
        scratch.position.set(s.x + wob, y, s.z);
        scratch.rotation.set(0, 0, 0);
        scratch.scale.setScalar(s.scale);
        scratch.updateMatrix();
        bm.setMatrixAt(i, scratch.matrix);
      }
      bm.instanceMatrix.needsUpdate = true;
    }

    const mm = motesRef.current;
    if (mm) {
      for (let i = 0; i < resources.moteSeeds.length; i++) {
        const s = resources.moteSeeds[i];
        scratch.position.set(
          s.x + Math.sin(sec * s.drift + s.phase) * 0.35,
          s.y + Math.cos(sec * s.drift * 0.8 + s.phase) * 0.22,
          s.z
        );
        scratch.rotation.set(0, 0, 0);
        scratch.scale.setScalar(s.scale);
        scratch.updateMatrix();
        mm.setMatrixAt(i, scratch.matrix);
      }
      mm.instanceMatrix.needsUpdate = true;
    }
  }, [sec, height, resources, scratch]);

  const shafts = useMemo(
    () => [
      { pos: [-3.2, height * 0.44, -2.5] as [number, number, number], rotZ: -0.14 },
      { pos: [-0.9, height * 0.46, -1.6] as [number, number, number], rotZ: -0.10 },
      { pos: [1.4, height * 0.45, -2.1] as [number, number, number], rotZ: -0.12 },
      { pos: [3.6, height * 0.43, -3.0] as [number, number, number], rotZ: -0.16 },
      { pos: [0.2, height * 0.48, -3.8] as [number, number, number], rotZ: -0.08 },
    ],
    [height]
  );

  return (
    <group>
      <color attach="background" args={["#041414"]} />
      <fogExp2 attach="fog" args={["#041414", 0.055]} />
      <hemisphereLight args={["#5fb3a6", "#0c2a24", 0.90]} />
      <directionalLight position={[1.8, height + 3.0, 2.2]} intensity={1.35} color="#A6EFE2" castShadow />
      <pointLight position={warmLampPos} intensity={5.4} distance={11} decay={2} color="#FFB65C" />

      {/* Warm golden practical glass orb accent */}
      <mesh position={warmLampPos}>
        <sphereGeometry args={[0.14, 16, 12]} />
        <meshStandardMaterial color="#FFE2A8" emissive="#FFB65C" emissiveIntensity={2.1} roughness={0.2} />
      </mesh>

      {/* Overhead rippled Snell's window surface */}
      <mesh geometry={resources.surfGeo} material={resources.surfMat} position={[0, height * 0.85, -1.0]} rotation={[-Math.PI / 2, 0, 0]} />

      {/* Volumetric light shafts */}
      {shafts.map((sh, idx) => (
        <mesh
          key={idx}
          geometry={resources.shaftGeo}
          material={resources.shaftMat}
          position={sh.pos}
          rotation={[0, 0, sh.rotZ]}
        />
      ))}

      <instancedMesh ref={bubblesRef} args={[resources.bubbleGeo, resources.bubbleMat, safeBubbles]} frustumCulled={false} />
      <instancedMesh ref={motesRef} args={[resources.moteGeo, resources.moteMat, safeMotes]} frustumCulled={false} />

      {children}
    </group>
  );
};

// ============================================================================
// 10. FULL CINEMA QUALITY FIREBALL & DYNAMIC RIM (`opuscar98 #16 Oppenheimer`)
// ============================================================================

export interface CinemaFireball3DProps {
  /** Current timeline seconds (`frame / fps`). */
  sec: number;
  /** Ignition time in seconds (default 0). */
  startSec?: number;
  /** Overall scale multiplier (default 1.0 -> ~3.5-unit billowing dome). */
  scale?: number;
  position?: [number, number, number];
  /** Count of glowing embers (`InstancedMesh`, default 1800 in 1 draw call). */
  emberCount?: number;
}

/**
 * Full Cinema Quality `#16 Oppenheimer` Fireball / Eruption Event:
 * white-gold flash -> turbulent `#FF9A50` fBM plasma dome + dark smoke veins (`< 15%`)
 * + rolling toroid cap + shockwave dust ring + 1,800 glowing embers + live dynamic warm
 * lighting that casts orange-gold highlights and long shadows onto foreground characters.
 */
export const CinemaFireball3D: React.FC<CinemaFireball3DProps> = ({
  sec,
  startSec = 0,
  scale = 1.0,
  position = [0, 0.2, -7.5],
  emberCount = 1800,
}) => {
  const embersRef = useRef<THREE.InstancedMesh>(null);
  const safeEmbers = Math.max(64, Math.min(4000, emberCount));
  const t = Math.max(0, sec - startSec);

  const resources = useMemo(() => {
    const domeGeo = new THREE.SphereGeometry(1.5, 48, 32);
    const toroidGeo = new THREE.TorusGeometry(1.25, 0.42, 24, 48);
    const stemGeo = new THREE.CylinderGeometry(0.42, 0.95, 2.2, 24, 8, false);
    const dustGeo = new THREE.TorusGeometry(2.3, 0.24, 16, 48);

    const plasmaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFlash: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vPos;
        varying vec3 vNormalDir;
        void main() {
          vec3 n = normalize(normal);
          float turb = sin(position.x * 3.1 + uTime * 3.2) * cos(position.y * 2.8 - uTime * 2.4) * sin(position.z * 3.3 + uTime * 2.1);
          float boil = sin(position.y * 6.0 - uTime * 4.0) * 0.08;
          vec3 displaced = position + n * (turb * 0.22 + boil);
          vPos = displaced;
          vNormalDir = normalize(normalMatrix * n);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFlash;
        varying vec3 vPos;
        varying vec3 vNormalDir;

        float n3(vec3 p) {
          return sin(p.x * 2.4 + sin(p.z * 2.1 + uTime * 1.4)) * cos(p.y * 2.6 - uTime * 2.1) * 0.5 + 0.5;
        }

        void main() {
          float heat = n3(vPos * 1.45) * 0.65 + n3(vPos * 3.1 + vec3(1.7, -uTime * 0.9, 0.4)) * 0.35;
          float core = clamp(heat + (1.0 - abs(vPos.y) * 0.25) * 0.35 + uFlash * 0.65, 0.0, 1.35);

          vec3 whiteGold = vec3(1.0, 0.96, 0.82);
          vec3 orangeGold = vec3(1.0, 0.60, 0.31);
          vec3 deepEmber = vec3(0.76, 0.20, 0.05);
          vec3 smokeVein = vec3(0.11, 0.08, 0.07);

          vec3 col = mix(deepEmber, orangeGold, smoothstep(0.28, 0.68, core));
          col = mix(col, whiteGold, smoothstep(0.68, 1.05, core));
          // Thin smoke veins capped below ~15% near cooler outer upper ridges
          float veinMask = smoothstep(0.24, 0.08, heat) * smoothstep(0.0, 1.2, vPos.y);
          col = mix(col, smokeVein, veinMask * 0.72);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const dustMat = new THREE.MeshStandardMaterial({
      color: "#6C523E",
      emissive: "#5A2A12",
      emissiveIntensity: 0.35,
      roughness: 0.95,
      transparent: true,
      opacity: 0.65,
    });

    const emberGeo = new THREE.SphereGeometry(0.032, 5, 5);
    const emberMat = new THREE.MeshBasicMaterial({
      color: "#FFC270",
      transparent: true,
      opacity: 0.9,
    });

    const rng = _lcg(19450716);
    const emberSeeds = Array.from({ length: safeEmbers }, () => {
      const ang = rng() * Math.PI * 2;
      const rad = 0.2 + Math.pow(rng(), 0.7) * 3.6;
      return {
        ang,
        rad,
        y0: rng() * 3.8,
        upSpeed: 0.55 + rng() * 1.45,
        swirl: (rng() - 0.5) * 0.8,
        scale: 0.45 + rng() * 1.35,
      };
    });

    return { domeGeo, toroidGeo, stemGeo, dustGeo, plasmaMat, dustMat, emberGeo, emberMat, emberSeeds };
  }, [safeEmbers]);

  useEffect(() => {
    return () => {
      resources.domeGeo.dispose();
      resources.toroidGeo.dispose();
      resources.stemGeo.dispose();
      resources.dustGeo.dispose();
      resources.plasmaMat.dispose();
      resources.dustMat.dispose();
      resources.emberGeo.dispose();
      resources.emberMat.dispose();
    };
  }, [resources]);

  const scratch = useMemo(() => new THREE.Object3D(), []);
  const flash = Math.exp(-t * 3.6);
  const grow = Math.min(1.35, 0.35 + Math.sqrt(t + 0.05) * 0.72);

  useLayoutEffect(() => {
    resources.plasmaMat.uniforms.uTime.value = t;
    resources.plasmaMat.uniforms.uFlash.value = flash;
    resources.dustMat.opacity = Math.max(0.18, 0.75 - t * 0.08);

    const em = embersRef.current;
    if (em) {
      for (let i = 0; i < resources.emberSeeds.length; i++) {
        const s = resources.emberSeeds[i];
        const a = s.ang + t * s.swirl;
        const r = s.rad * (0.45 + Math.min(1.4, t * 0.45));
        const y = ((s.y0 + t * s.upSpeed) % 4.6);
        scratch.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        scratch.rotation.set(0, 0, 0);
        scratch.scale.setScalar(s.scale * (1.0 - y * 0.12));
        scratch.updateMatrix();
        em.setMatrixAt(i, scratch.matrix);
      }
      em.instanceMatrix.needsUpdate = true;
    }
  }, [t, flash, resources, scratch]);

  const rimIntensity = 4.5 + flash * 8.0;
  const pointIntensity = 12.0 + flash * 18.0;

  return (
    <group position={position} scale={scale}>
      {/* Live warm explosion lighting illuminating foreground observers & casting long shadows */}
      <pointLight position={[0, 1.8 * grow, 0.5]} intensity={pointIntensity} distance={38} decay={1.5} color="#FFB870" />
      <directionalLight position={[0, 3.2, -0.5]} intensity={rimIntensity * 0.45} color="#FFD8A0" castShadow />

      {/* Billowing fireball stem, plasma dome & rolling toroid cap */}
      <mesh geometry={resources.stemGeo} material={resources.plasmaMat} position={[0, 1.0 * grow, 0]} scale={[grow * 0.85, grow, grow * 0.85]} />
      <mesh geometry={resources.domeGeo} material={resources.plasmaMat} position={[0, 2.1 * grow, 0]} scale={[grow * 1.15, grow * 0.95, grow * 1.15]} />
      <mesh geometry={resources.toroidGeo} material={resources.plasmaMat} position={[0, 1.85 * grow, 0]} rotation={[Math.PI / 2, 0, t * 0.35]} scale={grow} />

      {/* Expanding ground dust shockwave ring */}
      <mesh
        geometry={resources.dustGeo}
        material={resources.dustMat}
        position={[0, 0.15, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[0.45 + t * 0.65, 0.45 + t * 0.65, 0.65]}
      />

      <instancedMesh ref={embersRef} args={[resources.emberGeo, resources.emberMat, safeEmbers]} frustumCulled={false} />
    </group>
  );
};
