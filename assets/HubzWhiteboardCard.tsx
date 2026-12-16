import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export type WhiteboardTheme = "amber" | "navy" | "teal" | "crimson" | "emerald" | "slate";

const THEMES: Record<WhiteboardTheme, { headerBg: string; accent: string; softBg: string; wallBg: string }> = {
  amber: { headerBg: "#B45309", accent: "#D97706", softBg: "#FEF3C7", wallBg: "#D8CFC0" },
  navy: { headerBg: "#16304B", accent: "#2563EB", softBg: "#DBEAFE", wallBg: "#CBD2DA" },
  teal: { headerBg: "#0F766E", accent: "#0D9488", softBg: "#CCFBF1", wallBg: "#C9D6D4" },
  crimson: { headerBg: "#991B1B", accent: "#DC2626", softBg: "#FEE2E2", wallBg: "#D8CECC" },
  emerald: { headerBg: "#166534", accent: "#16A34A", softBg: "#DCFCE7", wallBg: "#CBD6CE" },
  slate: { headerBg: "#334155", accent: "#475569", softBg: "#E2E8F0", wallBg: "#CFD4DA" },
};

export interface WhiteboardItem {
  label: string;
  detail?: string;
  badge?: string;
  badgeColor?: string;
  revealAtFrame?: number;
}

export interface WhiteboardSplitCol {
  heading: string;
  accent?: string;
  points: string[];
}

export type WhiteboardLayout =
  | {
      kind: "callout";
      hero: string;
      sub?: string;
      stamp?: string;
    }
  | {
      kind: "items";
      columns?: 2 | 3;
      items: WhiteboardItem[];
      footerBanner?: string;
    }
  | {
      kind: "split";
      left: WhiteboardSplitCol;
      right: WhiteboardSplitCol;
    }
  | {
      kind: "steps";
      steps: WhiteboardItem[];
      conclusion?: string;
    }
  | {
      kind: "custom";
    };

export interface HubzWhiteboardCardProps {
  /** Bold uppercase card header bar text (visible immediately on frame 0). */
  title: string;
  /** Episode-coded accent color theme. */
  theme?: WhiteboardTheme;
  /** Built-in layout or `custom` for inline SVG diagrams passed via `children`. */
  layout: WhiteboardLayout;
  /** Frame offset relative to card start (defaults to current Remotion frame). */
  localFrame?: number;
  /** Small bottom-right primary-source note (e.g. "BMJ 2019 · Studi Pengamatan"). */
  sourceNote?: string;
  /** Bottom clearance reserving room for micro-subtitles so text never collides. */
  bottomSafePx?: number;
  /** Subtle diagonal glossy enamel window sheen moving at 0.35x pace (default true). */
  showSheen?: boolean;
  /** Subtle erased marker ghost marks at 5-7% opacity for authentic physical whiteboard feel (default true). */
  showGhosts?: boolean;
  /** Frosted dark glass mode (`microscope` style) when layering card over dark 3D/micrograph footage. */
  frosted?: boolean;
  /** Optional custom SVG/HTML body when `layout.kind === "custom"`. */
  children?: React.ReactNode;
}

/**
 * Opuscar `readcheck.mjs` deterministic reading-time validator (`chars / 15 + 1.5s`, floor `1.8s`).
 * Call during script/scene setup to guarantee no whiteboard card flashes past too fast on mobile.
 */
