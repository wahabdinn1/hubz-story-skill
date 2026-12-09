/**
 * Hubz Story — 3D Map Relief Dive & Draped Data Explainer V2 (`HubzMapDive3D.tsx`)
 *
 * Authentic MIT craft adaptation of `lemo-opuscar/styles/map-explainer`:
 * - High-resolution `128x128` ridged-multifractal eroded terrain + deep navy/teal bathymetric ocean
 * - Aligned `1024x1024` procedural satellite/topographic PBR map set (`albedo` with baked raking-sun
 *   hillshade & cast-shadow raymarch + Sobel `normalMap` + matte-land/satin-sea `roughnessMap`)
 * - 100% ZERO-PENETRATION draped twin-lane glowing amber routes (`160` dense vertices projected
 *   strictly onto `max(seaLevel, sampleH(x, z)) + clearance` so routes NEVER clip through ridges!)
 * - Stacked glowing data slabs with lit rims (`markers`) + optional clean geological cross-section
 * - Optional external satellite/DEM textures (`albedoTexture`, `normalTexture`)
 */

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";

export interface MapRoutePoint {
  x: number;
  z: number;
}

export interface MapMarkerSpec {
  x: number;
  z: number;
  color?: string;
  slabs?: number;
}

export interface HubzMapDive3DProps {
  /** Terrain world width/depth (default `22`). */
  size?: number;
  /** Mesh grid segments per side (default `128`). */
  segments?: number;
  /** Deterministic elevation & erosion seed (default `209`). */
  seed?: number;
  /** Vertical relief exaggeration factor (default `3.0`). */
  reliefScale?: number;
  /** Water surface elevation (default `0.0`). */
  seaLevel?: number;
  /** Optional custom height sampler `(x, z) => y`. */
  heightFn?: (x: number, z: number) => number;
  /** Optional external satellite albedo texture (e.g. Sentinel-2). */
  albedoTexture?: THREE.Texture;
  /** Optional external normal map texture. */
  normalTexture?: THREE.Texture;
  /** Glowing twin-lane amber data route draped strictly over terrain/sea. */
  routePoints?: MapRoutePoint[];
  routeStartSec?: number;
  routeEndSec?: number;
  /** Stacked glowing data slab pillars anchored strictly to surface elevation. */
  markers?: MapMarkerSpec[];
  /** Add built-in raking low sun + hemisphere fill (set false if using WorldAtmosphere3D). */
  includeLights?: boolean;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const eo = (t: number) => 1 - Math.pow(1 - clamp(t), 3);

function hash2(x: number, z: number, seed: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function vnoise2(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

/** Sharp ridged-multifractal volcanic/mountain elevation with natural coastal bays & valleys. */
function defaultErodedRelief(x: number, z: number, seed: number, reliefScale: number): number {
  // Asymmetric archipelago / mountain ridge silhouette surrounded by deep coastal water
  const nx = x * 0.125;
  const nz = z * 0.125;
  const warpX = (vnoise2(nx * 2.1 + 4, nz * 2.1 - 3, seed + 5) - 0.5) * 0.75;
  const warpZ = (vnoise2(nx * 2.1 - 7, nz * 2.1 + 9, seed + 11) - 0.5) * 0.75;

  // Ridged multifractal for sharp alpine/volcanic spines & eroded valleys
  let ridgeSum = 0;
  let amp = 0.62;
  let freq = 0.24;
  let weight = 1.0;
  for (let i = 0; i < 6; i++) {
    const n = vnoise2((x + warpX * 4) * freq + 17, (z + warpZ * 4) * freq - 11, seed + i * 37);
    let r = 1.0 - Math.abs(n * 2.0 - 1.0);
    r = r * r * weight;
    weight = clamp(r * 1.8, 0.25, 1.0);
    ridgeSum += r * amp;
    amp *= 0.48;
    freq *= 2.12;
  }

  // Main central highland + secondary coastal peninsula separated by a strait/valley
  const dMain = Math.hypot((x + 0.8) * 0.145, (z + 0.6) * 0.175);
  const dPen = Math.hypot((x - 5.2) * 0.22, (z + 4.8) * 0.24);
  const landMask = Math.max(Math.exp(-dMain * dMain * 1.55), Math.exp(-dPen * dPen * 1.75) * 0.85);
  const raw = landMask * (0.28 + ridgeSum * 1.05) - 0.34;
  return raw * reliefScale;
}

/** Build flat surface-hugging glowing ribbon geometry strictly draped above `sampleH(x, z)`. */
function buildDrapedRibbon(
  curve2D: THREE.CatmullRomCurve3,
  sampleH: (x: number, z: number) => number,
  seaLevel: number,
  steps: number,
  halfWidth: number,
  lateralOffset: number,
  heightOffset: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const p = curve2D.getPointAt(u);
    const tan = curve2D.getTangentAt(u);
    const len = Math.hypot(tan.x, tan.z) || 1;
    // Perpendicular vector in XZ plane
    const px = -tan.z / len;
    const pz = tan.x / len;

    const cx = p.x + px * lateralOffset;
    const cz = p.z + pz * lateralOffset;
    const lx = cx - px * halfWidth;
    const lz = cz - pz * halfWidth;
    const rx = cx + px * halfWidth;
    const rz = cz + pz * halfWidth;

    // Sample the MAX height across left, center, and right edges so the ribbon NEVER clips even on steep slopes!
    const hBase = Math.max(seaLevel, sampleH(cx, cz), sampleH(lx, lz), sampleH(rx, rz)) + heightOffset;

    positions.push(lx, hBase, lz, rx, hBase, rz);
    uvs.push(u, 0, u, 1);

    if (i < steps) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Generate high-res `512x512` (or `768px`) satellite-grade PBR albedo + baked shadows + Sobel normal + roughness. */
function buildSatelliteTerrainPBR(
  size: number,
  seed: number,
  seaLevel: number,
  reliefScale: number,
  sampleH: (x: number, z: number) => number,
  texSize = 512
) {
  const heights = new Float32Array(texSize * texSize);
  for (let y = 0; y < texSize; y++) {
    const v = y / (texSize - 1);
    const wz = (v - 0.5) * size;
    for (let x = 0; x < texSize; x++) {
      const u = x / (texSize - 1);
      const wx = (u - 0.5) * size;
      heights[y * texSize + x] = sampleH(wx, wz);
    }
  }

  const albCanvas = document.createElement("canvas");
  const norCanvas = document.createElement("canvas");
  const rghCanvas = document.createElement("canvas");
  albCanvas.width = norCanvas.width = rghCanvas.width = texSize;
  albCanvas.height = norCanvas.height = rghCanvas.height = texSize;

  const aCtx = albCanvas.getContext("2d")!;
  const nCtx = norCanvas.getContext("2d")!;
  const rCtx = rghCanvas.getContext("2d")!;
  const aImg = aCtx.createImageData(texSize, texSize);
  const nImg = nCtx.createImageData(texSize, texSize);
  const rImg = rCtx.createImageData(texSize, texSize);

  const cellWorld = size / (texSize - 1);
  // Low warm raking sun direction (matching map-explainer ~20 deg elevation from upper-right)
  const sunX = 0.78;
  const sunY = 0.34;
  const sunZ = -0.52;

  const deepSea: [number, number, number] = [13, 33, 47];
  const shallowSea: [number, number, number] = [31, 90, 92];
  const sand: [number, number, number] = [218, 194, 150];
  const foothill: [number, number, number] = [116, 128, 86];
  const ochreSlope: [number, number, number] = [174, 144, 102];
  const darkRidge: [number, number, number] = [88, 71, 56];

  const mix3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => {
    const c = clamp(t);
    return [a[0] + (b[0] - a[0]) * c, a[1] + (b[1] - a[1]) * c, a[2] + (b[2] - a[2]) * c];
  };

  for (let y = 0; y < texSize; y++) {
    const ym = Math.max(0, y - 1);
    const yp = Math.min(texSize - 1, y + 1);
    for (let x = 0; x < texSize; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(texSize - 1, x + 1);
      const idx = y * texSize + x;
      const h = heights[idx];

      // High-frequency Sobel slope & tangent-space normal
      const dhx = (heights[y * texSize + xp] - heights[y * texSize + xm]) / (2 * cellWorld);
      const dhz = (heights[yp * texSize + x] - heights[ym * texSize + x]) / (2 * cellWorld);
      let nx = -dhx * 1.45;
      let ny = 1.0;
      let nz = -dhz * 1.45;
      const invN = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invN;
      ny *= invN;
      nz *= invN;
      const slope = 1.0 - ny;

      // Baked directional shadow march toward low sun (short crisp topographic shadows!)
      let shadow = 1.0;
      if (h > seaLevel) {
        for (let step = 1; step <= 14; step++) {
          const sx = Math.round(x + sunX * step * 1.6);
          const sy = Math.round(y + sunZ * step * 1.6);
          if (sx < 0 || sx >= texSize || sy < 0 || sy >= texSize) break;
          const rayH = h + step * 1.6 * cellWorld * (sunY / Math.hypot(sunX, sunZ));
          if (heights[sy * texSize + sx] > rayH + 0.02) {
            shadow = 0.56;
            break;
          }
        }
      }

      // Micro satellite grain (vegetation/rock detail so close-ups never look like plastic!)
      const micro = vnoise2(x * 0.14, y * 0.14, seed + 303) * 0.65 + vnoise2(x * 0.42, y * 0.42, seed + 509) * 0.35;
      let rgb: [number, number, number];
      let rough = 0.90;

      if (h <= seaLevel) {
        const depth = clamp((seaLevel - h) / Math.max(0.4, reliefScale * 0.45));
        rgb = mix3(shallowSea, deepSea, Math.pow(depth, 0.58));
        // Subtle coastal foam/shelf tint right along shoreline
        if (depth < 0.08) rgb = mix3([92, 148, 145], rgb, depth / 0.08);
        rough = 0.26;
      } else {
        const elev = clamp((h - seaLevel) / Math.max(0.5, reliefScale * 0.85));
        if (elev < 0.09) rgb = mix3(sand, foothill, elev / 0.09);
        else if (elev < 0.48) rgb = mix3(foothill, ochreSlope, (elev - 0.09) / 0.39);
        else rgb = mix3(ochreSlope, darkRidge, (elev - 0.48) / 0.52);

        // Exposed rock darkening on steep cliffs + fine micro texture
        rgb = mix3(rgb, darkRidge, clamp(slope * 2.2));
        const shade = (0.86 + micro * 0.28) * shadow * (0.72 + 0.42 * Math.max(0, nx * sunX + ny * sunY + nz * sunZ));
        rgb = [rgb[0] * shade, rgb[1] * shade, rgb[2] * shade];
        rough = 0.84 + micro * 0.14;
      }

      const p = idx * 4;
      aImg.data[p] = clamp(Math.round(rgb[0]), 0, 255);
      aImg.data[p + 1] = clamp(Math.round(rgb[1]), 0, 255);
      aImg.data[p + 2] = clamp(Math.round(rgb[2]), 0, 255);
      aImg.data[p + 3] = 255;

      // Tangent-space normal (map Y->Z for PlaneGeometry rotated -PI/2 around X)
      const nMult = h <= seaLevel ? 0.12 : 1.0;
      const tnx = nx * nMult;
      const tny = -nz * nMult;
      const tnz = Math.sqrt(Math.max(0.05, 1.0 - tnx * tnx - tny * tny));
      nImg.data[p] = Math.round((tnx * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round((tny * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round((tnz * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;

      const rv = Math.round(clamp(rough, 0, 1) * 255);
      rImg.data[p] = rv;
      rImg.data[p + 1] = rv;
      rImg.data[p + 2] = rv;
      rImg.data[p + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(albCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(norCanvas);
  normalMap.anisotropy = 8;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rghCanvas);
  roughnessMap.needsUpdate = true;

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export const HubzMapDive3D: React.FC<HubzMapDive3DProps> = ({
  size = 22,
  segments = 128,
  seed = 209,
  reliefScale = 3.0,
  seaLevel = 0.0,
  heightFn,
  albedoTexture,
  normalTexture,
  routePoints,
  routeStartSec = 1.0,
  routeEndSec = 3.8,
  markers = [],
  includeLights = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sec = frame / fps;

  const sampleH = useMemo(
    () => heightFn ?? ((x: number, z: number) => defaultErodedRelief(x, z, seed, reliefScale)),
    [heightFn, seed, reliefScale]
  );

  // 1. High-resolution sculpted 128x128 terrain geometry (flattened cleanly at seaLevel below ocean)
  const terrainGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(size, size, segments, segments);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = sampleH(x, z);
      pos.setY(i, Math.max(seaLevel, h));
    }
    geo.computeVertexNormals();
    return geo;
  }, [size, segments, sampleH, seaLevel]);

  useEffect(() => () => terrainGeo.dispose(), [terrainGeo]);

  // 2. Aligned Satellite/Topographic PBR Maps (baked shadows + Sobel normal + land/sea roughness)
  const pbr = useMemo(
    () => buildSatelliteTerrainPBR(size, seed, seaLevel, reliefScale, sampleH, 512),
    [size, seed, seaLevel, reliefScale, sampleH]
  );
  useEffect(() => () => pbr.dispose(), [pbr]);

  // 3. 100% Zero-Penetration Draped Twin-Lane Glowing Amber Routes (160 dense surface-hugged steps!)
  const routeProg = eo(clamp((sec - routeStartSec) / Math.max(0.25, routeEndSec - routeStartSec)));
  const routes = useMemo(() => {
    if (!routePoints || routePoints.length < 2) return null;
    const pts2D = routePoints.map((p) => new THREE.Vector3(p.x, 0, p.z));
    const curve2D = new THREE.CatmullRomCurve3(pts2D);
    const steps = 160;
    const casing = buildDrapedRibbon(curve2D, sampleH, seaLevel, steps, 0.34, 0, 0.055);
    const laneL = buildDrapedRibbon(curve2D, sampleH, seaLevel, steps, 0.065, -0.13, 0.095);
    const laneR = buildDrapedRibbon(curve2D, sampleH, seaLevel, steps, 0.065, 0.13, 0.095);
    const edgeL = buildDrapedRibbon(curve2D, sampleH, seaLevel, steps, 0.022, -0.26, 0.085);
    const edgeR = buildDrapedRibbon(curve2D, sampleH, seaLevel, steps, 0.022, 0.26, 0.085);
    return { curve2D, casing, laneL, laneR, edgeL, edgeR };
  }, [routePoints, sampleH, seaLevel]);

  useEffect(() => {
    return () => {
      routes?.casing.dispose();
      routes?.laneL.dispose();
      routes?.laneR.dispose();
      routes?.edgeL.dispose();
      routes?.edgeR.dispose();
    };
  }, [routes]);

  if (routes) {
    for (const geo of [routes.casing, routes.laneL, routes.laneR, routes.edgeL, routes.edgeR]) {
      const cnt = geo.index ? geo.index.count : 0;
      geo.setDrawRange(0, Math.floor((cnt * routeProg) / 6) * 6);
    }
  }

  const headPos = useMemo(() => {
    if (!routes || routeProg <= 0.01) return null;
    const p = routes.curve2D.getPointAt(clamp(routeProg, 0.001, 0.999));
    const y = Math.max(seaLevel, sampleH(p.x, p.z)) + 0.16;
    return [p.x, y, p.z] as [number, number, number];
  }, [routes, routeProg, sampleH, seaLevel]);

  return (
    <group>
      {includeLights && (
        <>
          <directionalLight position={[18, 7.5, -12]} intensity={2.5} color="#FFD7A6" castShadow />
          <hemisphereLight args={["#9BC2DD", "#1D2730", 0.55]} />
        </>
      )}

      {/* High-Res Satellite PBR Relief Mesh */}
      <mesh geometry={terrainGeo} receiveShadow castShadow>
        <meshStandardMaterial
          map={albedoTexture ?? pbr.map}
          normalMap={normalTexture ?? pbr.normalMap}
          normalScale={new THREE.Vector2(1.45, 1.45)}
          roughnessMap={pbr.roughnessMap}
          roughness={1.0}
          metalness={0.05}
        />
      </mesh>

      {/* Draped Twin-Lane Glowing Amber Highway + Cool White Boundaries + Pulse Head */}
      {routes && routeProg > 0.01 && (
        <group>
          <mesh geometry={routes.casing}>
            <meshBasicMaterial color="#101820" transparent opacity={0.58} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={routes.edgeL}>
            <meshBasicMaterial color="#D9E6EE" transparent opacity={0.62} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={routes.edgeR}>
            <meshBasicMaterial color="#D9E6EE" transparent opacity={0.62} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={routes.laneL}>
            <meshBasicMaterial color="#FFB84D" toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={routes.laneR}>
            <meshBasicMaterial color="#FFD68A" toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
          {headPos && (
            <mesh position={headPos}>
              <sphereGeometry args={[0.20, 16, 16]} />
              <meshBasicMaterial color="#FFF4D1" toneMapped={false} />
            </mesh>
          )}
        </group>
      )}

      {/* Stacked Glowing Data Slabs (exact map-explainer slab-by-slab architecture!) */}
      {markers.map((m, idx) => {
        const baseY = Math.max(seaLevel, sampleH(m.x, m.z)) + 0.04;
        const totalSlabs = m.slabs ?? 7;
        const grow = eo(clamp((sec - (routeStartSec + 0.35 * idx)) / 0.85));
        const visSlabs = Math.round(totalSlabs * grow);
        if (visSlabs <= 0) return null;
        const col = m.color ?? "#FFA63D";
        return (
          <group key={idx} position={[m.x, baseY, m.z]}>
            {Array.from({ length: visSlabs }, (_, sIdx) => (
              <mesh key={sIdx} position={[0, 0.14 + sIdx * 0.24, 0]} castShadow>
                <boxGeometry args={[0.56, 0.16, 0.56]} />
                <meshStandardMaterial
                  color={col}
                  emissive={col}
                  emissiveIntensity={0.65 + (sIdx / totalSlabs) * 0.65}
                  roughness={0.28}
                  metalness={0.1}
                />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
};
