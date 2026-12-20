/**
 * Hubz Story (`v1.8.0`): Full-Cinema Multi-Depth 3D Environment Kit (`HubzEnvironmentKit3D.tsx`)
 *
 * Designed from `opuscar98` (`West Side Story #6`, `The Sound of Music #7`, `Rocky #9`,
 * `No Country #12`) and `lemo-opuscar` multi-layer cinema staging so exteriors have rich
 * foreground + midground + distant foggy horizon depth across Wide/Aerial, Low-Angle Hero,
 * and Rising Orbit shots (`100%` deterministic on `sec`, `0` external textures/credits):
 *
 * 1. `computeOrbitCamera` & `CAMERA_SCALE_PRESETS`: Wide/Aerial, Low-Angle Hero & Rising Orbit rigs.
 * 2. `AtmosphericHorizon3D`: Custom Rayleigh/Mie + wispy cirrus sky dome GLSL shader, `<fog>`,
 *    360-degree dual distant silhouette rings, and motivated low-sun + 1/4 cool fill lights.
 * 3. `CityBlockBackdrop3D`: Multi-story brick/plaster blocks with PBR bump/roughness maps,
 *    instanced cornices, window sills, iron fire-escape balconies & stairs, shopfront awnings,
 *    rooftop water towers/ACs, cast-iron streetlamps, TubeGeometry catenary cables, and 2-depth skyline.
 * 4. `AlpineMeadowForest3D`: 96x96 displaced rolling alpine terrain (flat center clearing for
 *    character feet), 4,800+ GLSL wind-animated 3D grass blades, 650+ wildflowers, 136+ 4-tier
 *    forest trees, 3 misty mountain rings, and 26 drifting volumetric 3D cloud clusters.
 * 5. `SunlitWaterShader3D`: High-density 140x140 multi-wave water GLSL shader with Schlick Fresnel,
 *    blazing low-sun golden glitter path, surf foam, and seamless fog-to-sky horizon blend.
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

// ============================================================================
// DETERMINISTIC SEEDING & SCRATCH OBJECTS
// ============================================================================

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
};

const _scratchObj = new THREE.Object3D();
const _scratchCol = new THREE.Color();

// ============================================================================
// 1. CAMERA SCALE HELPERS (WIDE / AERIAL / LOW-ANGLE / RISING ORBIT)
// ============================================================================

export type Vec3 = [number, number, number];

export interface CameraShotPreset {
  camFrom: Vec3;
  camTo: Vec3;
  lookFrom: Vec3;
  lookTo: Vec3;
  fov: number;
}

/**
 * Compute deterministic 3D orbit camera coordinates around `center` for smooth crane/rising orbits
 * (inspired by `opuscar98 #9 Rocky` stairs-to-skyline orbit and `#7 Sound of Music` alpine reveal).
 */
export function computeOrbitCamera(
  center: Vec3,
  radiusFrom: number,
  radiusTo: number,
  azimuthStartRad: number,
  azimuthEndRad: number,
  elevFrom: number,
  elevTo: number,
  t: number
): Vec3 {
  const u = clamp(t);
  const eased = -(Math.cos(Math.PI * u) - 1) / 2;
  const r = radiusFrom + (radiusTo - radiusFrom) * eased;
  const az = azimuthStartRad + (azimuthEndRad - azimuthStartRad) * eased;
  const y = center[1] + elevFrom + (elevTo - elevFrom) * eased;
  return [center[0] + Math.sin(az) * r, y, center[2] + Math.cos(az) * r];
}

export const CAMERA_SCALE_PRESETS = {
  /** Overhead/high wide framing where characters occupy ~22-35% height inside an expansive 3D world. */
  wideAerial: (targetY = 1.25): CameraShotPreset => ({
    camFrom: [-4.6, 7.2, 11.8],
    camTo: [-1.8, 5.8, 9.6],
    lookFrom: [0, targetY, -3.5],
    lookTo: [0, targetY + 0.15, -2.5],
    fov: 48,
  }),
  /** Dramatic low-angle hero framing (camera below knee height looking up into tall facades & sky). */
  lowAngleHero: (charX = 0, charZ = 0): CameraShotPreset => ({
    camFrom: [charX - 0.95, 0.42, charZ + 2.85],
    camTo: [charX - 0.45, 0.52, charZ + 2.45],
    lookFrom: [charX, 1.85, charZ - 1.5],
    lookTo: [charX, 2.05, charZ - 2.0],
    fov: 45,
  }),
  /** Rocky-style rising crane orbit pulling back to unveil surrounding street, meadow, or ocean. */
  risingOrbit: (t: number, center: Vec3 = [0, 0.9, 0]): Vec3 =>
    computeOrbitCamera(center, 3.4, 11.2, -0.35, 0.62, 0.45, 6.4, t),
} as const;

// ============================================================================
// 2. ATMOSPHERIC HORIZON, SKY DOME & FOG (`AtmosphericHorizon3D`)
// ============================================================================

export type HorizonMood =
  | "rocky-sunrise"
  | "westside-dusk"
  | "alpine-day"
  | "coastal-afternoon"
  | "city-night";

export interface HorizonPresetConfig {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sunColor: string;
  sunDir: Vec3;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  ridgeNearColor: string;
  ridgeFarColor: string;
  cloudTint: string;
  nightFactor: number;
}

export const HORIZON_PRESETS: Record<HorizonMood, HorizonPresetConfig> = {
  "rocky-sunrise": {
    skyTop: "#365B8F",
    skyMid: "#7FA3CF",
    skyHorizon: "#F3B678",
    sunColor: "#F0A060",
    sunDir: [0.12, 0.11, -0.98],
    sunIntensity: 2.35,
    hemiSky: "#8CB4DF",
    hemiGround: "#6E523E",
    hemiIntensity: 0.48,
    fogColor: "#C5A894",
    fogNear: 22,
    fogFar: 98,
    ridgeNearColor: "#4A5268",
    ridgeFarColor: "#7C869E",
    cloudTint: "#FFD5A6",
    nightFactor: 0.0,
  },
  "westside-dusk": {
    skyTop: "#222042",
    skyMid: "#8D3B3D",
    skyHorizon: "#E0481E",
    sunColor: "#FF8445",
    sunDir: [-0.52, 0.42, -0.74],
    sunIntensity: 2.35,
    hemiSky: "#8494CF",
    hemiGround: "#6A4738",
    hemiIntensity: 0.52,
    fogColor: "#8C4A45",
    fogNear: 20,
    fogFar: 92,
    ridgeNearColor: "#2C2336",
    ridgeFarColor: "#523242",
    cloudTint: "#FF965E",
    nightFactor: 0.15,
  },
  "alpine-day": {
    skyTop: "#1A4FA8",
    skyMid: "#2F6FD0",
    skyHorizon: "#A9D3F5",
    sunColor: "#FFF2D6",
    sunDir: [0.42, 0.64, 0.64],
    sunIntensity: 2.2,
    hemiSky: "#AED5FF",
    hemiGround: "#637A48",
    hemiIntensity: 0.48,
    fogColor: "#8FA3DA",
    fogNear: 26,
    fogFar: 108,
    ridgeNearColor: "#3B5775",
    ridgeFarColor: "#6D79B3",
    cloudTint: "#FFFFFF",
    nightFactor: 0.0,
  },
  "coastal-afternoon": {
    skyTop: "#255AA6",
    skyMid: "#5D97D4",
    skyHorizon: "#F7DCAC",
    sunColor: "#FFE2A3",
    sunDir: [0.16, 0.22, -0.96],
    sunIntensity: 2.4,
    hemiSky: "#9AC7F2",
    hemiGround: "#6E6550",
    hemiIntensity: 0.45,
    fogColor: "#D8CEBE",
    fogNear: 24,
    fogFar: 104,
    ridgeNearColor: "#4D637A",
    ridgeFarColor: "#8498AD",
    cloudTint: "#FFF3DA",
    nightFactor: 0.0,
  },
  "city-night": {
    skyTop: "#060B18",
    skyMid: "#101E38",
    skyHorizon: "#273C5E",
    sunColor: "#9EC2FF",
    sunDir: [-0.35, 0.36, -0.86],
    sunIntensity: 1.25,
    hemiSky: "#3B5887",
    hemiGround: "#1F1D24",
    hemiIntensity: 0.24,
    fogColor: "#14223B",
    fogNear: 16,
    fogFar: 78,
    ridgeNearColor: "#0D1322",
    ridgeFarColor: "#18243D",
    cloudTint: "#4F6B99",
    nightFactor: 1.0,
  },
};