export function checkWhiteboardReadTime(texts: string[], durationSec: number): {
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
 * Pure 2D DOM/SVG off-white presentation whiteboard card for Long-Form 16:9.
 * Unmount `<ThreeCanvas>` while this card is active so Intel iGPU/CPU renders run at 40-60 fps.
 * First content element is always visible at frame 0 (zero blank whiteboard stalls).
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
  const { fps } = useVideoConfig();
  const f = Math.max(0, localFrame ?? globalFrame);
  const pal = THEMES[theme];
  const sheenShiftPct = -18 + ((f / Math.max(1, fps)) * 3.5) % 42;

  const boardEnter = spring({
    frame: f,
    fps,
    config: { damping: 20, stiffness: 220, mass: 0.7 },
    from: 0.96,
    to: 1,
  });

  // Weighted stamp recoil jolt (when a callout verdict stamp hits at frame 16)
  const hasStamp = layout.kind === "callout" && Boolean(layout.stamp);
  const stampHit = hasStamp && f >= 16 && f <= 26 ? Math.sin(((f - 16) / 10) * Math.PI) * 3.5 : 0;

  const revealStyle = (idx: number, customStart?: number): React.CSSProperties => {
    // First item (idx === 0) is already crisp on frame 0 so no blank whiteboard frame ever occurs.
    if (idx === 0 && (customStart === undefined || customStart <= 0)) {
      return { opacity: 1, transform: "translateY(0px)" };
    }
    const start = customStart ?? idx * 10;
    const p = spring({
      frame: Math.max(0, f - start),
      fps,
      config: { damping: 18, stiffness: 200, mass: 0.65 },
    });
    const op = f < start ? 0 : interpolate(p, [0, 1], [0, 1]);
    const dy = interpolate(p, [0, 1], [18, 0]);
    return { opacity: op, transform: `translateY(${dy}px)` };
  };

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: frosted ? "transparent" : `linear-gradient(180deg, ${pal.wallBg} 0%, #B8B0A4 100%)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: `54px 128px ${bottomSafePx}px 128px`,
        boxSizing: "border-box",
        fontFamily: FONT_STACK,
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          background: frosted ? "rgba(12, 14, 17, 0.80)" : "#F8F6F0",
          border: frosted ? "3px solid rgba(255,255,255,0.24)" : "5px solid #1E293B",
          borderRadius: 24,
          boxShadow: frosted ? "none" : "0 18px 0 rgba(15, 23, 42, 0.16)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          transform: `scale(${boardEnter}) translateY(${stampHit}px)`,
          padding: "24px 32px 22px 32px",
          boxSizing: "border-box",
          color: frosted ? "#F8FAFC" : "#0F172A",
        }}
      >
        {/* Subtle Erased Ghost Marks (`whiteboard` physical board texture, 6% opacity) */}
        {showGhosts && !frosted && (
          <svg
            viewBox="0 0 1600 860"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: 0.055 }}
          >
            <ellipse cx="260" cy="240" rx="145" ry="52" fill="none" stroke="#334155" strokeWidth="6" strokeDasharray="18 10" />
            <path d="M 1180 650 Q 1320 590 1440 675" fill="none" stroke="#1E3A5F" strokeWidth="7" strokeLinecap="round" />
            <path d="M 180 690 L 420 678 M 190 718 L 360 710" fill="none" stroke="#334155" strokeWidth="5" strokeLinecap="round" />
            <circle cx="1360" cy="215" r="58" fill="none" stroke="#334155" strokeWidth="5" />
          </svg>
        )}

        {/* Glossy Enamel Diagonal Window Sheen moving slowly at 0.35x (`whiteboard` & `briefing-board`) */}
        {showSheen && !frosted && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              background: `linear-gradient(118deg, transparent ${sheenShiftPct}%, rgba(255,255,255,0.22) ${sheenShiftPct + 11}%, rgba(255,255,255,0.06) ${sheenShiftPct + 20}%, transparent ${sheenShiftPct + 29}%)`,
            }}
          />
        )}
        {/* Header Bar */}
        <div
          style={{
            background: pal.headerBg,
            color: "#FFFFFF",
            border: "3px solid #1E293B",
            borderRadius: 14,
            padding: "16px 28px",
            textAlign: "center",
            fontSize: 36,
            fontWeight: 800,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            flexShrink: 0,
          }}
        >
          {title}
        </div>

        {/* Main Content Body */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px 16px 12px 16px",
            gap: 24,
          }}
        >
          {layout.kind === "callout" && (
            <div style={{ textAlign: "center", maxWidth: 1180, ...revealStyle(0) }}>
              <div
                style={{
                  fontSize: 108,
                  fontWeight: 900,
                  color: pal.accent,
                  lineHeight: 1.06,
                  letterSpacing: "-0.02em",
                }}
              >
                {layout.hero}
              </div>
              {layout.sub && (
                <div
                  style={{
                    marginTop: 22,
                    fontSize: 40,
                    fontWeight: 700,
                    color: "#1E293B",
                    lineHeight: 1.3,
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
                    marginTop: 28,
                    background: "#DC2626",
                    color: "#FFFFFF",
                    border: "3px solid #1E293B",
                    borderRadius: 10,
                    padding: "10px 26px",
                    fontSize: 30,
                    fontWeight: 800,
                    transform: "rotate(-2.5deg)",
                    ...revealStyle(2, 16),
                  }}
                >
                  {layout.stamp}
                </div>
              )}
            </div>
          )}

          {layout.kind === "items" && (
            <>
              <div
                style={{
                  width: "100%",
                  display: "grid",
                  gridTemplateColumns: `repeat(${layout.columns ?? 2}, minmax(0, 1fr))`,
                  gap: 22,
                }}
              >
                {layout.items.map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: "#FFFFFF",
                      border: "3px solid #1E293B",
                      borderRadius: 16,
                      padding: "22px 24px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 16,
                      ...revealStyle(idx, item.revealAtFrame),
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 34, fontWeight: 800, color: "#0F172A", lineHeight: 1.18 }}>
                        {item.label}
                      </div>
                      {item.detail && (
                        <div style={{ marginTop: 6, fontSize: 24, fontWeight: 600, color: "#475569" }}>
                          {item.detail}
                        </div>
                      )}
                    </div>
                    {item.badge && (
                      <div
                        style={{
                          background: item.badgeColor ?? pal.softBg,
                          color: item.badgeColor ? "#FFFFFF" : pal.headerBg,
                          border: "2.5px solid #1E293B",
                          borderRadius: 10,
                          padding: "8px 16px",
                          fontSize: 24,
                          fontWeight: 800,
                          whiteSpace: "nowrap",
                          flexShrink: 0,
                        }}
                      >
                        {item.badge}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {layout.footerBanner && (
                <div
                  style={{
                    background: pal.softBg,
                    color: pal.headerBg,
                    border: "3px solid #1E293B",
                    borderRadius: 12,
                    padding: "12px 28px",
                    fontSize: 30,
                    fontWeight: 800,
                    ...revealStyle(layout.items.length),
                  }}
                >
                  {layout.footerBanner}
                </div>
              )}
            </>
          )}

          {layout.kind === "split" && (
            <div style={{ width: "100%", height: "100%", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 26 }}>
              {[layout.left, layout.right].map((col, cIdx) => (
                <div
                  key={cIdx}
                  style={{
                    background: "#FFFFFF",
                    border: "3px solid #1E293B",
                    borderRadius: 18,
                    padding: "24px 28px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 16,
                    ...revealStyle(cIdx, cIdx === 0 ? 0 : 12),
                  }}
                >
                  <div
                    style={{
                      fontSize: 34,
                      fontWeight: 900,
                      color: col.accent ?? pal.headerBg,
                      borderBottom: "3px solid #E2E8F0",
                      paddingBottom: 12,
                      textAlign: "center",
                    }}
                  >
                    {col.heading}
                  </div>
                  {col.points.map((pt, pIdx) => (
                    <div
                      key={pIdx}
                      style={{
                        fontSize: 30,
                        fontWeight: 700,
                        color: "#1E293B",
                        lineHeight: 1.32,
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 12,
                      }}
                    >
                      <span style={{ color: col.accent ?? pal.accent, fontWeight: 900 }}>•</span>
                      <span>{pt}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {layout.kind === "steps" && (
            <>
              <div style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 18 }}>
                {layout.steps.map((st, idx) => (
                  <React.Fragment key={idx}>
                    <div
                      style={{
                        flex: 1,
                        background: idx === layout.steps.length - 1 ? pal.softBg : "#FFFFFF",
                        border: "3.5px solid #1E293B",
                        borderRadius: 18,
                        padding: "26px 20px",
                        textAlign: "center",
                        ...revealStyle(idx, st.revealAtFrame),
                      }}
                    >
                      {st.badge && (
                        <div style={{ fontSize: 22, fontWeight: 800, color: pal.accent, marginBottom: 8 }}>
                          {st.badge}
                        </div>
                      )}
                      <div style={{ fontSize: 38, fontWeight: 900, color: "#0F172A", lineHeight: 1.15 }}>
                        {st.label}
                      </div>
                      {st.detail && (
                        <div style={{ marginTop: 10, fontSize: 24, fontWeight: 600, color: "#475569" }}>
                          {st.detail}
                        </div>
                      )}
                    </div>
                    {idx < layout.steps.length - 1 && (
                      <div
                        style={{
                          fontSize: 44,
                          fontWeight: 900,
                          color: pal.headerBg,
                          flexShrink: 0,
                          ...revealStyle(idx + 1, st.revealAtFrame),
                        }}
                      >
                        →
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
              {layout.conclusion && (
                <div
                  style={{
                    marginTop: 8,
                    fontSize: 34,
                    fontWeight: 900,
                    color: pal.headerBg,
                    textAlign: "center",
                    ...revealStyle(layout.steps.length),
                  }}
                >
                  {layout.conclusion}
                </div>
              )}
            </>
          )}

          {layout.kind === "custom" && children}
        </div>

        {/* Opuscar-style corner push-pins / magnet anchors on physical whiteboard */}
        {!frosted && (
          <>
            <div style={{ position: "absolute", top: 12, left: 16, width: 14, height: 14, borderRadius: 999, background: pal.accent, border: "2.5px solid #1E293B", opacity: 0.85, pointerEvents: "none" }} />
            <div style={{ position: "absolute", top: 12, right: 16, width: 14, height: 14, borderRadius: 999, background: pal.accent, border: "2.5px solid #1E293B", opacity: 0.85, pointerEvents: "none" }} />
          </>
        )}

        {/* Footer Primary-Source Line (always above bottomSafePx subtitle band) */}
        {sourceNote && (
          <div
            style={{
              textAlign: "right",
              fontSize: 20,
              fontWeight: 600,
              color: "#64748B",
              paddingTop: 6,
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
 * Opuscar-inspired animated SVG connector / underline stroke for whiteboard diagrams.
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
  stroke = "#B45309",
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
