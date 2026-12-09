/**
 * Hubz Story — Forensic Visual Investigation Desk (`HubzEvidenceDesk.tsx`)
 *
 * MIT craft adaptation of `lemo-opuscar/styles/visual-investigation`:
 * - Cold dark investigation desk (`#0B0C0E` ground, `#141619` panels, `#2E3238` hairlines)
 * - Strictly ONE signal accent color (`#FF4A2E`) pointing to sync lines, highlights, and verdicts
 * - Shared synchronized readout clock / timeline counter embedded in the layout
 * - Side-by-side (16:9) or stacked (9:16) evidence comparison: Claim / Myth vs Primary Evidence
 *   with grayscale source treatment, left-to-right red `multiply` highlight sweep, and animated
 *   red strike-through / drawn check-box verdicts
 */

import React from "react";
import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from "remotion";

export interface EvidenceCardSpec {
  tag: string;
  headline: string;
  quote: string;
  /** Optional substring inside `quote` to receive the red highlighter sweep. */
  highlightPhrase?: string;
  /** Optional `staticFile(...)` archival photo/screenshot displayed in forensic greyscale. */
  imageSrc?: string;
  sourceMeta: string;
  /** `"verified"` draws a red check box; `"debunked"` draws a red strike-through; `"unresolved"` draws dashed uncertainty box. */
  status: "verified" | "debunked" | "unresolved";
}