function buildSculptedMountainRingGeometry(
  innerR: number,
  outerR: number,
  baseHeight: number,
  peakAmp: number,
  seed: number,
  radialSegs = 180,
  depthSegs = 10
): THREE.BufferGeometry {
  const rng = mulberry32(seed);
  const noisePts: number[] = [];
  for (let i = 0; i <= radialSegs; i++) {
    noisePts.push((rng() - 0.5) * 0.22);
  }
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= radialSegs; i++) {
    const fracR = i / radialSegs;
    const ang = fracR * Math.PI * 2;
    // Multi-frequency ridged multifractal silhouette
    const r1 = 1.0 - Math.abs(Math.sin(ang * 4.0 + seed * 0.17));
    const r2 = 1.0 - Math.abs(Math.sin(ang * 9.0 - seed * 0.41));
    const r3 = 1.0 - Math.abs(Math.cos(ang * 19.0 + seed * 0.73));
    const ridge = Math.pow(r1, 1.35) * 0.55 + Math.pow(r2, 1.5) * 0.30 + r3 * 0.15 + noisePts[i % radialSegs] * 0.45;
    const crestH = Math.max(1.2, baseHeight + peakAmp * clamp(ridge, 0.05, 1.25));

    for (let d = 0; d <= depthSegs; d++) {
      const fracD = d / depthSegs;
      const rad = innerR + (outerR - innerR) * fracD;
      const arch = Math.pow(Math.sin(fracD * Math.PI), 0.78);
      const subCrag = Math.sin(ang * 29.0 + fracD * 8.2 + seed) * 0.14 * peakAmp * arch;
      const y = d === 0 || d === depthSegs ? -2.2 : Math.max(-1.6, crestH * arch + subCrag - 0.8);
      const x = Math.sin(ang) * rad;
      const z = Math.cos(ang) * rad;
      positions.push(x, y, z);
      uvs.push(fracR * 8.0, clamp(y / Math.max(1.0, baseHeight + peakAmp), 0.0, 1.0));
    }
  }

  const stride = depthSegs + 1;
  for (let i = 0; i < radialSegs; i++) {
    for (let d = 0; d < depthSegs; d++) {
      const a = i * stride + d;
      const b = a + 1;
      const c = (i + 1) * stride + d;
      const dIdx = c + 1;
      indices.push(a, c, b, b, c, dIdx);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export const AtmosphericHorizon3D: React.FC<{
  mood?: HorizonMood;
  sec?: number;
  withLights?: boolean;
  sunDirOverride?: Vec3;
  enableSilhouetteRings?: boolean;
  ringScale?: number;
  snowAmount?: number;
}> = ({
  mood = "rocky-sunrise",
  sec = 0,
  withLights = true,
  sunDirOverride,
  enableSilhouetteRings = true,
  ringScale = 1.0,
  snowAmount,
}) => {
  const cfg = HORIZON_PRESETS[mood];
  const resolvedSnow = snowAmount ?? (mood === "alpine-day" ? 0.92 : mood === "coastal-afternoon" ? 0.12 : 0.06);
  const sunVec = useMemo(() => {
    const v = sunDirOverride ?? cfg.sunDir;
    return new THREE.Vector3(v[0], v[1], v[2]).normalize();
  }, [cfg.sunDir, sunDirOverride]);

  const skyMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSkyTop: { value: new THREE.Color(cfg.skyTop) },
        uSkyMid: { value: new THREE.Color(cfg.skyMid) },
        uSkyHorizon: { value: new THREE.Color(cfg.skyHorizon) },
        uSunColor: { value: new THREE.Color(cfg.sunColor) },
        uSunDir: { value: sunVec.clone() },
        uTime: { value: sec },
        uNight: { value: cfg.nightFactor },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSkyTop;
        uniform vec3 uSkyMid;
        uniform vec3 uSkyHorizon;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform float uNight;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float s = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 5; i++) {
            s += amp * noise2(p);
            p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.05 + vec2(11.3, 5.7);
            amp *= 0.5;
          }
          return s;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, -0.1, 1.0);
          float horizonBand = smoothstep(0.0, 0.24, max(h, 0.0));
          float upperBand = smoothstep(0.18, 0.82, max(h, 0.0));
          vec3 col = mix(uSkyHorizon, uSkyMid, horizonBand);
          col = mix(col, uSkyTop, upperBand);

          // Domain-warped high altitude cirrus wisps
          if (dir.y > 0.015) {
            vec2 uv = dir.xz / (dir.y + 0.20) * 1.35 + vec2(uTime * 0.014, uTime * 0.005);
            vec2 warp = vec2(fbm(uv + 1.7), fbm(uv + vec2(4.2, -2.3)));
            float wisp = smoothstep(0.48, 0.82, fbm(uv + warp * 0.55));
            float fade = smoothstep(0.015, 0.14, dir.y) * smoothstep(0.95, 0.22, dir.y);
            vec3 wispCol = mix(vec3(1.0), uSunColor, 0.38);
            col = mix(col, wispCol, wisp * fade * (1.0 - uNight * 0.65) * 0.44);
          }

          // Realistic angular sun disc + 3-tier Mie atmospheric halo (ANGLE-safe pow base >= 1e-4)
          float cosTheta = max(dot(dir, normalize(uSunDir)), 0.0001);
          float mieWide = pow(cosTheta, 4.0) * 0.26;
          float mieTight = pow(cosTheta, 32.0) * 0.42 + pow(cosTheta, 160.0) * 0.65;
          float sunDisc = smoothstep(0.99935, 0.99975, cosTheta);
          col += uSunColor * (mieWide + mieTight) * (1.0 - uNight * 0.6);
          col += mix(uSunColor, vec3(1.0), 0.45) * sunDisc * (2.2 - uNight * 1.2);

          if (uNight > 0.4 && dir.y > 0.08) {
            vec2 starCell = floor((dir.xz / (dir.y + 0.35)) * 180.0);
            float sv = hash21(starCell);
            if (sv > 0.9945) {
              col += vec3(0.78, 0.86, 1.0) * uNight * smoothstep(0.08, 0.35, dir.y);
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, [cfg.nightFactor, cfg.skyHorizon, cfg.skyMid, cfg.skyTop, cfg.sunColor, sunVec]);

  const mountainMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: sunVec.clone() },
        uSunColor: { value: new THREE.Color(cfg.sunColor) },
        uFoothillCol: { value: new THREE.Color(mood === "alpine-day" ? "#2E4F38" : cfg.ridgeNearColor) },
        uRockCol: { value: new THREE.Color(cfg.ridgeNearColor) },
        uShadowCol: { value: new THREE.Color(cfg.ridgeFarColor) },
        uSnowCol: { value: new THREE.Color("#F4F8FF") },
        uFogColor: { value: new THREE.Color(cfg.fogColor) },
        uFogNear: { value: cfg.fogNear * 0.85 },
        uFogFar: { value: cfg.fogFar * 1.08 },
        uSnowAmt: { value: resolvedSnow },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying float vElev;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vElev = uv.y;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uFoothillCol;
        uniform vec3 uRockCol;
        uniform vec3 uShadowCol;
        uniform vec3 uSnowCol;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        uniform float uSnowAmt;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying float vElev;

        void main() {
          vec3 N = normalize(vNormalW);
          vec3 L = normalize(uSunDir);
          float ndotl = max(dot(N, L), 0.0);
          float steep = 1.0 - clamp(abs(N.y), 0.0, 1.0);

          vec3 baseMat = mix(uFoothillCol, uRockCol, smoothstep(0.18, 0.52, vElev + steep * 0.25));
          float snowMask = smoothstep(0.50, 0.74, vElev - steep * 0.28) * uSnowAmt;
          vec3 surf = mix(baseMat, uSnowCol, clamp(snowMask, 0.0, 1.0));

          vec3 lit = surf * (uSunColor * ndotl * 0.95 + uShadowCol * (0.45 + 0.35 * (1.0 - ndotl)));
          float dist = length(cameraPosition - vWorldPos);
          float haze = clamp((dist - uFogNear) / max(1.0, uFogFar - uFogNear), 0.0, 0.92);
          float valleyMist = (1.0 - smoothstep(0.0, 0.45, vElev)) * 0.32;
          vec3 col = mix(lit, uFogColor, clamp(haze + valleyMist, 0.0, 0.94));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, [cfg.fogColor, cfg.fogFar, cfg.fogNear, cfg.ridgeFarColor, cfg.ridgeNearColor, cfg.sunColor, mood, resolvedSnow, sunVec]);

  useEffect(() => {
    skyMat.uniforms.uTime.value = sec;
  }, [sec, skyMat]);

  useEffect(() => {
    return () => {
      skyMat.dispose();
      mountainMat.dispose();
    };
  }, [skyMat, mountainMat]);

  const nearRingGeo = useMemo(
    () => buildSculptedMountainRingGeometry(44, 64, 2.8 * ringScale, 9.5 * ringScale, 17, 180, 10),
    [ringScale]
  );
  const farRingGeo = useMemo(
    () => buildSculptedMountainRingGeometry(64, 98, 5.2 * ringScale, 17.5 * ringScale, 43, 180, 10),
    [ringScale]
  );
  useEffect(() => {
    return () => {
      nearRingGeo.dispose();
      farRingGeo.dispose();
    };
  }, [nearRingGeo, farRingGeo]);

  return (
    <group>
      <fog attach="fog" args={[cfg.fogColor, cfg.fogNear, cfg.fogFar]} />
      <mesh material={skyMat} renderOrder={-20}>
        <sphereGeometry args={[140, 48, 32]} />
      </mesh>

      {enableSilhouetteRings && (
        <group>
          <mesh geometry={nearRingGeo} material={mountainMat} />
          <mesh geometry={farRingGeo} material={mountainMat} />
        </group>
      )}

      {withLights && (
        <>
          <ambientLight intensity={cfg.nightFactor > 0.5 ? 0.18 : 0.28} color={cfg.hemiSky} />
          <hemisphereLight args={[cfg.hemiSky, cfg.hemiGround, cfg.hemiIntensity]} />
          <directionalLight
            position={[sunVec.x * 26, Math.max(4.5, sunVec.y * 26), sunVec.z * 26]}
            intensity={cfg.sunIntensity}
            color={cfg.sunColor}
            castShadow
            shadow-mapSize-width={2048}
            shadow-mapSize-height={2048}
            shadow-camera-near={1}
            shadow-camera-far={72}
            shadow-camera-left={-18}
            shadow-camera-right={18}
            shadow-camera-top={18}
            shadow-camera-bottom={-14}
            shadow-bias={-0.0002}
            shadow-normalBias={0.02}
          />
          <directionalLight
            position={[-sunVec.x * 16, 8, -sunVec.z * 16]}
            intensity={cfg.sunIntensity * 0.24}
            color={cfg.hemiSky}
          />
        </>
      )}
    </group>
  );
};

// ============================================================================
// 3. CITY BLOCK BACKDROP (`CityBlockBackdrop3D` - West Side Story & Rocky)
// ============================================================================

interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  floors: number;
  brickTint: string;
  trimTint: string;
  facingSign: number; // +1 faces +X (left block), -1 faces -X (right block), 0 faces +Z (end block)
  hasFireEscape: boolean;
  hasWaterTank: boolean;
  hasAwning: boolean;
}

