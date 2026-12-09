/**
 * Hubz Story — Agent Crowd Simulation to Bar Chart (`HubzCrowdSim.tsx`)
 *
 * MIT craft adaptation of `lemo-opuscar/styles/pip-simulation`:
 * - Warm matte paper lab board (`#F7F5F0`) with 1-unit & 5-unit gridlines
 * - Deterministic seeded crowd of expressive mini-agents ("Pips": mochi silhouette, soft tuft,
 *   radial contact shadow, glossy bead eyes, cheek blush, periodic synchronized blink)
 * - 1 Pip = 1 individual sample: agents wander organically across the board, then march with
 *   bouncy steps to line up directly into printed proportion columns (turning the crowd itself
 *   into the bar chart!)
 */

import React, { useEffect, useMemo, useRef } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

export interface CrowdGroupSpec {
  label: string;
  /** Number of individual Pips in this group (total sum across groups = total crowd size). */
  count: number;
  /** Optional formatted stat above the column (defaults to `${count}`). */
  valueLabel?: string;
  /** Optional override color (defaults to cohesive 5-team Pip palette). */
  color?: string;
  /** Highlights the winning/focus group with the mint outcome underline (`#4FBF8F`). */
  highlight?: boolean;
}

export interface HubzCrowdSimProps {
  title: string;
  subtitle?: string;
  sourceLabel?: string;
  groups: CrowdGroupSpec[];
  startSec: number;
  endSec: number;
  /** Time (sec) when the wandering crowd begins marching into sorted bar columns. */
  sortAtSec: number;
  seed?: number;
}