export interface HubzEvidenceDeskProps {
  /** Large embedded clock/date readout (e.g. `TAHUN 2026`, `T+04:32`, `HARI KE-365`). */
  clockReadout: string;
  /** Short case heading integrated into top bar. */
  caseHeading: string;
  leftCard: EvidenceCardSpec;
  rightCard: EvidenceCardSpec;
  /** Time (sec) when the red highlight sweep & verdict badges lock in. */
  verdictAtSec: number;
  startSec: number;
  endSec: number;
  accentColor?: string;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const seg = (t: number, a: number, b: number) => clamp((t - a) / Math.max(1e-4, b - a));
const eo = (t: number) => 1 - Math.pow(1 - clamp(t), 3);

export const HubzEvidenceDesk: React.FC<HubzEvidenceDeskProps> = ({
  clockReadout,
  caseHeading,
  leftCard,
  rightCard,
  verdictAtSec,
  startSec,
  endSec,
  accentColor = "#FF4A2E",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const sec = frame / fps;
  if (sec < startSec || sec > endSec) return null;

  const isVertical = height > width;
  const dt = sec - startSec;
  const masterAlpha = eo(dt / 0.2) * clamp((endSec - sec) / 0.22);

  const leftEnter = eo(seg(sec, startSec + 0.08, startSec + 0.55));
  const rightEnter = eo(seg(sec, startSec + 0.45, startSec + 0.95));
  const sweepProg = eo(seg(sec, verdictAtSec, verdictAtSec + 0.52));
  const stampProg = eo(seg(sec, verdictAtSec + 0.35, verdictAtSec + 0.65));

  const renderHighlightedQuote = (quote: string, phrase?: string, isPaper = false) => {
    if (!phrase || !quote.includes(phrase)) {
      return <span>{quote}</span>;
    }
    const idx = quote.indexOf(phrase);
    const before = quote.slice(0, idx);
    const after = quote.slice(idx + phrase.length);
    const pct = (sweepProg * 100).toFixed(1);
    const hlColor = isPaper ? "rgba(255, 74, 46, 0.36)" : "rgba(255, 74, 46, 0.42)";
    return (
      <>
        <span>{before}</span>
        <span
          style={{
            padding: "2px 6px",
            borderRadius: 2,
            backgroundImage: `linear-gradient(90deg, ${hlColor} ${pct}%, transparent ${pct}%)`,
            fontWeight: 700,
          }}
        >
          {phrase}
        </span>
        <span>{after}</span>
      </>
    );
  };

  const renderCard = (card: EvidenceCardSpec, enter: number, isRight: boolean) => {
    const isPaper = card.status === "verified";
    return (
      <div
        style={{
          flex: 1,
          backgroundColor: "#141619",
          border: `1.5px solid ${card.status === "unresolved" ? "#4A4F57" : "#2E3238"}`,
          borderStyle: card.status === "unresolved" ? "dashed" : "solid",
          padding: isVertical ? "22px 24px" : "28px 32px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: isVertical ? 14 : 18,
          opacity: enter,
          transform: `translateY(${((1 - enter) * 22).toFixed(1)}px)`,
          position: "relative",
        }}
      >
        {/* Top Tag & Verdict Stamp */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span
            style={{
              fontSize: isVertical ? 16 : 15,
              letterSpacing: "0.10em",
              color: isRight ? accentColor : "#8B9097",
              fontWeight: 700,
              textTransform: "uppercase",
            }}
          >
            {card.tag}
          </span>
          {stampProg > 0.02 && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                opacity: stampProg,
                transform: `scale(${(1.18 - 0.18 * stampProg).toFixed(3)})`,
              }}
            >
              {card.status === "verified" && (
                <svg width={28} height={28} viewBox="0 0 28 28">
                  <rect x={2} y={2} width={24} height={24} fill="none" stroke={accentColor} strokeWidth={2.4} />
                  <path
                    d="M7 14.5 L12 19.5 L21 9.5"
                    fill="none"
                    stroke={accentColor}
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              {card.status === "debunked" && (
                <span
                  style={{
                    border: `2px solid ${accentColor}`,
                    color: accentColor,
                    padding: "2px 10px",
                    fontSize: 14,
                    fontWeight: 800,
                    letterSpacing: "0.08em",
                  }}
                >
                  TERBANTAH
                </span>
              )}
              {card.status === "unresolved" && (
                <span
                  style={{
                    border: `1.5px dashed ${accentColor}`,
                    color: accentColor,
                    padding: "2px 10px",
                    fontSize: 14,
                    fontWeight: 700,
                  }}
                >
                  ≈ BELUM TERBUKTI
                </span>
              )}
            </div>
          )}
        </div>

        {/* Optional Archival Evidence Image (Forensic Greyscale Grade) */}
        {card.imageSrc && (
          <div
            style={{
              width: "100%",
              height: isVertical ? 190 : 230,
              overflow: "hidden",
              border: "1px solid #2E3238",
              position: "relative",
              backgroundColor: "#0B0C0E",
            }}
          >
            <Img
              src={card.imageSrc}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                filter: "grayscale(1) contrast(1.20) brightness(0.92)",
              }}
            />
            {card.status === "debunked" && stampProg > 0.02 && (
              <svg
                width="100%"
                height="100%"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                style={{ position: "absolute", inset: 0 }}
              >
                <line
                  x1={10}
                  y1={85}
                  x2={10 + 80 * stampProg}
                  y2={85 - 70 * stampProg}
                  stroke={accentColor}
                  strokeWidth={2.4}
                />
              </svg>
            )}
          </div>
        )}

        {/* Headline + Paper / Dark Quote Block */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1 }}>
          <div
            style={{
              fontFamily: "'Newsreader', Georgia, serif",
              fontSize: isVertical ? 28 : 30,
              fontWeight: 700,
              color: "#ECEAE4",
              lineHeight: 1.22,
              position: "relative",
            }}
          >
            {card.headline}
            {card.status === "debunked" && !card.imageSrc && stampProg > 0.02 && (
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: "52%",
                  height: 3.5,
                  width: `${(stampProg * 100).toFixed(1)}%`,
                  backgroundColor: accentColor,
                }}
              />
            )}
          </div>

          <div
            style={{
              backgroundColor: isPaper ? "#E4E0D4" : "#0F1114",
              color: isPaper ? "#1D1D1B" : "#C8C6BF",
              border: isPaper ? "1px solid #C8C2B4" : "1px solid #262A30",
              padding: card.imageSrc ? (isVertical ? "16px 18px" : "20px 22px") : (isVertical ? "24px 24px" : "34px 32px"),
              fontFamily: isPaper ? "'Newsreader', Georgia, serif" : "'Segoe UI', Inter, sans-serif",
              fontSize: card.imageSrc ? (isVertical ? 23 : 23) : (isVertical ? 29 : 33),
              lineHeight: 1.5,
              flex: 1,
              display: "flex",
              alignItems: card.imageSrc ? "flex-start" : "center",
            }}
          >
            <div>{renderHighlightedQuote(card.quote, card.highlightPhrase, isPaper)}</div>
          </div>
        </div>

        {/* Source Footer */}
        <div
          style={{
            borderTop: "1px solid #2E3238",
            paddingTop: 10,
            fontSize: 15,
            color: "#8B9097",
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <span>{card.sourceMeta}</span>
          <span>{isRight ? "BUKTI PRIMER" : "DOKUMEN UJI"}</span>
        </div>
      </div>
    );
  };

  return (
    <AbsoluteFill
      style={{
        opacity: masterAlpha,
        backgroundColor: "#0B0C0E",
        padding: isVertical ? "68px 46px 390px 46px" : "56px 76px 64px 76px",
        display: "flex",
        flexDirection: "column",
        gap: isVertical ? 20 : 26,
        fontFamily: "'IBM Plex Mono', Consolas, monospace",
        zIndex: 18,
      }}
    >
      {/* Shared Readout Clock + Case Title Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          borderBottom: "1.5px solid #2E3238",
          paddingBottom: 14,
          gap: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 14, color: accentColor, letterSpacing: "0.12em", fontWeight: 700 }}>
            PEMERIKSAAN BUKTI · SINKRON
          </div>
          <div
            style={{
              fontFamily: "'Newsreader', Georgia, serif",
              fontSize: isVertical ? 32 : 38,
              fontWeight: 700,
              color: "#ECEAE4",
              marginTop: 4,
            }}
          >
            {caseHeading}
          </div>
        </div>
        <div
          style={{
            fontSize: isVertical ? 28 : 34,
            fontWeight: 700,
            color: "#ECEAE4",
            backgroundColor: "#141619",
            border: `1.5px solid ${accentColor}`,
            padding: "6px 16px",
            letterSpacing: "0.06em",
            whiteSpace: "nowrap",
          }}
        >
          {clockReadout}
        </div>
      </div>

      {/* Evidence Columns */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: isVertical ? "column" : "row",
          gap: isVertical ? 18 : 28,
          position: "relative",
        }}
      >
        {renderCard(leftCard, leftEnter, false)}
        {renderCard(rightCard, rightEnter, true)}
      </div>
    </AbsoluteFill>
  );
};