function createBrickFacadeTextures(
  brickHex: string,
  litNight: boolean,
  seed: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const rng = mulberry32(seed);
  const w = 512;
  const h = 512;

  const cMap = document.createElement("canvas");
  cMap.width = w;
  cMap.height = h;
  const gMap = cMap.getContext("2d")!;

  const cBump = document.createElement("canvas");
  cBump.width = w;
  cBump.height = h;
  const gBump = cBump.getContext("2d")!;

  const cRough = document.createElement("canvas");
  cRough.width = w;
  cRough.height = h;
  const gRough = cRough.getContext("2d")!;

  const base = new THREE.Color(brickHex);
  const r0 = Math.round(base.r * 255);
  const g0 = Math.round(base.g * 255);
  const b0 = Math.round(base.b * 255);

  gMap.fillStyle = `rgb(${r0},${g0},${b0})`;
  gMap.fillRect(0, 0, w, h);
  gBump.fillStyle = "rgb(148,148,148)";
  gBump.fillRect(0, 0, w, h);
  gRough.fillStyle = "rgb(214,214,214)";
  gRough.fillRect(0, 0, w, h);

  // Subtle brick courses & mortar relief
  const rowH = 16;
  const colW = 32;
  for (let row = 0; row < h / rowH; row++) {
    const offset = (row % 2) * (colW / 2);
    for (let col = -1; col <= w / colW; col++) {
      const shade = Math.round((rng() - 0.5) * 28);
      const cr = clamp(r0 + shade, 10, 245);
      const cg = clamp(g0 + shade, 10, 245);
      const cb = clamp(b0 + shade, 10, 245);
      const bx = col * colW + offset;
      const by = row * rowH;
      gMap.fillStyle = `rgb(${Math.round(cr)},${Math.round(cg)},${Math.round(cb)})`;
      gMap.fillRect(bx + 1, by + 1, colW - 2, rowH - 2);
      const bVal = 158 + Math.round((rng() - 0.5) * 32);
      gBump.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      gBump.fillRect(bx + 1, by + 1, colW - 2, rowH - 2);
    }
    // Horizontal mortar groove
    gBump.fillStyle = "rgb(95,95,95)";
    gBump.fillRect(0, row * rowH, w, 2);
  }

  // Recessed glazed window grid (4 cols x 4 floor bands inside texture tile)
  const cols = 4;
  const rows = 4;
  const padX = 28;
  const padY = 22;
  const cellW = w / cols;
  const cellH = h / rows;

  for (let ry = 0; ry < rows; ry++) {
    for (let cx = 0; cx < cols; cx++) {
      const wx = cx * cellW + padX;
      const wy = ry * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY * 2;

      // Dark stone lintel & window reveal
      gMap.fillStyle = "#2E2623";
      gMap.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      gBump.fillStyle = "rgb(45,45,45)";
      gBump.fillRect(wx, wy, ww, wh);
      gRough.fillStyle = "rgb(48,48,48)"; // glossy glass pane
      gRough.fillRect(wx, wy, ww, wh);

      const isWarmLit = rng() > (litNight ? 0.34 : 0.68);
      const grad = gMap.createLinearGradient(wx, wy, wx, wy + wh);
      if (isWarmLit) {
        grad.addColorStop(0, "#FFD78E");
        grad.addColorStop(0.6, "#C9853B");
        grad.addColorStop(1, "#5C3A21");
      } else {
        grad.addColorStop(0, "#384B66");
        grad.addColorStop(1, "#182230");
      }
      gMap.fillStyle = grad;
      gMap.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);

      // Window cross mullions
      gMap.fillStyle = "#2A2421";
      gMap.fillRect(wx + ww / 2 - 2, wy + 2, 4, wh - 4);
      gMap.fillRect(wx + 2, wy + wh / 2 - 2, ww - 4, 4);
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap, roughnessMap };
}

function createRoadAsphaltTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const rng = mulberry32(9011);
  const w = 512;
  const h = 512;

  const cMap = document.createElement("canvas");
  cMap.width = w;
  cMap.height = h;
  const gMap = cMap.getContext("2d")!;

  const cBump = document.createElement("canvas");
  cBump.width = w;
  cBump.height = h;
  const gBump = cBump.getContext("2d")!;

  const cRough = document.createElement("canvas");
  cRough.width = w;
  cRough.height = h;
  const gRough = cRough.getContext("2d")!;

  gMap.fillStyle = "#484E59";
  gMap.fillRect(0, 0, w, h);
  gBump.fillStyle = "rgb(130,130,130)";
  gBump.fillRect(0, 0, w, h);
  gRough.fillStyle = "rgb(205,205,205)";
  gRough.fillRect(0, 0, w, h);

  // Asphalt aggregate & subtle damp sheen patches
  for (let i = 0; i < 4800; i++) {
    const px = rng() * w;
    const py = rng() * h;
    const sz = 1 + rng() * 2.5;
    const v = 34 + Math.round(rng() * 34);
    gMap.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    gMap.fillRect(px, py, sz, sz);
    const bv = 100 + Math.round(rng() * 75);
    gBump.fillStyle = `rgb(${bv},${bv},${bv})`;
    gBump.fillRect(px, py, sz, sz);
  }
  for (let p = 0; p < 16; p++) {
    const gx = rng() * w;
    const gy = rng() * h;
    const gr = 24 + rng() * 52;
    const rad = gRough.createRadialGradient(gx, gy, 2, gx, gy, gr);
    rad.addColorStop(0, "rgba(75,75,75,0.6)");
    rad.addColorStop(1, "rgba(205,205,205,0.0)");
    gRough.fillStyle = rad;
    gRough.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
  }

  // Subtle asphalt crack lines
  gMap.strokeStyle = "#171A1F";
  gMap.lineWidth = 1.6;
  for (let c = 0; c < 6; c++) {
    gMap.beginPath();
    let cx = rng() * w;
    let cy = rng() * h;
    gMap.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rng() - 0.5) * 60;
      cy += (rng() - 0.5) * 60;
      gMap.lineTo(cx, cy);
    }
    gMap.stroke();
  }

  // Center dashed yellow lane line + side road markings
  gMap.fillStyle = "#D4A33D";
  for (let y = 16; y < h; y += 64) {
    gMap.fillRect(w / 2 - 4, y, 8, 36);
  }
  gMap.fillStyle = "#C7CBD1";
  gMap.fillRect(14, 0, 5, h);
  gMap.fillRect(w - 19, 0, 5, h);

  // Foreground zebra crosswalk stripes near middle of tile
  for (let x = 36; x < w - 36; x += 38) {
    gMap.fillStyle = "#D6D8DC";
    gMap.fillRect(x, 224, 22, 64);
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 5);
  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 5);
  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 5);

  return { map, bumpMap, roughnessMap };
}

