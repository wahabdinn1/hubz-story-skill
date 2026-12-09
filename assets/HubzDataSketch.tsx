/**
 * Hubz Story — Living Data Storytelling Engine (`HubzDataSketch.tsx`)
 *
 * Authentic Remotion/Canvas port of `lemo-opuscar/styles/dataviz` (MIT demo engine)
 * following the core motion & camera craft of Data Storytelling:
 * - World-space textured cream paper (`#F6F3EC`) + dot grid moved by a real 2D camera `{x, y, zoom, roll, sx, sy}`
 * - Living one-take camera: close-up open -> pull-back as axes grow -> smooth pencil tracking ->
 *   Dutch angle escalation -> 2-frame punch-in + decaying shake on frame break -> full-view pull-out
 * - True performing red-blue pencil: lift arcs, soft dynamic shadow, startle/recoil on frame break,
 *   physical end-over-end 3D flip (`blue -> red`), and 3-phase handwritten note drawing
 *   (un-closed ring -> curved leader -> tip dancing left-to-right across clipped letters)
 * - Stepped 4-click ratchet rescale + torn ceiling scar on Breaking the Frame
 * - Frozen-pane Y-axis strip when zoomed past the left axis + staggered dot-to-stripe Encoding Morph
 */

import React, { useEffect, useMemo, useRef } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

export type DataPoint = {
  label: string;
  value: number;
  atSec: number;
  note?: string;
  noteTone?: "blue" | "red";
  /** Offset in data-Y units (keeps note pinned cleanly across ratchet rescales). */
  noteDv?: number;
  /** Horizontal offset in world px (negative = right-aligned to left of dot). */
  noteDx?: number;
  /** Optional write duration in seconds (default 0.95s). */
  noteDurSec?: number;
  highlight?: boolean;
};

export interface HubzDataSketchProps {
  title: string;
  subtitle?: string;
  unit?: string;
  sourceLabel?: string;
  data: DataPoint[];
  mode?: "line" | "bars" | "morph-stripes";
  startSec: number;
  endSec: number;
  referenceValue?: number;
  referenceLabel?: string;
  /** Initial Y ceiling before a spike pierces the top rule and triggers torn scar + 4-click ratchet rescale. */
  initialMaxY?: number;
  /** Time (sec) to trigger staggered Encoding Morph (dots -> full-height stripes). */
  morphAtSec?: number;
  /** Enable living 2D camera (close-up -> track pencil -> punch-in -> pull-out). Default true. */
  enableCamera?: boolean;
  accentHex?: string;
}

const P = {
  paper: "#F6F3EC",
  dotgrid: "#DFD7C8",
  ink: "#1E1D24",
  inkSoft: "#666057",
  rule: "#DBD3C5",
  blue: "#2B5B84",
  red: "#B32638",
  wood: "#E3C79C",
  woodShade: "rgba(150,110,60,0.28)",
};

const RAMP: [number, [number, number, number]][] = [
  [-1.0, [33, 102, 172]],
  [-0.5, [103, 169, 207]],
  [0.0, [226, 222, 214]],
  [0.5, [239, 138, 98]],
  [1.0, [178, 24, 43]],
];

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t);
const seg = (t: number, a: number, b: number) => clamp((t - a) / Math.max(1e-4, b - a));
const ss = (t: number) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};
const eo = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const eio = (t: number) => {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function vnoise(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  return lerp(hash1(i), hash1(i + 1), ss(f));
}

function rampColor(u: number, alpha = 1): string {
  const cu = clamp(u, -1, 1);
  for (let i = 0; i < RAMP.length - 1; i++) {
    const [a, ca] = RAMP[i];
    const [b, cb] = RAMP[i + 1];
    if (cu <= b) {
      const f = (cu - a) / (b - a);
      const r = Math.round(ca[0] + (cb[0] - ca[0]) * f);
      const g = Math.round(ca[1] + (cb[1] - ca[1]) * f);
      const bl = Math.round(ca[2] + (cb[2] - ca[2]) * f);
      return `rgba(${r},${g},${bl},${alpha})`;
    }
  }
  return `rgba(178,24,43,${alpha})`;
}

type Cam2D = { x: number; y: number; zoom: number; roll: number; sx: number; sy: number };

function mixCam(a: Cam2D, b: Cam2D, f: number): Cam2D {
  return {
    x: lerp(a.x, b.x, f),
    y: lerp(a.y, b.y, f),
    zoom: Math.exp(lerp(Math.log(Math.max(0.2, a.zoom)), Math.log(Math.max(0.2, b.zoom)), f)),
    roll: lerp(a.roll, b.roll, f),
    sx: lerp(a.sx, b.sx, f),
    sy: lerp(a.sy, b.sy, f),
  };
}

function applyCam(g: CanvasRenderingContext2D, c: Cam2D, W: number, H: number) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.translate(W / 2 + c.sx, H / 2 + c.sy);
  g.rotate(c.roll);
  g.scale(c.zoom, c.zoom);
  g.translate(-c.x, -c.y);
}

function w2s(c: Cam2D, x: number, y: number, W: number, H: number): [number, number] {
  const dx = (x - c.x) * c.zoom;
  const dy = (y - c.y) * c.zoom;
  const cs = Math.cos(c.roll);
  const sn = Math.sin(c.roll);
  return [W / 2 + c.sx + dx * cs - dy * sn, H / 2 + c.sy + dx * sn + dy * cs];
}

function s2w(c: Cam2D, X: number, Y: number, W: number, H: number): [number, number] {
  const dx = X - W / 2 - c.sx;
  const dy = Y - H / 2 - c.sy;
  const cs = Math.cos(-c.roll);
  const sn = Math.sin(-c.roll);
  return [c.x + (dx * cs - dy * sn) / c.zoom, c.y + (dx * sn + dy * cs) / c.zoom];
}

