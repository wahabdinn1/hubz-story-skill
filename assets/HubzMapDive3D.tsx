/**
 * Hubz Story — 3D Map Relief Dive & Cross-Section Explainer (`HubzMapDive3D.tsx`)
 *
 * MIT craft adaptation of `lemo-opuscar/styles/map-explainer` & `styles/lidar-survey`:
 * - Reusable R3F 3D terrain mesh with exaggerated relief + bathymetry-shaded sea (`#0E2230` -> `#1F5A5C`)
 * - Low raking warm sun (~20 deg) so ridges and valleys cast sculptural shadows
 * - Glowing amber data routes (`#FFA63D`) with dark chart casing + animated traveling pulse head
 * - Animated slice-away Cross-Section wall (`sliceAtSec`) exposing striated rock strata & sea floor
 * - Drop straight inside any Remotion `<ThreeCanvas>` alongside `<LemoPostFX3D />`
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
  height?: number;
}

export interface HubzMapDive3DProps {
  /** Terrain grid width/depth in world units (default `18`). */
  size?: number;
  /** Grid resolution per side (default `72`). */
  segments?: number;
  /** Deterministic elevation seed (default `77`). */
  seed?: number;
  /** Vertical exaggeration factor (default `2.6`). */
  reliefScale?: number;
  /** Sea level in height units (default `0.15`). */
  seaLevel?: number;
  /** Optional custom height sampler `(x, z) => y` (world coords in `[-size/2, size/2]`). */
  heightFn?: (x: number, z: number) => number;
  /** Glowing amber data route polyline drawn over terrain/sea. */
  routePoints?: MapRoutePoint[];
  /** Start/end seconds for progressive route draw-on. */
  routeStartSec?: number;
  routeEndSec?: number;
  /** Optional glowing data pillar markers on terrain. */
  markers?: MapMarkerSpec[];
  /** Optional time (sec) to sweep open the front geological/bathymetric cross-section. */
  sliceAtSec?: number;
  /** Add built-in raking sun + fill light (set false when using WorldAtmosphere3D to avoid double lighting). Default true. */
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

function defaultRelief(x: number, z: number, seed: number, reliefScale: number): number {
  let h = 0;
  let amp = 0.55;
  let freq = 0.22;
  for (let i = 0; i < 4; i++) {
    h += (vnoise2(x * freq + 12, z * freq + 19, seed + i * 31) - 0.42) * amp;
    amp *= 0.48;
    freq *= 2.05;
  }
  const dist = Math.hypot(x * 0.85, z * 0.95);
  const ridge = Math.exp(-dist * dist * 0.042) * 1.15;
  return (h + ridge) * reliefScale;
}