export const CityBlockBackdrop3D: React.FC<{
  streetWidth?: number;
  blockLength?: number;
  mood?: "westside-dusk" | "rocky-sunrise" | "city-night" | "day";
  seed?: number;
}> = ({ streetWidth = 7.4, blockLength = 46, mood = "westside-dusk", seed = 77 }) => {
  const isNight = mood === "city-night" || mood === "westside-dusk";

  const brickSets = useMemo(() => {
    const palettes = ["#7E3D2F", "#6B4236", "#8A6248", "#5B4A45", "#91533A"];
    return palettes.map((col, idx) => createBrickFacadeTextures(col, isNight, seed + idx * 97));
  }, [isNight, seed]);

  const roadTex = useMemo(() => createRoadAsphaltTextures(), []);

  useEffect(() => {
    return () => {
      brickSets.forEach((b) => {
        b.map.dispose();
        b.bumpMap.dispose();
        b.roughnessMap.dispose();
      });
      roadTex.map.dispose();
      roadTex.bumpMap.dispose();
      roadTex.roughnessMap.dispose();
    };
  }, [brickSets, roadTex]);

  const buildings = useMemo<BuildingSpec[]>(() => {
    const rng = mulberry32(seed + 13);
    const list: BuildingSpec[] = [];
    const palettes = ["#7E3D2F", "#6B4236", "#8A6248", "#5B4A45", "#91533A"];
    const trims = ["#A89984", "#8F8272", "#B5A48B"];

    // Left & right street flanks (respecting streetWidth/2 + sidewalk width so foreground stage stays clear)
    for (const side of [-1, 1]) {
      let curZ = 16;
      while (curZ > -blockLength * 0.72) {
        const d = 4.6 + rng() * 3.0;
        const w = 4.4 + rng() * 2.4;
        const floors = 3 + Math.floor(rng() * 4);
        const h = floors * 2.55 + 0.8;
        const centerZ = curZ - d * 0.5;
        const xOffset = streetWidth * 0.5 + 1.85 + w * 0.5 + (rng() - 0.5) * 0.25;
        list.push({
          x: side * xOffset,
          z: centerZ,
          w,
          d,
          h,
          floors,
          brickTint: palettes[Math.floor(rng() * palettes.length)],
          trimTint: trims[Math.floor(rng() * trims.length)],
          facingSign: -side,
          hasFireEscape: rng() > 0.35,
          hasWaterTank: rng() > 0.45,
          hasAwning: rng() > 0.3,
        });
        curZ -= d + 0.28 + rng() * 0.45;
      }
    }

    // End cross-street horizon row closing the street corridor at z = -34.. -38
    for (let cx = -18; cx <= 18; cx += 6.2) {
      if (Math.abs(cx) < 2.2) continue; // subtle side alley glimpse
      const floors = 4 + Math.floor(rng() * 4);
      list.push({
        x: cx,
        z: -blockLength * 0.78 - rng() * 3.5,
        w: 5.8,
        d: 5.2,
        h: floors * 2.6 + 1.0,
        floors,
        brickTint: palettes[Math.floor(rng() * palettes.length)],
        trimTint: trims[Math.floor(rng() * trims.length)],
        facingSign: 0,
        hasFireEscape: rng() > 0.45,
        hasWaterTank: rng() > 0.4,
        hasAwning: false,
      });
    }
    return list;
  }, [blockLength, seed, streetWidth]);

  // Precompute instance transforms for architectural details
  const detailTransforms = useMemo(() => {
    const rng = mulberry32(seed + 409);
    const cornices: Array<{ pos: Vec3; scale: Vec3 }> = [];
    const sills: Array<{ pos: Vec3; scale: Vec3 }> = [];
    const fireBalconies: Array<{ pos: Vec3; scale: Vec3 }> = [];
    const fireStairs: Array<{ pos: Vec3; rot: Vec3; scale: Vec3 }> = [];
    const awnings: Array<{ pos: Vec3; rotY: number; scale: Vec3 }> = [];
    const tanks: Array<{ pos: Vec3; scale: Vec3 }> = [];
    const tankRoofs: Array<{ pos: Vec3; scale: Vec3 }> = [];
    const chimneys: Array<{ pos: Vec3; scale: Vec3 }> = [];

    for (const b of buildings) {
      cornices.push({ pos: [b.x, b.h - 0.18, b.z], scale: [b.w + 0.36, 0.34, b.d + 0.36] });
      cornices.push({ pos: [b.x, b.h * 0.32, b.z], scale: [b.w + 0.16, 0.14, b.d + 0.16] });

      const faceX = b.facingSign !== 0 ? b.x + b.facingSign * (b.w * 0.5 + 0.08) : b.x;
      const faceZ = b.facingSign === 0 ? b.z + b.d * 0.5 + 0.08 : b.z;

      for (let f = 1; f < b.floors; f++) {
        const wy = f * 2.55 + 0.35;
        if (b.facingSign !== 0) {
          sills.push({ pos: [faceX, wy, b.z - b.d * 0.24], scale: [0.22, 0.12, b.d * 0.32] });
          sills.push({ pos: [faceX, wy, b.z + b.d * 0.24], scale: [0.22, 0.12, b.d * 0.32] });
          if (b.hasFireEscape) {
            const balX = b.x + b.facingSign * (b.w * 0.5 + 0.42);
            fireBalconies.push({ pos: [balX, wy + 0.02, b.z], scale: [0.82, 0.08, b.d * 0.58] });
            fireBalconies.push({ pos: [balX + b.facingSign * 0.38, wy + 0.44, b.z], scale: [0.06, 0.06, b.d * 0.58] });
            if (f < b.floors - 1) {
              fireStairs.push({
                pos: [balX + b.facingSign * 0.12, wy + 1.28, b.z + (f % 2 === 0 ? 0.35 : -0.35)],
                rot: [f % 2 === 0 ? 0.52 : -0.52, 0, 0],
                scale: [0.14, 2.75, 0.22],
              });
            }
          }
        } else {
          sills.push({ pos: [b.x - b.w * 0.22, wy, faceZ], scale: [b.w * 0.32, 0.12, 0.22] });
          sills.push({ pos: [b.x + b.w * 0.22, wy, faceZ], scale: [b.w * 0.32, 0.12, 0.22] });
        }
      }

      if (b.hasAwning && b.facingSign !== 0) {
        awnings.push({
          pos: [b.x + b.facingSign * (b.w * 0.5 + 0.58), 2.38, b.z],
          rotY: 0,
          scale: [1.18, 0.18, b.d * 0.72],
        });
      }

      if (b.hasWaterTank) {
        const tx = b.x + (rng() - 0.5) * (b.w * 0.35);
        const tz = b.z + (rng() - 0.5) * (b.d * 0.35);
        tanks.push({ pos: [tx, b.h + 1.15, tz], scale: [0.78, 1.35, 0.78] });
        tankRoofs.push({ pos: [tx, b.h + 2.08, tz], scale: [0.92, 0.55, 0.92] });
      }
      if (rng() > 0.35) {
        chimneys.push({
          pos: [b.x - b.w * 0.25, b.h + 0.58, b.z - b.d * 0.22],
          scale: [0.58, 1.15, 0.58],
        });
      }
    }

    // Streetlamps & hydrants along both sidewalks
    const lampPoles: Array<{ pos: Vec3; scale: Vec3 }> = [];
    const lampBulbs: Array<{ pos: Vec3; scale: Vec3 }> = [];
    const hydrants: Array<{ pos: Vec3; scale: Vec3 }> = [];
    const sidewalkOffset = streetWidth * 0.5 + 0.42;
    for (let i = 0; i < 6; i++) {
      const z = 12 - i * 8.0;
      for (const side of [-1, 1]) {
        const px = side * sidewalkOffset;
        lampPoles.push({ pos: [px, 1.9, z], scale: [0.1, 3.8, 0.1] });
        lampPoles.push({ pos: [px - side * 0.42, 3.76, z], scale: [0.88, 0.08, 0.08] });
        lampBulbs.push({ pos: [px - side * 0.82, 3.62, z], scale: [0.22, 0.26, 0.22] });
        if (i % 2 === 1) {
          hydrants.push({ pos: [px - side * 0.18, 0.38, z + 1.8], scale: [0.2, 0.54, 0.2] });
        }
      }
    }

    // Distant foggy city skyline silhouettes (Layer 3 depth)
    const skyline: Array<{ pos: Vec3; scale: Vec3; col: string }> = [];
    const skyCols = isNight ? ["#162238", "#1D2C47", "#111A2C"] : ["#4B475C", "#5B546B", "#6A5D70"];
    for (let i = 0; i < 46; i++) {
      const ang = -Math.PI * 0.88 + (i / 45) * Math.PI * 0.76; // broad sweep behind street horizon
      const dist = 42 + rng() * 28;
      const sx = Math.sin(ang) * dist;
      const sz = -Math.abs(Math.cos(ang) * dist) - 18;
      const sh = 14 + rng() * 26;
      const sw = 3.4 + rng() * 4.2;
      skyline.push({
        pos: [sx, sh * 0.5 - 1, sz],
        scale: [sw, sh, sw * 0.9],
        col: skyCols[i % skyCols.length],
      });
    }

    return {
      cornices,
      sills,
      fireBalconies,
      fireStairs,
      awnings,
      tanks,
      tankRoofs,
      chimneys,
      lampPoles,
      lampBulbs,
      hydrants,
      skyline,
    };
  }, [buildings, isNight, seed, streetWidth]);

  // Overhead catenary wires spanning diagonally across upper street (West Side Story silhouette detail)
  const wireGeos = useMemo(() => {
    const geos: THREE.TubeGeometry[] = [];
    const spanX = streetWidth * 0.5 + 1.5;
    const zPairs: Array<[number, number, number]> = [
      [-4.5, -9.5, 5.2],
      [-12.0, -6.5, 5.6],
      [-18.5, -22.5, 5.1],
      [-25.0, -19.0, 5.8],
    ];
    for (const [zLeft, zRight, hWire] of zPairs) {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-spanX, hWire, zLeft),
        new THREE.Vector3(0, hWire - 0.68, (zLeft + zRight) * 0.5),
        new THREE.Vector3(spanX, hWire + 0.15, zRight)
      );
      geos.push(new THREE.TubeGeometry(curve, 18, 0.025, 6, false));
    }
    return geos;
  }, [streetWidth]);

  useEffect(() => () => wireGeos.forEach((g) => g.dispose()), [wireGeos]);

  const corniceRef = useRef<THREE.InstancedMesh>(null);
  const sillRef = useRef<THREE.InstancedMesh>(null);
  const balRef = useRef<THREE.InstancedMesh>(null);
  const stairRef = useRef<THREE.InstancedMesh>(null);
  const awningRef = useRef<THREE.InstancedMesh>(null);
  const tankRef = useRef<THREE.InstancedMesh>(null);
  const roofRef = useRef<THREE.InstancedMesh>(null);
  const chimRef = useRef<THREE.InstancedMesh>(null);
  const poleRef = useRef<THREE.InstancedMesh>(null);
  const bulbRef = useRef<THREE.InstancedMesh>(null);
  const hydRef = useRef<THREE.InstancedMesh>(null);
  const skyRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const populate = (
      mesh: THREE.InstancedMesh | null,
      items: Array<{ pos: Vec3; scale: Vec3; rot?: Vec3; col?: string }>
    ) => {
      if (!mesh) return;
      items.forEach((it, idx) => {
        _scratchObj.position.set(it.pos[0], it.pos[1], it.pos[2]);
        _scratchObj.rotation.set(it.rot?.[0] ?? 0, it.rot?.[1] ?? 0, it.rot?.[2] ?? 0);
        _scratchObj.scale.set(it.scale[0], it.scale[1], it.scale[2]);
        _scratchObj.updateMatrix();
        mesh.setMatrixAt(idx, _scratchObj.matrix);
        if (it.col) {
          _scratchCol.set(it.col);
          mesh.setColorAt(idx, _scratchCol);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    populate(corniceRef.current, detailTransforms.cornices);
    populate(sillRef.current, detailTransforms.sills);
    populate(balRef.current, detailTransforms.fireBalconies);
    populate(stairRef.current, detailTransforms.fireStairs);
    populate(awningRef.current, detailTransforms.awnings);
    populate(tankRef.current, detailTransforms.tanks);
    populate(roofRef.current, detailTransforms.tankRoofs);
    populate(chimRef.current, detailTransforms.chimneys);
    populate(poleRef.current, detailTransforms.lampPoles);
    populate(bulbRef.current, detailTransforms.lampBulbs);
    populate(hydRef.current, detailTransforms.hydrants);
    populate(skyRef.current, detailTransforms.skyline);
  }, [detailTransforms]);

  return (
    <group>
      {/* Extended asphalt road & curbed sidewalks (zero edge cutoff) */}
      <mesh position={[0, 0, -10]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[streetWidth, blockLength + 26]} />
        <meshStandardMaterial
          map={roadTex.map}
          bumpMap={roadTex.bumpMap}
          bumpScale={0.03}
          roughnessMap={roadTex.roughnessMap}
          roughness={0.85}
          metalness={0.05}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={`sw-${side}`}
          position={[side * (streetWidth * 0.5 + 3.2), 0.08, -10]}
          receiveShadow
        >
          <boxGeometry args={[6.4, 0.16, blockLength + 26]} />
          <meshStandardMaterial color="#706963" roughness={0.92} metalness={0.04} />
        </mesh>
      ))}
      {/* Ground plane extending far under buildings */}
      <mesh position={[0, -0.04, -12]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[180, 180]} />
        <meshStandardMaterial color="#2A2629" roughness={0.95} />
      </mesh>

      {/* Main brick/plaster buildings with recessed window PBR maps */}
      {buildings.map((b, i) => {
        const tex = brickSets[i % brickSets.length];
        return (
          <mesh
            key={`bldg-${i}`}
            position={[b.x, b.h * 0.5, b.z]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial
              map={tex.map}
              bumpMap={tex.bumpMap}
              bumpScale={0.04}
              roughnessMap={tex.roughnessMap}
              roughness={0.82}
              metalness={0.08}
            />
          </mesh>
        );
      })}

      {/* Instanced 3D architectural relief layers (only render non-empty arrays to avoid 0,0,0 identity mesh) */}
      {detailTransforms.cornices.length > 0 && (
        <instancedMesh
          ref={corniceRef}
          args={[undefined, undefined, detailTransforms.cornices.length]}
          frustumCulled={false}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#9E9181" roughness={0.85} />
        </instancedMesh>
      )}

      {detailTransforms.sills.length > 0 && (
        <instancedMesh
          ref={sillRef}
          args={[undefined, undefined, detailTransforms.sills.length]}
          frustumCulled={false}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#877A6C" roughness={0.88} />
        </instancedMesh>
      )}

      {detailTransforms.fireBalconies.length > 0 && (
        <instancedMesh
          ref={balRef}
          args={[undefined, undefined, detailTransforms.fireBalconies.length]}
          frustumCulled={false}
          castShadow
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#1F2429" roughness={0.55} metalness={0.65} />
        </instancedMesh>
      )}

      {detailTransforms.fireStairs.length > 0 && (
        <instancedMesh
          ref={stairRef}
          args={[undefined, undefined, detailTransforms.fireStairs.length]}
          frustumCulled={false}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#1B2026" roughness={0.55} metalness={0.65} />
        </instancedMesh>
      )}

      {detailTransforms.awnings.length > 0 && (
        <instancedMesh
          ref={awningRef}
          args={[undefined, undefined, detailTransforms.awnings.length]}
          frustumCulled={false}
          castShadow
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#9E3A2B" roughness={0.86} />
        </instancedMesh>
      )}

      {detailTransforms.tanks.length > 0 && (
        <instancedMesh
          ref={tankRef}
          args={[undefined, undefined, detailTransforms.tanks.length]}
          frustumCulled={false}
        >
          <cylinderGeometry args={[0.5, 0.5, 1, 14]} />
          <meshStandardMaterial color="#6D5038" roughness={0.84} />
        </instancedMesh>
      )}

      {detailTransforms.tankRoofs.length > 0 && (
        <instancedMesh
          ref={roofRef}
          args={[undefined, undefined, detailTransforms.tankRoofs.length]}
          frustumCulled={false}
        >
          <coneGeometry args={[0.55, 1, 14]} />
          <meshStandardMaterial color="#383431" roughness={0.78} />
        </instancedMesh>
      )}

      {detailTransforms.chimneys.length > 0 && (
        <instancedMesh
          ref={chimRef}
          args={[undefined, undefined, detailTransforms.chimneys.length]}
          frustumCulled={false}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#59352E" roughness={0.9} />
        </instancedMesh>
      )}

      {detailTransforms.lampPoles.length > 0 && (
        <instancedMesh
          ref={poleRef}
          args={[undefined, undefined, detailTransforms.lampPoles.length]}
          frustumCulled={false}
          castShadow
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#25292E" roughness={0.48} metalness={0.72} />
        </instancedMesh>
      )}

      {detailTransforms.lampBulbs.length > 0 && (
        <instancedMesh
          ref={bulbRef}
          args={[undefined, undefined, detailTransforms.lampBulbs.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.5, 12, 10]} />
          <meshStandardMaterial
            color="#FFF2D0"
            emissive="#FFBA59"
            emissiveIntensity={isNight ? 2.2 : 0.45}
            roughness={0.3}
          />
        </instancedMesh>
      )}

      {detailTransforms.hydrants.length > 0 && (
        <instancedMesh
          ref={hydRef}
          args={[undefined, undefined, detailTransforms.hydrants.length]}
          frustumCulled={false}
        >
          <cylinderGeometry args={[0.45, 0.55, 1, 10]} />
          <meshStandardMaterial color="#B5382B" roughness={0.55} metalness={0.25} />
        </instancedMesh>
      )}

      {/* Distant foggy skyline silhouette layer */}
      {detailTransforms.skyline.length > 0 && (
        <instancedMesh
          ref={skyRef}
          args={[undefined, undefined, detailTransforms.skyline.length]}
          frustumCulled={false}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial color="#ffffff" />
        </instancedMesh>
      )}

      {/* Overhead street powerlines */}
      {wireGeos.map((geo, i) => (
        <mesh key={`wire-${i}`} geometry={geo}>
          <meshBasicMaterial color="#18191C" />
        </mesh>
      ))}

      {/* Warm curb streetlamp glow fill for dusk/night foreground characters */}
      {isNight && (
        <>
          <pointLight position={[2.8, 3.5, 4.0]} intensity={5.5} distance={14} decay={1.6} color="#FFBA66" />
          <pointLight position={[-2.8, 3.5, -4.0]} intensity={5.5} distance={14} decay={1.6} color="#FFBA66" />
        </>
      )}
    </group>
  );
};

