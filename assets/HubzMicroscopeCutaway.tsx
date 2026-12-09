/**
 * Hubz Story — Continuous Log-Space Microscope & Cutaway HUD (`HubzMicroscopeCutaway.tsx`)
 *
 * MIT craft adaptation of `lemo-opuscar/styles/microscope` & `styles/hardcore-info`:
 * - Continuous log-space zoom (`startFovMm` -> `endFovMm`, e.g. `10 mm` -> `0.04 mm / 40 um`)
 * - Automatic 1-2-5 sequence scale bar, field-of-view readout, and magnification indicator inside
 *   a dark frosted instrument panel (`rgba(12,14,17,0.78)`)
 * - Optical focus breath blur during magnification jumps + tilted sharp focal-plane sweep on landing
 * - Supports either a real CC0 micrograph (`imageSrc`) OR clean procedural biological/mechanism
 *   cross-section cutaway (`specimen: "melatonin-cell" | "glucose-vessel" | "cortisol-nerve"`)
 * - Mint measured reading callout (`#78F0CD`) anchored cleanly via cardinal-tick target ring
 */

import React, { useEffect, useRef } from "react";
import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from "remotion";

export type SpecimenKind = "melatonin-cell" | "glucose-vessel" | "cortisol-nerve";

export interface HubzMicroscopeCutawayProps {
  title: string;
  /** Real CC0/PD microscopy image (`staticFile(...)`); if omitted, draws clean procedural biology cutaway. */
  imageSrc?: string;
  specimen?: SpecimenKind;
  /** Starting field of view in millimeters (default `8.0`). */
  startFovMm?: number;
  /** Ending zoomed-in field of view in millimeters (default `0.08` = `80 um`). */
  endFovMm?: number;
  /** Measured scientific reading revealed once zoom lands. */
  readingLabel: string;
  readingValue: string;
  readingMethod?: string;
  sourceCredit?: string;
  startSec: number;
  endSec: number;
  accentColor?: string;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const seg = (t: number, a: number, b: number) => clamp((t - a) / Math.max(1e-4, b - a));
const eo = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const eio = (t: number) => {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};

/** Pick crisp 1-2-5 scale bar length in mm covering roughly 18-32% of current FOV. */
function niceScaleBarMm(fovMm: number): { barMm: number; label: string } {
  const target = fovMm * 0.24;
  const exp = Math.floor(Math.log10(Math.max(1e-6, target)));
  const base = Math.pow(10, exp);
  const norm = target / base;
  const mult = norm < 1.5 ? 1 : norm < 3.5 ? 2 : 5;
  const barMm = mult * base;
  const label = barMm >= 1 ? `${barMm.toFixed(barMm >= 10 ? 0 : 1)} mm` : `${Math.round(barMm * 1000)} µm`;
  return { barMm, label };
}

export const HubzMicroscopeCutaway: React.FC<HubzMicroscopeCutawayProps> = ({
  title,
  imageSrc,
  specimen = "melatonin-cell",
  startFovMm = 8.0,
  endFovMm = 0.08,
  readingLabel,
  readingValue,
  readingMethod = "Skala optik terukur",
  sourceCredit = "Visualisasi edukasi sains populer",
  startSec,
  endSec,
  accentColor = "#78F0CD",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const sec = frame / fps;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isVertical = height > width;
  const active = sec >= startSec && sec <= endSec;

  const dt = sec - startSec;
  const dur = Math.max(1.5, endSec - startSec);
  const masterAlpha = eo(dt / 0.22) * clamp((endSec - sec) / 0.24);

  // Continuous log-space zoom dive (0.4s -> 62% of clip)
  const diveEnd = startSec + dur * 0.62;
  const zoomU = eio(seg(sec, startSec + 0.35, diveEnd));
  const fovMm = Math.exp(Math.log(startFovMm) + (Math.log(endFovMm) - Math.log(startFovMm)) * zoomU);
  const visualZoom = 1 + zoomU * 2.15;
  const magX = Math.max(1, Math.round(startFovMm / fovMm) * 4);
  const scaleInfo = niceScaleBarMm(fovMm);
  const scaleFrac = clamp(scaleInfo.barMm / fovMm, 0.08, 0.42);

  // Focus breath: gentle blur at start rack-in + mid-zoom velocity breath, razor sharp on landing!
  const zoomVel = zoomU > 0.02 && zoomU < 0.98 ? Math.sin(zoomU * Math.PI) : 0;
  const rackInBlur = (1 - eo(dt / 0.55)) * 7.0;
  const focusBlurPx = rackInBlur + zoomVel * 2.4;

  // Focal-plane sweep after landing
  const sweepU = eo(seg(sec, diveEnd, diveEnd + 0.75));
  const readingAlpha = eo(seg(sec, diveEnd + 0.25, diveEnd + 0.75));

  // Procedural cutaway canvas when no external micrograph `imageSrc` is supplied
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active || imageSrc) return;
    const g = canvas.getContext("2d");
    if (!g) return;

    g.setTransform(1, 0, 0, 1, 0, 0);
    // Warm glass slide background
    g.fillStyle = "#F4F1EC";
    g.fillRect(0, 0, width, height);

    g.save();
    g.translate(width / 2, height / 2);
    g.scale(visualZoom, visualZoom);

    // Subtle tissue stain texture rings
    const stainA =
      specimen === "melatonin-cell"
        ? "rgba(88, 114, 178, 0.20)"
        : specimen === "glucose-vessel"
          ? "rgba(198, 72, 86, 0.20)"
          : "rgba(182, 116, 52, 0.20)";
    const stainB =
      specimen === "melatonin-cell"
        ? "#3B5998"
        : specimen === "glucose-vessel"
          ? "#B83344"
          : "#A35A24";

    for (let i = 0; i < 28; i++) {
      const ang = i * 2.39996;
      const rad = 40 + i * 24;
      const cx = Math.cos(ang) * rad;
      const cy = Math.sin(ang) * rad * 0.78;
      const r = 24 + (i % 5) * 14;
      g.fillStyle = stainA;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(34, 38, 46, 0.22)";
      g.lineWidth = 1.1;
      g.stroke();
    }

    // Hero cutaway target centered at (0, 0)
    const pulse = 1 + 0.03 * Math.sin(sec * 4.2);
    g.strokeStyle = stainB;
    g.lineWidth = 2.6;
    g.fillStyle = "rgba(255,255,255,0.65)";
    g.beginPath();
    g.ellipse(0, 0, 92 * pulse, 64 * pulse, 0.12, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    // Inner nucleus / active signal molecules
    g.fillStyle = stainB;
    g.globalAlpha = 0.28;
    g.beginPath();
    g.arc(-12, -4, 32, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.9;
    g.strokeStyle = stainB;
    g.lineWidth = 1.6;
    g.stroke();

    for (let k = 0; k < 14; k++) {
      const a = k * 0.45 + sec * 0.55;
      const rr = 38 + (k % 3) * 15;
      g.fillStyle = k % 3 === 0 ? accentColor : stainB;
      g.beginPath();
      g.arc(Math.cos(a) * rr, Math.sin(a) * rr * 0.7, 4.2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }, [active, imageSrc, width, height, visualZoom, specimen, sec, accentColor]);

  if (!active) return null;

  const targetCx = width * 0.5;
  const targetCy = isVertical ? height * 0.44 : height * 0.5;
  const cardW = isVertical ? 430 : 410;
  const cardX = isVertical ? (width - cardW) / 2 : width * 0.64;
  const cardY = isVertical ? height * 0.62 : height * 0.34;

  return (
    <AbsoluteFill
      style={{
        opacity: masterAlpha,
        background: "radial-gradient(circle at 50% 48%, #242A30 0%, #0B0D0F 100%)",
        overflow: "hidden",
        fontFamily: "'IBM Plex Mono', Consolas, monospace",
        zIndex: 18,
      }}
    >
      {/* Optical Specimen Viewport (focus breath blur applied cleanly to specimen only) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          filter: focusBlurPx > 0.15 ? `blur(${focusBlurPx.toFixed(2)}px)` : "none",
          transform: imageSrc ? `scale(${visualZoom.toFixed(4)})` : "none",
          transformOrigin: "50% 50%",
        }}
      >
        {imageSrc ? (
          <Img src={imageSrc} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <canvas ref={canvasRef} width={width} height={height} style={{ width: "100%", height: "100%" }} />
        )}
      </div>

      {/* Subtle Microscope Optical Vignette + Focal-Plane Sweep Line */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "radial-gradient(circle at 50% 48%, rgba(0,0,0,0) 44%, rgba(8,10,12,0.58) 100%)",
          pointerEvents: "none",
        }}
      />
      {sweepU > 0.01 && sweepU < 0.99 && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: `${(sweepU * 100).toFixed(1)}%`,
            height: 3,
            background: `linear-gradient(90deg, transparent, ${accentColor}, transparent)`,
            boxShadow: `0 0 16px ${accentColor}`,
            opacity: 0.85,
          }}
        />
      )}