export const HubzMapDive3D: React.FC<HubzMapDive3DProps> = ({
  size = 18,
  segments = 72,
  seed = 77,
  reliefScale = 2.6,
  seaLevel = 0.15,
  heightFn,
  routePoints,
  routeStartSec = 1.0,
  routeEndSec = 4.2,
  markers = [],
  sliceAtSec,
  includeLights = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sec = frame / fps;

  const sampleH = useMemo(
    () => heightFn ?? ((x: number, z: number) => defaultRelief(x, z, seed, reliefScale)),
    [heightFn, seed, reliefScale]
  );

  // 1. Sculpted terrain mesh with elevation + bathymetry vertex colors
  const terrainGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(size, size, segments, segments);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const deepSea = new THREE.Color("#0B1D2B");
    const shallowSea = new THREE.Color("#1A555C");
    const coastSand = new THREE.Color("#A68D67");
    const lowHill = new THREE.Color("#365439");
    const highRock = new THREE.Color("#5A4A3D");
    const peak = new THREE.Color("#9B8669");
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = sampleH(x, z);
      pos.setY(i, h);
      if (h < seaLevel) {
        const depth = clamp((seaLevel - h) / 1.4);
        c.copy(shallowSea).lerp(deepSea, depth);
      } else {
        const elev = clamp((h - seaLevel) / Math.max(0.5, reliefScale * 0.95));
        if (elev < 0.14) c.copy(coastSand).lerp(lowHill, elev / 0.14);
        else if (elev < 0.65) c.copy(lowHill).lerp(highRock, (elev - 0.14) / 0.51);
        else c.copy(highRock).lerp(peak, (elev - 0.65) / 0.35);
        // Subtle topographic contour lines every 0.45 elevation units for crisp map legibility
        const contour = Math.abs(((h - seaLevel) / 0.45) - Math.round((h - seaLevel) / 0.45));
        if (contour < 0.045) c.multiplyScalar(0.74);
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [size, segments, sampleH, seaLevel, reliefScale]);

  useEffect(() => () => terrainGeo.dispose(), [terrainGeo]);

  // 2. Geological Cross-Section Front Wall (z = +size * 0.22 when sliced open)
  const sliceZ = size * 0.22;
  const sliceProg = sliceAtSec !== undefined ? eo(clamp((sec - sliceAtSec) / 1.1)) : 0;

  const crossSectionGeo = useMemo(() => {
    const cols = segments;
    const baseY = -2.2;
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const rockTop = new THREE.Color("#8B765D");
    const rockMid = new THREE.Color("#4B4239");
    const rockDeep = new THREE.Color("#262220");
    const c = new THREE.Color();

    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const x = -size / 2 + u * size;
      const topY = sampleH(x, sliceZ);
      const midY = (topY + baseY) * 0.52;

      positions.push(x, topY, sliceZ, x, midY, sliceZ, x, baseY, sliceZ);
      c.copy(rockTop);
      colors.push(c.r, c.g, c.b);
      c.copy(rockMid);
      colors.push(c.r, c.g, c.b);
      c.copy(rockDeep);
      colors.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < cols; i++) {
      const a = i * 3;
      const b = (i + 1) * 3;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
      indices.push(a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, [size, segments, sampleH, sliceZ]);

  useEffect(() => () => crossSectionGeo.dispose(), [crossSectionGeo]);

  // 3. Glowing Amber Data Route Ribbon + Dark Casing + Traveling Pulse Head
  const routeProg = eo(clamp((sec - routeStartSec) / Math.max(0.2, routeEndSec - routeStartSec)));
  const routeData = useMemo(() => {
    if (!routePoints || routePoints.length < 2) return null;
    const pts3 = routePoints.map((p) => {
      const y = Math.max(seaLevel, sampleH(p.x, p.z)) + 0.14;
      return new THREE.Vector3(p.x, y, p.z);
    });
    const curve = new THREE.CatmullRomCurve3(pts3);
    const full = new THREE.TubeGeometry(curve, 96, 0.085, 8, false);
    const casing = new THREE.TubeGeometry(curve, 96, 0.13, 8, false);
    return { curve, full, casing };
  }, [routePoints, sampleH, seaLevel]);

  useEffect(() => {
    return () => {
      routeData?.full.dispose();
      routeData?.casing.dispose();
    };
  }, [routeData]);

  const headPos = useMemo(() => {
    if (!routeData || routeProg <= 0.01) return null;
    return routeData.curve.getPointAt(clamp(routeProg, 0.001, 0.999));
  }, [routeData, routeProg]);

  if (routeData) {
    const totalIdx = routeData.full.index ? routeData.full.index.count : 0;
    routeData.full.setDrawRange(0, Math.floor(totalIdx * routeProg));
    const caseIdx = routeData.casing.index ? routeData.casing.index.count : 0;
    routeData.casing.setDrawRange(0, Math.floor(caseIdx * routeProg));
  }

  return (
    <group>
      {/* Low raking warm sun (~20 deg elevation) so 3D terrain relief pops */}
      {includeLights && (
        <>
          <directionalLight position={[16, 6.2, -10]} intensity={2.4} color="#FFD7A6" castShadow />
          <hemisphereLight args={["#9BC2DD", "#202A33", 0.52]} />
        </>
      )}

      {/* Sculpted Relief Terrain */}
      <mesh geometry={terrainGeo} receiveShadow castShadow>
        <meshStandardMaterial vertexColors roughness={0.88} metalness={0.04} />
      </mesh>

      {/* Depth-Shaded Translucent Sea Plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, seaLevel, 0]} receiveShadow>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial color="#143D4D" roughness={0.22} metalness={0.18} transparent opacity={0.82} />
      </mesh>

      {/* Animated Cross-Section Striated Bedrock Wall */}
      {sliceProg > 0.01 && (
        <mesh geometry={crossSectionGeo} position={[0, (1 - sliceProg) * -2.2, 0]}>
          <meshStandardMaterial vertexColors roughness={0.92} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Glowing Amber Route + Offset Dark Casing + Bright Traveling Head */}
      {routeData && routeProg > 0.01 && (
        <group>
          <mesh geometry={routeData.casing} position={[0, -0.075, 0]}>
            <meshBasicMaterial color="#1B1612" />
          </mesh>
          <mesh geometry={routeData.full} position={[0, 0.02, 0]}>
            <meshBasicMaterial color="#FFB84D" toneMapped={false} />
          </mesh>
          {headPos && (
            <mesh position={[headPos.x, headPos.y + 0.04, headPos.z]}>
              <sphereGeometry args={[0.24, 16, 16]} />
              <meshBasicMaterial color="#FFF0C2" toneMapped={false} />
            </mesh>
          )}
        </group>
      )}

      {/* Stacked Data Pillars on Map */}
      {markers.map((m, idx) => {
        const baseY = Math.max(seaLevel, sampleH(m.x, m.z));
        const h = (m.height ?? 1.8) * eo(clamp((sec - (routeStartSec + 0.35 * idx)) / 0.65));
        if (h <= 0.02) return null;
        return (
          <mesh key={idx} position={[m.x, baseY + h / 2, m.z]} castShadow>
            <boxGeometry args={[0.42, h, 0.42]} />
            <meshStandardMaterial
              color={m.color ?? "#FFA63D"}
              emissive={m.color ?? "#FFA63D"}
              emissiveIntensity={0.45}
              roughness={0.35}
            />
          </mesh>
        );
      })}
    </group>
  );
};