// ============================================================================
// 4. ALPINE MEADOW, FOREST, HILLS & CLOUDS (`AlpineMeadowForest3D` - Sound of Music)
// ============================================================================

/** Smooth deterministic terrain elevation keeping central stage r<=3.6m flat at y=0 for characters. */
export function alpineHeightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const stageMask = smoothstep(3.8, 10.5, r);
  const rolling =
    Math.sin(x * 0.085 + 0.4) * Math.cos(z * 0.075 - 0.3) * 3.1 +
    Math.sin(x * 0.19 - z * 0.14) * 1.25 +
    Math.cos(x * 0.31 + z * 0.27) * 0.45;
  const bowlLift = smoothstep(22, 62, r) * 11.5;
  return Math.max(-0.2, (rolling * 0.65 + bowlLift) * stageMask);
}

function createMeadowGroundTexture(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const rng = mulberry32(4409);
  const w = 512;
  const cMap = document.createElement("canvas");
  cMap.width = w;
  cMap.height = w;
  const gMap = cMap.getContext("2d")!;

  const cRough = document.createElement("canvas");
  cRough.width = w;
  cRough.height = w;
  const gRough = cRough.getContext("2d")!;

  gMap.fillStyle = "#3E983A";
  gMap.fillRect(0, 0, w, w);
  gRough.fillStyle = "rgb(218,218,218)";
  gRough.fillRect(0, 0, w, w);

  // Seamless torus-wrapped radial gradients (draw across +-w boundaries so 0 visible tile seams)
  const blotchCols = [
    ["rgba(43,115,43,0.42)", "rgba(43,115,43,0)"],
    ["rgba(84,174,64,0.40)", "rgba(84,174,64,0)"],
    ["rgba(116,184,74,0.32)", "rgba(116,184,74,0)"],
    ["rgba(104,132,62,0.25)", "rgba(104,132,62,0)"],
  ];
  for (let i = 0; i < 420; i++) {
    const px = rng() * w;
    const py = rng() * w;
    const rad = 18 + rng() * 44;
    const pair = blotchCols[i % blotchCols.length];
    for (const ox of [-w, 0, w]) {
      for (const oy of [-w, 0, w]) {
        const cx = px + ox;
        const cy = py + oy;
        if (cx + rad < 0 || cx - rad > w || cy + rad < 0 || cy - rad > w) continue;
        const grad = gMap.createRadialGradient(cx, cy, 2, cx, cy, rad);
        grad.addColorStop(0, pair[0]);
        grad.addColorStop(1, pair[1]);
        gMap.fillStyle = grad;
        gMap.beginPath();
        gMap.arc(cx, cy, rad, 0, Math.PI * 2);
        gMap.fill();
      }
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(22, 22);
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(22, 22);

  return { map, roughnessMap };
}

function buildCurvedGrassBladeGeometry(): THREE.BufferGeometry {
  // Multi-blade 4-stem slender arched grass tuft in 1 geometry (~4x density per draw call)
  const stems: Array<{ dx: number; dz: number; rotY: number; h: number; w: number; curve: number }> = [
    { dx: 0.0, dz: 0.0, rotY: 0.0, h: 0.68, w: 0.028, curve: 0.16 },
    { dx: -0.055, dz: 0.04, rotY: 1.55, h: 0.54, w: 0.025, curve: 0.14 },
    { dx: 0.055, dz: -0.035, rotY: 3.25, h: 0.60, w: 0.026, curve: 0.15 },
    { dx: -0.02, dz: -0.05, rotY: 4.85, h: 0.46, w: 0.024, curve: 0.12 },
  ];
  const positions: number[] = [];
  const indices: number[] = [];

  stems.forEach((st, si) => {
    const base = si * 7;
    const c = Math.cos(st.rotY);
    const s = Math.sin(st.rotY);
    const pushVert = (lx: number, ly: number, lz: number) => {
      positions.push(st.dx + lx * c - lz * s, ly, st.dz + lx * s + lz * c);
    };
    pushVert(-st.w, 0.0, 0.0);
    pushVert(st.w, 0.0, 0.0);
    pushVert(-st.w * 0.78, st.h * 0.34, st.curve * 0.18);
    pushVert(st.w * 0.78, st.h * 0.34, st.curve * 0.18);
    pushVert(-st.w * 0.40, st.h * 0.68, st.curve * 0.56);
    pushVert(st.w * 0.40, st.h * 0.68, st.curve * 0.56);
    pushVert(0.0, st.h, st.curve);

    indices.push(
      base + 0, base + 1, base + 2,
      base + 1, base + 3, base + 2,
      base + 2, base + 3, base + 4,
      base + 3, base + 5, base + 4,
      base + 4, base + 5, base + 6
    );
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildStemmedFlowerGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  // Slender green arched stem strip (3 quads tall)
  const stemPts: Array<[number, number, number]> = [
    [-0.014, 0.0, 0.0], [0.014, 0.0, 0.0],
    [-0.011, 0.20, 0.015], [0.011, 0.20, 0.015],
    [-0.008, 0.40, 0.035], [0.008, 0.40, 0.035],
  ];
  for (const [x, y, z] of stemPts) {
    positions.push(x, y, z);
    colors.push(0.24, 0.62, 0.22);
  }
  indices.push(0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4);

  // 5-petal wildflower blossom cup at top of stem (white vertex color tinted by instanceColor)
  const topZ = 0.035;
  const topY = 0.40;
  const centerIdx = positions.length / 3;
  positions.push(0, topY + 0.006, topZ);
  colors.push(1.0, 0.92, 0.45); // warm golden center

  const petals = 5;
  for (let p = 0; p < petals; p++) {
    const a0 = (p / petals) * Math.PI * 2;
    const a1 = ((p + 0.45) / petals) * Math.PI * 2;
    const a2 = ((p - 0.45) / petals) * Math.PI * 2;
    const rOuter = 0.078;
    const rMid = 0.038;
    const pBase = positions.length / 3;
    positions.push(Math.cos(a2) * rMid, topY + 0.016, topZ + Math.sin(a2) * rMid);
    positions.push(Math.cos(a0) * rOuter, topY + 0.022, topZ + Math.sin(a0) * rOuter);
    positions.push(Math.cos(a1) * rMid, topY + 0.016, topZ + Math.sin(a1) * rMid);
    for (let k = 0; k < 3; k++) colors.push(1.0, 1.0, 1.0);
    indices.push(centerIdx, pBase, pBase + 1, centerIdx, pBase + 1, pBase + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildOrganicFoliageClusterGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 12, 10);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const lump =
      1.0 +
      0.16 * Math.sin(x * 3.8 + y * 2.9) +
      0.12 * Math.cos(z * 4.4 - y * 3.1) +
      0.08 * Math.sin(x * 7.2 + z * 6.1);
    pos.setXYZ(i, x * lump, y * lump * 0.82, z * lump);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function buildRuffledPineTierGeometry(): THREE.BufferGeometry {
  // Fluted, branch-notched alpine spruce skirt (replaces flat rigid coneGeometry)
  const geo = new THREE.CylinderGeometry(0.14, 1.0, 1.0, 20, 4, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i); // -0.5 bottom .. +0.5 top
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const rad = Math.hypot(x, z);
    if (rad > 0.01) {
      const notch = 0.82 + 0.22 * Math.sin(ang * 7.0 + y * 4.0) + 0.10 * Math.cos(ang * 13.0);
      const droop = (0.5 - y) * 0.11 * (0.5 + 0.5 * Math.sin(ang * 7.0));
      pos.setXYZ(i, x * notch, y - droop, z * notch);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export const AlpineMeadowForest3D: React.FC<{
  sec?: number;
  grassCount?: number;
  flowerCount?: number;
  treeCount?: number;
  cloudClusters?: number;
  seed?: number;
  fogColor?: string;
}> = ({
  sec = 0,
  grassCount = 16000,
  flowerCount = 920,
  treeCount = 110,
  cloudClusters = 32,
  seed = 38,
  fogColor = "#8FA3DA",
}) => {
  const broadleafCount = 34;

  const terrainGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(130, 130, 96, 96);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, alpineHeightAt(x, z));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }, []);

  const groundTex = useMemo(() => createMeadowGroundTexture(), []);
  const bladeGeo = useMemo(() => buildCurvedGrassBladeGeometry(), []);
  const flowerGeo = useMemo(() => buildStemmedFlowerGeometry(), []);
  const canopyGeo = useMemo(() => buildOrganicFoliageClusterGeometry(), []);
  const spruceTierGeo = useMemo(() => buildRuffledPineTierGeometry(), []);

  const grassMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: sec },
        uBaseColor: { value: new THREE.Color("#225E24") },
        uTipColor: { value: new THREE.Color("#9EEB5E") },
        uSunTint: { value: new THREE.Color("#FFF6BF") },
        uFogColor: { value: new THREE.Color(fogColor) },
        uFogNear: { value: 26 },
        uFogFar: { value: 108 },
      },
      vertexShader: `
        uniform float uTime;
        varying float vHeight;
        varying float vDist;
        varying float vGustWave;
        varying vec3 vColorMod;

        void main() {
          vHeight = clamp(position.y / 0.68, 0.0, 1.0);
          vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float phase = instWorld.x * 0.36 + instWorld.z * 0.31;
          float gust = sin(uTime * 1.9 + phase) * 0.52 + sin(uTime * 3.4 + phase * 1.8) * 0.28;
          vGustWave = smoothstep(0.05, 0.78, gust);

          vec3 displaced = position;
          displaced.x += gust * 0.16 * vHeight * vHeight;
          displaced.z += cos(uTime * 1.5 + phase * 0.85) * 0.08 * vHeight * vHeight;

          vec4 worldPos = instanceMatrix * vec4(displaced, 1.0);
          vec4 mvPos = viewMatrix * worldPos;
          vDist = -mvPos.z;
          #ifdef USE_INSTANCING_COLOR
            vColorMod = instanceColor;
          #else
            vColorMod = vec3(1.0);
          #endif
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uBaseColor;
        uniform vec3 uTipColor;
        uniform vec3 uSunTint;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        varying float vHeight;
        varying float vDist;
        varying float vGustWave;
        varying vec3 vColorMod;

        void main() {
          float safeH = clamp(vHeight, 0.0001, 1.0);
          vec3 col = mix(uBaseColor * 0.62, uTipColor, pow(safeH, 0.82)) * vColorMod;
          col += uSunTint * (safeH * safeH * 0.16 + vGustWave * safeH * 0.22);
          float fogFactor = clamp((vDist - uFogNear) / max(1.0, uFogFar - uFogNear), 0.0, 1.0);
          col = mix(col, uFogColor, fogFactor);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, [fogColor]);

  const cloudMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.42, 0.64, 0.64).normalize() },
        uCloudLit: { value: new THREE.Color("#FFFFFF") },
        uCloudShadow: { value: new THREE.Color("#AFC4E8") },
        uSunColor: { value: new THREE.Color("#FFF2D6") },
        uFogColor: { value: new THREE.Color(fogColor) },
        uFogNear: { value: 30 },
        uFogFar: { value: 120 },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          #ifdef USE_INSTANCING
            vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            mat3 nMat = mat3(modelMatrix * instanceMatrix);
          #else
            vec4 wp = modelMatrix * vec4(position, 1.0);
            mat3 nMat = mat3(modelMatrix);
          #endif
          vWorldPos = wp.xyz;
          vNormalW = normalize(nMat * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uCloudLit;
        uniform vec3 uCloudShadow;
        uniform vec3 uSunColor;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;

        void main() {
          vec3 N = length(vNormalW) > 0.0001 ? normalize(vNormalW) : vec3(0.0, 1.0, 0.0);
          vec3 L = normalize(uSunDir);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float wrap = clamp(dot(N, L) * 0.5 + 0.55, 0.0, 1.0);
          float rimBase = clamp(1.0 - max(dot(N, V), 0.0), 0.0001, 1.0);
          float rim = pow(rimBase, 2.5) * max(dot(V, -L), 0.0);
          vec3 col = mix(uCloudShadow, uCloudLit, smoothstep(0.18, 0.88, wrap));
          col += uSunColor * rim * 0.28;
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = clamp((dist - uFogNear) / max(1.0, uFogFar - uFogNear), 0.0, 0.72);
          col = mix(col, uFogColor, fogFactor);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, [fogColor]);

  useEffect(() => {
    grassMat.uniforms.uTime.value = sec;
  }, [sec, grassMat]);

  useEffect(() => {
    return () => {
      terrainGeo.dispose();
      groundTex.map.dispose();
      groundTex.roughnessMap.dispose();
      bladeGeo.dispose();
      flowerGeo.dispose();
      canopyGeo.dispose();
      spruceTierGeo.dispose();
      grassMat.dispose();
      cloudMat.dispose();
    };
  }, [terrainGeo, groundTex, bladeGeo, flowerGeo, canopyGeo, spruceTierGeo, grassMat, cloudMat]);

  const grassRef = useRef<THREE.InstancedMesh>(null);
  const flowerRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const foliageRef = useRef<THREE.InstancedMesh>(null);
  const broadleafTrunkRef = useRef<THREE.InstancedMesh>(null);
  const broadleafCanopyRef = useRef<THREE.InstancedMesh>(null);
  const cloudRef = useRef<THREE.InstancedMesh>(null);

  const cloudData = useMemo(() => {
    const rng = mulberry32(seed + 81);
    const puffs: Array<{ base: Vec3; scale: Vec3; speed: number }> = [];
    for (let c = 0; c < cloudClusters; c++) {
      // Weight half of clouds into visible -Z mountain backdrop so 9:16 sky shows billowing cumulus
      const ang =
        c < cloudClusters * 0.55
          ? -Math.PI * 0.42 + (rng() - 0.5) * Math.PI * 0.65
          : (c / cloudClusters) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const dist = 30 + rng() * 44;
      const cx = Math.sin(ang) * dist;
      const cz = -Math.abs(Math.cos(ang) * dist) * (c < cloudClusters * 0.55 ? 1 : 1) + (c >= cloudClusters * 0.55 ? dist * 0.3 : -4);
      const cy = 9.0 + rng() * 7.2;
      const spd = 0.22 + rng() * 0.30;
      const puffN = 6 + Math.floor(rng() * 4);
      for (let p = 0; p < puffN; p++) {
        const isTop = p === 0 || rng() > 0.5;
        puffs.push({
          base: [
            cx + (rng() - 0.5) * 5.8,
            cy + (isTop ? 0.5 + rng() * 1.1 : -0.3 + rng() * 0.6),
            cz + (rng() - 0.5) * 4.2,
          ],
          scale: [2.1 + rng() * 2.4, 1.35 + rng() * 1.4, 1.9 + rng() * 2.1],
          speed: spd,
        });
      }
    }
    return puffs;
  }, [cloudClusters, seed]);

  useLayoutEffect(() => {
    const rng = mulberry32(seed + 19);

    if (grassRef.current) {
      let idx = 0;
      let tries = 0;
      while (idx < grassCount && tries < grassCount * 3) {
        tries++;
        const rad = 1.25 + Math.pow(rng(), 0.72) * 26.5;
        const ang = rng() * Math.PI * 2;
        const gx = Math.cos(ang) * rad;
        const gz = Math.sin(ang) * rad;
        const gy = alpineHeightAt(gx, gz);
        const hScale = rad < 2.6 ? 0.36 + rng() * 0.22 : 0.75 + rng() * 0.68;
        _scratchObj.position.set(gx, gy - 0.02, gz);
        _scratchObj.rotation.set((rng() - 0.5) * 0.2, rng() * Math.PI * 2, (rng() - 0.5) * 0.2);
        _scratchObj.scale.set(0.85 + rng() * 0.45, hScale, 0.85 + rng() * 0.45);
        _scratchObj.updateMatrix();
        grassRef.current.setMatrixAt(idx, _scratchObj.matrix);
        _scratchCol.setHSL(0.28 + (rng() - 0.5) * 0.05, 0.56 + rng() * 0.2, 0.48 + rng() * 0.16);
        grassRef.current.setColorAt(idx, _scratchCol);
        idx++;
      }
      grassRef.current.instanceMatrix.needsUpdate = true;
      if (grassRef.current.instanceColor) grassRef.current.instanceColor.needsUpdate = true;
    }

    if (flowerRef.current) {
      const fCols = ["#FFE666", "#FFFDF2", "#CFA8FF", "#FFAD70"];
      for (let i = 0; i < flowerCount; i++) {
        const rad = 1.85 + Math.pow(rng(), 0.76) * 23.0;
        const ang = rng() * Math.PI * 2;
        const fx = Math.cos(ang) * rad;
        const fz = Math.sin(ang) * rad;
        const fy = alpineHeightAt(fx, fz);
        _scratchObj.position.set(fx, fy - 0.01, fz);
        _scratchObj.rotation.set((rng() - 0.5) * 0.22, rng() * Math.PI * 2, (rng() - 0.5) * 0.22);
        const s = 0.85 + rng() * 0.55;
        _scratchObj.scale.set(s, s, s);
        _scratchObj.updateMatrix();
        flowerRef.current.setMatrixAt(i, _scratchObj.matrix);
        _scratchCol.set(fCols[i % fCols.length]);
        flowerRef.current.setColorAt(i, _scratchCol);
      }
      flowerRef.current.instanceMatrix.needsUpdate = true;
      if (flowerRef.current.instanceColor) flowerRef.current.instanceColor.needsUpdate = true;
    }

    if (trunkRef.current && foliageRef.current) {
      let crownIdx = 0;
      let t = 0;
      let guard = 0;
      while (t < treeCount && guard < treeCount * 6) {
        guard++;
        const rad = 10.5 + rng() * 44;
        const ang = rng() * Math.PI * 2;
        const tx = Math.cos(ang) * rad;
        const tz = Math.sin(ang) * rad;
        if (tz > 1.0 && Math.abs(tx) < 7.8) continue;
        const ty = alpineHeightAt(tx, tz);
        const scale = 0.85 + rng() * 0.95;
        const trunkH = 2.7 * scale;
        _scratchObj.position.set(tx, ty + trunkH * 0.45, tz);
        _scratchObj.rotation.set((rng() - 0.5) * 0.08, rng() * Math.PI * 2, (rng() - 0.5) * 0.08);
        _scratchObj.scale.set(0.24 * scale, trunkH, 0.24 * scale);
        _scratchObj.updateMatrix();
        trunkRef.current.setMatrixAt(t, _scratchObj.matrix);

        for (let tier = 0; tier < 4; tier++) {
          const frac = tier / 3;
          const coneY = ty + trunkH * (0.48 + frac * 0.62);
          const coneW = (1.68 - frac * 0.92) * scale;
          const coneH = (1.85 - frac * 0.52) * scale;
          _scratchObj.position.set(tx + (rng() - 0.5) * 0.14, coneY, tz + (rng() - 0.5) * 0.14);
          _scratchObj.rotation.set((rng() - 0.5) * 0.08, tier * 0.9 + rng() * 0.5, (rng() - 0.5) * 0.08);
          _scratchObj.scale.set(coneW, coneH, coneW);
          _scratchObj.updateMatrix();
          foliageRef.current.setMatrixAt(crownIdx, _scratchObj.matrix);
          _scratchCol.setHSL(0.32 + (rng() - 0.5) * 0.04, 0.46, 0.22 + frac * 0.10);
          foliageRef.current.setColorAt(crownIdx, _scratchCol);
          crownIdx++;
        }
        t++;
      }
      trunkRef.current.instanceMatrix.needsUpdate = true;
      foliageRef.current.instanceMatrix.needsUpdate = true;
      if (foliageRef.current.instanceColor) foliageRef.current.instanceColor.needsUpdate = true;
    }

    if (broadleafTrunkRef.current && broadleafCanopyRef.current) {
      let cIdx = 0;
      let b = 0;
      let guard = 0;
      while (b < broadleafCount && guard < broadleafCount * 6) {
        guard++;
        const rad = 7.8 + rng() * 24;
        const ang = rng() * Math.PI * 2;
        const bx = Math.cos(ang) * rad;
        const bz = Math.sin(ang) * rad;
        if (bz > 1.0 && Math.abs(bx) < 7.2) continue;
        const by = alpineHeightAt(bx, bz);
        const sc = 0.85 + rng() * 0.65;
        const tH = 2.4 * sc;
        _scratchObj.position.set(bx, by + tH * 0.46, bz);
        _scratchObj.rotation.set((rng() - 0.5) * 0.10, rng() * Math.PI * 2, (rng() - 0.5) * 0.10);
        _scratchObj.scale.set(0.28 * sc, tH, 0.28 * sc);
        _scratchObj.updateMatrix();
        broadleafTrunkRef.current.setMatrixAt(b, _scratchObj.matrix);

        const clumpOffsets: Array<[number, number, number, number]> = [
          [0, 0.72, 0, 1.35],
          [-0.78, 0.25, 0.35, 1.08],
          [0.75, 0.32, -0.30, 1.04],
          [0.25, 0.22, 0.78, 0.98],
          [-0.35, 0.18, -0.72, 1.02],
          [0.0, 1.25, 0.1, 0.92],
          [0.45, 0.88, -0.4, 0.84],
        ];
        for (let k = 0; k < clumpOffsets.length; k++) {
          const [ox, oy, oz, rClump] = clumpOffsets[k];
          _scratchObj.position.set(bx + ox * sc, by + tH + oy * sc, bz + oz * sc);
          _scratchObj.rotation.set(rng() * 1.5, rng() * 3.1, rng() * 1.5);
          _scratchObj.scale.set(rClump * sc, rClump * 0.88 * sc, rClump * sc);
          _scratchObj.updateMatrix();
          broadleafCanopyRef.current.setMatrixAt(cIdx, _scratchObj.matrix);
          _scratchCol.setHSL(0.29 + (rng() - 0.5) * 0.05, 0.50, 0.30 + oy * 0.09);
          broadleafCanopyRef.current.setColorAt(cIdx, _scratchCol);
          cIdx++;
        }
        b++;
      }
      broadleafTrunkRef.current.instanceMatrix.needsUpdate = true;
      broadleafCanopyRef.current.instanceMatrix.needsUpdate = true;
      if (broadleafCanopyRef.current.instanceColor) broadleafCanopyRef.current.instanceColor.needsUpdate = true;
    }
  }, [broadleafCount, flowerCount, grassCount, seed, treeCount]);

  useLayoutEffect(() => {
    if (!cloudRef.current) return;
    cloudData.forEach((p, idx) => {
      const driftX = ((p.base[0] + sec * p.speed + 90) % 180) - 90;
      _scratchObj.position.set(driftX, p.base[1], p.base[2]);
      _scratchObj.rotation.set(0, 0, 0);
      _scratchObj.scale.set(p.scale[0], p.scale[1], p.scale[2]);
      _scratchObj.updateMatrix();
      cloudRef.current!.setMatrixAt(idx, _scratchObj.matrix);
    });
    cloudRef.current.instanceMatrix.needsUpdate = true;
  }, [cloudData, sec]);

  return (
    <group>
      {/* Rolling alpine meadow ground */}
      <mesh geometry={terrainGeo} receiveShadow>
        <meshStandardMaterial
          map={groundTex.map}
          roughnessMap={groundTex.roughnessMap}
          roughness={0.9}
          metalness={0.02}
        />
      </mesh>

      {/* Dense wind-swaying 4-blade grass tufts */}
      <instancedMesh
        ref={grassRef}
        args={[bladeGeo, grassMat, grassCount]}
        frustumCulled={false}
      />

      {/* Stemmed meadow wildflowers */}
      <instancedMesh
        ref={flowerRef}
        args={[flowerGeo, undefined, flowerCount]}
        frustumCulled={false}
      >
        <meshStandardMaterial vertexColors roughness={0.62} side={THREE.DoubleSide} />
      </instancedMesh>

      {/* Organic fluted spruce pines */}
      <instancedMesh
        ref={trunkRef}
        args={[undefined, undefined, treeCount]}
        frustumCulled={false}
        castShadow
      >
        <cylinderGeometry args={[0.32, 0.68, 1, 8]} />
        <meshStandardMaterial color="#4D3728" roughness={0.92} />
      </instancedMesh>
      <instancedMesh
        ref={foliageRef}
        args={[spruceTierGeo, undefined, treeCount * 4]}
        frustumCulled={false}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial roughness={0.84} />
      </instancedMesh>

      {/* Organic broadleaf storybook trees */}
      <instancedMesh
        ref={broadleafTrunkRef}
        args={[undefined, undefined, broadleafCount]}
        frustumCulled={false}
        castShadow
      >
        <cylinderGeometry args={[0.36, 0.72, 1, 8]} />
        <meshStandardMaterial color="#5A402E" roughness={0.92} />
      </instancedMesh>
      <instancedMesh
        ref={broadleafCanopyRef}
        args={[canopyGeo, undefined, broadleafCount * 7]}
        frustumCulled={false}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial roughness={0.82} />
      </instancedMesh>

      {/* Storybook volumetric cumulus clouds with shaded blue undersides & sunlit tops */}
      {cloudData.length > 0 && (
        <instancedMesh
          ref={cloudRef}
          args={[undefined, cloudMat, cloudData.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[1, 16, 12]} />
        </instancedMesh>
      )}
    </group>
  );
};

// ============================================================================
// 5. SUNLIT OCEAN & HARBOR WATER SHADER (`SunlitWaterShader3D` - Rocky)
// ============================================================================

export const SunlitWaterShader3D: React.FC<{
  sec?: number;
  position?: Vec3;
  width?: number;
  depth?: number;
  sunDir?: Vec3;
  sunColor?: string;
  skyReflectColor?: string;
  shallowColor?: string;
  deepColor?: string;
  fogColor?: string;
  fogNear?: number;
  fogFar?: number;
  shoreZ?: number;
  waveAmp?: number;
}> = ({
  sec = 0,
  position = [0, 0, -34],
  width = 140,
  depth = 120,
  sunDir = [0.22, 0.14, -0.96],
  sunColor = "#FFC372",
  skyReflectColor = "#7FA3CF",
  shallowColor = "#1F6D78",
  deepColor = "#0B253A",
  fogColor = "#B79B8A",
  fogNear = 20,
  fogFar = 94,
  shoreZ = 18.0,
  waveAmp = 0.24,
}) => {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, depth, 140, 140);
    g.rotateX(-Math.PI / 2);
    return g;
  }, [depth, width]);

  const sunVec = useMemo(
    () => new THREE.Vector3(sunDir[0], sunDir[1], sunDir[2]).normalize(),
    [sunDir]
  );

  const mat = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: sec },
        uSunDir: { value: sunVec.clone() },
        uSunColor: { value: new THREE.Color(sunColor) },
        uSkyReflect: { value: new THREE.Color(skyReflectColor) },
        uShallowColor: { value: new THREE.Color(shallowColor) },
        uDeepColor: { value: new THREE.Color(deepColor) },
        uFogColor: { value: new THREE.Color(fogColor) },
        uFogNear: { value: fogNear },
        uFogFar: { value: fogFar },
        uShoreZ: { value: shoreZ },
        uWaveAmp: { value: waveAmp },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uWaveAmp;
        varying vec3 vWorldPos;
        varying float vWaveH;

        float waveHeight(vec2 p, float t) {
          float w = 0.0;
          w += sin(dot(p, vec2(0.45, 0.72)) + t * 1.45) * 0.45;
          w += sin(dot(p, vec2(-0.62, 0.54)) + t * 1.85) * 0.28;
          w += sin(dot(p, vec2(1.15, -0.45)) + t * 2.40) * 0.16;
          w += cos(dot(p, vec2(-1.45, -1.10)) + t * 3.10) * 0.09;
          return w * uWaveAmp;
        }

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float h = waveHeight(wp.xz, uTime);
          wp.y += h;
          vWorldPos = wp.xyz;
          vWaveH = h;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyReflect;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        uniform float uShoreZ;
        uniform float uWaveAmp;
        varying vec3 vWorldPos;
        varying float vWaveH;

        float rippleOctave(vec2 p, vec2 d, float freq, float spd, float t) {
          return sin(dot(p, d) * freq + t * spd);
        }

        // 7-octave rotated capillary ripple surface for crisp diamond sun sparkles (zero oily plastic blob)
        vec3 capillaryNormal(vec2 p, float t) {
          vec2 d0 = vec2(0.54, 0.84);
          vec2 d1 = vec2(-0.75, 0.66);
          vec2 d2 = vec2(0.88, -0.47);
          vec2 d3 = vec2(-0.42, -0.91);
          vec2 d4 = vec2(0.95, 0.31);
          vec2 d5 = vec2(-0.34, 0.94);
          vec2 d6 = vec2(0.68, -0.73);

          float a0 = rippleOctave(p, d0, 0.9, 1.5, t) * 0.34;
          float a1 = rippleOctave(p, d1, 1.7, 1.9, t) * 0.25;
          float a2 = rippleOctave(p, d2, 3.6, 2.5, t) * 0.16;
          float a3 = rippleOctave(p, d3, 7.2, 3.2, t) * 0.11;
          float a4 = rippleOctave(p, d4, 14.5, 4.1, t) * 0.075;
          float a5 = rippleOctave(p, d5, 27.0, 5.2, t) * 0.048;
          float a6 = rippleOctave(p, d6, 46.0, 6.4, t) * 0.028;

          float e = 0.06;
          float bx = rippleOctave(p + vec2(e, 0.0), d0, 0.9, 1.5, t) * 0.34
                   + rippleOctave(p + vec2(e, 0.0), d1, 1.7, 1.9, t) * 0.25
                   + rippleOctave(p + vec2(e, 0.0), d2, 3.6, 2.5, t) * 0.16
                   + rippleOctave(p + vec2(e, 0.0), d3, 7.2, 3.2, t) * 0.11
                   + rippleOctave(p + vec2(e, 0.0), d4, 14.5, 4.1, t) * 0.075
                   + rippleOctave(p + vec2(e, 0.0), d5, 27.0, 5.2, t) * 0.048
                   + rippleOctave(p + vec2(e, 0.0), d6, 46.0, 6.4, t) * 0.028;
          float bz = rippleOctave(p + vec2(0.0, e), d0, 0.9, 1.5, t) * 0.34
                   + rippleOctave(p + vec2(0.0, e), d1, 1.7, 1.9, t) * 0.25
                   + rippleOctave(p + vec2(0.0, e), d2, 3.6, 2.5, t) * 0.16
                   + rippleOctave(p + vec2(0.0, e), d3, 7.2, 3.2, t) * 0.11
                   + rippleOctave(p + vec2(0.0, e), d4, 14.5, 4.1, t) * 0.075
                   + rippleOctave(p + vec2(0.0, e), d5, 27.0, 5.2, t) * 0.048
                   + rippleOctave(p + vec2(0.0, e), d6, 46.0, 6.4, t) * 0.028;
          float cSum = a0 + a1 + a2 + a3 + a4 + a5 + a6;
          float slopeScale = max(0.08, uWaveAmp) * 0.95;
          return normalize(vec3(-(bx - cSum) * slopeScale / e, 1.0, -(bz - cSum) * slopeScale / e));
        }

        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);
          vec3 N = capillaryNormal(vWorldPos.xz, uTime);

          float ndotv = clamp(dot(N, V), 0.0, 0.9999);
          float fresnel = 0.03 + 0.97 * pow(1.0 - ndotv, 4.8);
          float shoreDist = max(0.0, uShoreZ - vWorldPos.z);
          float depthFrac = smoothstep(0.0, 16.0, shoreDist);
          vec3 bodyCol = mix(uShallowColor, uDeepColor, depthFrac);

          // Subsurface turquoise crest scatter when looking toward backlit sun waves
          float sssBase = max(0.0001, dot(V, -L + N * 0.45));
          float crestSSS = pow(sssBase, 3.2) * smoothstep(0.0, max(0.01, uWaveAmp) * 0.85, vWaveH);
          bodyCol += vec3(0.07, 0.36, 0.34) * crestSSS;

          float horizonDot = max(0.0001, dot(-V, L));
          vec3 skyCol = mix(uSkyReflect, uSunColor, 0.28 * pow(horizonDot, 2.5));
          vec3 col = mix(bodyCol, skyCol, clamp(fresnel * 0.86, 0.06, 0.90));

          // Multi-tier Rocky razor-sharp diamond sun sparkles (breaks glare into glittering water points)
          vec3 H = normalize(L + V);
          float ndoth = max(dot(N, H), 0.0001);
          float diamondSparkle = pow(ndoth, 620.0) * 6.8;
          float waveGlint = pow(ndoth, 95.0) * 1.15;
          float horizonSheen = pow(ndoth, 16.0) * 0.22;
          col += mix(uSunColor, vec3(1.0, 0.96, 0.86), 0.55) * diamondSparkle + uSunColor * (waveGlint + horizonSheen);

          // Lacy fBM shoreline surf ripples & crest whitecaps
          float laceNoise = sin(vWorldPos.x * 1.7 + sin(vWorldPos.z * 2.1 + uTime) * 1.4) * 0.5 + 0.5;
          float surfBand = 1.0 - smoothstep(0.0, 3.0, shoreDist);
          float surfRipples = smoothstep(0.32, 0.84, sin(shoreDist * 4.2 - uTime * 2.6 + laceNoise * 2.0) * 0.5 + 0.5);
          float crestFoam = smoothstep(uWaveAmp * 0.50, uWaveAmp * 0.90, vWaveH) * laceNoise * 0.48;
          float foam = clamp(surfBand * (0.48 + 0.52 * surfRipples * laceNoise) + crestFoam * 0.4, 0.0, 0.88);
          col = mix(col, vec3(0.95, 0.97, 1.0), foam * 0.72);

          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = clamp((dist - uFogNear) / max(1.0, uFogFar - uFogNear), 0.0, 1.0);
          col = mix(col, uFogColor, fogFactor);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, [deepColor, fogColor, fogFar, fogNear, shallowColor, shoreZ, skyReflectColor, sunColor, sunVec, waveAmp]);

  useEffect(() => {
    mat.uniforms.uTime.value = sec;
  }, [mat, sec]);

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  return <mesh position={position} geometry={geo} material={mat} receiveShadow />;
};
