/**
 * Hubz Story (`v1.6.0`) — Reusable Lemo-Opuscar 3D Craft & Shader Pack (`HubzOpuscar3DFX.tsx`)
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
