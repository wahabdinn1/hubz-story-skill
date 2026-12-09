/**
 * Hubz Story — Hand-Drawn Data Storytelling Canvas (`HubzDataSketch.tsx`)
 *
 * Reusable 16:9 Long-Form & 9:16 Shorts data-journalism component inspired by
 * `lemo-opuscar/styles/dataviz` (MIT demo engine).
 *
 * Features:
 * - Warm cream textured paper (`#F6F3EC`) + subtle dot grid (matches Hubz ink-watercolor aesthetic)
 * - Performing red-blue pencil (`blue` = context/normal, `red` = record/warning) with dynamic lift shadow
 * - 3 chart modes: `"line"` (dot + ink curve with Breaking-the-Frame + Ratchet Rescale),
 *   `"bars"` (hand-drawn bars), and `"morph-stripes"` (dot-to-stripe encoding morph)
 * - Pinned hand-drawn annotations (curved leader + un-closed ring around mark)
 * - 100% deterministic seeded PRNG (frame-exact across multi-threaded Remotion renders)
 */

import React, { useEffect, useMemo, useRef } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

export type DataPoint = {
  label: string;
  value: number;
  atSec: number;
  note?: string;
  noteTone?: "blue" | "red";
  noteDx?: number;
  noteDy?: number;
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
  /** Optional reference baseline drawn as a dashed rule (e.g. WHO limit or historical mean). */
  referenceValue?: number;
  referenceLabel?: string;
  /** Initial Y ceiling before a spike breaks the top frame and triggers a ratchet rescale. */
  initialMaxY?: number;
  /** Optional time (sec) to morph dots into full-height proportional stripes in `"morph-stripes"` mode. */
  morphAtSec?: number;
  /** Optional custom accent override for the highlight bar/dot (default uses diverging blue-red ramp). */
  accentHex?: string;
  /** Margin around plot for safe-zone clearance (Shorts 9:16 auto-expands top/bottom). */
  insetPx?: { top?: number; bottom?: number; left?: number; right?: number };
}

const PALETTE = {
  paper: "#F6F3EC",
  dotgrid: "#E2DACB",
  ink: "#1A1A2E",
  inkSoft: "#5F5A54",
  rule: "#D7CFC1",
  blue: "#2B5B84",
  red: "#B8293A",
  gold: "#D4A017",
  wood: "#E3C79C",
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
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t), 3);

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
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

function drawWobblyStroke(
  g: CanvasRenderingContext2D,
  pts: [number, number][],
  opts: { color: string; width: number; progress?: number; seed?: number; wobble?: number; alpha?: number }
): [number, number] {
  const { color, width, progress = 1, seed = 1, wobble = 0.7, alpha = 0.92 } = opts;
  if (pts.length < 2 || progress <= 0) return pts[0] ?? [0, 0];

  // Dense deterministic resampling
  const dense: [number, number][] = [pts[0]];
  const lens: number[] = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const d = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(d / 4));
    for (let k = 1; k <= steps; k++) {
      total += d / steps;
      dense.push([ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps]);
      lens.push(total);
    }
  }

  const endLen = total * clamp(progress);
  g.save();
  g.strokeStyle = color;
  g.lineCap = "round";
  g.lineJoin = "round";
  let tip: [number, number] = dense[0];

  for (let i = 1; i < dense.length; i++) {
    if (lens[i - 1] > endLen) break;
    const prev = dense[i - 1];
    let [bx, by] = dense[i];
    if (lens[i] > endLen) {
      const k = (endLen - lens[i - 1]) / Math.max(1e-4, lens[i] - lens[i - 1]);
      bx = prev[0] + (bx - prev[0]) * k;
      by = prev[1] + (by - prev[1]) * k;
    }
    const jx = (hash1(i * 1.9 + seed * 17) - 0.5) * wobble * width;
    const jy = (hash1(i * 2.7 + seed * 29) - 0.5) * wobble * width;
    const grain = 1 - 0.25 * hash1(i * 3.1 + seed * 11);
    g.globalAlpha = alpha * grain;
    g.lineWidth = width * (0.88 + 0.24 * hash1(i + seed));
    g.beginPath();
    g.moveTo(prev[0] + jx * 0.5, prev[1] + jy * 0.5);
    g.lineTo(bx + jx, by + jy);
    g.stroke();
    tip = [bx, by];
  }
  g.restore();
  return tip;
}