function viewRect(c: Cam2D, W: number, H: number, pad = 60): [number, number, number, number] {
  const pts = [
    [-pad, -pad],
    [W + pad, -pad],
    [W + pad, H + pad],
    [-pad, H + pad],
  ].map(([a, b]) => s2w(c, a, b, W, H));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function resample(pts: [number, number][], step = 3): { pts: [number, number][]; len: number[]; total: number } {
  if (pts.length === 0) return { pts: [], len: [], total: 0 };
  const out: [number, number][] = [pts[0]];
  const L: number[] = [0];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const d = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.ceil(d / step));
    for (let k = 1; k <= n; k++) {
      acc += d / n;
      out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
      L.push(acc);
    }
  }
  return { pts: out, len: L, total: acc };
}

function pencilStroke(
  g: CanvasRenderingContext2D,
  pts: [number, number][],
  opts: { color: string; width: number; progress?: number; seed?: number; wobble?: number; alpha?: number }
): [number, number] {
  const { color, width, progress = 1, seed = 1, wobble = 0.55, alpha = 0.92 } = opts;
  if (pts.length < 2 || progress <= 0) return pts[0] ?? [0, 0];
  const R = resample(pts, 3);
  const n = R.pts.length;
  const end = R.total * clamp(progress);
  const baseA = g.globalAlpha;
  g.save();
  g.strokeStyle = color;
  g.lineCap = "round";
  g.lineJoin = "round";

  let tip = R.pts[0];
  for (let i = 1; i < n; i++) {
    if (R.len[i - 1] > end) break;
    const prev = R.pts[i - 1];
    let [bx, by] = R.pts[i];
    if (R.len[i] > end) {
      const k = (end - R.len[i - 1]) / Math.max(1e-4, R.len[i] - R.len[i - 1]);
      bx = prev[0] + (bx - prev[0]) * k;
      by = prev[1] + (by - prev[1]) * k;
    }
    const dx = bx - prev[0];
    const dy = by - prev[1];
    const l = Math.hypot(dx, dy) || 1;
    const w = (vnoise(R.len[i] * 0.025 + seed * 13.1) - 0.5) * 2 * wobble * width;
    const ox = (-dy / l) * w;
    const oy = (dx / l) * w;
    const grain = 1 - 0.28 * hash1(i * 1.9 + seed * 31);
    g.globalAlpha = baseA * alpha * grain;
    g.lineWidth = width * (0.86 + 0.24 * hash1(i + seed));
    g.beginPath();
    g.moveTo(prev[0] + ox * 0.6, prev[1] + oy * 0.6);
    g.lineTo(bx + ox, by + oy);
    g.stroke();
    tip = [bx + ox, by + oy];
  }
  g.restore();
  return tip;
}

function buildRingPts(cx: number, cy: number, r: number, seed: number): [number, number][] {
  const out: [number, number][] = [];
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = -2.15 + t * 1.12 * Math.PI * 2;
    const rr = r * (1 + 0.075 * Math.sin(t * 5 + seed) + t * 0.05);
    out.push([cx + Math.cos(a) * rr * 1.08, cy + Math.sin(a) * rr]);
  }
  return out;
}

function handTextGlyphs(
  g: CanvasRenderingContext2D,
  text: string,
  leftX: number,
  y: number,
  size: number,
  color: string,
  progress: number,
  seed: number
): number {
  g.font = `700 ${size}px 'Caveat', 'Ink Free', 'Segoe Print', cursive`;
  const totalW = g.measureText(text).width;
  if (progress <= 0 || totalW <= 0) return totalW;

  g.save();
  g.beginPath();
  g.rect(leftX - 8, y - size * 1.25, (totalW + 16) * clamp(progress), size * 1.75);
  g.clip();
  g.fillStyle = color;
  g.textAlign = "left";
  const baseA = g.globalAlpha;
  let cx = leftX;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const cw = g.measureText(ch).width;
    const rot = (hash1(seed * 19.3 + i * 7.1) - 0.5) * 0.06; // +-1.7 deg
    const dy = (hash1(seed * 31.7 + i * 11.3) - 0.5) * size * 0.05; // +-2.5% baseline
    const grainA = 0.84 + 0.16 * hash1(seed * 5.1 + i * 17.9);
    g.save();
    g.globalAlpha = baseA * grainA;
    g.translate(cx + cw * 0.5, y + dy);
    g.rotate(rot);
    g.fillText(ch, -cw * 0.5, 0);
    g.restore();
    cx += cw;
  }
  g.restore();
  return totalW;
}

function quadPts(a: [number, number], b: [number, number], bend = 0.22): [number, number][] {
  const mx = (a[0] + b[0]) * 0.5 - (b[1] - a[1]) * bend;
  const my = (a[1] + b[1]) * 0.5 + (b[0] - a[0]) * bend;
  return Array.from({ length: 20 }, (_, i) => {
    const u = i / 19;
    const iv = 1 - u;
    return [
      iv * iv * a[0] + 2 * iv * u * mx + u * u * b[0],
      iv * iv * a[1] + 2 * iv * u * my + u * u * b[1],
    ];
  });
}

