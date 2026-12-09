/**
 * Hubz Story — Archive Light Table & 2.5x Magnifying Loupe (`HubzArchiveLoupe.tsx`)
 *
 * MIT craft adaptation of `lemo-opuscar/styles/archive-lighttable`:
 * - Cool backlit light table (`#F7F9FB`) with radial diffuser falloff and subtle power-on glow
 * - Real institutional webpage screenshot or historical archive scan (`src`) laid flat at true aspect
 * - Animated 2.5x optical loupe (landing drop scale 1.35 -> 1.0, soft dynamic shadow, anodized bevel ring,
 *   glass specular rim, acrylic skirt glow) that glides between verified evidence targets
 * - Crisp signal-color (`#FF5A1F`) underline/callout plate pinned via hairline elbow leader
 * - Responsive to both 16:9 Long-Form (`1920x1080`) and 9:16 Shorts (`1080x1920`)
 */

import React from "react";
import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from "remotion";

export interface ArchiveTarget {
  /** Target center X on the document image (`0..100` %). */
  xPct: number;
  /** Target center Y on the document image (`0..100` %). */
  yPct: number;
  /** Time (sec) when the loupe arrives and locks onto this target. */
  atSec: number;
  /** Large verified metric or key phrase shown in the callout plate. */
  reading: string;
  /** Short context label above the reading. */
  label: string;
}

export interface HubzArchiveLoupeProps {
  /** Path via `staticFile(...)` to the real webpage proof PNG or archival photograph. */
  src: string;
  /** Catalogue identifier (e.g. `PNAS · 2015`, `SKI KEMENKES · 2023`, `ARSIP · 1912`). */
  catalogueId: string;
  /** Document title shown in the light-table margin. */
  docTitle: string;
  /** Source institution / archive credit. */
  sourceCredit: string;
  /** 1-3 ordered targets the magnifying loupe glides between. */
  targets: ArchiveTarget[];
  startSec: number;
  endSec: number;
  /** Loupe magnification factor (default `2.4`). */
  magnification?: number;
  /** Single signal accent color (default `#FF5A1F`). */
  accentColor?: string;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t);
const seg = (t: number, a: number, b: number) => clamp((t - a) / Math.max(1e-4, b - a));
const eo = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const eio = (t: number) => {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};