function buildRingPts(cx: number, cy: number, r: number, seed: number): [number, number][] {
  const out: [number, number][] = [];
  const n = 36;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = -2.1 + t * 1.12 * Math.PI * 2;
    const rr = r * (1 + 0.08 * Math.sin(t * 5 + seed) + t * 0.05);
    out.push([cx + Math.cos(a) * rr * 1.08, cy + Math.sin(a) * rr]);
  }
  return out;
}

function drawRedBluePencil(
  g: CanvasRenderingContext2D,
  tip: [number, number],
  opts: { scale: number; lift: number; redEnd: boolean; angle?: number; alpha?: number }
) {
  const { scale, lift, redEnd, angle = 0.62, alpha = 1 } = opts;
  if (alpha <= 0.01) return;
  const Lg = 16;
  const Lw = 56;
  const Wd = 24;
  const len = 1100;
  const lz = 1 + lift * 0.24;

  // Soft cast shadow shifting farther as pencil lifts off paper
  const shOff = 4 + lift * 46 * scale;
  g.save();
  g.globalAlpha = alpha * (0.20 - lift * 0.07);
  g.translate(tip[0] + shOff * 0.8, tip[1] + shOff * 1.05);
  g.rotate(angle);
  g.scale(scale * lz, scale * lz);
  g.fillStyle = "rgba(65, 48, 30, 1)";
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(Lg + Lw, -Wd * 0.5);
  g.lineTo(Lg + Lw + len, -Wd * 0.5);
  g.lineTo(Lg + Lw + len, Wd * 0.5);
  g.lineTo(Lg + Lw, Wd * 0.5);
  g.closePath();
  g.fill();
  g.restore();

  // Main red-blue hex pencil body
  g.save();
  g.globalAlpha = alpha;
  g.translate(tip[0], tip[1]);
  g.rotate(angle);
  g.scale(scale * lz, scale * lz);

  const cFront = redEnd ? PALETTE.red : PALETTE.blue;
  const cBack = redEnd ? PALETTE.blue : PALETTE.red;
  g.fillStyle = cFront;
  g.fillRect(Lg + Lw - 2, -Wd / 2, len * 0.45, Wd);
  g.fillStyle = cBack;
  g.fillRect(Lg + Lw - 2 + len * 0.45, -Wd / 2, len * 0.55, Wd);
  // Top highlight & bottom shadow bevel on hex barrel
  g.fillStyle = "rgba(255,255,255,0.20)";
  g.fillRect(Lg + Lw - 2, -Wd / 2 + 3, len, 5);
  g.fillStyle = "rgba(0,0,0,0.18)";
  g.fillRect(Lg + Lw - 2, Wd / 2 - 6, len, 6);

  // Sharpened wood cone
  g.fillStyle = PALETTE.wood;
  g.beginPath();
  g.moveTo(Lg * 0.9, -3.4);
  g.lineTo(Lg + Lw, -Wd / 2);
  g.lineTo(Lg + Lw, Wd / 2);
  g.lineTo(Lg * 0.9, 3.4);
  g.closePath();
  g.fill();

  // Coloured graphite lead tip
  g.fillStyle = redEnd ? "#8F1F2E" : "#1F4466";
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(Lg, -3.8);
  g.lineTo(Lg, 3.8);
  g.closePath();
  g.fill();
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
  accentHex,
  insetPx,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const sec = frame / fps;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const isVertical = height > width;
  const active = sec >= startSec && sec <= endSec;

  const stats = useMemo(() => {
    const vals = data.map((d) => d.value);
    const minV = Math.min(0, ...vals, referenceValue ?? 0);
    const maxV = Math.max(...vals, referenceValue ?? 1, 1);
    const midV = referenceValue ?? (minV + maxV) * 0.5;
    const spanV = Math.max(1e-4, Math.max(Math.abs(maxV - midV), Math.abs(midV - minV)));
    return { minV, maxV, midV, spanV };
  }, [data, referenceValue]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active) return;
    const g = canvas.getContext("2d");
    if (!g) return;

    const dt = sec - startSec;
    const exitAlpha = clamp((endSec - sec) / 0.25);
    const enterAlpha = easeOutCubic(dt / 0.22);
    const masterAlpha = enterAlpha * exitAlpha;

    // 1. Cream paper fill + deterministic paper fibre + faint dot grid
    g.clearRect(0, 0, width, height);
    g.fillStyle = PALETTE.paper;
    g.fillRect(0, 0, width, height);

    const dotStep = isVertical ? 28 : 26;
    g.fillStyle = PALETTE.dotgrid;
    for (let x = dotStep; x < width; x += dotStep) {
      for (let y = dotStep; y < height; y += dotStep) {
        g.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
      }
    }
    // Subtle deterministic paper fibres
    g.save();
    g.lineWidth = 0.8;
    for (let k = 0; k < 140; k++) {
      const fx = hash1(k * 7.3) * width;
      const fy = hash1(k * 13.7) * height;
      const fa = hash1(k * 21.1) * Math.PI * 2;
      const fl = 6 + hash1(k * 5.9) * 18;
      g.strokeStyle = k % 2 === 0 ? "rgba(120,100,72,0.08)" : "rgba(255,255,255,0.35)";
      g.beginPath();
      g.moveTo(fx, fy);
      g.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl);
      g.stroke();
    }
    g.restore();

    // Plot bounding box (respects Shorts 9:16 safe zones automatically)
    const padTop = insetPx?.top ?? (isVertical ? 320 : 195);
    const padBottom = insetPx?.bottom ?? (isVertical ? 520 : 155);
    const padLeft = insetPx?.left ?? (isVertical ? 145 : 200);
    const padRight = insetPx?.right ?? (isVertical ? 96 : 140);
    const plotX0 = padLeft;
    const plotX1 = width - padRight;
    const plotY0 = padTop;
    const plotY1 = height - padBottom;
    const plotW = Math.max(120, plotX1 - plotX0);
    const plotH = Math.max(120, plotY1 - plotY0);

    // Compute visible data ceiling & Breaking-the-Frame ratchet rescale
    const visiblePts = data.filter((d) => sec >= d.atSec);
    const firstBreaker = initialMaxY
      ? data.find((d) => d.value > initialMaxY)
      : undefined;

    let currentMaxY = stats.maxV * 1.12;
    let frameBroken = false;
    let frameBreakJolt = 0;
    if (initialMaxY && firstBreaker) {
      if (sec < firstBreaker.atSec) {
        currentMaxY = initialMaxY;
      } else {
        const sinceBreak = sec - firstBreaker.atSec;
        frameBroken = true;
        // Hold pierced frame for 0.35s so viewer sees the scar, then ratchet rescale smoothly
        const rescaleT = easeOutCubic((sinceBreak - 0.35) / 0.55);
        currentMaxY = lerp(initialMaxY, stats.maxV * 1.14, rescaleT);
        frameBreakJolt = sinceBreak < 0.28 ? Math.sin(sinceBreak * 58) * (1 - sinceBreak / 0.28) * 6 : 0;
      }
    }

    const toX = (idx: number) => {
      if (mode === "bars") {
        return plotX0 + (plotW / Math.max(1, data.length)) * (idx + 0.5);
      }
      return data.length <= 1
        ? plotX0 + plotW * 0.5
        : plotX0 + (idx / (data.length - 1)) * plotW;
    };
    const toY = (val: number) => {
      const frac = (val - stats.minV) / Math.max(1e-4, currentMaxY - stats.minV);
      return plotY1 - frac * plotH;
    };

    // 2. Editorial Headline + Subtitle + Source
    g.save();
    g.globalAlpha = masterAlpha;
    g.translate(0, frameBreakJolt);
    const titleSize = isVertical ? 44 : 52;
    g.font = `800 ${titleSize}px Georgia, 'Times New Roman', serif`;
    g.fillStyle = PALETTE.ink;
    g.textAlign = "left";
    g.fillText(title, plotX0, plotY0 - (isVertical ? 88 : 74));

    if (subtitle) {
      g.font = `500 ${isVertical ? 23 : 24}px 'Segoe UI', Inter, sans-serif`;
      g.fillStyle = PALETTE.inkSoft;
      g.fillText(subtitle, plotX0, plotY0 - (isVertical ? 46 : 36));
    }

    // 3. Axes + Horizontal Gridlines + Optional Reference Baseline
    const axisProg = easeOutCubic(dt / 0.45);
    const tickCount = 4;
    g.font = `600 ${isVertical ? 20 : 19}px Consolas, 'Courier New', monospace`;
    g.fillStyle = PALETTE.inkSoft;
    g.textAlign = "right";
    for (let t = 0; t <= tickCount; t++) {
      const val = stats.minV + ((currentMaxY - stats.minV) * t) / tickCount;
      const y = toY(val);
      g.strokeStyle = PALETTE.rule;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(plotX0, y);
      g.lineTo(plotX0 + plotW * axisProg, y);
      g.stroke();
      const labelTxt =
        currentMaxY >= 20
          ? `${Math.round(val)}${unit}`
          : Number.isInteger(val)
          ? `${val}${unit}`
          : `${val.toFixed(1)}${unit}`;
      g.fillText(labelTxt, plotX0 - 22, y + 6);
    }

    // Top frame rule (tears cleanly if Breaking the Frame occurred!)
    g.strokeStyle = frameBroken ? PALETTE.red : PALETTE.inkSoft;
    g.lineWidth = frameBroken ? 2.2 : 1.3;
    g.beginPath();
    g.moveTo(plotX0, plotY0);
    g.lineTo(plotX0 + plotW * axisProg, plotY0);
    g.stroke();

    // Main inked Y and X axes
    drawWobblyStroke(g, [[plotX0, plotY1], [plotX0, plotY0]], {
      color: PALETTE.ink,
      width: 2.6,
      progress: axisProg,
      seed: 101,
      wobble: 0.35,
    });
    drawWobblyStroke(g, [[plotX0, plotY1], [plotX1, plotY1]], {
      color: PALETTE.ink,
      width: 2.6,
      progress: axisProg,
      seed: 102,
      wobble: 0.35,
    });

    if (referenceValue !== undefined) {
      const ry = toY(referenceValue);
      g.save();
      g.setLineDash([8, 7]);
      g.strokeStyle = PALETTE.blue;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(plotX0, ry);
      g.lineTo(plotX1, ry);
      g.stroke();
      g.setLineDash([]);
      if (referenceLabel) {
        g.font = `700 ${isVertical ? 19 : 18}px Consolas, monospace`;
        g.fillStyle = PALETTE.blue;
        g.textAlign = "right";
        g.fillText(referenceLabel, plotX1, ry - 10);
      }
      g.restore();
    }

    // X-axis tick labels
    g.font = `600 ${isVertical ? 19 : 18}px Consolas, monospace`;
    g.fillStyle = PALETTE.inkSoft;
    g.textAlign = "center";
    const stepLabel = data.length > 8 ? 2 : 1;
    data.forEach((d, idx) => {
      if (idx % stepLabel === 0 || idx === data.length - 1) {
        g.fillText(d.label, toX(idx), plotY1 + 32);
      }
    });

    // 4. Data Series Rendering (Line / Bars / Morph-Stripes) + Pencil Tracking
    const morphT =
      mode === "morph-stripes" && morphAtSec !== undefined
        ? easeOutCubic((sec - morphAtSec) / 1.1)
        : 0;

    let pencilTip: [number, number] = [plotX0 + plotW * 0.85, plotY1 - 40];
    let pencilLift = 0.85;
    let pencilRed = false;

    if (mode === "bars") {
      const barSlot = plotW / Math.max(1, data.length);
      const barW = Math.min(isVertical ? 76 : 96, barSlot * 0.58);
      data.forEach((d, idx) => {
        if (sec < d.atSec) return;
        const grow = easeOutCubic((sec - d.atSec) / 0.36);
        const cx = plotX0 + barSlot * (idx + 0.5);
        const targetY = toY(d.value);
        const topY = lerp(plotY1, targetY, grow);
        const normU = (d.value - stats.midV) / stats.spanV;
        const fill = d.highlight && accentHex ? accentHex : rampColor(normU, 0.92);

        g.save();
        g.fillStyle = fill;
        g.fillRect(cx - barW / 2, topY, barW, plotY1 - topY);
        g.strokeStyle = PALETTE.ink;
        g.lineWidth = 2.4;
        g.strokeRect(cx - barW / 2, topY, barW, plotY1 - topY);
        g.font = `800 ${isVertical ? 22 : 21}px Consolas, monospace`;
        g.fillStyle = d.highlight ? PALETTE.red : PALETTE.ink;
        g.textAlign = "center";
        g.fillText(`${d.value}${unit}`, cx, topY - 12);
        g.restore();

        if (grow < 0.99 || idx === visiblePts.length - 1) {
          pencilTip = [cx + barW * 0.2, topY];
          pencilLift = grow < 0.95 ? 0.06 : 0.45;
          pencilRed = Boolean(d.highlight || normU > 0.35);
        }
      });
    } else {
      // Line or Morph-Stripes mode
      const coords: [number, number][] = data.map((d, idx) => [toX(idx), toY(d.value)]);
      const drawnPts: [number, number][] = [];
      for (let i = 0; i < data.length; i++) {
        if (sec >= data[i].atSec) {
          drawnPts.push(coords[i]);
          if (i + 1 < data.length && sec < data[i + 1].atSec) {
            const segT = clamp((sec - data[i].atSec) / Math.max(0.05, data[i + 1].atSec - data[i].atSec));
            const ix = lerp(coords[i][0], coords[i + 1][0], easeOutCubic(segT));
            const iy = lerp(coords[i][1], coords[i + 1][1], easeOutCubic(segT));
            drawnPts.push([ix, iy]);
            pencilTip = [ix, iy];
            pencilLift = segT < 0.85 ? 0.05 : 0.35;
            pencilRed = data[i].value > stats.midV || Boolean(data[i].highlight);
          }
        }
      }

      if (drawnPts.length >= 2 && morphT < 0.92) {
        drawWobblyStroke(g, drawnPts, {
          color: PALETTE.ink,
          width: isVertical ? 4.0 : 3.2,
          progress: 1,
          seed: 77,
          wobble: 0.45,
          alpha: (1 - morphT) * 0.94,
        });
      }

      const stripeW = plotW / Math.max(1, data.length);
      data.forEach((d, idx) => {
        if (sec < d.atSec) return;
        const fresh = sec - d.atSec;
        const [px, py] = coords[idx];
        const normU = (d.value - stats.midV) / stats.spanV;
        const fill = d.highlight && accentHex ? accentHex : rampColor(normU, 1);
        const baseR = isVertical ? 11 : 9.5;

        if (morphT > 0.01) {
          // Staggered Encoding Morph: dot expands smoothly into proportional stripe
          const stU = easeOutCubic(clamp((morphT * 1.4 - (idx / Math.max(1, data.length)) * 0.4)));
          const boxX = plotX0 + idx * stripeW + stripeW * 0.5;
          const cx = lerp(px, boxX, stU);
          const cy = lerp(py, plotY0 + plotH * 0.5, stU);
          const w = lerp(baseR * 2, stripeW + 1, stU);
          const h = lerp(baseR * 2, plotH, stU);
          g.save();
          g.fillStyle = fill;
          g.fillRect(cx - w / 2, cy - h / 2, w, h);
          if (stU < 0.9) {
            g.globalAlpha = 1 - stU;
            g.strokeStyle = PALETTE.ink;
            g.lineWidth = 2;
            g.strokeRect(cx - w / 2, cy - h / 2, w, h);
          }
          g.restore();
        } else {
          // Pop + landing ripple on each dot
          const pop = fresh < 0.25 ? 1 + 0.48 * Math.sin((fresh / 0.25) * Math.PI) : 1;
          if (fresh < 0.55) {
            const rk = fresh / 0.55;
            g.save();
            g.strokeStyle = fill;
            g.globalAlpha = (1 - rk) * 0.55;
            g.lineWidth = 2;
            g.beginPath();
            g.arc(px, py, baseR * (1.2 + rk * 2.2), 0, Math.PI * 2);
            g.stroke();
            g.restore();
          }
          g.save();
          g.fillStyle = fill;
          g.beginPath();
          g.arc(px, py, baseR * pop, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = PALETTE.ink;
          g.lineWidth = 2.2;
          g.stroke();
          g.restore();
        }

        if (idx === visiblePts.length - 1 && morphT < 0.05) {
          pencilTip = [px, py];
          pencilLift = fresh < 0.2 ? 0.04 : 0.42;
          pencilRed = d.noteTone === "red" || Boolean(d.highlight) || normU > 0.35;
        }
      });
    }

    // 5. Pinned Handwritten Annotations (wobbly curved leader + un-closed ring)
    data.forEach((d, idx) => {
      if (!d.note || sec < d.atSec + 0.15) return;
      const nProg = easeOutCubic((sec - (d.atSec + 0.15)) / 0.55);
      const px = toX(idx);
      const py = mode === "bars" ? toY(d.value) - 24 : toY(d.value);
      const tone = d.noteTone === "red" ? PALETTE.red : PALETTE.blue;
      const dx = d.noteDx ?? (idx > data.length * 0.6 ? -135 : 85);
      const dy = d.noteDy ?? -78;
      const nx = clamp(px + dx, plotX0 + 30, plotX1 - 30);
      const ny = clamp(py + dy, plotY0 + 36, plotY1 - 40);

      // Un-closed hand-drawn circle around data mark
      drawWobblyStroke(g, buildRingPts(px, py, isVertical ? 20 : 17, idx + 5), {
        color: tone,
        width: 2.2,
        progress: nProg,
        seed: idx * 7 + 3,
        wobble: 0.45,
      });

      // Curved leader from note to mark
      const mx = (nx + px) * 0.5 - (py - ny) * 0.18;
      const my = (ny + py) * 0.5 + (px - nx) * 0.18;
      const qPts: [number, number][] = Array.from({ length: 16 }, (_, k) => {
        const u = k / 15;
        const iv = 1 - u;
        return [
          iv * iv * nx + 2 * iv * u * mx + u * u * px,
          iv * iv * (ny + 12) + 2 * iv * u * my + u * u * py,
        ];
      });
      drawWobblyStroke(g, qPts, { color: tone, width: 1.9, progress: nProg, seed: idx * 11, wobble: 0.35 });

      // Handwritten-style note text (Caveat / cursive italic fallback)
      g.save();
      g.globalAlpha = nProg * masterAlpha;
      g.font = `italic 700 ${isVertical ? 28 : 26}px 'Caveat', 'Segoe Script', Georgia, serif`;
      g.fillStyle = tone;
      g.textAlign = dx < 0 ? "right" : "left";
      g.fillText(d.note, nx, ny);
      g.restore();
    });

    // 6. Subtle source footer line
    if (sourceLabel) {
      g.font = `600 ${isVertical ? 18 : 17}px Consolas, monospace`;
      g.fillStyle = PALETTE.inkSoft;
      g.textAlign = "left";
      g.fillText(sourceLabel, plotX0, plotY1 + (isVertical ? 76 : 68));
    }
    g.restore();

    // 7. Performing Red-Blue Pencil on top (hides smoothly during full-stripe morph)
    const pencilFade = morphAtSec !== undefined ? clamp(1 - (sec - (morphAtSec - 0.2)) / 0.35) : 1;
    if (visiblePts.length > 0 && pencilFade > 0.02) {
      drawRedBluePencil(g, pencilTip, {
        scale: isVertical ? 1.05 : 1.0,
        lift: pencilLift,
        redEnd: pencilRed,
        alpha: masterAlpha * pencilFade,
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
    accentHex,
    insetPx,
    stats,
  ]);

  if (!active) return null;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 18 }}>
      <canvas ref={canvasRef} width={width} height={height} style={{ width: "100%", height: "100%" }} />
    </AbsoluteFill>
  );
};
