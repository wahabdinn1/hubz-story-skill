import React from "react";
import { Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export type WhiteboardTheme = "amber" | "navy" | "teal" | "crimson" | "emerald" | "slate";

const THEMES: Record<WhiteboardTheme, { kickerBg: string; accent: string; softBg: string; stageBg: string }> = {
  amber: { kickerBg: "#9A3412", accent: "#D97706", softBg: "#FEF3C7", stageBg: "#1F1914" },
  navy: { kickerBg: "#1E3A5F", accent: "#2563EB", softBg: "#DBEAFE", stageBg: "#111827" },
  teal: { kickerBg: "#115E59", accent: "#0D9488", softBg: "#CCFBF1", stageBg: "#0F1C1C" },
  crimson: { kickerBg: "#991B1B", accent: "#DC2626", softBg: "#FEE2E2", stageBg: "#1E1314" },
  emerald: { kickerBg: "#166534", accent: "#16A34A", softBg: "#DCFCE7", stageBg: "#111C16" },
  slate: { kickerBg: "#334155", accent: "#475569", softBg: "#E2E8F0", stageBg: "#141820" },
};

export interface TimelineBeat {
  metric: string;
  label: string;
  revealAtFrame?: number;
}

export type WhiteboardLayout =
  | {
      kind: "visual";
      /** Editorial cutaway raster image path (e.g. from gflow staticFile) rendered with Ken Burns motion. */
      imageSrc?: string;
      /** Optional kinetic corner hero stat overlay (e.g. "100 M" or "+50%"). */
      statHero?: string;
      /** Short unit/context under statHero (max 4 words). */
      statUnit?: string;
      /** Spring-recoil verdict stamp (e.g. "TERBUKTI" / "MELEDAK"). */
      stamp?: string;
      /** Single crisp bottom caption (<= 8 words, never a multi-line paragraph). */
      caption?: string;
      zoomFrom?: number;
      zoomTo?: number;
      panX?: number;
      panY?: number;
    }
  | {
      kind: "timeline";
      /** 2 to 3 crisp chronological/causal nodes (no paragraph bullets). */
      beats: TimelineBeat[];
      /** Force-highlight a specific beat index, or omit to auto-step as beats reveal. */
      activeIndex?: number;
      stamp?: string;
    }
  | {
      kind: "callout";
      /** Single punchy hero stat or verdict. */
      hero: string;
      /** Optional concise context line (<= 8 words). */
      sub?: string;
      stamp?: string;
    }
  | {
      kind: "custom";
    };

export interface HubzWhiteboardCardProps {
  /** Compact editorial kicker label (visible immediately on frame 0). */
  title: string;
  /** Episode-coded accent color theme. */
  theme?: WhiteboardTheme;
  /** Kinetic non-slide visual cutaway layout. */
  layout: WhiteboardLayout;
  /** Frame offset relative to card start (defaults to current Remotion frame). */
  localFrame?: number;
  /** Small bottom-right primary-source citation (e.g. "BMJ 2024 · Meta-Analisis"). */
  sourceNote?: string;
  /** Bottom clearance reserving room for calm Opsi A subtitles so text never collides. */
  bottomSafePx?: number;
  /** Subtle diagonal cinema sheen moving at 0.35x pace (default true). */
  showSheen?: boolean;
  /** Subtle paper corner grid marks (default true). */
  showGhosts?: boolean;
  /** Frosted dark glass mode (`microscope` style) when layering card over dark 3D footage. */
  frosted?: boolean;
  /** Optional animated SVG or editorial cutaway node for `custom` or `visual` fallback. */
  children?: React.ReactNode;
}

/**
 * Deterministic reading-time validator (`chars / 15 + 1.5s`, floor `1.8s`).
 * Guarantees even tight 4-7s kinetic cutaways stay effortlessly readable on mobile.
 */
export function checkWhiteboardReadTime(
  texts: string[],
  durationSec: number,
): {
  ok: boolean;
  chars: number;
  requiredSec: number;
  actualSec: number;
} {
  const chars = texts.join(" ").replace(/\s+/g, "").length;
  const requiredSec = Math.max(1.8, Math.round((chars / 15 + 1.5) * 100) / 100);
  return { ok: durationSec >= requiredSec, chars, requiredSec, actualSec: durationSec };
}

const FONT_STACK = "'Plus Jakarta Sans', 'Inter', 'Segoe UI', system-ui, sans-serif";

/**
 * Pure 2D Editorial Kinetic Cutaway Plate for Long-Form 16:9 (`<= 10-15%` of total runtime, `4-7s` max).
 * Unmount `<ThreeCanvas>` while this full-frame plate is active for fast 40-60 fps local renders.
 * First content element is always visible at frame 0 (zero blank stalls, zero PowerPoint bullet slides).
 */
export const HubzWhiteboardCard: React.FC<HubzWhiteboardCardProps> = ({
  title,
  theme = "navy",
  layout,
  localFrame,
  sourceNote,
  bottomSafePx = 118,
  showSheen = true,
  showGhosts = true,
  frosted = false,
  children,
}) => {
  const globalFrame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const f = Math.max(0, localFrame ?? globalFrame);
  const pal = THEMES[theme];
  const sheenShiftPct = -18 + ((f / Math.max(1, fps)) * 3.5) % 42;
  const progress = Math.min(1, f / Math.max(1, durationInFrames - 1));

  const plateEnter = spring({
    frame: f,
    fps,
    config: { damping: 22, stiffness: 240, mass: 0.65 },
    from: 0.975,
    to: 1,
  });

  const stampText = layout.kind === "custom" ? undefined : layout.stamp;
  const stampHit = stampText && f >= 16 && f <= 26 ? Math.sin(((f - 16) / 10) * Math.PI) * 3.5 : 0;

  const revealStyle = (idx: number, customStart?: number): React.CSSProperties => {
    if (idx === 0 && (customStart === undefined || customStart <= 0)) {
      return { opacity: 1, transform: "translateY(0px)" };
    }
    const start = customStart ?? idx * 10;
    const p = spring({
      frame: Math.max(0, f - start),
      fps,
      config: { damping: 18, stiffness: 210, mass: 0.65 },
    });
    const op = f < start ? 0 : interpolate(p, [0, 1], [0, 1]);
    const dy = interpolate(p, [0, 1], [16, 0]);
    return { opacity: op, transform: `translateY(${dy}px)` };
  };

  const renderVisualBody = (vLayout: Extract<WhiteboardLayout, { kind: "visual" }>) => {
    const zFrom = vLayout.zoomFrom ?? 1.0;
    const zTo = vLayout.zoomTo ?? 1.06;
    const scale = interpolate(progress, [0, 1], [zFrom, zTo]);
    const tx = interpolate(progress, [0, 1], [0, vLayout.panX ?? -12]);
    const ty = interpolate(progress, [0, 1], [0, vLayout.panY ?? -6]);

    return (
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          borderRadius: 16,
          overflow: "hidden",
          border: frosted ? "2px solid rgba(255,255,255,0.20)" : "3px solid #1E293B",
          background: frosted ? "rgba(15, 23, 42, 0.55)" : "#EFE7D6",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {vLayout.imageSrc ? (
          <Img
            src={vLayout.imageSrc}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: `scale(${scale}) translate(${tx}px, ${ty}px)`,
            }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transform: `scale(${scale}) translate(${tx * 0.5}px, ${ty * 0.5}px)`,
            }}
          >
            {children}
          </div>
        )}

        {(vLayout.statHero || vLayout.stamp) && (
          <div
            style={{
              position: "absolute",
              top: 24,
              right: 28,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: 12,
              zIndex: 4,
            }}
          >
            {vLayout.statHero && (
              <div
                style={{
                  background: "rgba(15, 23, 42, 0.90)",
                  color: "#FAF6EE",
                  border: `3px solid ${pal.accent}`,
                  borderRadius: 14,
                  padding: "12px 22px",
                  textAlign: "right",
                  ...revealStyle(0),
                }}
              >
                <div style={{ fontSize: 54, fontWeight: 900, lineHeight: 1.0, color: "#FFD426" }}>
                  {vLayout.statHero}
                </div>
                {vLayout.statUnit && (
                  <div style={{ marginTop: 4, fontSize: 20, fontWeight: 700, color: "#E2E8F0" }}>
                    {vLayout.statUnit}
                  </div>
                )}
              </div>
            )}

            {vLayout.stamp && (
              <div
                style={{
                  background: "#DC2626",
                  color: "#FFFFFF",
                  border: "3px solid #0F172A",
                  borderRadius: 10,
                  padding: "8px 20px",
                  fontSize: 26,
                  fontWeight: 900,
                  letterSpacing: "0.04em",
                  transform: "rotate(-2.5deg)",
                  ...revealStyle(1, 16),
                }}
              >
                {vLayout.stamp}
              </div>
            )}
          </div>
        )}

        {vLayout.caption && (
          <div
            style={{
              position: "absolute",
              left: 28,
              bottom: 22,
              maxWidth: "74%",
              background: "rgba(15, 23, 42, 0.88)",
              color: "#FAF6EE",
              border: "2.5px solid #1E293B",
              borderRadius: 12,
              padding: "10px 20px",
              fontSize: 28,
              fontWeight: 800,
              lineHeight: 1.25,
              zIndex: 4,
              ...revealStyle(1, 6),
            }}
          >
            {vLayout.caption}
          </div>
        )}
      </div>
    );
  };

  const renderTimelineBody = (tLayout: Extract<WhiteboardLayout, { kind: "timeline" }>) => {
    const beats = tLayout.beats.slice(0, 3);
    const getStartFrame = (idx: number, beat: TimelineBeat) => beat.revealAtFrame ?? (idx === 0 ? 0 : idx * 20);
    let activeIdx = 0;
    if (typeof tLayout.activeIndex === "number") {
      activeIdx = Math.max(0, Math.min(beats.length - 1, tLayout.activeIndex));
    } else {
      beats.forEach((b, idx) => {
        if (f >= getStartFrame(idx, b)) {
          activeIdx = idx;
        }
      });
    }

    return (
      <div
        style={{
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 28,
        }}
      >
        <div style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 18 }}>
          {beats.map((beat, idx) => {
            const startFrame = getStartFrame(idx, beat);
            const isActive = idx === activeIdx;
            const rev = revealStyle(idx, startFrame);
            return (
              <React.Fragment key={idx}>
                <div
                  style={{
                    flex: 1,
                    background: isActive ? (frosted ? "rgba(30, 41, 59, 0.92)" : "#FFFFFF") : frosted ? "rgba(15, 23, 42, 0.50)" : "#F1ECE1",
                    border: `${isActive ? 4 : 2.5}px solid ${isActive ? pal.accent : "#475569"}`,
                    borderRadius: 18,
                    padding: "28px 22px",
                    textAlign: "center",
                    opacity: (typeof rev.opacity === "number" ? rev.opacity : 1) * (isActive ? 1 : 0.44),
                    transform: `${rev.transform ?? ""} scale(${isActive ? 1.05 : 0.96})`.trim(),
                  }}
                >
                  <div
                    style={{
                      fontSize: 54,
                      fontWeight: 900,
                      color: isActive ? pal.accent : frosted ? "#CBD5E1" : "#334155",
                      lineHeight: 1.06,
                    }}
                  >
                    {beat.metric}
                  </div>
                  <div
                    style={{
                      marginTop: 10,
                      fontSize: 26,
                      fontWeight: 700,
                      color: frosted ? "#F8FAFC" : "#0F172A",
                      lineHeight: 1.25,
                    }}
                  >
                    {beat.label}
                  </div>
                </div>

                {idx < beats.length - 1 && (
                  <svg width="56" height="32" viewBox="0 0 56 32" style={{ flexShrink: 0 }}>
                    <WhiteboardStrokePath
                      d="M 4 16 L 46 16 M 36 6 L 48 16 L 36 26"
                      stroke={idx < activeIdx ? pal.accent : "#64748B"}
                      strokeWidth={5}
                      delayFrames={getStartFrame(idx + 1, beats[idx + 1])}
                      durationFrames={14}
                    />
                  </svg>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {tLayout.stamp && (
          <div
            style={{
              background: "#DC2626",
              color: "#FFFFFF",
              border: "3px solid #1E293B",
              borderRadius: 10,
              padding: "10px 26px",
              fontSize: 28,
              fontWeight: 900,
              transform: "rotate(-2deg)",
              ...revealStyle(beats.length, 18),
            }}
          >
            {tLayout.stamp}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: frosted
          ? "transparent"
          : `radial-gradient(circle at 50% 42%, #2B2A29 0%, ${pal.stageBg} 100%)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: `42px 96px ${bottomSafePx}px 96px`,
        boxSizing: "border-box",
        fontFamily: FONT_STACK,
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          background: frosted ? "rgba(14, 17, 23, 0.84)" : "#FAF6EE",
          border: frosted ? "2.5px solid rgba(255,255,255,0.22)" : "4px solid #1E293B",
          borderRadius: 22,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          transform: `scale(${plateEnter}) translateY(${stampHit}px)`,
          padding: "22px 28px 18px 28px",
          boxSizing: "border-box",
          color: frosted ? "#F8FAFC" : "#0F172A",
        }}
      >
        {showGhosts && !frosted && (
          <svg
            viewBox="0 0 1600 860"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.08 }}
          >
            <path d="M 36 68 L 36 36 L 68 36" fill="none" stroke="#334155" strokeWidth="4" />
            <path d="M 1532 36 L 1564 36 L 1564 68" fill="none" stroke="#334155" strokeWidth="4" />
            <path d="M 36 792 L 36 824 L 68 824" fill="none" stroke="#334155" strokeWidth="4" />
            <path d="M 1532 824 L 1564 824 L 1564 792" fill="none" stroke="#334155" strokeWidth="4" />
          </svg>
        )}

        {showSheen && !frosted && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              background: `linear-gradient(118deg, transparent ${sheenShiftPct}%, rgba(255,255,255,0.18) ${sheenShiftPct + 10}%, rgba(255,255,255,0.05) ${sheenShiftPct + 18}%, transparent ${sheenShiftPct + 26}%)`,
            }}
          />
        )}

        {/* Compact Editorial Kicker Tag (replaces full-width office header bar) */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexShrink: 0,
            marginBottom: 14,
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              background: pal.kickerBg,
              color: "#FFFFFF",
              border: "2.5px solid #1E293B",
              borderRadius: 10,
              padding: "8px 20px",
              fontSize: 23,
              fontWeight: 800,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
            }}
          >
            <span style={{ width: 10, height: 10, borderRadius: 999, background: "#FFD426", display: "inline-block" }} />
            <span>{title}</span>
          </div>
        </div>

        {/* Main Kinetic Cutaway Body */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {layout.kind === "visual" && renderVisualBody(layout)}

          {layout.kind === "timeline" && renderTimelineBody(layout)}

          {layout.kind === "callout" && (
            <div style={{ textAlign: "center", maxWidth: 1180, ...revealStyle(0) }}>
              <div
                style={{
                  fontSize: 120,
                  fontWeight: 900,
                  color: pal.accent,
                  lineHeight: 1.02,
                  letterSpacing: "-0.02em",
                }}
              >
                {layout.hero}
              </div>
              <svg width="460" height="24" viewBox="0 0 460 24" style={{ marginTop: 8, overflow: "visible" }}>
                <WhiteboardStrokePath
                  d="M 14 14 Q 230 4 446 13"
                  stroke={pal.accent}
                  strokeWidth={6}
                  delayFrames={4}
                  durationFrames={18}
                />
              </svg>
              {layout.sub && (
                <div
                  style={{
                    marginTop: 18,
                    fontSize: 40,
                    fontWeight: 800,
                    color: frosted ? "#E2E8F0" : "#1E293B",
                    lineHeight: 1.28,
                    ...revealStyle(1, 8),
                  }}
                >
                  {layout.sub}
                </div>
              )}
              {layout.stamp && (
                <div
                  style={{
                    display: "inline-block",
                    marginTop: 26,
                    background: "#DC2626",
                    color: "#FFFFFF",
                    border: "3px solid #1E293B",
                    borderRadius: 10,
                    padding: "10px 28px",
                    fontSize: 30,
                    fontWeight: 900,
                    transform: "rotate(-2.5deg)",
                    ...revealStyle(2, 16),
                  }}
                >
                  {layout.stamp}
                </div>
              )}
            </div>
          )}

          {layout.kind === "custom" && children}
        </div>

        {/* Footer Primary-Source Line (stays above bottomSafePx subtitle band) */}
        {sourceNote && (
          <div
            style={{
              textAlign: "right",
              fontSize: 20,
              fontWeight: 600,
              color: frosted ? "#94A3B8" : "#64748B",
              paddingTop: 10,
              flexShrink: 0,
              opacity: interpolate(f, [6, 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
            }}
          >
            {sourceNote}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Animated SVG stroke path for editorial connectors and hero underlines.
 * Draws smoothly from 0% to 100% strokeDashoffset over `durationFrames` starting at `delayFrames`.
 */
export const WhiteboardStrokePath: React.FC<{
  d: string;
  stroke?: string;
  strokeWidth?: number;
  delayFrames?: number;
  durationFrames?: number;
  dashed?: boolean;
}> = ({
  d,
  stroke = "#D97706",
  strokeWidth = 5,
  delayFrames = 4,
  durationFrames = 24,
  dashed = false,
}) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [delayFrames, delayFrames + durationFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const eased = 1 - Math.pow(1 - p, 3);
  const dashLen = 1200;
  return (
    <path
      d={d}
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={dashed ? "12 10" : `${dashLen}`}
      strokeDashoffset={dashed ? 0 : dashLen * (1 - eased)}
      opacity={p > 0 ? 1 : 0}
    />
  );
};