const TEAM_PALETTE = ["#4A6FE3", "#8B67D6", "#E0607E", "#F2604A", "#F6BE45"];
const MINT_ACCENT = "#4FBF8F";

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t);
const seg = (t: number, a: number, b: number) => clamp((t - a) / Math.max(1e-4, b - a));
const eo = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const eio = (t: number) => {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

interface AgentSeed {
  id: number;
  groupIdx: number;
  slotInGroup: number;
  color: string;
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  phase: number;
  delay: number;
}

export const HubzCrowdSim: React.FC<HubzCrowdSimProps> = ({
  title,
  subtitle,
  sourceLabel,
  groups,
  startSec,
  endSec,
  sortAtSec,
  seed = 42,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const sec = frame / fps;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isVertical = height > width;
  const active = sec >= startSec && sec <= endSec;

  const agents = useMemo<AgentSeed[]>(() => {
    const out: AgentSeed[] = [];
    let id = 0;
    groups.forEach((grp, gIdx) => {
      const col = grp.color ?? TEAM_PALETTE[gIdx % TEAM_PALETTE.length];
      for (let s = 0; s < Math.max(0, Math.round(grp.count)); s++) {
        out.push({
          id,
          groupIdx: gIdx,
          slotInGroup: s,
          color: col,
          x0: 0.14 + hash1(seed + id * 3.17) * 0.72,
          y0: 0.18 + hash1(seed + id * 7.91 + 19) * 0.68,
          vx: (hash1(seed + id * 11.3) - 0.5) * 0.14,
          vy: (hash1(seed + id * 17.7) - 0.5) * 0.12,
          phase: hash1(seed + id * 23.9) * Math.PI * 2,
          delay: hash1(seed + id * 5.3) * 0.42,
        });
        id++;
      }
    });
    return out;
  }, [groups, seed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active) return;
    const g = canvas.getContext("2d");
    if (!g) return;

    const dt = sec - startSec;
    const masterAlpha = eo(dt / 0.2) * clamp((endSec - sec) / 0.24);

    // Lab board geometry
    const boardPadX = isVertical ? 54 : 112;
    const boardTop = isVertical ? 260 : 178;
    const boardBottom = isVertical ? height - 430 : height - 122;
    const boardX0 = boardPadX;
    const boardX1 = width - boardPadX;
    const boardW = boardX1 - boardX0;
    const boardH = boardBottom - boardTop;

    // 1. Warm haze desk + matte paper lab board slab
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "#EAE6DE";
    g.fillRect(0, 0, width, height);

    g.save();
    g.globalAlpha = masterAlpha;
    // Soft slab drop shadow
    g.fillStyle = "rgba(40, 34, 26, 0.12)";
    g.beginPath();
    g.roundRect(boardX0 + 8, boardTop + 12, boardW, boardH, 16);
    g.fill();

    // Matte warm paper slab
    g.fillStyle = "#F7F5F0";
    g.beginPath();
    g.roundRect(boardX0, boardTop, boardW, boardH, 16);
    g.fill();
    g.strokeStyle = "#2A2622";
    g.lineWidth = 2;
    g.stroke();

    // Clipped 1-unit & 5-unit lab grid
    g.save();
    g.beginPath();
    g.roundRect(boardX0, boardTop, boardW, boardH, 16);
    g.clip();
    const gridStep = 28;
    for (let gx = boardX0, i = 0; gx <= boardX1; gx += gridStep, i++) {
      g.strokeStyle = i % 5 === 0 ? "rgba(42,38,34,0.12)" : "rgba(42,38,34,0.05)";
      g.lineWidth = i % 5 === 0 ? 1.2 : 0.8;
      g.beginPath();
      g.moveTo(gx, boardTop);
      g.lineTo(gx, boardBottom);
      g.stroke();
    }
    for (let gy = boardTop, i = 0; gy <= boardBottom; gy += gridStep, i++) {
      g.strokeStyle = i % 5 === 0 ? "rgba(42,38,34,0.12)" : "rgba(42,38,34,0.05)";
      g.lineWidth = i % 5 === 0 ? 1.2 : 0.8;
      g.beginPath();
      g.moveTo(boardX0, gy);
      g.lineTo(boardX1, gy);
      g.stroke();
    }

    // 2. Printed Bar Column Foundations (fade in smoothly as Pips march in)
    const gCount = Math.max(1, groups.length);
    const maxCount = Math.max(1, ...groups.map((gr) => gr.count));
    const colSlotW = (boardW - 80) / gCount;
    const pipR = isVertical
      ? clamp(Math.min(18, colSlotW / 9.5), 9.5, 17)
      : clamp(Math.min(19, colSlotW / 12.5), 10.5, 18.5);
    const colsPerBin = Math.max(3, Math.min(8, Math.floor((colSlotW * 0.72) / (pipR * 2.15))));
    const rowsMax = Math.ceil(maxCount / colsPerBin);
    const rowPitch = Math.min(pipR * 2.15, (boardH - 170) / Math.max(1, rowsMax));
    const baseLineY = boardBottom - 68;

    const barPlateAlpha = eo(seg(sec, sortAtSec + 0.15, sortAtSec + 1.15));
    const countAlpha = eo(seg(sec, sortAtSec + 1.15, sortAtSec + 1.65));

    groups.forEach((grp, idx) => {
      const col = grp.color ?? TEAM_PALETTE[idx % TEAM_PALETTE.length];
      const cx = boardX0 + 40 + colSlotW * (idx + 0.5);
      const binW = colsPerBin * pipR * 2.15 + 18;
      const binRows = Math.ceil(Math.max(1, grp.count) / colsPerBin);
      const binH = binRows * rowPitch + 24;

      if (barPlateAlpha > 0.01) {
        g.save();
        g.globalAlpha = masterAlpha * barPlateAlpha * 0.16;
        g.fillStyle = col;
        g.beginPath();
        g.roundRect(cx - binW / 2, baseLineY - binH, binW, binH + 8, 10);
        g.fill();
        g.globalAlpha = masterAlpha * barPlateAlpha * 0.55;
        g.strokeStyle = grp.highlight ? MINT_ACCENT : "#2A2622";
        g.lineWidth = grp.highlight ? 2.6 : 1.3;
        g.stroke();
        g.restore();
      }

      // Printed group label along baseline
      g.save();
      g.globalAlpha = masterAlpha * (0.4 + 0.6 * barPlateAlpha);
      g.font = `700 ${isVertical ? 20 : 21}px 'Segoe UI', Inter, sans-serif`;
      g.fillStyle = "#1E1C1A";
      g.textAlign = "center";
      g.fillText(grp.label, cx, baseLineY + 34);
      if (grp.highlight && countAlpha > 0.01) {
        const lw = g.measureText(grp.label).width;
        g.fillStyle = MINT_ACCENT;
        g.fillRect(cx - lw / 2, baseLineY + 41, lw * countAlpha, 4);
      }
      g.restore();

      // Count readout above stacked Pips
      if (countAlpha > 0.01) {
        const readout = grp.valueLabel ?? `${grp.count}`;
        g.save();
        g.globalAlpha = masterAlpha * countAlpha;
        g.font = `800 ${isVertical ? 30 : 34}px 'IBM Plex Mono', Consolas, monospace`;
        g.fillStyle = grp.highlight ? "#1C7A56" : col;
        g.textAlign = "center";
        g.fillText(readout, cx, baseLineY - binH - 16 - (1 - countAlpha) * 10);
        g.restore();
      }
    });

    // 3. Draw Pips (sorted back-to-front by Y so overlap looks genuinely 3D!)
    const positions = agents.map((ag) => {
      // Phase A: Organic bounded wander on the lab bench
      const wanderT = Math.min(sec, sortAtSec + ag.delay) - startSec;
      const wxNorm = clamp(
        ag.x0 + Math.sin(wanderT * 1.15 + ag.phase) * 0.07 + ag.vx * Math.sin(wanderT * 0.6),
        0.06,
        0.94
      );
      const wyNorm = clamp(
        ag.y0 + Math.cos(wanderT * 1.05 + ag.phase * 1.3) * 0.06 + ag.vy * Math.cos(wanderT * 0.55),
        0.10,
        0.84
      );
      const wx = boardX0 + 36 + wxNorm * (boardW - 72);
      const wy = boardTop + 36 + wyNorm * (boardH - 120);

      // Phase B: Target stacked slot inside assigned bar column
      const cx = boardX0 + 40 + colSlotW * (ag.groupIdx + 0.5);
      const colIdx = ag.slotInGroup % colsPerBin;
      const rowIdx = Math.floor(ag.slotInGroup / colsPerBin);
      const tx = cx + (colIdx - (colsPerBin - 1) / 2) * (pipR * 2.15);
      const ty = baseLineY - pipR * 0.9 - rowIdx * rowPitch;

      const marchU = eio(seg(sec, sortAtSec + ag.delay, sortAtSec + ag.delay + 0.95));
      const hop = marchU > 0 && marchU < 1 ? Math.abs(Math.sin(marchU * Math.PI * 4)) * pipR * 0.55 : 0;
      const idleBob = Math.abs(Math.sin(sec * 3.8 + ag.phase)) * (1 - marchU) * 3.2;

      return {
        ag,
        x: lerp(wx, tx, marchU),
        y: lerp(wy, ty, marchU) - hop - idleBob,
        groundY: lerp(wy, ty, marchU),
        hop: hop + idleBob,
        marchU,
      };
    });

    positions.sort((a, b) => a.groundY - b.groundY);

    for (const p of positions) {
      const r = pipR;
      // Soft radial contact shadow on the paper board
      g.save();
      g.globalAlpha = masterAlpha * clamp(0.22 - p.hop * 0.01, 0.06, 0.22);
      g.fillStyle = "#2A241D";
      g.beginPath();
      g.ellipse(p.x, p.groundY + r * 0.62, r * 0.92, r * 0.36, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();

      // Mochi flocked body silhouette
      g.save();
      g.fillStyle = p.ag.color;
      g.beginPath();
      g.moveTo(p.x - r * 0.85, p.y + r * 0.55);
      g.quadraticCurveTo(p.x - r * 0.95, p.y - r * 0.85, p.x, p.y - r * 0.92);
      g.quadraticCurveTo(p.x + r * 0.95, p.y - r * 0.85, p.x + r * 0.85, p.y + r * 0.55);
      g.closePath();
      g.fill();

      // Subtle pale rim highlight (flocked edge separation)
      g.strokeStyle = "rgba(255,255,255,0.45)";
      g.lineWidth = 1.4;
      g.stroke();

      // Soft top tuft
      g.beginPath();
      g.arc(p.x, p.y - r * 0.96, r * 0.22, 0, Math.PI * 2);
      g.fill();

      // Glossy ink eyes (periodic deterministic blink)
      const blinkCycle = (sec + p.ag.phase * 0.6) % 3.6;
      const blinking = blinkCycle > 3.45;
      g.fillStyle = "#18171C";
      if (blinking) {
        g.fillRect(p.x - r * 0.38, p.y - r * 0.22, r * 0.24, 1.8);
        g.fillRect(p.x + r * 0.14, p.y - r * 0.22, r * 0.24, 1.8);
      } else {
        g.beginPath();
        g.ellipse(p.x - r * 0.26, p.y - r * 0.22, r * 0.13, r * 0.18, 0, 0, Math.PI * 2);
        g.ellipse(p.x + r * 0.26, p.y - r * 0.22, r * 0.13, r * 0.18, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#FFFFFF";
        g.beginPath();
        g.arc(p.x - r * 0.30, p.y - r * 0.28, r * 0.045, 0, Math.PI * 2);
        g.arc(p.x + r * 0.22, p.y - r * 0.28, r * 0.045, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }

    g.restore(); // end board clip

    // 4. Clean Margin Editorial Header & Source
    g.font = `700 ${isVertical ? 40 : 46}px 'Newsreader', Georgia, serif`;
    g.fillStyle = "#1E1C1A";
    g.textAlign = "left";
    g.fillText(title, boardX0, boardTop - (isVertical ? 66 : 58));

    if (subtitle) {
      g.font = `500 ${isVertical ? 20 : 21}px 'IBM Plex Mono', Consolas, monospace`;
      g.fillStyle = "#625C54";
      g.fillText(subtitle, boardX0, boardTop - (isVertical ? 28 : 22));
    }
    if (sourceLabel) {
      g.font = `500 16px 'IBM Plex Mono', Consolas, monospace`;
      g.fillStyle = "#625C54";
      g.fillText(sourceLabel, boardX0, boardBottom + 36);
    }
    g.restore();
  }, [active, sec, startSec, endSec, sortAtSec, width, height, isVertical, title, subtitle, sourceLabel, groups, agents]);

  if (!active) return null;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 18 }}>
      <canvas ref={canvasRef} width={width} height={height} style={{ width: "100%", height: "100%" }} />
    </AbsoluteFill>
  );
};
