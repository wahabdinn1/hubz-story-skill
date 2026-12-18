/**
 * Hubz Story v6 — Lemo-Class 3D World & Post-Processing Module (`Hubz3DWorlds.tsx`)
 *
 * Reusable, episode-adaptable 3D cinema primitives for Season 2 History & Science:
 * - `WORLD_MOOD_PRESETS`: 7 tunable lighting/fog/grade presets (desert, volcano, monochrome, ocean, cosmic, editorial, night-hill)
 * - `useProceduralPBRTextures`: deterministic seeded albedo + normal + roughness maps (0 external credits)
 * - `WorldAtmosphere3D`: PMREM RoomEnvironment IBL + Sky Backlight Dome + FogExp2 + 2048px 3-point rig + mist
 * - `LemoPostFX3D`: MIT port of lemo-opuscar/core/three/post.js (MSAA 4x HalfFloat + GTAO + anti-bleed spiral DoF + Bloom + linear grade/grain + OutputPass)
 * - `Stickman3D`: native 3D White-Glove Stickman that shares shadows, GTAO, rim light, and fog with the 3D world
 * - `SteppedMasonryPyramid3D`: instanced bevelled staggered-block 3D monument builder
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { Pass, FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// ============================================================================
// 1. Episode-Adaptable World Mood Presets
// ============================================================================

export type WorldMoodKey =
  | "desert-monument"
  | "volcanic-ash"
  | "deep-monochrome"
  | "abyss-ocean"
  | "cosmic-void"
  | "clean-editorial"
  | "night-hill"
  | "kos-night-horror"
  | "comedy-bright"
  | "drama-dusk-warm"
  | "mist-road-night";

export interface WorldMoodPreset {
  skyTop: string;
  skyHorizon: string;
  skyBacklight: string;
  backlightDir: [number, number, number];
  fogColor: string;
  fogDensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPos: [number, number, number];
  fillSky: string;
  fillGround: string;
  fillIntensity: number;
  rimColor: string;
  rimIntensity: number;
  rimPos: [number, number, number];
  envIntensity: number;
  mistColor: string;
  mistOpacity: number;
  aoAmt: number;
  bloomStrength: number;
  bloomThreshold: number;
  warm: number;
  contrast: number;
  sat: number;
  vignette: number;
  grain: number;
}

export const WORLD_MOOD_PRESETS: Record<WorldMoodKey, WorldMoodPreset> = {
  "desert-monument": {
    skyTop: "#0E162B",
    skyHorizon: "#C2753B",
    skyBacklight: "#FFD98E",
    backlightDir: [0.35, 0.16, -0.92],
    fogColor: "#6F5445",
    fogDensity: 0.022,
    keyColor: "#FFD79E",
    keyIntensity: 1.85,
    keyPos: [12, 11, 6],
    fillSky: "#6882B2",
    fillGround: "#4A3525",
    fillIntensity: 0.42,
    rimColor: "#FFBA52",
    rimIntensity: 1.25,
    rimPos: [-10, 7, -12],
    envIntensity: 0.36,
    mistColor: "#D8AE7E",
    mistOpacity: 0.24,
    aoAmt: 0.78,
    bloomStrength: 0.14,
    bloomThreshold: 1.32,
    warm: 0.24,
    contrast: 0.24,
    sat: 1.06,
    vignette: 0.38,
    grain: 0.022,
  },
  "volcanic-ash": {
    skyTop: "#121318",
    skyHorizon: "#5A382C",
    skyBacklight: "#FF7838",
    backlightDir: [0.0, 0.28, -0.95],
    fogColor: "#3D393B",
    fogDensity: 0.032,
    keyColor: "#D8D2CE",
    keyIntensity: 2.1,
    keyPos: [9, 13, 7],
    fillSky: "#5A5C66",
    fillGround: "#2C1D18",
    fillIntensity: 0.55,
    rimColor: "#FF6A2B",
    rimIntensity: 2.8,
    rimPos: [0, 6, -13],
    envIntensity: 0.45,
    mistColor: "#7A716E",
    mistOpacity: 0.34,
    aoAmt: 0.85,
    bloomStrength: 0.34,
    bloomThreshold: 1.02,
    warm: 0.14,
    contrast: 0.32,
    sat: 0.88,
    vignette: 0.44,
    grain: 0.03,
  },
  "deep-monochrome": {
    skyTop: "#4B4E54",
    skyHorizon: "#B4B7BC",
    skyBacklight: "#F5F7FA",
    backlightDir: [0.22, 0.35, -0.91],
    fogColor: "#8C9096",
    fogDensity: 0.028,
    keyColor: "#E8ECF2",
    keyIntensity: 2.3,
    keyPos: [7, 14, 9],
    fillSky: "#A6ACB5",
    fillGround: "#222428",
    fillIntensity: 0.65,
    rimColor: "#FFFFFF",
    rimIntensity: 2.4,
    rimPos: [-5, 9, -12],
    envIntensity: 0.52,
    mistColor: "#B7BCC2",
    mistOpacity: 0.36,
    aoAmt: 0.88,
    bloomStrength: 0.2,
    bloomThreshold: 1.25,
    warm: 0.0,
    contrast: 0.38,
    sat: 0.12,
    vignette: 0.42,
    grain: 0.032,
  },
  "abyss-ocean": {
    skyTop: "#09111E",
    skyHorizon: "#23435C",
    skyBacklight: "#9BD3FF",
    backlightDir: [-0.25, 0.32, -0.91],
    fogColor: "#1B3347",
    fogDensity: 0.03,
    keyColor: "#A9D3F5",
    keyIntensity: 2.3,
    keyPos: [-8, 12, 7],
    fillSky: "#396182",
    fillGround: "#0D1824",
    fillIntensity: 0.58,
    rimColor: "#7FD1FF",
    rimIntensity: 2.5,
    rimPos: [6, 7, -12],
    envIntensity: 0.58,
    mistColor: "#638BA8",
    mistOpacity: 0.3,
    aoAmt: 0.82,
    bloomStrength: 0.28,
    bloomThreshold: 1.1,
    warm: -0.18,
    contrast: 0.28,
    sat: 0.94,
    vignette: 0.44,
    grain: 0.024,
  },
  "cosmic-void": {
    skyTop: "#03050C",
    skyHorizon: "#0B1328",
    skyBacklight: "#FFD76A",
    backlightDir: [0.15, 0.12, -0.98],
    fogColor: "#040710",
    fogDensity: 0.004,
    keyColor: "#FFF2D6",
    keyIntensity: 3.1,
    keyPos: [10, 8, 9],
    fillSky: "#29407A",
    fillGround: "#0A0E1B",
    fillIntensity: 0.38,
    rimColor: "#5CC8FF",
    rimIntensity: 2.6,
    rimPos: [-10, 5, -10],
    envIntensity: 0.42,
    mistColor: "#284A7A",
    mistOpacity: 0.0,
    aoAmt: 0.65,
    bloomStrength: 0.48,
    bloomThreshold: 0.92,
    warm: 0.05,
    contrast: 0.25,
    sat: 1.12,
    vignette: 0.32,
    grain: 0.016,
  },
  "clean-editorial": {
    skyTop: "#1F263A",
    skyHorizon: "#3F4B66",
    skyBacklight: "#FFF5DD",
    backlightDir: [0.3, 0.45, -0.84],
    fogColor: "#2B3347",
    fogDensity: 0.014,
    keyColor: "#FFF6E5",
    keyIntensity: 1.75,
    keyPos: [8, 12, 10],
    fillSky: "#9BB0D4",
    fillGround: "#3B3942",
    fillIntensity: 0.45,
    rimColor: "#FFD700",
    rimIntensity: 1.10,
    rimPos: [-8, 8, -9],
    envIntensity: 0.40,
    mistColor: "#53607E",
    mistOpacity: 0.12,
    aoAmt: 0.72,
    bloomStrength: 0.12,
    bloomThreshold: 1.38,
    warm: 0.08,
    contrast: 0.16,
    sat: 1.04,
    vignette: 0.26,
    grain: 0.014,
  },
  // Moonlit outdoor night: cool 3-point rig, low valley haze, dark sky kept by
  // the stage's own dome. The #1 quality jump for night exteriors — it supplies
  // the shadow-casting key that finally grounds characters on the ground plane.
  "night-hill": {
    skyTop: "#03060F",
    skyHorizon: "#0A1730",
    skyBacklight: "#C9DCFF",
    backlightDir: [-0.32, 0.4, -0.86],
    fogColor: "#081226",
    fogDensity: 0.008,
    keyColor: "#B9CCF0",
    keyIntensity: 2.45,
    keyPos: [-6.5, 10, 6.5],
    fillSky: "#2C4A78",
    fillGround: "#0A1410",
    fillIntensity: 0.34,
    rimColor: "#7FB2FF",
    rimIntensity: 1.7,
    rimPos: [7, 5.5, -9],
    envIntensity: 0.22,
    mistColor: "#4E6E9C",
    mistOpacity: 0.10,
    aoAmt: 0.85,
    bloomStrength: 0.36,
    bloomThreshold: 1.02,
    warm: -0.06,
    contrast: 0.30,
    sat: 1.05,
    vignette: 0.42,
    grain: 0.026,
  },
  "kos-night-horror": {
    skyTop: "#02060B",
    skyHorizon: "#0A1922",
    skyBacklight: "#D6A84E",
    backlightDir: [0.0, 0.38, -0.92],
    fogColor: "#061116",
    fogDensity: 0.022,
    keyColor: "#F5C469",
    keyIntensity: 1.75,
    keyPos: [-3.5, 6.8, 4.5],
    fillSky: "#13323B",
    fillGround: "#080B10",
    fillIntensity: 0.24,
    rimColor: "#3B82A6",
    rimIntensity: 2.2,
    rimPos: [6, 4.5, -8],
    envIntensity: 0.16,
    mistColor: "#26474F",
    mistOpacity: 0.16,
    aoAmt: 0.90,
    bloomStrength: 0.38,
    bloomThreshold: 0.95,
    warm: -0.08,
    contrast: 0.38,
    sat: 0.82,
    vignette: 0.58,
    grain: 0.036,
  },
  "comedy-bright": {
    skyTop: "#2A72C8",
    skyHorizon: "#9CE0FF",
    skyBacklight: "#FFFBEB",
    backlightDir: [0.35, 0.55, -0.76],
    fogColor: "#DDF2FF",
    fogDensity: 0.005,
    keyColor: "#FFF9E8",
    keyIntensity: 2.05,
    keyPos: [8, 13, 9],
    fillSky: "#BAE6FD",
    fillGround: "#A68B6B",
    fillIntensity: 0.52,
    rimColor: "#FFD700",
    rimIntensity: 1.10,
    rimPos: [-8, 8, -9],
    envIntensity: 0.46,
    mistColor: "#FFFFFF",
    mistOpacity: 0.05,
    aoAmt: 0.62,
    bloomStrength: 0.16,
    bloomThreshold: 1.38,
    warm: 0.10,
    contrast: 0.18,
    sat: 1.14,
    vignette: 0.20,
    grain: 0.012,
  },
  "drama-dusk-warm": {
    skyTop: "#131936",
    skyHorizon: "#C46D3B",
    skyBacklight: "#FFD394",
    backlightDir: [-0.30, 0.22, -0.92],
    fogColor: "#2B2638",
    fogDensity: 0.016,
    keyColor: "#FFCC88",
    keyIntensity: 2.55,
    keyPos: [-7, 9, 7],
    fillSky: "#3E568A",
    fillGround: "#291D1A",
    fillIntensity: 0.52,
    rimColor: "#FFA952",
    rimIntensity: 2.1,
    rimPos: [8, 6, -10],
    envIntensity: 0.45,
    mistColor: "#B3846B",
    mistOpacity: 0.18,
    aoAmt: 0.78,
    bloomStrength: 0.28,
    bloomThreshold: 1.08,
    warm: 0.20,
    contrast: 0.24,
    sat: 0.96,
    vignette: 0.38,
    grain: 0.020,
  },
  "mist-road-night": {
    skyTop: "#03050A",
    skyHorizon: "#101B29",
    skyBacklight: "#B4CCE8",
    backlightDir: [0.18, 0.32, -0.93],
    fogColor: "#0E1824",
    fogDensity: 0.036,
    keyColor: "#CFE0F5",
    keyIntensity: 2.05,
    keyPos: [6, 9, 6],
    fillSky: "#243B59",
    fillGround: "#0B1114",
    fillIntensity: 0.28,
    rimColor: "#6BA8E8",
    rimIntensity: 2.2,
    rimPos: [-7, 5, -9],
    envIntensity: 0.20,
    mistColor: "#667D99",
    mistOpacity: 0.28,
    aoAmt: 0.86,
    bloomStrength: 0.40,
    bloomThreshold: 0.96,
    warm: -0.14,
    contrast: 0.34,
    sat: 0.84,
    vignette: 0.52,
    grain: 0.032,
  },
};

// ============================================================================
// 2. Deterministic Seeded Procedural PBR Textures (Albedo + Normal + Roughness)
// ============================================================================

export type ProceduralPBRKind =
  | "stone-masonry"
  | "sandstone"
  | "limestone-monolith"
  | "desert-sand"
  | "basalt-rock"
  | "wet-stone"
  | "brushed-metal"
  | "water-ripples"
  | "woven-fabric";

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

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

function tileHash(x: number, y: number, period: number, seed: number): number {
  const xi = ((x % period) + period) % period;
  const yi = ((y % period) + period) % period;
  let n = Math.imul(xi, 374761393) + Math.imul(yi, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function tileValueNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = tileHash(x0, y0, freq, seed);
  const n10 = tileHash(x0 + 1, y0, freq, seed);
  const n01 = tileHash(x0, y0 + 1, freq, seed);
  const n11 = tileHash(x0 + 1, y0 + 1, freq, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += tileValueNoise(u, v, freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export function createProceduralPBRTextures(
  kind: ProceduralPBRKind,
  options?: {
    size?: number;
    seed?: number;
    repeat?: [number, number];
    baseColor?: string;
    normalStrength?: number;
  }
): PBRTextureSet {
  const size = options?.size ?? 256;
  const seed = options?.seed ?? 1337;
  const repeat = options?.repeat ?? [1, 1];
  const normalStrength = options?.normalStrength ?? 2.6;

  const base = new THREE.Color(
    options?.baseColor ??
      (kind === "sandstone" || kind === "limestone-monolith"
        ? "#D4B382"
        : kind === "desert-sand"
          ? "#C49A66"
          : kind === "stone-masonry"
            ? "#8E8A82"
            : kind === "wet-stone"
              ? "#4A4D52"
              : kind === "basalt-rock"
                ? "#3B393E"
                : kind === "brushed-metal"
                  ? "#B5BCC7"
                  : kind === "woven-fabric"
                    ? "#8C5A3C"
                    : "#1E4B68")
  );

  const height = new Float32Array(size * size);
  const albedoCanvas = document.createElement("canvas");
  const normalCanvas = document.createElement("canvas");
  const roughCanvas = document.createElement("canvas");
  albedoCanvas.width = normalCanvas.width = roughCanvas.width = size;
  albedoCanvas.height = normalCanvas.height = roughCanvas.height = size;

  const aCtx = albedoCanvas.getContext("2d")!;
  const nCtx = normalCanvas.getContext("2d")!;
  const rCtx = roughCanvas.getContext("2d")!;
  const aImg = aCtx.createImageData(size, size);
  const nImg = nCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p = idx * 4;
      let h = 0.5;
      let shade = 1.0;
      let rough = 0.82;

      if (kind === "stone-masonry" || kind === "sandstone") {
        const rows = kind === "sandstone" ? 6 : 8;
        const cols = kind === "sandstone" ? 3 : 4;
        const rowF = v * rows;
        const row = Math.floor(rowF);
        const fy = rowF - row;
        const colF = u * cols + (row % 2 === 1 ? 0.5 : 0.0);
        const col = Math.floor(colF);
        const fx = colF - col;

        const blockHash = tileHash(col, row, cols * 2, seed + 17);
        const grain = tileFbm(u, v, 8, 4, seed);
        const strata = kind === "sandstone" ? Math.sin((v * 26 + grain * 2.2) * Math.PI) * 0.06 : 0;

        // Bevelled mortar joints
        const edgeX = Math.min(fx, 1 - fx);
        const edgeY = Math.min(fy, 1 - fy);
        const mortarW = kind === "sandstone" ? 0.045 : 0.055;
        const bevelW = 0.11;
        const mortarMask = Math.min(
          Math.min(1, Math.max(0, (edgeX - mortarW * 0.45) / bevelW)),
          Math.min(1, Math.max(0, (edgeY - mortarW * 0.55) / bevelW))
        );

        h = mortarMask * (0.62 + grain * 0.34 + strata) + (1 - mortarMask) * (0.14 + grain * 0.12);
        shade = (0.82 + blockHash * 0.24 + (grain - 0.5) * 0.26 + strata) * (0.58 + 0.42 * mortarMask);
        rough = mortarMask > 0.4 ? 0.72 + (1 - grain) * 0.22 : 0.96;
      } else if (kind === "limestone-monolith") {
        const broad = tileFbm(u, v, 5, 4, seed);
        const fine = tileFbm(u, v, 18, 3, seed + 61);
        const strata = Math.sin((v * 14 + broad * 1.8) * Math.PI) * 0.08;
        const chisel = Math.sin((u * 42 + v * 12 + fine * 2.0) * Math.PI) * 0.025;
        h = 0.52 + (broad - 0.5) * 0.42 + (fine - 0.5) * 0.22 + strata + chisel;
        shade = 0.84 + (broad - 0.5) * 0.26 + (fine - 0.5) * 0.14 + strata * 0.9;
        rough = 0.76 + (1 - fine) * 0.18;
      } else if (kind === "desert-sand") {
        const dune = Math.sin((v * 10 + tileFbm(u, v, 4, 3, seed) * 1.4) * Math.PI * 2) * 0.24;
        const grain = tileFbm(u, v, 24, 3, seed + 33);
        h = 0.5 + dune + (grain - 0.5) * 0.16;
        shade = 0.88 + dune * 0.22 + (grain - 0.5) * 0.12;
        rough = 0.86 + (1 - grain) * 0.12;
      } else if (kind === "basalt-rock" || kind === "wet-stone") {
        const n1 = tileFbm(u, v, 6, 4, seed);
        const n2 = tileFbm(u, v, 16, 3, seed + 41);
        const ridge = 1.0 - Math.abs(n1 * 2.0 - 1.0);
        h = ridge * 0.65 + n2 * 0.35;
        shade = 0.68 + h * 0.52;
        if (kind === "wet-stone") {
          const wetPatch = tileFbm(u, v, 4, 3, seed + 88);
          const isWet = wetPatch > 0.48 ? (wetPatch - 0.48) / 0.52 : 0;
          shade *= 1.0 - isWet * 0.32;
          rough = 0.82 - isWet * 0.64;
        } else {
          rough = 0.68 + (1 - ridge) * 0.28;
        }
      } else if (kind === "brushed-metal") {
        const streak = tileFbm(u * 0.25, v * 3.0, 12, 3, seed);
        const micro = tileValueNoise(u, v, 32, seed + 55);
        h = streak * 0.75 + micro * 0.25;
        shade = 0.85 + (streak - 0.5) * 0.28;
        rough = 0.24 + (1 - streak) * 0.22;
      } else if (kind === "woven-fabric") {
        // Plain weave: each cell shows one thread running over the other.
        const threads = 22;
        const wx = u * threads, wy = v * threads;
        const cx = Math.floor(wx), cy = Math.floor(wy);
        const fx = wx - cx, fy = wy - cy;
        const roundX = Math.sqrt(Math.max(0, 1 - Math.pow(2 * fx - 1, 2)));
        const roundY = Math.sqrt(Math.max(0, 1 - Math.pow(2 * fy - 1, 2)));
        const fuzz = tileValueNoise(u, v, 64, seed + 9);
        h = (((cx + cy) & 1) === 0 ? 0.36 * roundX : 0.36 * roundY) + 0.5 + (fuzz - 0.5) * 0.05;
        shade = 0.84 + (h - 0.5) * 0.5 + (fuzz - 0.5) * 0.12;
        rough = 0.94 - (h - 0.5) * 0.14;
      } else {
        // water-ripples
        const w1 = Math.sin((u * 6 + tileFbm(u, v, 4, 3, seed) * 0.7) * Math.PI * 2);
        const w2 = Math.cos((v * 8 - tileFbm(u, v, 6, 3, seed + 13) * 0.6) * Math.PI * 2);
        h = 0.5 + (w1 * 0.24 + w2 * 0.18);
        shade = 0.8 + h * 0.35;
        rough = 0.08 + (1 - h) * 0.14;
      }

      height[idx] = Math.max(0, Math.min(1, h));
      aImg.data[p] = Math.min(255, Math.max(0, Math.round(base.r * 255 * shade)));
      aImg.data[p + 1] = Math.min(255, Math.max(0, Math.round(base.g * 255 * shade)));
      aImg.data[p + 2] = Math.min(255, Math.max(0, Math.round(base.b * 255 * shade)));
      aImg.data[p + 3] = 255;

      const rv = Math.min(255, Math.max(0, Math.round(rough * 255)));
      rImg.data[p] = rv;
      rImg.data[p + 1] = rv;
      rImg.data[p + 2] = rv;
      rImg.data[p + 3] = 255;
    }
  }

  // Sobel height -> tangent-space normal map
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx =
        (height[ym * size + xp] + 2 * height[y * size + xp] + height[yp * size + xp]) -
        (height[ym * size + xm] + 2 * height[y * size + xm] + height[yp * size + xm]);
      const dy =
        (height[yp * size + xm] + 2 * height[yp * size + x] + height[yp * size + xp]) -
        (height[ym * size + xm] + 2 * height[ym * size + x] + height[ym * size + xp]);
      let nx = -dx * normalStrength;
      let ny = -dy * normalStrength;
      let nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const p = (y * size + x) * 4;
      nImg.data[p] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const map = configure(albedoCanvas, true);
  const normalMap = configure(normalCanvas, false);
  const roughnessMap = configure(roughCanvas, false);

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

export function useProceduralPBRTextures(
  kind: ProceduralPBRKind,
  options?: {
    size?: number;
    seed?: number;
    repeat?: [number, number];
    baseColor?: string;
    normalStrength?: number;
  }
): PBRTextureSet {
  const rx = options?.repeat?.[0] ?? 1;
  const ry = options?.repeat?.[1] ?? 1;
  const size = options?.size ?? 256;
  const seed = options?.seed ?? 1337;
  const baseColor = options?.baseColor ?? "";
  const normalStrength = options?.normalStrength ?? 2.6;

  const set = useMemo(
    () =>
      createProceduralPBRTextures(kind, {
        size,
        seed,
        repeat: [rx, ry],
        baseColor: baseColor || undefined,
        normalStrength,
      }),
    [kind, size, seed, rx, ry, baseColor, normalStrength]
  );

  useEffect(() => () => set.dispose(), [set]);
  return set;
}

// ============================================================================
// 3. WorldAtmosphere3D (PMREM IBL + Backlight Sky Dome + Fog + 3-Point Rig)
//
// ⚠ This component IS the light rig: 2048px shadow-casting key, rim, hemisphere
// fill and IBL. Never mount a second manual rig (directionalLight / pointLight
// practical / RoomHemisphereBounce) alongside it — the doubled diffuse pushes
// skin and white props past the bloom threshold and they glow. Gate the legacy
// rig behind `look === "base"` and keep only the motivated practical, dimmed.
// ============================================================================

const SKY_DOME_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_DOME_FRAG = /* glsl */ `
  varying vec3 vWorldDir;
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uBacklightColor;
  uniform vec3 uBacklightDir;
  uniform float uBacklightPower;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y * 2.45 + 0.04, 0.0, 1.0);
    vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.58));

    // Soft atmospheric cloud-break glow behind hero silhouettes
    float sunDot = max(dot(dir, normalize(uBacklightDir)), 0.0);
    float halo = pow(sunDot, 5.0) * 0.38 + pow(sunDot, 22.0) * 0.62;
    col += uBacklightColor * halo * uBacklightPower;

    gl_FragColor = vec4(col, 1.0);
  }
`;

function createSoftMistTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const dx = (u - 0.5) * 2.0;
      const dy = (v - 0.5) * 2.0;
      const radial = Math.max(0, 1.0 - (dx * dx * 0.7 + dy * dy * 1.3));
      const n = tileFbm(u, v, 4, 3, 919);
      const a = Math.max(0, Math.min(1, radial * radial * (0.45 + n * 0.85)));
      const p = (y * size + x) * 4;
      img.data[p] = 255;
      img.data[p + 1] = 255;
      img.data[p + 2] = 255;
      img.data[p + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export interface WorldAtmosphere3DProps {
  preset?: WorldMoodKey;
  overrides?: Partial<WorldMoodPreset>;
  showSkyDome?: boolean;
  showMist?: boolean;
  backlightPower?: number;
  shadowExtent?: number;
}

export const WorldAtmosphere3D: React.FC<WorldAtmosphere3DProps> = ({
  preset = "desert-monument",
  overrides,
  showSkyDome = true,
  showMist = true,
  backlightPower = 0.85,
  shadowExtent = 16,
}) => {
  const { gl, scene } = useThree();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const cfg: WorldMoodPreset = useMemo(
    () => ({ ...WORLD_MOOD_PRESETS[preset], ...(overrides ?? {}) }),
    [preset, overrides]
  );

  // PMREM RoomEnvironment IBL
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    const prevEnv = scene.environment;
    const prevInt = scene.environmentIntensity;
    scene.environment = envRT.texture;
    scene.environmentIntensity = cfg.envIntensity;
    roomEnv.dispose();
    return () => {
      scene.environment = prevEnv;
      scene.environmentIntensity = prevInt;
      envRT.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, cfg.envIntensity]);

  // Exponential Atmospheric Fog
  useEffect(() => {
    const prevFog = scene.fog;
    scene.fog = cfg.fogDensity > 0 ? new THREE.FogExp2(cfg.fogColor, cfg.fogDensity) : null;
    return () => {
      scene.fog = prevFog;
    };
  }, [scene, cfg.fogColor, cfg.fogDensity]);

  const skyUniforms = useMemo(
    () => ({
      uTopColor: { value: new THREE.Color(cfg.skyTop) },
      uHorizonColor: { value: new THREE.Color(cfg.skyHorizon) },
      uBacklightColor: { value: new THREE.Color(cfg.skyBacklight) },
      uBacklightDir: { value: new THREE.Vector3(...cfg.backlightDir).normalize() },
      uBacklightPower: { value: backlightPower },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  skyUniforms.uTopColor.value.set(cfg.skyTop);
  skyUniforms.uHorizonColor.value.set(cfg.skyHorizon);
  skyUniforms.uBacklightColor.value.set(cfg.skyBacklight);
  skyUniforms.uBacklightDir.value.set(...cfg.backlightDir).normalize();
  skyUniforms.uBacklightPower.value = backlightPower;

  const mistTex = useMemo(() => createSoftMistTexture(), []);
  useEffect(() => () => mistTex.dispose(), [mistTex]);

  return (
    <group>
      {showSkyDome && (
        <mesh scale={[75, 75, 75]} frustumCulled={false}>
          <sphereGeometry args={[1, 32, 20]} />
          <shaderMaterial
            vertexShader={SKY_DOME_VERT}
            fragmentShader={SKY_DOME_FRAG}
            uniforms={skyUniforms}
            side={THREE.BackSide}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      )}

      {/* 3-Point Cinema Lighting Rig */}
      <hemisphereLight args={[cfg.fillSky, cfg.fillGround, cfg.fillIntensity]} />
      <directionalLight
        position={cfg.keyPos}
        intensity={cfg.keyIntensity}
        color={cfg.keyColor}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-camera-near={1}
        shadow-camera-far={48}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
      />
      <directionalLight position={cfg.rimPos} intensity={cfg.rimIntensity} color={cfg.rimColor} />

      {/* Low Volumetric Mist Planes (depth-layered drifting haze) */}
      {showMist && cfg.mistOpacity > 0.01 && (
        <group>
          {[
            { z: -4.5, y: 0.7, w: 24, h: 4.2, speed: 0.24, op: 0.75 },
            { z: -10.5, y: 1.5, w: 34, h: 6.2, speed: -0.18, op: 1.0 },
            { z: -17.5, y: 2.3, w: 46, h: 8.5, speed: 0.14, op: 0.85 },
          ].map((layer, idx) => (
            <mesh
              key={idx}
              position={[Math.sin(t * layer.speed + idx * 1.9) * 1.4, layer.y, layer.z]}
              renderOrder={2}
            >
              <planeGeometry args={[layer.w, layer.h]} />
              <meshBasicMaterial
                map={mistTex}
                color={cfg.mistColor}
                transparent
                opacity={cfg.mistOpacity * layer.op}
                depthWrite={false}
                fog={false}
              />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
};

// ============================================================================
// 4. LemoPostFX3D (MIT Port of lemo-opuscar/core/three/post.js)
// ============================================================================

const COC_SHADER = {
  uniforms: {
    tColor: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    tAO: { value: null as THREE.Texture | null },
    aoAmt: { value: 0.78 },
    aoDebug: { value: 0.0 },
    focus: { value: 6.5 },
    aper: { value: 2.2 },
    maxCoc: { value: 8.0 },
    near: { value: 0.1 },
    far: { value: 120.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>
    varying vec2 vUv;
    uniform sampler2D tColor, tDepth, tAO;
    uniform float aoAmt, aoDebug, focus, aper, maxCoc, near, far;

    void main() {
      float d = texture2D(tDepth, vUv).x;
      float z = max(0.05, -perspectiveDepthToViewZ(d, near, far));
      float c = clamp(aper * (1.0 / max(0.1, focus) - 1.0 / z), -maxCoc, maxCoc);
      vec3 col = texture2D(tColor, vUv).rgb;
      if (aoAmt > 0.001) {
        float ao = texture2D(tAO, vUv).r;
        col *= mix(1.0, pow(clamp(ao, 0.0, 1.0), 1.55), aoAmt);
      }
      if (aoDebug > 0.5) {
        float ao = texture2D(tAO, vUv).r;
        col = vec3(pow(clamp(ao, 0.0, 1.0), 1.55));
        c = 0.0;
      }
      gl_FragColor = vec4(col, c);
    }
  `,
};

function makeGatherShader(samples: number) {
  return {
    uniforms: {
      tIn: { value: null as THREE.Texture | null },
      res: { value: new THREE.Vector2(1080, 1920) },
      maxCoc: { value: 8.0 },
    },
    vertexShader: COC_SHADER.vertexShader,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tIn;
      uniform vec2 res;
      uniform float maxCoc;

      void main() {
        vec4 c0 = texture2D(tIn, vUv);
        float a0 = abs(c0.a);
        if (maxCoc < 0.5) {
          gl_FragColor = vec4(c0.rgb, 1.0);
          return;
        }
        vec3 acc = c0.rgb / (a0 * a0 + 1.0);
        float wsum = 1.0 / (a0 * a0 + 1.0);
        const int N = ${samples};
        for (int i = 0; i < N; i++) {
          float r = maxCoc * sqrt((float(i) + 0.5) / float(N));
          float th = float(i) * 2.3999632;
          vec2 off = vec2(cos(th), sin(th)) * r / res;
          vec4 s = texture2D(tIn, vUv + off);
          float sa = abs(s.a);
          // Anti-bleed guard: background cannot blur over sharper foreground
          if (s.a > c0.a) sa = min(sa, max(a0, 0.0));
          float w = smoothstep(r - 1.5, r + 0.5, sa) / (sa * sa + 1.0);
          acc += s.rgb * w;
          wsum += w;
        }
        gl_FragColor = vec4(acc / wsum, 1.0);
      }
    `,
  };
}

const GRADE_VIGNETTE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    amt: { value: 0.36 },
    fade: { value: 1.0 },
    warm: { value: 0.2 },
    contrast: { value: 0.22 },
    sat: { value: 1.05 },
    aspect: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float amt, fade, warm, contrast, sat, aspect;

    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      // Aspect-aware vignette ellipse: gentle horizontal stretch on 16:9, balanced vertical framing on 9:16
      d.x *= aspect >= 1.0 ? mix(1.0, 1.25, clamp(aspect - 1.0, 0.0, 1.0)) : mix(1.0, 0.82, clamp(1.0 - aspect, 0.0, 1.0));
      float v = 1.0 - amt * smoothstep(0.28, 0.88, length(d));
      c.rgb *= v * fade;

      // Warm/cool balance in linear space
      vec3 tint = warm >= 0.0
        ? mix(vec3(1.0), vec3(1.07, 1.0, 0.88), warm)
        : mix(vec3(1.0), vec3(0.89, 0.98, 1.08), -warm);
      c.rgb *= tint;

      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, sat);
      c.rgb = c.rgb * (1.0 + contrast) / (1.0 + contrast * c.rgb / (c.rgb + 0.6));

      gl_FragColor = vec4(c.rgb, 1.0);
    }
  `,
};

/** Post-tonemap sRGB film grain pass (avoids linear-space dark shadow grain blow-up). */
const POST_GRAIN_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    grain: { value: 0.0 },
    frame: { value: 0.0 },
  },
  vertexShader: GRADE_VIGNETTE_SHADER.vertexShader,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float grain, frame;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      if (grain > 0.0005) {
        float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
        float midMask = smoothstep(0.03, 0.22, l) * (1.0 - 0.35 * smoothstep(0.75, 1.0, l));
        float g = (hash12(vUv * 1024.0 + vec2(frame * 1.37, frame * 2.13)) - 0.5) * 2.0 * grain * midMask;
        c.rgb = clamp(c.rgb + g, 0.0, 1.0);
      }
      gl_FragColor = vec4(c.rgb, 1.0);
    }
  `,
};

const LAYER_OPAQUE_PASS = 29;
const LAYER_TRANSPARENT_PASS = 30;

class LemoDofAOScenePass extends Pass {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  rt: THREE.WebGLRenderTarget;
  rtC: THREE.WebGLRenderTarget;
  aoMul: FullScreenQuad;
  coc: FullScreenQuad;
  gat: FullScreenQuad;
  ao: GTAOPass | null = null;
  ssaa = 1;
  focus = 6.5;
  aper = 2.0;
  maxCoc = 8.0;
  aoAmt = 0.78;
  aoDebug = false;
  private lastAoRadius: number;
  private lastAoScale: number;

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    w: number,
    h: number,
    opts: { enableAO: boolean; aoRadius: number; aoScale: number; aoSamples: number; dofSamples: number; ssaa: number }
  ) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = true;
    this.ssaa = opts.ssaa;
    this.lastAoRadius = opts.aoRadius;
    this.lastAoScale = opts.aoScale;

    const depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
    this.rt = new THREE.WebGLRenderTarget(w, h, {
      samples: 4,
      type: THREE.HalfFloatType,
      depthTexture,
    });
    this.rtC = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });

    const aoMulMat = new THREE.ShaderMaterial({
      uniforms: {
        tAO: { value: null as THREE.Texture | null },
        aoAmt: { value: 0.78 },
      },
      vertexShader: COC_SHADER.vertexShader,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tAO;
        uniform float aoAmt;
        void main() {
          float ao = texture2D(tAO, vUv).r;
          float factor = mix(1.0, pow(clamp(ao, 0.0, 1.0), 1.55), aoAmt);
          gl_FragColor = vec4(vec3(factor), 1.0);
        }
      `,
      blending: THREE.MultiplyBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.aoMul = new FullScreenQuad(aoMulMat);

    const cocMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(COC_SHADER.uniforms),
      vertexShader: COC_SHADER.vertexShader,
      fragmentShader: COC_SHADER.fragmentShader,
    });
    const gatherDef = makeGatherShader(opts.dofSamples);
    const gatMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(gatherDef.uniforms),
      vertexShader: gatherDef.vertexShader,
      fragmentShader: gatherDef.fragmentShader,
    });
    gatMat.uniforms.res.value.set(w, h);

    this.coc = new FullScreenQuad(cocMat);
    this.gat = new FullScreenQuad(gatMat);

    if (opts.enableAO) {
      this.ao = new GTAOPass(scene, camera, w, h);
      this.ao.output = GTAOPass.OUTPUT.Off;
      this.ao.updateGtaoMaterial({
        radius: opts.aoRadius,
        distanceExponent: 1.2,
        thickness: 1.0,
        scale: opts.aoScale,
        distanceFallOff: 0.65,
        samples: opts.aoSamples,
      });
      this.ao.updatePdMaterial({
        lumaPhi: 10,
        depthPhi: 2,
        normalPhi: 3,
        radius: 6 * this.ssaa,
        rings: 2,
        samples: opts.aoSamples,
      });
    }
  }

  syncAoParams(aoRadius: number, aoScale: number) {
    if (!this.ao) return;
    if (aoRadius !== this.lastAoRadius || aoScale !== this.lastAoScale) {
      this.ao.updateGtaoMaterial({ radius: aoRadius, scale: aoScale });
      this.lastAoRadius = aoRadius;
      this.lastAoScale = aoScale;
    }
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget) {
    // Partition ALL visible renderables (Mesh, Points, Line, Sprite) via Three.js Layers
    // so parent/child hierarchy visibility is NEVER corrupted and Points/Line/Sprite are NEVER drawn twice!
    const savedMasks: Array<[THREE.Object3D, number]> = [];
    let hasTransparent = false;
    this.scene.traverseVisible((obj) => {
      const anyObj = obj as THREE.Mesh & {
        isPoints?: boolean;
        isLine?: boolean;
        isSprite?: boolean;
        isLight?: boolean;
      };
      if (anyObj.isLight) {
        savedMasks.push([obj, obj.layers.mask]);
        obj.layers.enable(LAYER_OPAQUE_PASS);
        obj.layers.enable(LAYER_TRANSPARENT_PASS);
        return;
      }
      const isRenderable = Boolean(anyObj.isMesh || anyObj.isPoints || anyObj.isLine || anyObj.isSprite);
      if (!isRenderable) return;
      savedMasks.push([obj, obj.layers.mask]);
      const mats = Array.isArray(anyObj.material) ? anyObj.material : [anyObj.material];
      const isTrans =
        Boolean(anyObj.isPoints || anyObj.isLine || anyObj.isSprite) ||
        mats.some((m) => Boolean(m && (m as THREE.Material).transparent));
      if (isTrans) {
        obj.layers.set(LAYER_TRANSPARENT_PASS);
        hasTransparent = true;
      } else {
        obj.layers.set(LAYER_OPAQUE_PASS);
      }
    });

    const prevCamMask = this.camera.layers.mask;
    try {
      // Pass 1: Render opaque 3D architecture/terrain into rt (color + exact 3D depth buffer)
      this.camera.layers.set(LAYER_OPAQUE_PASS);
      renderer.setRenderTarget(this.rt);
      renderer.clear();
      renderer.render(this.scene, this.camera);

      // Pass 2: Compute GTAO on opaque 3D world ONLY and multiply onto rt (preserving depth buffer)
      if (this.ao && (this.aoAmt > 0.001 || this.aoDebug)) {
        this.ao.render(renderer, writeBuffer, this.rt, 0, false);
        if (!this.aoDebug && this.aoAmt > 0.001) {
          const au = (this.aoMul.material as THREE.ShaderMaterial).uniforms;
          au.tAO.value = this.ao.gtaoMap;
          au.aoAmt.value = this.aoAmt;
          const prevAutoClear = renderer.autoClear;
          renderer.autoClear = false;
          renderer.setRenderTarget(this.rt);
          this.aoMul.render(renderer);
          renderer.autoClear = prevAutoClear;
        }
      }

      // Pass 3: Composite transparent sprites/mist/Points/Lines onto rt with exact 3D depth testing.
      // Temporarily null scene.background so WebGLRenderer does NOT wipe Pass 1 opaque color with background!
      if (hasTransparent && !this.aoDebug) {
        this.camera.layers.set(LAYER_TRANSPARENT_PASS);
        const prevAutoClear = renderer.autoClear;
        const prevBackground = this.scene.background;
        renderer.autoClear = false;
        this.scene.background = null;
        renderer.setRenderTarget(this.rt);
        try {
          renderer.render(this.scene, this.camera);
        } finally {
          this.scene.background = prevBackground;
          renderer.autoClear = prevAutoClear;
        }
      }
    } finally {
      this.camera.layers.mask = prevCamMask;
      for (const [obj, mask] of savedMasks) obj.layers.mask = mask;
    }

    const u = (this.coc.material as THREE.ShaderMaterial).uniforms;
    u.tColor.value = this.rt.texture;
    u.tDepth.value = this.rt.depthTexture;
    u.tAO.value = this.aoDebug && this.ao ? this.ao.gtaoMap : null;
    u.aoAmt.value = 0;
    u.aoDebug.value = this.aoDebug && this.ao ? 1.0 : 0.0;
    u.focus.value = this.focus;
    u.aper.value = this.aper * this.ssaa;
    u.maxCoc.value = this.maxCoc * this.ssaa;
    u.near.value = this.camera.near;
    u.far.value = this.camera.far;

    renderer.setRenderTarget(this.rtC);
    this.coc.render(renderer);

    const g = (this.gat.material as THREE.ShaderMaterial).uniforms;
    g.tIn.value = this.rtC.texture;
    g.maxCoc.value = this.aoDebug ? 0.0 : this.maxCoc * this.ssaa;

    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.gat.render(renderer);
  }

  dispose() {
    this.rt.depthTexture?.dispose();
    this.rt.dispose();
    this.rtC.dispose();
    (this.aoMul.material as THREE.Material).dispose();
    this.aoMul.dispose();
    (this.coc.material as THREE.Material).dispose();
    this.coc.dispose();
    (this.gat.material as THREE.Material).dispose();
    this.gat.dispose();
    this.ao?.dispose();
  }
}

export interface LemoPostFX3DProps {
  preset?: WorldMoodKey;
  enableAO?: boolean;
  aoAmt?: number;
  aoRadius?: number;
  aoScale?: number;
  aoSamples?: number;
  aoDebug?: boolean;
  enableDof?: boolean;
  focus?: number;
  aperture?: number;
  maxCoc?: number;
  dofSamples?: number;
  /** Internal supersampling factor (default 1 for fast CPU/ANGLE; use 1.5 or 2 for hero/still crispness). */
  ssaa?: 1 | 1.5 | 2;
  bloomStrength?: number;
  bloomThreshold?: number;
  bloomRadius?: number;
  vignette?: number;
  fade?: number;
  warm?: number;
  contrast?: number;
  sat?: number;
  grain?: number;
}

export const LemoPostFX3D: React.FC<LemoPostFX3DProps> = ({
  preset = "desert-monument",
  enableAO = true,
  aoAmt,
  aoRadius = 0.55,
  aoScale = 2.2,
  aoSamples = 12,
  aoDebug = false,
  // DoF is a measured no-op at the default aperture 16 over 5-8 unit stage depths; leave off unless a shot lowers the aperture and verifies a still first.
  enableDof = false,
  focus = 7.0,
  aperture = 16.0,
  maxCoc = 7.5,
  dofSamples = 32,
  ssaa = 1,
  bloomStrength,
  bloomThreshold,
  bloomRadius = 0.45,
  vignette,
  fade = 1.0,
  warm,
  contrast,
  sat,
  grain,
}) => {
  const { gl, scene, camera, size } = useThree();
  const frame = useCurrentFrame();
  const base = WORLD_MOOD_PRESETS[preset];

  const pipeline = useMemo(() => {
    const w = Math.max(1, Math.round(size.width * ssaa));
    const h = Math.max(1, Math.round(size.height * ssaa));
    const composer = new EffectComposer(
      gl,
      new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType })
    );
    composer.setPixelRatio(1);
    composer.setSize(w, h);

    const dof = new LemoDofAOScenePass(scene, camera as THREE.PerspectiveCamera, w, h, {
      enableAO,
      aoRadius,
      aoScale,
      aoSamples,
      dofSamples,
      ssaa,
    });
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      bloomStrength ?? base.bloomStrength,
      bloomRadius,
      bloomThreshold ?? base.bloomThreshold
    );
    const vig = new ShaderPass(GRADE_VIGNETTE_SHADER);
    const out = new OutputPass();
    const grainPass = new ShaderPass(POST_GRAIN_SHADER);

    composer.addPass(dof);
    composer.addPass(bloom);
    composer.addPass(vig);
    composer.addPass(out);
    composer.addPass(grainPass);

    return { composer, dof, bloom, vig, out, grainPass };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera, size.width, size.height, enableAO, aoSamples, dofSamples, ssaa]);

  useEffect(() => {
    return () => {
      pipeline.dof.dispose();
      pipeline.bloom.dispose();
      pipeline.vig.dispose();
      pipeline.out.dispose();
      pipeline.grainPass.dispose();
      pipeline.composer.dispose();
    };
  }, [pipeline]);

  // Deterministic per-frame optical updates (including live aoRadius / aoScale sync!)
  pipeline.dof.focus = focus;
  pipeline.dof.aper = aperture;
  pipeline.dof.maxCoc = enableDof ? maxCoc : 0;
  pipeline.dof.aoAmt = enableAO ? (aoAmt ?? base.aoAmt) : 0;
  pipeline.dof.aoDebug = aoDebug;
  pipeline.dof.syncAoParams(aoRadius, aoScale);

  pipeline.bloom.strength = bloomStrength ?? base.bloomStrength;
  pipeline.bloom.threshold = bloomThreshold ?? base.bloomThreshold;
  pipeline.bloom.radius = bloomRadius;

  const vu = pipeline.vig.uniforms;
  vu.amt.value = vignette ?? base.vignette;
  vu.fade.value = fade;
  vu.warm.value = warm ?? base.warm;
  vu.contrast.value = contrast ?? base.contrast;
  vu.sat.value = sat ?? base.sat;
  vu.aspect.value = size.width / Math.max(1, size.height);

  const gu = pipeline.grainPass.uniforms;
  gu.grain.value = grain ?? base.grain;
  gu.frame.value = frame;

  useFrame(() => {
    pipeline.composer.render();
  }, 1);

  return null;
};

// ============================================================================
// 5. Stickman3D (Native 3D White-Glove Stickman for True 3D Integration)
// ============================================================================

export type Stickman3DPose = "idle" | "point-up" | "thinking" | "heroic" | "lantern";
export type Stickman3DMood = "curious" | "explain" | "shock" | "hero";

export interface Stickman3DProps {
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
  pose?: Stickman3DPose;
  mood?: Stickman3DMood;
  tunicColor?: string;
  sashColor?: string;
  accentColor?: string;
  bodyColor?: string;
  showSash?: boolean;
  showLantern?: boolean;
}

export const Stickman3D: React.FC<Stickman3DProps> = ({
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  pose = "lantern",
  mood = "hero",
  tunicColor = "#DDD0B6",
  sashColor = "#1A1A2E",
  accentColor = "#FFD700",
  bodyColor = "#1B1E2B",
  showSash = false,
  showLantern = pose === "lantern",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const breath = Math.sin(t * 2.5) * 0.02;
  const headNod = Math.sin(t * 1.8 + 0.5) * 0.04;
  const lanternBob = Math.sin(t * 2.8) * 0.014;
  const lanternPulse = 0.86 + 0.10 * Math.sin(t * 5.2);
  const talkOpen = mood === "explain" ? 0.55 + 0.45 * Math.abs(Math.sin(t * 9.5)) : mood === "shock" ? 1.0 : 0.0;

  // Viewer-left arm (character's right arm at x < 0): raises the golden lantern in "lantern" pose
  const charRightArmRotZ =
    pose === "lantern"
      ? -2.18 + Math.sin(t * 2.1) * 0.04
      : pose === "thinking"
        ? -0.35
        : pose === "heroic"
          ? -0.55
          : -0.28 - Math.sin(t * 2.2) * 0.05;

  // Viewer-right arm (character's left arm at x > 0)
  const charLeftArmRotZ =
    pose === "point-up"
      ? 2.25 + Math.sin(t * 3.0) * 0.08
      : pose === "lantern"
        ? 0.24 + Math.sin(t * 2.0 + 0.8) * 0.05
        : pose === "thinking"
          ? 1.55
          : pose === "heroic"
            ? 0.48
            : 0.25 + Math.sin(t * 2.2) * 0.05;

  const browTilt = mood === "curious" ? 0.22 : mood === "shock" ? -0.18 : 0.1;

  // Official Hubz Branding v2 Mascot: Flared A-line linen robe + wide sleeves + subtle cartoon ink outline
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={[scale, scale, scale]}>
      {/* Slender Charcoal Stickman Legs & Grounded Feet */}
      {[-0.14, 0.14].map((x, idx) => (
        <group key={idx} position={[x, 0, 0]}>
          <mesh position={[0, 0.032, 0.055]} castShadow receiveShadow>
            <boxGeometry args={[0.11, 0.055, 0.24]} />
            <meshStandardMaterial color={bodyColor} roughness={0.68} />
          </mesh>
          <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
            <capsuleGeometry args={[0.042, 0.56, 8, 12]} />
            <meshStandardMaterial color={bodyColor} roughness={0.62} />
          </mesh>
        </group>
      ))}

      {/* Upper Body (breathes gently) */}
      <group position={[0, 0.94 + breath, 0]}>
        {/* Flared A-Line Cream Linen Tunic (Hubz Mascot v2 silhouette, matte non-glaring) */}
        <mesh position={[0, -0.02, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.20, 0.40, 0.86, 28]} />
          <meshStandardMaterial color={tunicColor} roughness={0.9} metalness={0.0} />
        </mesh>
        {/* Subtle cel-ink outline shell around tunic */}
        <mesh position={[0, -0.02, 0]} scale={[1.055, 1.02, 1.055]}>
          <cylinderGeometry args={[0.20, 0.40, 0.86, 28]} />
          <meshBasicMaterial color="#181924" side={THREE.BackSide} />
        </mesh>
        {/* Rounded neckline collar fold */}
        <mesh position={[0, 0.40, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.17, 0.038, 10, 24]} />
          <meshStandardMaterial color="#CFC2A6" roughness={0.9} />
        </mesh>

        {/* Optional Waist Sash (off by default on Mascot v2 linen tunic) */}
        {showSash && (
          <>
            <mesh position={[0, -0.02, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.28, 0.31, 0.13, 24]} />
              <meshStandardMaterial color={sashColor} roughness={0.55} />
            </mesh>
            <mesh position={[0, -0.18, 0.26]} castShadow>
              <boxGeometry args={[0.14, 0.26, 0.04]} />
              <meshStandardMaterial color={sashColor} roughness={0.55} />
            </mesh>
            <mesh position={[0, -0.30, 0.265]} castShadow>
              <boxGeometry args={[0.145, 0.04, 0.042]} />
              <meshStandardMaterial color={accentColor} roughness={0.32} metalness={0.55} />
            </mesh>
          </>
        )}

        {/* Slender Charcoal Neck */}
        <mesh position={[0, 0.46, 0]} castShadow>
          <cylinderGeometry args={[0.044, 0.05, 0.16, 12]} />
          <meshStandardMaterial color={bodyColor} roughness={0.62} />
        </mesh>

        {/* Viewer-Left Arm (Character's Right Arm) — Wide Linen Sleeve + White Glove + Optional 3D Golden Lantern */}
        <group position={[-0.22, 0.31, 0.02]} rotation={[pose === "lantern" ? -0.18 : 0.08, 0, charRightArmRotZ]}>
          {/* Flared short linen sleeve */}
          <mesh position={[0, -0.11, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.095, 0.155, 0.28, 16]} />
            <meshStandardMaterial color={tunicColor} roughness={0.9} emissive="#2B2218" emissiveIntensity={0.08} />
          </mesh>
          <mesh position={[0, -0.11, 0]} scale={[1.07, 1.03, 1.07]}>
            <cylinderGeometry args={[0.095, 0.155, 0.28, 16]} />
            <meshBasicMaterial color="#181924" side={THREE.BackSide} />
          </mesh>
          {/* Slender arm */}
          <mesh position={[0, -0.32, 0]} castShadow>
            <capsuleGeometry args={[0.038, 0.34, 8, 12]} />
            <meshStandardMaterial color={bodyColor} roughness={0.6} />
          </mesh>
          {/* Sculpted Matte White Cartoon Glove */}
          <group position={[0, -0.54, 0.02]}>
            <mesh castShadow>
              <sphereGeometry args={[0.105, 18, 16]} />
              <meshStandardMaterial color="#E6E7EC" roughness={0.58} metalness={0.0} />
            </mesh>
            <mesh scale={[1.1, 1.1, 1.1]}>
              <sphereGeometry args={[0.105, 14, 12]} />
              <meshBasicMaterial color="#181924" side={THREE.BackSide} />
            </mesh>
            {/* Thumb */}
            <mesh position={[0.085, 0.02, 0.03]} rotation={[0, 0, -0.7]} castShadow>
              <capsuleGeometry args={[0.028, 0.06, 6, 8]} />
              <meshStandardMaterial color="#E6E7EC" roughness={0.58} />
            </mesh>
          </group>

          {/* SIGNATURE HUBZ STORY 3D GOLDEN HURRICANE LANTERN resting directly on raised white glove! */}
          {showLantern && (
            <group position={[0, -0.58, 0.02]} rotation={[0.18, 0, -charRightArmRotZ]}>
              <group position={[0, 0.05 + lanternBob, 0]}>
                {/* Stepped Brass Base */}
                <mesh position={[0, 0.04, 0]} castShadow>
                  <cylinderGeometry args={[0.15, 0.185, 0.08, 20]} />
                  <meshStandardMaterial color="#C89022" metalness={0.65} roughness={0.36} />
                </mesh>
                <mesh position={[0, 0.10, 0]} castShadow>
                  <cylinderGeometry args={[0.125, 0.15, 0.05, 20]} />
                  <meshStandardMaterial color="#D6A232" metalness={0.68} roughness={0.34} />
                </mesh>
                {/* Soft Warm Amber-Gold Lantern Glass (controlled emissive below harsh bloom blowout) */}
                <mesh position={[0, 0.27, 0]}>
                  <cylinderGeometry args={[0.105, 0.125, 0.28, 18]} />
                  <meshStandardMaterial
                    color="#EFC868"
                    emissive="#E0921A"
                    emissiveIntensity={lanternPulse}
                    roughness={0.32}
                  />
                </mesh>
                {/* 4 Outer Brass Frame Guard Rods + Horizontal Cross Ring */}
                {[0, 1, 2, 3].map((ri) => {
                  const ang = (ri / 4) * Math.PI * 2 + 0.4;
                  return (
                    <mesh key={ri} position={[Math.cos(ang) * 0.148, 0.28, Math.sin(ang) * 0.148]} castShadow>
                      <cylinderGeometry args={[0.017, 0.017, 0.36, 8]} />
                      <meshStandardMaterial color="#7C5312" metalness={0.72} roughness={0.34} />
                    </mesh>
                  );
                })}
                <mesh position={[0, 0.26, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.148, 0.013, 8, 20]} />
                  <meshStandardMaterial color="#7C5312" metalness={0.72} roughness={0.34} />
                </mesh>
                {/* Brass Hood Cap + Chimney + Top Carrying Ring */}
                <mesh position={[0, 0.45, 0]} castShadow>
                  <cylinderGeometry args={[0.08, 0.16, 0.085, 20]} />
                  <meshStandardMaterial color="#B8801E" metalness={0.68} roughness={0.34} />
                </mesh>
                <mesh position={[0, 0.515, 0]} castShadow>
                  <cylinderGeometry args={[0.058, 0.078, 0.06, 16]} />
                  <meshStandardMaterial color="#CE982C" metalness={0.7} roughness={0.32} />
                </mesh>
                <mesh position={[0, 0.575, 0]}>
                  <torusGeometry args={[0.044, 0.012, 8, 18]} />
                  <meshStandardMaterial color="#C89226" metalness={0.74} roughness={0.3} />
                </mesh>
                {/* Gentle Warm Lantern Fill Light (no cheek blowout or glare) */}
                <pointLight position={[0, 0.28, 0.18]} color="#F2B448" intensity={2.4} distance={6.5} decay={2.0} />
                {/* Subtle Orbiting Golden Firefly Motes */}
                {[0, 1, 2, 3].map((fi) => {
                  const a = t * (1.2 + fi * 0.3) + fi * 1.57;
                  return (
                    <mesh key={fi} position={[Math.cos(a) * (0.28 + (fi % 2) * 0.08), 0.26 + Math.sin(t * 2.2 + fi) * 0.14, Math.sin(a) * 0.22]}>
                      <sphereGeometry args={[0.015, 6, 6]} />
                      <meshStandardMaterial color="#F2D478" emissive="#E6A822" emissiveIntensity={1.2} />
                    </mesh>
                  );
                })}
              </group>
            </group>
          )}
        </group>

        {/* Viewer-Right Arm (Character's Left Arm) — Wide Linen Sleeve + Sculpted Matte White Glove */}
        <group position={[0.22, 0.31, 0.02]} rotation={[pose === "point-up" ? -0.35 : 0.1, 0, charLeftArmRotZ]}>
          <mesh position={[0, -0.11, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.095, 0.155, 0.28, 16]} />
            <meshStandardMaterial color={tunicColor} roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.32, 0]} castShadow>
            <capsuleGeometry args={[0.038, 0.34, 8, 12]} />
            <meshStandardMaterial color={bodyColor} roughness={0.6} />
          </mesh>
          <group position={[0, -0.54, 0.03]}>
            <mesh castShadow>
              <sphereGeometry args={[0.105, 18, 16]} />
              <meshStandardMaterial color="#E6E7EC" roughness={0.58} metalness={0.0} />
            </mesh>
            <mesh scale={[1.1, 1.1, 1.1]}>
              <sphereGeometry args={[0.105, 14, 12]} />
              <meshBasicMaterial color="#181924" side={THREE.BackSide} />
            </mesh>
            {/* Cartoon fingers */}
            {[-0.04, 0, 0.04].map((fx, fi) => (
              <mesh key={fi} position={[fx, -0.095, 0.01]} castShadow>
                <capsuleGeometry args={[0.022, 0.055, 6, 8]} />
                <meshStandardMaterial color="#E6E7EC" roughness={0.58} />
              </mesh>
            ))}
            <mesh position={[-0.085, 0.01, 0.02]} rotation={[0, 0, 0.7]} castShadow>
              <capsuleGeometry args={[0.024, 0.055, 6, 8]} />
              <meshStandardMaterial color="#E6E7EC" roughness={0.58} />
            </mesh>
          </group>
        </group>

        {/* Iconic Smooth Matte-Ivory Hubz Story Stickman Head + Cartoon Ink Outline */}
        <group position={[0, 0.80, 0]} rotation={[headNod - (pose === "lantern" ? 0.06 : 0), pose === "lantern" ? -0.08 : 0, pose === "lantern" ? -0.04 : 0]}>
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.35, 32, 24]} />
            <meshStandardMaterial color="#E8E4DA" roughness={0.58} metalness={0.0} />
          </mesh>
          {/* Crisp charcoal cel-ink rim outline matching 2D Hubz Story art language */}
          <mesh scale={[1.055, 1.055, 1.055]}>
            <sphereGeometry args={[0.35, 28, 20]} />
            <meshBasicMaterial color="#181924" side={THREE.BackSide} />
          </mesh>
          {/* Expressive Eyes with White Specular Catchlights */}
          {[-0.105, 0.105].map((ex, i) => (
            <group key={i}>
              <mesh position={[ex, 0.035, 0.322]}>
                <capsuleGeometry args={[0.033, 0.048, 8, 12]} />
                <meshStandardMaterial color="#14151E" roughness={0.16} />
              </mesh>
              <mesh position={[ex + 0.013, 0.062, 0.348]}>
                <sphereGeometry args={[0.012, 8, 8]} />
                <meshBasicMaterial color="#FFFFFF" />
              </mesh>
              {/* Curved Eyebrow */}
              <mesh
                position={[ex, 0.142, 0.31]}
                rotation={[0, 0, Math.PI / 2 + (i === 0 ? browTilt : -browTilt)]}
              >
                <capsuleGeometry args={[0.014, 0.068, 6, 8]} />
                <meshStandardMaterial color="#181A24" roughness={0.5} />
              </mesh>
            </group>
          ))}
          {/* Warm Storyteller Smile (or animated mouth when explaining) */}
          {talkOpen > 0.12 ? (
            <mesh position={[0, -0.095, 0.324]} scale={[1.05, 0.38 + talkOpen * 0.62, 0.55]}>
              <sphereGeometry args={[0.05, 16, 12]} />
              <meshStandardMaterial color="#2A161A" roughness={0.7} />
            </mesh>
          ) : (
            <mesh position={[0, -0.052, 0.326]} rotation={[0, 0, Math.PI * 1.15]}>
              <torusGeometry args={[0.072, 0.014, 8, 16, Math.PI * 0.7]} />
              <meshStandardMaterial color="#181A24" roughness={0.45} />
            </mesh>
          )}
        </group>
      </group>
    </group>
  );
};

// ============================================================================
// 6. SteppedMasonryPyramid3D (Instanced Staggered Stone Courses + Capstone)
// ============================================================================

export const SteppedMasonryPyramid3D: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  layers?: number;
  baseWidth?: number;
  height?: number;
  showCapstone?: boolean;
}> = ({
  position = [0, 0, -10],
  rotationY = 0,
  layers = 16,
  baseWidth = 11.5,
  height = 8.4,
  showCapstone = true,
}) => {
  const pbr = useProceduralPBRTextures("limestone-monolith", {
    size: 256,
    seed: 4501,
    repeat: [1, 1],
    baseColor: "#CFA974",
    normalStrength: 1.1,
  });

  const blockGeo = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 2, 0.08), []);
  useEffect(() => () => blockGeo.dispose(), [blockGeo]);

  const { matrices, colors, count } = useMemo(() => {
    const rng = mulberry32(2560);
    const mats: THREE.Matrix4[] = [];
    const cols: THREE.Color[] = [];
    const dummy = new THREE.Object3D();
    const layerH = height / layers;

    for (let lv = 0; lv < layers; lv++) {
      const frac = lv / layers;
      const sideW = baseWidth * (1 - frac * 0.9);
      const y = lv * layerH + layerH * 0.5;
      const segs = Math.max(2, Math.round(sideW / 0.85));
      const bw = sideW / segs;
      const half = sideW * 0.5;

      // Perimeter blocks on all 4 sides (staggered masonry)
      for (let side = 0; side < 4; side++) {
        for (let i = 0; i < segs; i++) {
          const offset = -half + (i + 0.5) * bw;
          const jitter = (rng() - 0.5) * 0.03;
          let x = 0;
          let z = 0;
          let rotY = 0;
          if (side === 0) {
            x = offset;
            z = half - bw * 0.4;
          } else if (side === 1) {
            x = offset;
            z = -half + bw * 0.4;
          } else if (side === 2) {
            x = half - bw * 0.4;
            z = offset;
            rotY = Math.PI / 2;
          } else {
            x = -half + bw * 0.4;
            z = offset;
            rotY = Math.PI / 2;
          }

          dummy.position.set(x + jitter, y + (rng() - 0.5) * 0.015, z + jitter);
          dummy.rotation.set((rng() - 0.5) * 0.015, rotY + (rng() - 0.5) * 0.02, (rng() - 0.5) * 0.015);
          dummy.scale.set(bw * 0.96, layerH * 0.94, bw * 0.95);
          dummy.updateMatrix();
          mats.push(dummy.matrix.clone());

          const shade = 0.82 + rng() * 0.3 - frac * 0.05;
          cols.push(new THREE.Color(shade, shade * 0.97, shade * 0.91));
        }
      }
    }
    return { matrices: mats, colors: cols, count: mats.length };
  }, [layers, baseWidth, height]);

  const meshRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    for (let i = 0; i < count; i++) {
      inst.setMatrixAt(i, matrices[i]);
      inst.setColorAt(i, colors[i]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }, [matrices, colors, count]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Recessed inner core (strictly INSIDE the perimeter blocks so stepped courses show cleanly) */}
      <mesh position={[0, height * 0.44, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <coneGeometry args={[baseWidth * 0.54, height * 0.88, 4]} />
        <meshStandardMaterial color="#8F704B" roughness={0.95} />
      </mesh>
      <instancedMesh ref={meshRef} args={[blockGeo, undefined, count]} frustumCulled={false} castShadow receiveShadow>
        <meshStandardMaterial
          map={pbr.map}
          normalMap={pbr.normalMap}
          normalScale={new THREE.Vector2(0.65, 0.65)}
          roughnessMap={pbr.roughnessMap}
          roughness={0.86}
          metalness={0.04}
        />
      </instancedMesh>
      {showCapstone && (
        <mesh position={[0, height + 0.34, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[baseWidth * 0.095, 0.86, 4]} />
          <meshStandardMaterial
            color="#FFD700"
            emissive="#B87A14"
            emissiveIntensity={0.45}
            roughness={0.22}
            metalness={0.88}
          />
        </mesh>
      )}
    </group>
  );
};

// ============================================================================
// 7. PaperCutSprite3D (2.5D Layered Paper-Cut Margin + Footlight Cast Shadow)
// ============================================================================

const PAPERCUT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PAPERCUT_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uMarginColor;
  uniform vec3 uTintColor;
  uniform float uMarginPx;
  uniform vec2 uTexelSize;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec4 center = texture2D(uMap, vUv);
    float maxA = center.a;
    if (uMarginPx > 0.01 && center.a < 0.92) {
      // 8-direction ring dilation for crisp scissor-cut card border
      for (int i = 0; i < 8; i++) {
        float ang = float(i) * 0.78539816;
        vec2 off = vec2(cos(ang), sin(ang)) * uTexelSize * uMarginPx;
        maxA = max(maxA, texture2D(uMap, vUv + off).a);
      }
    }
    if (maxA < 0.06) discard;
    vec3 cardCol = mix(uMarginColor, center.rgb * uTintColor, smoothstep(0.18, 0.72, center.a));
    gl_FragColor = vec4(cardCol, maxA * uOpacity);
  }
`;

const FOOTLIGHT_SHADOW_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uShadowColor;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    float a = 0.0;
    a += texture2D(uMap, vUv).a * 0.44;
    a += texture2D(uMap, vUv + vec2(0.008, 0.006)).a * 0.14;
    a += texture2D(uMap, vUv + vec2(-0.008, 0.006)).a * 0.14;
    a += texture2D(uMap, vUv + vec2(0.006, -0.008)).a * 0.14;
    a += texture2D(uMap, vUv + vec2(-0.006, -0.008)).a * 0.14;
    if (a < 0.04) discard;
    gl_FragColor = vec4(uShadowColor, a * uOpacity);
  }
`;

export interface PaperCutSprite3DProps {
  texture: THREE.Texture | null | undefined;
  aspect: number;
  height: number;
  position: [number, number, number];
  camPos: [number, number, number];
  flipX?: boolean;
  scaleY?: number;
  marginColor?: string;
  marginPx?: number;
  tintColor?: string;
  footlightShadow?: boolean;
  shadowOpacity?: number;
  shadowOffset?: [number, number, number];
  enterAtSec?: number;
  poseChangedAtSec?: number;
}

export const PaperCutSprite3D: React.FC<PaperCutSprite3DProps> = ({
  texture,
  aspect,
  height,
  position,
  camPos,
  flipX = false,
  scaleY = 1,
  marginColor = "#F4ECD6",
  marginPx = 4.2,
  tintColor = "#FFF4DE",
  footlightShadow = true,
  shadowOpacity = 0.24,
  shadowOffset = [0.055, -0.018, -0.045],
  enterAtSec,
  poseChangedAtSec,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const width = height * aspect;
  const yaw = Math.atan2(camPos[0] - position[0], camPos[2] - position[2]);

  // Subtle card-slide entrance + pose settle (deterministic)
  let enterY = 0;
  let enterOp = 1;
  if (enterAtSec !== undefined) {
    const p = Math.max(0, Math.min(1, (t - enterAtSec) / 0.28));
    const eased = 1 - Math.pow(1 - p, 3);
    enterY = (1 - eased) * -0.16;
    enterOp = eased;
  }
  let popScale = 1;
  if (poseChangedAtSec !== undefined && t >= poseChangedAtSec) {
    const dt = t - poseChangedAtSec;
    if (dt < 0.22) popScale = 1 + Math.sin((dt / 0.22) * Math.PI) * 0.055;
  }

  const cardMatRef = useRef<THREE.ShaderMaterial>(null);
  const shadowMatRef = useRef<THREE.ShaderMaterial>(null);
  const contactTex = useMemo(() => createSoftMistTexture(), []);
  useEffect(() => () => contactTex.dispose(), [contactTex]);

  const cardUniforms = useMemo(
    () => ({
      uMap: { value: texture ?? null },
      uMarginColor: { value: new THREE.Color(marginColor) },
      uTintColor: { value: new THREE.Color(tintColor) },
      uMarginPx: { value: marginPx },
      uTexelSize: { value: new THREE.Vector2(1 / 512, 1 / 512) },
      uOpacity: { value: enterOp },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const shadowUniforms = useMemo(
    () => ({
      uMap: { value: texture ?? null },
      uShadowColor: { value: new THREE.Color("#1A130D") },
      uOpacity: { value: shadowOpacity * enterOp },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  if (!texture) return null;

  const img = texture.image as { width?: number; height?: number } | undefined;
  const tw = img?.width || 512;
  const th = img?.height || 512;
  const shOp = shadowOpacity * enterOp * (0.94 + 0.06 * Math.sin(t * 7.5));

  // Sync both initial uniforms AND live cloned ShaderMaterial uniforms every frame
  const cu = cardMatRef.current ? cardMatRef.current.uniforms : cardUniforms;
  cu.uMap.value = texture;
  cu.uMarginColor.value.set(marginColor);
  cu.uTintColor.value.set(tintColor);
  cu.uMarginPx.value = marginPx;
  cu.uTexelSize.value.set(1 / tw, 1 / th);
  cu.uOpacity.value = enterOp;
  cardUniforms.uMap.value = texture;
  cardUniforms.uMarginColor.value.set(marginColor);
  cardUniforms.uTintColor.value.set(tintColor);
  cardUniforms.uMarginPx.value = marginPx;
  cardUniforms.uTexelSize.value.set(1 / tw, 1 / th);
  cardUniforms.uOpacity.value = enterOp;

  const su = shadowMatRef.current ? shadowMatRef.current.uniforms : shadowUniforms;
  su.uMap.value = texture;
  su.uOpacity.value = shOp;
  shadowUniforms.uMap.value = texture;
  shadowUniforms.uOpacity.value = shOp;

  return (
    <group position={[position[0], position[1] + enterY, position[2]]} rotation={[0, yaw, 0]}>
      {/* Crisp layered cardboard drop-shadow right behind cutout edge */}
      {footlightShadow && (
        <mesh
          position={[shadowOffset[0], height * 0.5 + shadowOffset[1], shadowOffset[2]]}
          scale={[(flipX ? -1 : 1) * 1.03 * popScale, 1.03 * scaleY * popScale, 1]}
        >
          <planeGeometry args={[width, height]} />
          <shaderMaterial
            ref={shadowMatRef}
            vertexShader={PAPERCUT_VERT}
            fragmentShader={FOOTLIGHT_SHADOW_FRAG}
            uniforms={shadowUniforms}
            transparent
            depthWrite={false}
          />
        </mesh>
      )}
      {/* Soft feathered ground contact AO shadow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.014, 0]}>
        <planeGeometry args={[width * 1.15, width * 0.72]} />
        <meshBasicMaterial
          map={contactTex}
          color="#120E0A"
          transparent
          opacity={0.48 * enterOp}
          depthWrite={false}
        />
      </mesh>
      {/* Tactile paper-cut sprite plane (writes exact silhouette depth into LemoPostFX3D DoF buffer) */}
      <mesh
        position={[0, height / 2, 0]}
        scale={[(flipX ? -1 : 1) * popScale, scaleY * popScale, 1]}
      >
        <planeGeometry args={[width, height]} />
        <shaderMaterial
          ref={cardMatRef}
          vertexShader={PAPERCUT_VERT}
          fragmentShader={PAPERCUT_FRAG}
          uniforms={cardUniforms}
          transparent
          depthWrite
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
};

// ============================================================================
// 8. SepiaArchivalGradeOverlay (2.5D Hand-Tinted Toned Silver Photograph Look)
// ============================================================================

export const SepiaArchivalGradeOverlay: React.FC<{
  active: boolean;
  strength?: number;
}> = ({ active, strength = 0.72 }) => {
  const frame = useCurrentFrame();
  if (!active || strength <= 0.01) return null;

  // Deterministic subtle archival dust / micro-scratch position
  const scratchX = 18 + ((frame * 37) % 68);
  const scratchOp = (frame % 7 === 0 ? 0.14 : 0.05) * strength;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      {/* Toned silver-sepia photographic wash over 2.5D backdrop */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backdropFilter: `sepia(${(0.55 * strength).toFixed(2)}) contrast(${(1 + 0.14 * strength).toFixed(2)}) saturate(${(1 - 0.38 * strength).toFixed(2)})`,
          WebkitBackdropFilter: `sepia(${(0.55 * strength).toFixed(2)}) contrast(${(1 + 0.14 * strength).toFixed(2)}) saturate(${(1 - 0.38 * strength).toFixed(2)})`,
          background: `radial-gradient(ellipse at 50% 48%, rgba(238, 224, 194, ${0.04 * strength}) 35%, rgba(40, 26, 18, ${0.46 * strength}) 100%)`,
        }}
      />
      {/* Silvered border edge & faint archival print frame */}
      <div
        style={{
          position: "absolute",
          inset: 14,
          border: `1.5px solid rgba(212, 200, 178, ${0.22 * strength})`,
          boxShadow: `inset 0 0 90px rgba(24, 16, 10, ${0.55 * strength})`,
        }}
      />
      {/* Hairline silver film scratch */}
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: `${scratchX}%`,
          width: 1,
          background: `rgba(238, 224, 194, ${scratchOp})`,
        }}
      />
    </div>
  );
};

// ============================================================================
// 9. LivingMultiplaneWorld25D (Multi-Layer Parallax + Living Sky/Water/Mist)
// ============================================================================

export type MultiplaneMode = "desert-heat" | "nile-water" | "torch-tent" | "night-stars" | "village-life";

const MULTIPLANE_BG_VERT = /* glsl */ `
  uniform sampler2D uDepthMap;
  uniform float uPullStrength;
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    float d = texture2D(uDepthMap, uv).r;
    vDepth = d;
    vec3 displaced = position + vec3(0.0, 0.0, d * uPullStrength);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const MULTIPLANE_BG_FRAG = /* glsl */ `
  uniform sampler2D uColorMap;
  uniform sampler2D uDepthMap;
  uniform float uTime;
  uniform int uMode;
  uniform vec3 uHazeColor;
  uniform float uHazeStrength;
  varying vec2 vUv;
  varying float vDepth;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec2 uv = vUv;
    float d = texture2D(uDepthMap, uv).r;

    // Mode 0 (desert-heat): subtle horizon heat shimmer on far background only
    if (uMode == 0) {
      float farMask = 1.0 - smoothstep(0.18, 0.42, d);
      float band = smoothstep(0.25, 0.55, uv.y) * (1.0 - smoothstep(0.62, 0.85, uv.y));
      uv.x += sin(uv.y * 55.0 + uTime * 3.2) * 0.0018 * farMask * band;
    }
    // Mode 1 (nile-water): living horizontal water ripple & shimmering reflection band
    else if (uMode == 1) {
      float waterBand = smoothstep(0.32, 0.44, uv.y) * (1.0 - smoothstep(0.62, 0.74, uv.y));
      float farWater = 1.0 - smoothstep(0.45, 0.72, d);
      float wMask = waterBand * farWater;
      uv.x += sin(uv.y * 78.0 - uTime * 3.8 + uv.x * 12.0) * 0.0028 * wMask;
      uv.y += cos(uv.x * 46.0 + uTime * 2.6) * 0.0012 * wMask;
    }

    vec4 col = texture2D(uColorMap, clamp(uv, 0.002, 0.998));

    // Drifting sky cloud luminosity wave on distant sky (d < 0.22)
    float skyMask = (1.0 - smoothstep(0.08, 0.24, d)) * smoothstep(0.48, 0.78, uv.y);
    if (uMode == 0 || uMode == 1 || uMode == 4) {
      float cloudWave = 0.5 + 0.5 * sin(uv.x * 6.5 - uTime * 0.28 + sin(uv.y * 8.0) * 0.6);
      col.rgb += vec3(0.055, 0.042, 0.022) * cloudWave * skyMask;
    }

    // Mode 1: sparkling water sun-glints
    if (uMode == 1) {
      float waterBand = smoothstep(0.36, 0.48, uv.y) * (1.0 - smoothstep(0.60, 0.70, uv.y));
      float farWater = 1.0 - smoothstep(0.42, 0.68, d);
      float glint = pow(max(0.0, sin(uv.x * 90.0 + uTime * 2.4) * cos(uv.y * 120.0 - uTime * 3.1)), 10.0);
      col.rgb += vec3(1.0, 0.92, 0.72) * glint * 0.32 * waterBand * farWater;
    }

    // Mode 2 (torch-tent): warm flickering torchlight pulse across tent walls
    if (uMode == 2) {
      float flick = 0.94 + 0.06 * sin(uTime * 7.8) * cos(uTime * 4.3 + 0.7);
      col.rgb *= vec3(1.02 * flick, 0.99 * flick, 0.95);
    }

    // Mode 3 (night-stars): twinkling starfield in dark upper sky
    if (uMode == 3) {
      vec2 cell = floor(uv * vec2(72.0, 128.0));
      vec2 f = fract(uv * vec2(72.0, 128.0)) - 0.5;
      float r = hash21(cell);
      if (r > 0.965 && skyMask > 0.25) {
        float tw = 0.55 + 0.45 * sin(uTime * (2.5 + r * 6.0) + r * 40.0);
        float star = smoothstep(0.24, 0.04, length(f)) * tw * skyMask;
        col.rgb += vec3(1.0, 0.96, 0.85) * star * 0.85;
      }
    }

    // Mode 4 (village-life): soft warm rising chimney smoke wisps in upper midground
    if (uMode == 4) {
      float smokeZone = smoothstep(0.45, 0.78, uv.y) * (1.0 - smoothstep(0.28, 0.55, d));
      float plume = pow(0.5 + 0.5 * sin(uv.x * 11.0 + sin(uv.y * 7.0 - uTime * 0.9) * 1.4), 3.0);
      col.rgb = mix(col.rgb, vec3(0.95, 0.86, 0.72), plume * smokeZone * 0.14);
    }

    // Depth atmospheric perspective haze
    float hazeFactor = (1.0 - d) * uHazeStrength;
    col.rgb = mix(col.rgb, uHazeColor, clamp(hazeFactor, 0.0, 0.55));
    // Subtle living warm foreground sunlight breathing on high-depth relief
    float fgGlow = smoothstep(0.62, 0.95, d) * (0.5 + 0.5 * sin(uTime * 1.15 + uv.x * 3.0));
    col.rgb *= (1.0 + fgGlow * 0.032);
    gl_FragColor = vec4(col.rgb, 1.0);
  }
`;

export interface LivingMultiplaneWorld25DProps {
  colorMap: THREE.Texture | null | undefined;
  depthMap: THREE.Texture | null | undefined;
  mode?: MultiplaneMode;
  pullStrength?: number;
  hazeColor?: string;
  hazeStrength?: number;
  mistColor?: string;
  mistOpacity?: number;
  showBirds?: boolean;
  showForegroundFrame?: boolean;
  fgCutoff?: number;
  width?: number;
  height?: number;
}

export const LivingMultiplaneWorld25D: React.FC<LivingMultiplaneWorld25DProps> = ({
  colorMap,
  depthMap,
  mode = "desert-heat",
  pullStrength = 0.78,
  hazeColor = "#f4d2a0",
  hazeStrength = 0.1,
  mistColor,
  mistOpacity = 0.22,
  showBirds = false,
  showForegroundFrame = true,
  width = 13.4,
  height = 7.55,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const modeIdx =
    mode === "desert-heat"
      ? 0
      : mode === "nile-water"
        ? 1
        : mode === "torch-tent"
          ? 2
          : mode === "night-stars"
            ? 3
            : 4;

  const bgMatRef = useRef<THREE.ShaderMaterial>(null);
  // Boost physical 3D relief displacement (~1.42x) so foreground pops forward in Z-buffer without double-layer seams
  const reliefPull = pullStrength * 1.42;

  const bgUniforms = useMemo(
    () => ({
      uColorMap: { value: colorMap ?? null },
      uDepthMap: { value: depthMap ?? null },
      uPullStrength: { value: reliefPull },
      uTime: { value: t },
      uMode: { value: modeIdx },
      uHazeColor: { value: new THREE.Color(hazeColor) },
      uHazeStrength: { value: hazeStrength },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const mistTex = useMemo(() => createSoftMistTexture(), []);
  useEffect(() => () => mistTex.dispose(), [mistTex]);

  if (!colorMap || !depthMap) return null;

  // Sync both initial and live cloned ShaderMaterial uniforms every frame
  const bu = bgMatRef.current ? bgMatRef.current.uniforms : bgUniforms;
  bu.uColorMap.value = colorMap;
  bu.uDepthMap.value = depthMap;
  bu.uPullStrength.value = reliefPull;
  bu.uTime.value = t;
  bu.uMode.value = modeIdx;
  bu.uHazeColor.value.set(hazeColor);
  bu.uHazeStrength.value = hazeStrength;

  bgUniforms.uColorMap.value = colorMap;
  bgUniforms.uDepthMap.value = depthMap;
  bgUniforms.uPullStrength.value = reliefPull;
  bgUniforms.uTime.value = t;
  bgUniforms.uMode.value = modeIdx;

  const effMistColor = mistColor ?? (mode === "night-stars" ? "#3A4E7A" : hazeColor);

  return (
    <group>
      {/* LAYER 1: High-Res 96x64 True 3D Depth-Displaced Living World (Z spans -3.8 far sky to ~-2.65 foreground) */}
      <mesh position={[0, 1.48, -3.8]}>
        <planeGeometry args={[width, height, 96, 64]} />
        <shaderMaterial
          ref={bgMatRef}
          vertexShader={MULTIPLANE_BG_VERT}
          fragmentShader={MULTIPLANE_BG_FRAG}
          uniforms={bgUniforms}
        />
      </mesh>

      {/* LAYER 2: GPU Z-Buffered Atmospheric Mid-Mist (physically weaves BETWEEN far horizon & foreground relief!) */}
      {mistOpacity > 0.01 && (
        <group>
          <mesh position={[Math.sin(t * 0.28) * 1.6, 1.55, -3.32]}>
            <planeGeometry args={[12.8, 3.2]} />
            <meshBasicMaterial
              map={mistTex}
              color={effMistColor}
              transparent
              opacity={mistOpacity * 0.92}
              depthTest
              depthWrite={false}
            />
          </mesh>
          <mesh position={[-Math.cos(t * 0.22 + 1.1) * 1.4, 0.95, -3.02]}>
            <planeGeometry args={[11.6, 2.6]} />
            <meshBasicMaterial
              map={mistTex}
              color={effMistColor}
              transparent
              opacity={mistOpacity * 0.72}
              depthTest
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* LAYER 3: Delicate Distant Curved Gull-Wing Bird Silhouettes drifting across upper sky */}
      {showBirds && (
        <group position={[0, 2.95, -3.35]}>
          {[0, 1, 2].map((bi) => {
            const bx = ((t * (0.24 + bi * 0.045) + bi * 1.85) % 6.8) - 3.4;
            const by = Math.sin(t * 1.2 + bi * 1.9) * 0.1 + (bi % 2) * 0.18;
            const flap = Math.sin(t * (6.2 + bi * 0.9) + bi * 1.4) * 0.34;
            const s = 0.056 - bi * 0.006;
            return (
              <group key={bi} position={[bx, by, -bi * 0.06]} scale={[s, s, s]}>
                {/* Inner gull wings */}
                <mesh position={[-0.38, 0.06, 0]} rotation={[0, 0, 0.32 + flap * 0.7]}>
                  <boxGeometry args={[0.72, 0.09, 0.03]} />
                  <meshBasicMaterial color="#3B2A1E" transparent opacity={0.42} />
                </mesh>
                <mesh position={[0.38, 0.06, 0]} rotation={[0, 0, -0.32 - flap * 0.7]}>
                  <boxGeometry args={[0.72, 0.09, 0.03]} />
                  <meshBasicMaterial color="#3B2A1E" transparent opacity={0.42} />
                </mesh>
                {/* Tapered outer wingtips curving slightly downward */}
                <mesh position={[-0.96, 0.02 + flap * 0.16, 0]} rotation={[0, 0, -0.18 + flap]}>
                  <boxGeometry args={[0.58, 0.065, 0.03]} />
                  <meshBasicMaterial color="#3B2A1E" transparent opacity={0.36} />
                </mesh>
                <mesh position={[0.96, 0.02 + flap * 0.16, 0]} rotation={[0, 0, 0.18 - flap]}>
                  <boxGeometry args={[0.58, 0.065, 0.03]} />
                  <meshBasicMaterial color="#3B2A1E" transparent opacity={0.36} />
                </mesh>
              </group>
            );
          })}
        </group>
      )}

      {/* LAYER 4: Soft Feathered Optical-Blur Near-Camera Corner Parallax Vignettes (zero hard edges!) */}
      {showForegroundFrame && (
        <group position={[0, 0, 2.05]}>
          <mesh position={[-2.25, -0.42, 0]}>
            <planeGeometry args={[2.9, 1.9]} />
            <meshBasicMaterial
              map={mistTex}
              color={mode === "night-stars" ? "#090D18" : "#1C130C"}
              transparent
              opacity={0.32}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[2.25, -0.46, 0.05]}>
            <planeGeometry args={[2.9, 1.9]} />
            <meshBasicMaterial
              map={mistTex}
              color={mode === "night-stars" ? "#090D18" : "#1C130C"}
              transparent
              opacity={0.28}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};