      {/* Top Title Pill */}
      <div
        style={{
          position: "absolute",
          top: isVertical ? 54 : 42,
          left: isVertical ? 44 : 56,
          backgroundColor: "rgba(12, 14, 17, 0.78)",
          border: "1px solid rgba(255,255,255,0.14)",
          padding: "12px 20px",
          color: "#F4F1EC",
        }}
      >
        <div style={{ fontSize: 13, letterSpacing: "0.10em", color: accentColor, fontWeight: 700 }}>
          MIKROSKOP · SKALA LOGARITMIK
        </div>
        <div
          style={{
            fontFamily: "'Newsreader', Georgia, serif",
            fontSize: isVertical ? 28 : 30,
            fontWeight: 700,
            marginTop: 4,
          }}
        >
          {title}
        </div>
      </div>

      {/* Target Cardinal-Tick Ring & Leader */}
      {readingAlpha > 0.02 && (
        <svg width={width} height={height} style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: readingAlpha }}>
          <circle
            cx={targetCx}
            cy={targetCy}
            r={74}
            fill="none"
            stroke={accentColor}
            strokeWidth={2.2}
            strokeDasharray={`${(465 * readingAlpha).toFixed(1)} 465`}
          />
          {/* Cardinal ticks */}
          <line x1={targetCx} y1={targetCy - 86} x2={targetCx} y2={targetCy - 66} stroke={accentColor} strokeWidth={2} />
          <line x1={targetCx} y1={targetCy + 66} x2={targetCx} y2={targetCy + 86} stroke={accentColor} strokeWidth={2} />
          <line x1={targetCx - 86} y1={targetCy} x2={targetCx - 66} y2={targetCy} stroke={accentColor} strokeWidth={2} />
          <line x1={targetCx + 66} y1={targetCy} x2={targetCx + 86} y2={targetCy} stroke={accentColor} strokeWidth={2} />
          <polyline
            points={
              isVertical
                ? `${targetCx},${targetCy + 74} ${targetCx},${cardY}`
                : `${targetCx + 74},${targetCy} ${cardX - 24},${cardY + 42} ${cardX},${cardY + 42}`
            }
            fill="none"
            stroke={accentColor}
            strokeWidth={2}
          />
        </svg>
      )}

      {/* Measured Reading Frosted Panel */}
      {readingAlpha > 0.02 && (
        <div
          style={{
            position: "absolute",
            left: cardX,
            top: cardY,
            width: cardW,
            backgroundColor: "rgba(12, 14, 17, 0.84)",
            borderLeft: `4px solid ${accentColor}`,
            padding: "18px 22px",
            color: "#F4F1EC",
            opacity: readingAlpha,
            transform: `translateY(${((1 - readingAlpha) * 14).toFixed(1)}px)`,
          }}
        >
          <div style={{ fontSize: 15, color: "#B8C0C8", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            {readingLabel}
          </div>
          <div style={{ fontSize: isVertical ? 40 : 44, fontWeight: 800, color: accentColor, margin: "6px 0" }}>
            {readingValue}
          </div>
          <div style={{ fontSize: 15, color: "#9AA3AC" }}>{readingMethod}</div>
        </div>
      )}

      {/* Corner Instrument HUD (1-2-5 Scale Bar + FOV + Magnification) */}
      <div
        style={{
          position: "absolute",
          bottom: isVertical ? 390 : 42,
          left: isVertical ? 44 : 56,
          backgroundColor: "rgba(12, 14, 17, 0.80)",
          border: "1px solid rgba(255,255,255,0.14)",
          padding: "14px 20px",
          color: "#F4F1EC",
          minWidth: 280,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, color: "#A2ABB4", marginBottom: 8 }}>
          <span>FOV {fovMm >= 1 ? `${fovMm.toFixed(2)} mm` : `${Math.round(fovMm * 1000)} µm`}</span>
          <span style={{ color: accentColor, fontWeight: 700 }}>{magX}×</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: Math.round(240 * scaleFrac * 2.2),
              height: 4,
              backgroundColor: accentColor,
              position: "relative",
            }}
          />
          <span style={{ fontSize: 18, fontWeight: 700 }}>{scaleInfo.label}</span>
        </div>
      </div>

      {/* Source Credit Panel */}
      {!isVertical && (
        <div
          style={{
            position: "absolute",
            bottom: 42,
            right: 56,
            backgroundColor: "rgba(12, 14, 17, 0.72)",
            padding: "10px 16px",
            fontSize: 14,
            color: "#A2ABB4",
          }}
        >
          {sourceCredit}
        </div>
      )}
    </AbsoluteFill>
  );
};