export const HubzArchiveLoupe: React.FC<HubzArchiveLoupeProps> = ({
  src,
  catalogueId,
  docTitle,
  sourceCredit,
  targets,
  startSec,
  endSec,
  magnification = 2.4,
  accentColor = "#FF5A1F",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const sec = frame / fps;
  if (sec < startSec || sec > endSec) return null;

  const isVertical = height > width;
  const dt = sec - startSec;
  const masterAlpha = eo(dt / 0.22) * clamp((endSec - sec) / 0.25);

  // Subtle light-table power-on glow during first 0.35s
  const lampPower = dt < 0.12 ? 0.55 + 0.45 * eo(dt / 0.12) : 1.0;

  // Document card geometry on the light table
  const docW = isVertical ? Math.round(width * 0.86) : Math.round(width * 0.64);
  const docH = isVertical ? Math.round(docW * 0.72) : Math.round(height * 0.68);
  const docLeft = Math.round((width - docW) / 2);
  const docTop = isVertical ? Math.round(height * 0.24) : Math.round(height * 0.19);

  // Compute active target & smooth loupe travel between targets
  const safeTargets: ArchiveTarget[] =
    targets.length > 0
      ? targets
      : [{ xPct: 50, yPct: 45, atSec: startSec + 0.5, reading: "DATA PRIMER", label: "KUTIPAN TERVERIFIKASI" }];

  let curXPct = safeTargets[0].xPct;
  let curYPct = safeTargets[0].yPct;
  let activeIdx = 0;
  let lockAge = Math.max(0, sec - safeTargets[0].atSec);

  for (let i = 1; i < safeTargets.length; i++) {
    const prev = safeTargets[i - 1];
    const next = safeTargets[i];
    const travelDur = Math.min(0.68, Math.max(0.28, (next.atSec - prev.atSec) * 0.45));
    const travelStart = next.atSec - travelDur;
    if (sec >= next.atSec) {
      curXPct = next.xPct;
      curYPct = next.yPct;
      activeIdx = i;
      lockAge = sec - next.atSec;
    } else if (sec > travelStart) {
      const u = eio(seg(sec, travelStart, next.atSec));
      curXPct = lerp(prev.xPct, next.xPct, u);
      curYPct = lerp(prev.yPct, next.yPct, u);
      activeIdx = u > 0.65 ? i : i - 1;
      lockAge = 0;
      break;
    } else {
      break;
    }
  }

  // Loupe landing animation (drops from above at 1.32x -> 1.0x as it settles onto the scan)
  const enterT = eo(seg(sec, startSec + 0.18, startSec + 0.72));
  const exitT = eio(seg(sec, endSec - 0.55, endSec - 0.08));
  const loupeVis = enterT * (1 - exitT);
  const dropLift = 1 - enterT + exitT * 0.9;
  const loupeScale = 1 + dropLift * 0.32;

  const loupeRadius = isVertical ? 148 : 162;
  const loupeDia = loupeRadius * 2;
  const targetDocX = (curXPct / 100) * docW;
  const targetDocY = (curYPct / 100) * docH;
  const loupeCx = docLeft + targetDocX + dropLift * 95;
  const loupeCy = docTop + targetDocY - dropLift * 65;

  // Gentle camera drift toward active target
  const camZoom = lerp(1.0, 1.07, eo(dt / 2.2));
  const camShiftX = (50 - curXPct) * 0.35 * eo(dt / 1.5);
  const camShiftY = (50 - curYPct) * 0.28 * eo(dt / 1.5);

  const activeTarget = safeTargets[activeIdx];
  const plateAlpha = eo(seg(lockAge, 0.08, 0.34)) * (1 - exitT);
  const sweepProg = eo(seg(lockAge, 0.04, 0.42));

  // Auto-place callout plate so it stays strictly inside viewport margins
  const placeLeft = loupeCx > width * 0.56;
  const plateW = isVertical ? 410 : 420;
  const plateX = isVertical
    ? clamp(loupeCx - plateW / 2, 56, width - plateW - 56)
    : placeLeft
      ? clamp(loupeCx - loupeRadius - plateW - 58, 48, width - plateW - 48)
      : clamp(loupeCx + loupeRadius + 58, 48, width - plateW - 48);
  const plateY = isVertical
    ? clamp(docTop + docH + 54, height * 0.58, height - 380)
    : clamp(loupeCy - 68, 128, height - 220);

  // Inner image offset inside magnified loupe lens so the exact pixel under (targetDocX, targetDocY) sits dead center
  const magW = docW * magnification;
  const magH = docH * magnification;
  const magImgLeft = loupeRadius - targetDocX * magnification;
  const magImgTop = loupeRadius - targetDocY * magnification;

  return (
    <AbsoluteFill
      style={{
        opacity: masterAlpha,
        background: `radial-gradient(ellipse at 50% 48%, #FFFFFF 0%, #F7F9FB 52%, #E5EBF1 100%)`,
        overflow: "hidden",
        zIndex: 18,
        fontFamily: "'IBM Plex Mono', Consolas, monospace",
      }}
    >
      {/* Subtle backlit light-table diffuser frame */}
      <div
        style={{
          position: "absolute",
          inset: isVertical ? 22 : 26,
          border: "2px solid rgba(21, 23, 26, 0.14)",
          borderRadius: 6,
          boxShadow: "inset 0 0 80px rgba(20, 35, 55, 0.06)",
          pointerEvents: "none",
          opacity: lampPower,
        }}
      />

      {/* Catalogue Header Strip */}
      <div
        style={{
          position: "absolute",
          top: isVertical ? 54 : 44,
          left: isVertical ? 54 : 68,
          right: isVertical ? 54 : 68,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          borderBottom: "1.5px solid rgba(21, 23, 26, 0.18)",
          paddingBottom: 12,
          color: "#15171A",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span
            style={{
              backgroundColor: accentColor,
              color: "#FFFFFF",
              fontSize: isVertical ? 18 : 16,
              fontWeight: 700,
              padding: "4px 10px",
              letterSpacing: "0.06em",
            }}
          >
            {catalogueId}
          </span>
          <span
            style={{
              fontFamily: "'Newsreader', Georgia, serif",
              fontSize: isVertical ? 28 : 30,
              fontWeight: 700,
              color: "#15171A",
            }}
          >
            {docTitle}
          </span>
        </div>
        {!isVertical && (
          <span style={{ fontSize: 15, color: "#5A606B", letterSpacing: "0.04em" }}>
            LOUPE {magnification.toFixed(1)}X · LIGHT TABLE
          </span>
        )}
      </div>

      {/* World-Space Table & Archive Document Layer */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `translate(${camShiftX.toFixed(1)}px, ${camShiftY.toFixed(1)}px) scale(${camZoom.toFixed(4)})`,
          transformOrigin: "50% 50%",
        }}
      >
        {/* Document Quad on Backlit Table */}
        <div
          style={{
            position: "absolute",
            left: docLeft,
            top: docTop,
            width: docW,
            height: docH,
            backgroundColor: "#FFFDF9",
            boxShadow: "0 18px 46px rgba(15, 22, 32, 0.16), 0 2px 8px rgba(15, 22, 32, 0.10)",
            border: "1px solid rgba(21, 23, 26, 0.16)",
            overflow: "hidden",
            transform: "rotate(-0.8deg)",
          }}
        >
          <Img
            src={src}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "fill",
              filter: "contrast(1.04) brightness(0.97)",
            }}
          />
          {/* Subtle dim mask around target so the lit loupe lens commands attention */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: "rgba(18, 22, 28, 0.24)",
              opacity: loupeVis,
            }}
          />
          {/* Target highlight band on the document itself so viewer clearly sees what the loupe magnifies */}
          <div
            style={{
              position: "absolute",
              left: targetDocX - 68,
              top: targetDocY - 22,
              width: 136,
              height: 44,
              backgroundColor: "rgba(255, 90, 31, 0.14)",
              border: `1.5px solid ${accentColor}`,
              opacity: 0.72 * loupeVis,
            }}
          />
        </div>

        {/* 2.5x Optical Magnifying Loupe */}
        {loupeVis > 0.01 && (
          <div
            style={{
              position: "absolute",
              left: loupeCx - loupeRadius,
              top: loupeCy - loupeRadius,
              width: loupeDia,
              height: loupeDia,
              transform: `scale(${loupeScale.toFixed(4)})`,
              opacity: loupeVis,
            }}
          >
            {/* Dynamic cast shadow (drifts & softens when lifted) */}
            <div
              style={{
                position: "absolute",
                inset: -8,
                borderRadius: "50%",
                transform: `translate(${(14 + dropLift * 36).toFixed(1)}px, ${(18 + dropLift * 44).toFixed(1)}px)`,
                background: "rgba(12, 18, 28, 0.28)",
                filter: `blur(${(10 + dropLift * 18).toFixed(1)}px)`,
              }}
            />

            {/* Clear acrylic skirt outer halo */}
            <div
              style={{
                position: "absolute",
                inset: -14,
                borderRadius: "50%",
                border: "10px solid rgba(255, 255, 255, 0.48)",
                boxShadow: "0 0 22px rgba(180, 210, 240, 0.42)",
              }}
            />

            {/* Magnified glass interior */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                borderRadius: "50%",
                overflow: "hidden",
                backgroundColor: "#FFFFFF",
                boxShadow: "inset 0 0 24px rgba(15, 20, 30, 0.24), inset 0 0 0 3px rgba(255, 90, 31, 0.16)",
              }}
            >
              <Img
                src={src}
                style={{
                  position: "absolute",
                  left: magImgLeft,
                  top: magImgTop,
                  width: magW,
                  height: magH,
                  maxWidth: "none",
                  objectFit: "fill",
                  filter: "contrast(1.22) brightness(1.06)",
                }}
              />

              {/* Subtle translucent signal-color highlight band right behind the magnified text line */}
              <div
                style={{
                  position: "absolute",
                  left: loupeRadius - 122,
                  top: loupeRadius - 22,
                  width: 244 * sweepProg,
                  height: 44,
                  backgroundColor: "rgba(255, 90, 31, 0.18)",
                  borderBottom: `4px solid ${accentColor}`,
                }}
              />

              {/* Glass optical specular highlight arc */}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: "50%",
                  background:
                    "radial-gradient(circle at 30% 26%, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.0) 48%, rgba(10,16,24,0.16) 100%)",
                  pointerEvents: "none",
                }}
              />
            </div>

            {/* Anodized black metal loupe ring with machined bevel */}
            <div
              style={{
                position: "absolute",
                inset: -6,
                borderRadius: "50%",
                border: "11px solid #171A20",
                boxShadow: "inset 0 2px 3px rgba(255,255,255,0.32), 0 4px 14px rgba(0,0,0,0.32)",
                pointerEvents: "none",
              }}
            />
          </div>
        )}
      </div>

      {/* Hairline Elbow Leader + Dark Verified Reading Plate */}
      {plateAlpha > 0.02 && (
        <svg
          width={width}
          height={height}
          style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: plateAlpha }}
        >
          <polyline
            points={`${loupeCx + (placeLeft ? -loupeRadius * 0.72 : loupeRadius * 0.72)},${loupeCy} ${
              placeLeft ? plateX + plateW : plateX
            },${plateY + 38}`}
            fill="none"
            stroke={accentColor}
            strokeWidth={2.2}
          />
          <circle
            cx={loupeCx + (placeLeft ? -loupeRadius * 0.72 : loupeRadius * 0.72)}
            cy={loupeCy}
            r={5}
            fill={accentColor}
          />
        </svg>
      )}

      {plateAlpha > 0.02 && (
        <div
          style={{
            position: "absolute",
            left: plateX,
            top: plateY,
            width: plateW,
            backgroundColor: "rgba(14, 15, 17, 0.88)",
            borderLeft: `4px solid ${accentColor}`,
            padding: "16px 20px",
            color: "#F7F9FB",
            opacity: plateAlpha,
            transform: `translateY(${((1 - plateAlpha) * 14).toFixed(1)}px)`,
            boxShadow: "0 12px 32px rgba(10, 14, 20, 0.22)",
          }}
        >
          <div
            style={{
              fontSize: 15,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: accentColor,
              fontWeight: 700,
              marginBottom: 6,
            }}
          >
            {activeTarget.label}
          </div>
          <div
            style={{
              fontFamily: "'Newsreader', Georgia, serif",
              fontSize: isVertical ? 30 : 32,
              fontWeight: 700,
              lineHeight: 1.2,
              color: "#FFFFFF",
            }}
          >
            {activeTarget.reading}
          </div>
        </div>
      )}

      {/* Source Footer */}
      <div
        style={{
          position: "absolute",
          bottom: isVertical ? 40 : 38,
          left: isVertical ? 54 : 68,
          right: isVertical ? 54 : 68,
          display: "flex",
          justifyContent: "space-between",
          fontSize: 15,
          color: "#545B66",
        }}
      >
        <span>{sourceCredit}</span>
        <span>ARSIP TERVERIFIKASI</span>
      </div>
    </AbsoluteFill>
  );
};