/** Screen-space performing red-blue hex pencil with true end-over-end 3D flip (`flip 0..1`) & lift shadow. */
function drawPerformingPencil(
  g: CanvasRenderingContext2D,
  tip: [number, number],
  opts: { scale: number; lift: number; flip: number; angle: number; alpha: number }
) {
  const { scale, lift, flip, angle, alpha } = opts;
  if (alpha <= 0.01) return;
  const axisScale = Math.cos(clamp(flip) * Math.PI);
  const redEnd = axisScale < 0;
  const as = Math.max(0.05, Math.abs(axisScale));
  const lz = 1 + lift * 0.30;
  const Lg = 17;
  const Lw = 58;
  const Wd = 24;
  const len = 1350;

  const paintBody = (ctx: CanvasRenderingContext2D, shadowColor: string | null) => {
    ctx.save();
    ctx.scale(as, 1);
    ctx.translate(150 * (1 - as), 0); // pivot up the barrel during end-over-end flip
    if (shadowColor) {
      ctx.fillStyle = shadowColor;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Lg + Lw, -Wd * 0.5);
      ctx.lineTo(Lg + Lw + len, -Wd * 0.5);
      ctx.lineTo(Lg + Lw + len, Wd * 0.5);
      ctx.lineTo(Lg + Lw, Wd * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }
    const cFront = redEnd ? P.red : P.blue;
    const cBack = redEnd ? P.blue : P.red;
    ctx.fillStyle = cFront;
    ctx.fillRect(Lg + Lw - 2, -Wd / 2, len * 0.45, Wd);
    ctx.fillStyle = cBack;
    ctx.fillRect(Lg + Lw - 2 + len * 0.45, -Wd / 2, len * 0.55, Wd);
    ctx.fillStyle = "rgba(255,255,255,0.20)";
    ctx.fillRect(Lg + Lw - 2, -Wd / 2 + 3, len, 5);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(Lg + Lw - 2, Wd / 2 - 6, len, 6);

    // Sharpened wood cone with scalloped paint edge
    ctx.fillStyle = P.wood;
    ctx.beginPath();
    ctx.moveTo(Lg * 0.9, -3.4);
    ctx.lineTo(Lg + Lw, -Wd / 2);
    for (let i = 0; i <= 6; i++) {
      ctx.lineTo(Lg + Lw + (i % 2 ? 5 : 0), -Wd / 2 + (Wd * i) / 6);
    }
    ctx.lineTo(Lg * 0.9, 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = P.woodShade;
    ctx.beginPath();
    ctx.moveTo(Lg * 0.9, 1);
    ctx.lineTo(Lg + Lw, Wd / 2 - 2);
    ctx.lineTo(Lg + Lw, Wd / 2);
    ctx.lineTo(Lg * 0.9, 3.4);
    ctx.fill();

    // Tinted graphite tip
    ctx.fillStyle = redEnd ? "#8B1D2C" : "#1E456B";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Lg, -3.8);
    ctx.lineTo(Lg, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // Dynamic shadow drifting farther & softer as pencil lifts
  const sh = 4 + lift * 62 * scale;
  const shBlur = 2 + lift * 14;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.filter = `blur(${shBlur.toFixed(1)}px)`;
  g.globalAlpha = alpha * Math.max(0.05, 0.22 - lift * 0.09);
  g.translate(tip[0] + sh * 0.8, tip[1] + sh * 1.08);
  g.rotate(angle);
  g.scale(scale * lz, scale * lz);
  paintBody(g, "rgba(70,50,30,1)");
  g.filter = "none";
  g.restore();

  // Sharp pencil body
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = alpha;
  g.translate(tip[0], tip[1]);
  g.rotate(angle);
  g.scale(scale * lz, scale * lz);
  paintBody(g, null);
  g.restore();
}

export const HubzDataSketch: React.FC<HubzDataSketchProps> = ({
  title,
  subtitle,
  unit = "",
  sourceLabel,
  data,
  mode = "line",
  startSec,
  endSec,
  referenceValue,
  referenceLabel,
  initialMaxY,
  morphAtSec,
  enableCamera = true,
  accentHex,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const sec = frame / fps;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isVertical = height > width;
  const active = sec >= startSec && sec <= endSec;

  const meta = useMemo(() => {
    const vals = data.map((d) => d.value);
    const minV = Math.min(0, ...vals, referenceValue ?? 0);
    const maxV = Math.max(...vals, referenceValue ?? 1, 1);
    const midV = referenceValue ?? (minV + maxV) * 0.5;
    const spanV = Math.max(1e-4, Math.max(Math.abs(maxV - midV), Math.abs(midV - minV)));
    const firstBreakerIdx = initialMaxY ? data.findIndex((d) => d.value > initialMaxY) : -1;
    const firstBreaker = firstBreakerIdx >= 0 ? data[firstBreakerIdx] : null;
    const lastDataSec = data.length > 0 ? data[data.length - 1].atSec : startSec + 1;
    return { minV, maxV, midV, spanV, firstBreakerIdx, firstBreaker, lastDataSec };
  }, [data, referenceValue, initialMaxY, startSec]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active) return;
    const g = canvas.getContext("2d");
    if (!g) return;

    const dt = sec - startSec;
    const dur = Math.max(0.5, endSec - startSec);
    const masterAlpha = eo(dt / 0.18) * clamp((endSec - sec) / 0.22);

    // Fixed world-space plot box (world units = 1:1 canvas px at zoom = 1.0)
    const padTop = isVertical ? 320 : 196;
    const padBottom = isVertical ? 520 : 152;
    const padLeft = isVertical ? 148 : 204;
    const padRight = isVertical ? 96 : 136;
    const plotX0 = padLeft;
    const plotX1 = width - padRight;
    const plotY0 = padTop;
    const plotY1 = height - padBottom;
    const plotW = Math.max(120, plotX1 - plotX0);
    const plotH = Math.max(120, plotY1 - plotY0);

    // 1. Stepped 4-click ratchet rescale (exact STYLE.md §5 grammar!)
    const targetMaxY = meta.maxV * 1.15;
    const vmaxAt = (t: number): number => {
      if (!initialMaxY || !meta.firstBreaker) return targetMaxY;
      const tBreak = meta.firstBreaker.atSec;
      // Hold pierced ceiling scar for 0.42s, then 4 crisp ratchet clicks over 0.68s
      const rStart = tBreak + 0.42;
      const rSpan = 0.68;
      if (t <= rStart) return initialMaxY;
      const delta = (targetMaxY - initialMaxY) / 4;
      let v = initialMaxY;
      for (let click = 0; click < 4; click++) {
        const cs = rStart + (click * rSpan) / 4;
        v += delta * eo(clamp((t - cs) / 0.085));
      }
      return v;
    };

    const curMaxY = vmaxAt(sec);
    const toX = (idx: number) =>
      mode === "bars"
        ? plotX0 + (plotW / Math.max(1, data.length)) * (idx + 0.5)
        : data.length <= 1
        ? plotX0 + plotW * 0.5
        : plotX0 + (idx / (data.length - 1)) * plotW;
    const toY = (val: number, vm = curMaxY) => {
      const frac = (val - meta.minV) / Math.max(1e-4, vm - meta.minV);
      return plotY1 - frac * plotH;
    };

    // 2. Compute smooth fractional data index & active note schedule
    const noteFontSz = isVertical ? 32 : 31;
    const getNotePhase = (d: DataPoint, idx: number) => {
      const nDur = d.noteDurSec ?? 0.92;
      // On the frame-breaker point, wait until startle recoil + 3D blue->red flip complete!
      const leadDelay = idx === meta.firstBreakerIdx ? 0.72 : 0.12;
      const t0 = d.atSec + leadDelay;
      const t1 = t0 + nDur;
      return {
        t0,
        t1,
        ring: [t0, t0 + nDur * 0.22] as [number, number],
        lead: [t0 + nDur * 0.22, t0 + nDur * 0.36] as [number, number],
        text: [t0 + nDur * 0.36, t1] as [number, number],
      };
    };

    // Fractional pen index along data points for silky camera tracking
    const penIdxAt = (t: number): number => {
      if (data.length === 0 || t <= data[0].atSec) return 0;
      for (let i = 1; i < data.length; i++) {
        const t1 = data[i].atSec;
        const prevT = data[i - 1].atSec;
        const trav = Math.min(0.42, (t1 - prevT) * 0.72);
        const t0 = t1 - trav;
        if (t < t0) return i - 1;
        if (t <= t1) return i - 1 + ss((t - t0) / Math.max(1e-4, t1 - t0));
      }
      return data.length - 1;
    };
const softClamp = (v: number, lo: number, hi: number, knee = 65) => {
  if (v < lo + knee) return lo + knee * Math.tanh((v - lo) / knee);
  if (v > hi - knee) return hi - knee * Math.tanh((hi - v) / knee);
  return v;
};

    const smoothIdx = (t: number) => {
      // 16-tap Gaussian-weighted smoother across 0.72s for silky zero-jerk camera tracking
      let s = 0;
      let wSum = 0;
      for (let k = 0; k < 16; k++) {
        const u = k / 15;
        const w = Math.exp(-Math.pow((u - 0.35) / 0.38, 2));
        s += penIdxAt(t - 0.72 * u) * w;
        wSum += w;
      }
      return s / wSum;
    };

    // 3. Living 2D Camera Choreography (STYLE.md §6!)
    const fullCam: Cam2D = { x: width / 2, y: height / 2, zoom: 1.0, roll: 0, sx: 0, sy: 0 };
    let cam: Cam2D = { ...fullCam };

    if (enableCamera && data.length >= 2) {
      const p0x = toX(0);
      const p0y = toY(data[0].value, vmaxAt(data[0].atSec));
      const closeOpen: Cam2D = {
        x: p0x + (isVertical ? 110 : 185),
        y: p0y - (isVertical ? 70 : 65),
        zoom: isVertical ? 1.85 : 2.35,
        roll: 0,
        sx: 0,
        sy: 0,
      };
      const idxF = smoothIdx(sec);
      const iLo = Math.floor(idxF);
      const iHi = Math.min(data.length - 1, iLo + 1);
      const curX = lerp(toX(iLo), toX(iHi), idxF - iLo);
      const curY = lerp(toY(data[iLo].value), toY(data[iHi].value), idxF - iLo);

      // Dynamic tracking zoom: starts tight, gradually opens up, punches in on frame break!
      const tBreak = meta.firstBreaker ? meta.firstBreaker.atSec : -99;
      let trZoom = lerp(isVertical ? 1.65 : 2.05, isVertical ? 1.25 : 1.48, clamp(idxF / Math.max(1, data.length - 1)));
      if (tBreak > 0 && sec >= tBreak) {
        // 2-frame punch-in on breaking the frame, then relaxes back
        const punch = eo(seg(sec, tBreak, tBreak + 0.08));
        const relax = eio(seg(sec, tBreak + 0.55, tBreak + 1.55));
        trZoom += 0.24 * punch * (1 - relax);
      }

      // Subtle creeping Dutch roll as data escalates past midpoint
      const escFrac = clamp((idxF - data.length * 0.35) / Math.max(1, data.length * 0.65));
      const dutchRoll = -escFrac * (isVertical ? 1.6 : 2.4) * (Math.PI / 180);

      const trackCam: Cam2D = {
        x: softClamp(curX + (isVertical ? 85 : 190) / trZoom, width * 0.24, width * 0.76, 80),
        y: softClamp(curY - (isVertical ? 20 : 10), height * 0.28, height * 0.70, 80),
        zoom: trZoom,
        roll: dutchRoll,
        sx: 0,
        sy: 0,
      };

      const pullOutStart = morphAtSec ? morphAtSec - 1.25 : meta.lastDataSec + 0.75;
      const pullOutEnd = morphAtSec ? morphAtSec - 0.12 : Math.min(endSec - 0.6, pullOutStart + 1.25);
      const introEnd = data[0].atSec + (data[0].note ? (data[0].noteDurSec ?? 0.92) + 0.18 : 0.75);
      const closeDriftEnd: Cam2D = { ...closeOpen, x: closeOpen.x + 22, y: closeOpen.y - 12, zoom: closeOpen.zoom * 0.95 };

      if (sec < introEnd) {
        cam = mixCam(closeOpen, closeDriftEnd, ss(seg(sec, startSec, introEnd)));
      } else if (sec < introEnd + 1.15) {
        cam = mixCam(closeDriftEnd, trackCam, eio(seg(sec, introEnd, introEnd + 1.15)));
      } else if (sec < pullOutStart) {
        cam = trackCam;
      } else if (sec < pullOutEnd) {
        cam = mixCam(trackCam, fullCam, eio(seg(sec, pullOutStart, pullOutEnd)));
      } else {
        cam = { ...fullCam };
      }

      // Decaying camera shake right on frame break + tiny rush tremor on final steep rise
      let shakeAmp = 0;
      if (tBreak > 0 && sec >= tBreak && sec < tBreak + 1.1) {
        shakeAmp += 13 * Math.exp(-(sec - tBreak) * 6.5);
      }
      if (tBreak > 0 && sec >= tBreak + 0.42 && sec < tBreak + 1.15) {
        shakeAmp += 3.5 * Math.exp(-(sec - (tBreak + 0.42)) * 5.0);
      }
      if (shakeAmp > 0.1) {
        cam.sx = (vnoise(sec * 28 + 3.1) - 0.5) * 2 * shakeAmp;
        cam.sy = (vnoise(sec * 28 + 41.7) - 0.5) * 2 * shakeAmp;
      }
    }

    // 4. World-Space Textured Cream Paper & Dot Grid
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = P.paper;
    g.fillRect(0, 0, width, height);

    applyCam(g, cam, width, height);
    const [vx0, vy0, vx1, vy1] = viewRect(cam, width, height, 80);

    const dotStep = 26;
    g.fillStyle = P.dotgrid;
    const dotR = 1.25 / Math.sqrt(Math.max(0.5, cam.zoom));
    for (let x = Math.floor(vx0 / dotStep) * dotStep; x <= vx1; x += dotStep) {
      for (let y = Math.floor(vy0 / dotStep) * dotStep; y <= vy1; y += dotStep) {
        g.fillRect(x - dotR, y - dotR, dotR * 2, dotR * 2);
      }
    }

    // Deterministic world-space paper fibres
    g.save();
    g.lineWidth = 0.85 / Math.sqrt(cam.zoom);
    for (let k = 0; k < 160; k++) {
      const fx = hash1(k * 7.3) * width;
      const fy = hash1(k * 13.7) * height;
      const fa = hash1(k * 21.1) * Math.PI * 2;
      const fl = 6 + hash1(k * 5.9) * 18;
      g.strokeStyle = k % 2 === 0 ? "rgba(120,100,72,0.08)" : "rgba(255,255,255,0.34)";
      g.beginPath();
      g.moveTo(fx, fy);
      g.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
      g.stroke();
    }
    g.restore();

    // 5. World-Space Editorial Title (hidden while zoomed-in tracking so frame edge never clips half-words!)
    const titleAlpha = masterAlpha * clamp((1.18 - cam.zoom) / 0.18);
    const titleReveal = eo(seg(sec, startSec + 0.35, startSec + 1.45));
    g.save();
    g.globalAlpha = titleAlpha;
    g.font = `700 ${isVertical ? 44 : 52}px 'Newsreader', Georgia, 'Times New Roman', serif`;
    g.fillStyle = P.ink;
    g.textAlign = "left";
    const visChars = Math.max(1, Math.round(title.length * titleReveal));
    g.fillText(title.slice(0, visChars), plotX0, plotY0 - (isVertical ? 88 : 74));
    if (subtitle) {
      g.font = `500 ${isVertical ? 22 : 21}px 'IBM Plex Mono', Consolas, monospace`;
      g.fillStyle = P.inkSoft;
      g.fillText(subtitle, plotX0, plotY0 - (isVertical ? 46 : 36));
    }
    g.restore();

    // 6. Axes + Gridlines + Torn Ceiling Scar (Breaking the Frame!)
    const axisGrow = eo(seg(sec, startSec + 0.55, startSec + 1.35));
    const tickCount = 4;
    g.save();
    g.globalAlpha = masterAlpha * axisGrow;
    g.font = `600 ${isVertical ? 20 : 19}px Consolas, 'Courier New', monospace`;
    g.fillStyle = P.inkSoft;
    g.textAlign = "right";
    for (let t = 0; t <= tickCount; t++) {
      const val = meta.minV + ((curMaxY - meta.minV) * t) / tickCount;
      const y = toY(val);
      g.strokeStyle = P.rule;
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(plotX0, y);
      g.lineTo(plotX0 + plotW * axisGrow, y);
      g.stroke();
      const labelTxt =
        curMaxY >= 20
          ? `${Math.round(val)}${unit}`
          : Number.isInteger(val)
          ? `${val}${unit}`
          : `${val.toFixed(1)}${unit}`;
      g.fillText(labelTxt, plotX0 - 20, y + 6);
    }

    // Ceiling line with REAL TORN SCAR where the spike broke through!
    const brokenNow = Boolean(meta.firstBreaker && sec >= meta.firstBreaker.atSec);
    const scarX = meta.firstBreaker ? toX(meta.firstBreakerIdx) : -999;
    const xe = plotX0 + plotW * axisGrow;
    g.strokeStyle = P.ink;
    g.lineWidth = 1.6;
    if (brokenNow && scarX > plotX0 + 18 && scarX < xe - 18) {
      g.beginPath();
      g.moveTo(plotX0, plotY0);
      g.lineTo(scarX - 16, plotY0);
      g.moveTo(scarX + 16, plotY0);
      g.lineTo(xe, plotY0);
      g.stroke();
      // Jagged torn paper ends on both sides of the scar
      g.strokeStyle = P.red;
      g.lineWidth = 1.8;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(scarX + s * 16, plotY0);
        g.lineTo(scarX + s * 10, plotY0 - 9);
        g.moveTo(scarX + s * 16, plotY0);
        g.lineTo(scarX + s * 22, plotY0 - 7);
        g.stroke();
      }
    } else {
      g.beginPath();
      g.moveTo(plotX0, plotY0);
      g.lineTo(xe, plotY0);
      g.stroke();
    }

    // Inked Y & X axes
    g.strokeStyle = P.ink;
    g.lineWidth = 2.0;
    g.beginPath();
    g.moveTo(plotX0, plotY1);
    g.lineTo(plotX0, lerp(plotY1, plotY0, axisGrow));
    g.moveTo(plotX0, plotY1);
    g.lineTo(xe, plotY1);
    g.stroke();

    // Dashed Reference Baseline (fades gently out as stripes morph in)
    const morphPreviewT =
      mode === "morph-stripes" && morphAtSec !== undefined ? clamp((sec - morphAtSec) / 1.25) : 0;
    if (referenceValue !== undefined && morphPreviewT < 0.85) {
      const ry = toY(referenceValue);
      if (ry >= plotY0 - 4 && ry <= plotY1) {
        g.save();
        g.globalAlpha = masterAlpha * axisGrow * clamp(1 - morphPreviewT * 1.6);
        g.setLineDash([8, 7]);
        g.strokeStyle = P.blue;
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(plotX0, ry);
        g.lineTo(xe, ry);
        g.stroke();
        g.setLineDash([]);
        if (referenceLabel) {
          g.font = `700 17px 'IBM Plex Mono', Consolas, monospace`;
          const lw = g.measureText(referenceLabel).width;
          g.fillStyle = "rgba(246, 243, 236, 0.88)";
          g.fillRect(plotX1 - lw - 12, ry - 27, lw + 16, 23);
          g.fillStyle = P.blue;
          g.textAlign = "right";
          g.fillText(referenceLabel, plotX1 - 4, ry - 10);
        }
        g.restore();
      }
    }

    // X-axis tick labels
    g.font = `600 ${isVertical ? 19 : 18}px Consolas, monospace`;
    g.fillStyle = P.inkSoft;
    g.textAlign = "center";
    const stepLbl = data.length > 8 ? 2 : 1;
    data.forEach((d, idx) => {
      if (idx % stepLbl === 0 || idx === data.length - 1) {
        g.fillText(d.label, toX(idx), plotY1 + 32);
      }
    });
    g.restore();

    // 7. Data Series (Line / Bars / Morph-Stripes)
    const morphT =
      mode === "morph-stripes" && morphAtSec !== undefined
        ? clamp((sec - morphAtSec) / 1.25)
        : 0;
    const coords: [number, number][] = data.map((d, idx) => [toX(idx), toY(d.value)]);

    // Draw line segments progressively synced to pencil travel
    if (mode !== "bars" && morphT < 0.92) {
      const drawnPts: [number, number][] = [];
      for (let i = 0; i < data.length; i++) {
        if (i === 0) {
          if (sec >= data[0].atSec) drawnPts.push(coords[0]);
          continue;
        }
        const t1 = data[i].atSec;
        const prevT = data[i - 1].atSec;
        const trav = Math.min(0.42, (t1 - prevT) * 0.72);
        const t0 = t1 - trav;
        if (sec >= t1) {
          drawnPts.push(coords[i]);
        } else if (sec > t0) {
          const u = ss((sec - t0) / Math.max(1e-4, t1 - t0));
          drawnPts.push([lerp(coords[i - 1][0], coords[i][0], u), lerp(coords[i - 1][1], coords[i][1], u)]);
        }
      }
      if (drawnPts.length >= 2) {
        g.save();
        g.strokeStyle = P.ink;
        g.lineWidth = isVertical ? 3.2 : 2.6;
        g.lineJoin = "round";
        g.lineCap = "round";
        // Fade each segment progressively as its left dot starts morphing into a stripe!
        for (let i = 1; i < drawnPts.length; i++) {
          const leftStU = morphT > 0 ? clamp(morphT * 1.45 - ((i - 1) / Math.max(1, data.length)) * 0.45) : 0;
          const segA = masterAlpha * clamp(1 - leftStU * 2.2);
          if (segA <= 0.01) continue;
          g.globalAlpha = segA;
          g.beginPath();
          g.moveTo(drawnPts[i - 1][0], drawnPts[i - 1][1]);
          g.lineTo(drawnPts[i][0], drawnPts[i][1]);
          g.stroke();
        }
        g.restore();
      }
    }

    // Draw dots / bars / staggered Encoding Morph stripes
    const stripeW = plotW / Math.max(1, data.length);
    data.forEach((d, idx) => {
      if (sec < d.atSec) return;
      const fresh = sec - d.atSec;
      const [px, py] = coords[idx];
      const normU = (d.value - meta.midV) / meta.spanV;
      const fill = d.highlight && accentHex ? accentHex : rampColor(normU, 1);

      if (mode === "bars") {
        const grow = eo(fresh / 0.35);
        const barW = Math.min(isVertical ? 76 : 94, stripeW * 0.56);
        const topY = lerp(plotY1, py, grow);
        g.save();
        g.globalAlpha = masterAlpha;
        g.fillStyle = fill;
        g.fillRect(px - barW / 2, topY, barW, plotY1 - topY);
        g.strokeStyle = P.ink;
        g.lineWidth = 2.1;
        g.strokeRect(px - barW / 2, topY, barW, plotY1 - topY);
        g.font = `800 20px Consolas, monospace`;
        g.fillStyle = d.highlight ? P.red : P.ink;
        g.textAlign = "center";
        g.fillText(`${d.value}${unit}`, px, topY - 12);
        g.restore();
      } else if (morphT > 0.005) {
        // Staggered Encoding Morph: dot falls & stretches cleanly into proportional full-height stripe
        const stU = clamp((morphT * 1.45 - (idx / Math.max(1, data.length)) * 0.45));
        const fall = ss(clamp(stU / 0.45));
        const grow = eo(clamp((stU - 0.25) / 0.75));
        const boxCx = plotX0 + idx * stripeW + stripeW * 0.5;
        const cx = lerp(px, boxCx, grow);
        const cy = lerp(py, plotY0 + plotH * 0.5, fall);
        const baseR = isVertical ? 10 : 8.5;
        const w = lerp(baseR * 2, stripeW + 1.0, grow);
        const h = lerp(baseR * 2, plotH, grow);
        const rad = lerp(baseR, 0, clamp(grow * 1.5));
        g.save();
        g.globalAlpha = masterAlpha;
        g.fillStyle = fill;
        g.beginPath();
        g.roundRect(cx - w / 2, cy - h / 2, w, h, rad);
        g.fill();
        if (grow < 0.96) {
          g.globalAlpha = masterAlpha * (1 - grow);
          g.strokeStyle = P.ink;
          g.lineWidth = 1.6;
          g.stroke();
        }
        g.restore();
      } else {
        const baseR = isVertical ? 10 : 8.5;
        const pop = fresh < 0.24 ? 1 + 0.52 * Math.sin((fresh / 0.24) * Math.PI) * (1 - (fresh / 0.24) * 0.35) : 1;
        g.save();
        g.globalAlpha = masterAlpha;
        if (fresh < 0.58) {
          const rk = fresh / 0.58;
          g.strokeStyle = fill;
          g.globalAlpha = masterAlpha * (1 - rk) * 0.55;
          g.lineWidth = 1.6;
          g.beginPath();
          g.arc(px, py, baseR * (1.2 + rk * 2.4), 0, Math.PI * 2);
          g.stroke();
          g.globalAlpha = masterAlpha;
        }
        g.fillStyle = fill;
        g.beginPath();
        g.arc(px, py, baseR * pop, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = P.ink;
        g.lineWidth = 1.8;
        g.stroke();
        g.restore();
      }
    });

    // 8. Pinned Handwritten Annotations (Data-Space Pinned + 3-Phase Draw: Ring -> Leader -> Clipped Write-On!)
    let activeNoteTip: [number, number] | null = null;
    let activeNoteLift = 0.04;
    let activeNoteRed = false;

    const noteFade = morphT > 0 ? clamp(1 - morphT * 2.4) : 1;
    if (noteFade > 0.02) {
      data.forEach((d, idx) => {
        if (!d.note) return;
        const ph = getNotePhase(d, idx);
        if (sec < ph.t0) return;

        const px = coords[idx][0];
        const py = mode === "bars" ? coords[idx][1] - 24 : coords[idx][1];
        const tone = d.noteTone === "red" ? P.red : P.blue;
        const dx = d.noteDx ?? (idx > data.length * 0.55 ? -36 : 34);
        const dv = d.noteDv ?? (meta.maxV - meta.minV) * 0.22;
        const tx = px + dx;
        const ty = clamp(toY(d.value + dv), plotY0 + 36, plotY1 - 28);
        const isRight = dx < 0;

        g.save();
        g.globalAlpha = masterAlpha * noteFade;
        g.font = `700 ${noteFontSz}px 'Caveat', 'Ink Free', 'Segoe Print', cursive`;
        const tw = g.measureText(d.note).width;
        const leftX = isRight ? tx - tw : tx;

        // Phase 1: Un-closed hand-drawn ring around dot
        const uRing = seg(sec, ph.ring[0], ph.ring[1]);
        const ringPts = buildRingPts(px, py, isVertical ? 18 : 15.5, idx * 5 + 1);
        const rTip = pencilStroke(g, ringPts, { color: tone, width: 2.0, progress: uRing, seed: idx + 3 });

        // Phase 2: Curved leader from ring edge to note anchor
        const uLead = seg(sec, ph.lead[0], ph.lead[1]);
        const anchorPt: [number, number] = isRight ? [tx + 8, ty - 8] : [leftX - 8, ty - 8];
        const ang = Math.atan2(anchorPt[1] - py, anchorPt[0] - px);
        const ringEdge: [number, number] = [px + Math.cos(ang) * 16, py + Math.sin(ang) * 16];
        const lTip =
          uLead > 0
            ? pencilStroke(g, quadPts(ringEdge, anchorPt, isRight ? -0.2 : 0.2), {
                color: tone,
                width: 1.7,
                progress: uLead,
                seed: idx + 9,
              })
            : ringEdge;

        // Phase 3: Left-to-right clipped handwriting reveal with per-glyph jitter & grain!
        const uTxtRaw = seg(sec, ph.text[0], ph.text[1]);
        const hopFrac = isRight ? 0.16 : 0.0;
        const uTxt = isRight ? clamp((uTxtRaw - hopFrac) / (1 - hopFrac)) : uTxtRaw;
        if (uTxt > 0) {
          handTextGlyphs(g, d.note, leftX, ty, noteFontSz, tone, uTxt, idx + 11);
        }
        g.restore();

        // If pencil is currently performing this note, lock pencil tip directly to active phase!
        if (sec >= ph.t0 && sec <= ph.t1) {
          activeNoteRed = d.noteTone === "red";
          if (sec < ph.ring[1]) {
            activeNoteTip = rTip;
            activeNoteLift = 0.04;
          } else if (sec < ph.lead[1]) {
            activeNoteTip = lTip;
            activeNoteLift = 0.05;
          } else if (isRight && uTxtRaw < hopFrac) {
            const q = eio(uTxtRaw / hopFrac);
            activeNoteTip = [
              lerp(anchorPt[0], leftX, q),
              lerp(anchorPt[1], ty - noteFontSz * 0.3, q) - Math.sin(q * Math.PI) * 16,
            ];
            activeNoteLift = 0.05 + 0.32 * Math.sin(q * Math.PI);
          } else {
            const fx = uTxt * tw;
            const dance = Math.sin(fx * 0.45) * 0.5 + Math.sin(fx * 1.15 + 1.0) * 0.3;
            activeNoteTip = [leftX + fx, ty - noteFontSz * (0.28 + 0.22 * dance)];
            activeNoteLift = 0.04 + 0.05 * Math.abs(Math.sin(sec * 30));
          }
        }
      });
    }

    // 9. Source Footer in World Space
    if (sourceLabel) {
      g.save();
      g.globalAlpha = masterAlpha * titleAlpha;
      g.font = `600 17px Consolas, monospace`;
      g.fillStyle = P.inkSoft;
      g.textAlign = "left";
      g.fillText(sourceLabel, plotX0, plotY1 + 68);
      g.restore();
    }

    // 10. Frozen-Pane Left Y-Axis Strip (STYLE.md §6: when zoomed past plotX0, keep Y ticks legible!)
    const [axisScreenX] = w2s(cam, plotX0, plotY0, width, height);
    if (enableCamera && axisScreenX < 84 && axisGrow > 0.3) {
      const stripAlpha = masterAlpha * clamp((84 - axisScreenX) / 60) * 0.92;
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = stripAlpha;
      g.fillStyle = "rgba(246, 243, 236, 0.90)";
      g.fillRect(0, 0, 118, height);
      g.strokeStyle = P.rule;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(118, 0);
      g.lineTo(118, height);
      g.stroke();
      g.font = `600 18px Consolas, monospace`;
      g.fillStyle = P.inkSoft;
      g.textAlign = "right";
      for (let t = 0; t <= tickCount; t++) {
        const val = meta.minV + ((curMaxY - meta.minV) * t) / tickCount;
        const [, sy] = w2s(cam, plotX0, toY(val), width, height);
        if (sy > 50 && sy < height - 50) {
          const txt = curMaxY >= 20 ? `${Math.round(val)}${unit}` : `${val.toFixed(1)}${unit}`;
          g.fillText(txt, 108, sy + 6);
        }
      }
      g.restore();
    }

    // 11. Performing Red-Blue Pencil Choreography (World -> Screen Space)
    const pencilExitStart = morphAtSec ? morphAtSec - 0.85 : endSec - 0.65;
    const pencilExitT = eio(seg(sec, pencilExitStart, pencilExitStart + 0.65));

    if (data.length > 0 && pencilExitT < 0.99) {
      let worldTip: [number, number] = coords[0];
      let lift = 0.25;
      const tBreak = meta.firstBreaker ? meta.firstBreaker.atSec : -99;
      // Physical end-over-end 3D flip (blue -> red) right after startle recoil on frame break!
      const flipStart = tBreak > 0 ? tBreak + 0.32 : -99;
      const flipProg =
        flipStart > 0
          ? eio(seg(sec, flipStart, flipStart + 0.34))
          : activeNoteRed
          ? 1
          : 0;

      if (activeNoteTip) {
        worldTip = activeNoteTip;
        lift = activeNoteLift;
      } else if (tBreak > 0 && sec >= tBreak + 0.02 && sec < tBreak + 0.32) {
        // Startle recoil & nervous tremble right after breaking the ceiling!
        const bp = coords[meta.firstBreakerIdx];
        const ru = eo(seg(sec, tBreak + 0.02, tBreak + 0.14));
        worldTip = [
          bp[0] + 18 * ru + (hash1(sec * 57) - 0.5) * 2.5,
          bp[1] + 22 * ru + (hash1(sec * 73) - 0.5) * 2.5,
        ];
        lift = 0.35 * ru;
      } else if (tBreak > 0 && sec >= flipStart && sec < flipStart + 0.34) {
        // High arc during mid-air end-over-end pencil flip!
        const bp = coords[meta.firstBreakerIdx];
        const fu = seg(sec, flipStart, flipStart + 0.34);
        worldTip = [bp[0] + 18 - 32 * ss(fu), bp[1] + 22 - 48 * Math.sin(fu * Math.PI)];
        lift = 0.35 + 0.62 * Math.sin(fu * Math.PI);
      } else if (sec < data[0].atSec) {
        // Smooth entry from lower-right offstage with tap landing on dot #1
        const entU = eo(seg(sec, startSec, data[0].atSec));
        const offW = s2w(cam, width + 140, height + 140, width, height);
        worldTip = [lerp(offW[0], coords[0][0], entU), lerp(offW[1], coords[0][1], entU)];
        lift = lerp(0.85, 0.03, entU);
      } else {
        // Travel smoothly from point i-1 -> i with realistic lift arc & tap
        let found = false;
        for (let i = 1; i < data.length; i++) {
          const t1 = data[i].atSec;
          const prevT = data[i - 1].atSec;
          if (sec <= t1) {
            const trav = Math.min(0.42, (t1 - prevT) * 0.72);
            const t0 = t1 - trav;
            if (sec >= t0) {
              const u = ss((sec - t0) / Math.max(1e-4, t1 - t0));
              worldTip = [lerp(coords[i - 1][0], coords[i][0], u), lerp(coords[i - 1][1], coords[i][1], u)];
              lift = u > 0.65 ? 0.22 * Math.sin(((u - 0.65) / 0.35) * Math.PI) : 0.04;
            } else {
              worldTip = coords[i - 1];
              lift = 0.24 + 0.06 * Math.sin(sec * 5);
            }
            found = true;
            break;
          }
        }
        if (!found) {
          worldTip = coords[coords.length - 1];
          lift = 0.35;
        }
      }

      // Smooth offstage exit before full-view Encoding Morph
      let screenTip = w2s(cam, worldTip[0], worldTip[1], width, height);
      if (pencilExitT > 0) {
        screenTip = [
          lerp(screenTip[0], width + 240, pencilExitT),
          lerp(screenTip[1], height + 240, pencilExitT),
        ];
        lift = lerp(lift, 0.9, pencilExitT);
      }

      // Steepen posture angle slightly during dense passages so barrel stays clear of fresh dots
      const penAngle = lerp(0.60, 0.88, clamp((sec - startSec) / dur));
      drawPerformingPencil(g, screenTip, {
        scale: isVertical ? 0.96 : 0.94,
        lift: clamp(lift, 0, 1.15),
        flip: flipProg,
        angle: penAngle,
        alpha: masterAlpha * (1 - pencilExitT),
      });
    }
  }, [
    active,
    sec,
    startSec,
    endSec,
    width,
    height,
    isVertical,
    title,
    subtitle,
    unit,
    sourceLabel,
    data,
    mode,
    referenceValue,
    referenceLabel,
    initialMaxY,
    morphAtSec,
    enableCamera,
    accentHex,
    meta,
  ]);

  if (!active) return null;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 18 }}>
      <canvas ref={canvasRef} width={width} height={height} style={{ width: "100%", height: "100%" }} />
    </AbsoluteFill>
  );
};
