import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutCubic = (p: number) => 1 - Math.pow(1 - clamp01(p), 3);

/**
 * Shared Case Clock Header (Brand Locked: #FFD700 Gold / #1A1A2E Deep Navy).
 * Anchors the viewer inside a forensic timeline without wasting bottom caption space.
 */
export const CaseClockBar: React.FC<{
  label: string;
  alertDot?: boolean;
  topPx?: number;
}> = ({ label, alertDot = false, topPx = 104 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  return (
    <div
      style={{
        position: "absolute",
        top: topPx,
        left: 52,
        right: 52,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "9px 18px",
        background: "rgba(26, 26, 46, 0.88)",
        border: "1.5px solid rgba(255, 215, 0, 0.45)",
        borderRadius: 10,
        boxShadow: "0 10px 26px rgba(0,0,0,0.48)",
        fontFamily: "'Consolas', 'Courier New', monospace",
        pointerEvents: "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div
          style={{
            width: 10,
            height: 10,
            borderRadius: "50%",
            background: alertDot ? "#FF4A2E" : "#FFD700",
            boxShadow: `0 0 10px ${alertDot ? "#FF4A2E" : "#FFD700"}`,
          }}
        />
        <span style={{ fontSize: 19, fontWeight: 700, color: "#FFD700", letterSpacing: 1.4 }}>
          {label}
        </span>
      </div>
      <span style={{ fontSize: 19, fontWeight: 700, color: "#ECEAE4", letterSpacing: 1 }}>
        T+{t.toFixed(2).padStart(5, "0")}s
      </span>
    </div>
  );
};

/**
 * Crisp 3-4 frame white camera shutter flash on hard forensic sync cuts.
 */
export const ShutterFlash: React.FC<{ triggerTimes: number[]; maxOpacity?: number }> = ({
  triggerTimes,
  maxOpacity = 0.4,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  let alpha = 0;
  for (const ts of triggerTimes) {
    const dt = t - ts;
    if (dt >= 0 && dt <= 0.12) {
      alpha = Math.max(alpha, (1 - dt / 0.12) * maxOpacity);
    }
  }
  if (alpha <= 0.005) return null;
  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#FFFDF5",
        opacity: alpha,
        pointerEvents: "none",
      }}
    />
  );
};

/**
 * Native Move #1: Archive Light-Table Line Illumination.
 * Dims surrounding archive context while illuminating the decisive source quote left-to-right
 * with a pixel-aligned vertical light beam cursor (zero clipped circles).
 */
export const ArchiveLightTableCard: React.FC<{
  archiveTag: string;
  catalogueCode: string;
  beforeLine: string;
  keyQuote: string;
  afterLine: string;
  startSec: number;
  endSec: number;
  topPx?: number;
}> = ({
  archiveTag,
  catalogueCode,
  beforeLine,
  keyQuote,
  afterLine,
  startSec,
  endSec,
  topPx = 178,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  if (t < startSec || t > endSec) return null;

  const dt = t - startSec;
  const exitFade = clamp01((endSec - t) / 0.22);
  const cardOp = clamp01(dt / 0.12) * exitFade;
  const highlightWipe = easeOutCubic((dt - 0.35) / 1.15);
  const dimOthers = interpolate(dt, [0.25, 0.85], [0.62, 0.3], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        top: topPx,
        left: 52,
        right: 52,
        opacity: cardOp,
        background: "linear-gradient(180deg, rgba(26,26,46,0.95) 0%, rgba(15,17,32,0.97) 100%)",
        border: "2px solid #FFD700",
        borderRadius: 16,
        padding: "20px 26px 22px",
        boxShadow: "0 20px 48px rgba(0,0,0,0.68)",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: "1px solid rgba(255,215,0,0.28)",
          paddingBottom: 10,
          marginBottom: 14,
          fontFamily: "'Consolas', monospace",
        }}
      >
        <span style={{ fontSize: 18, fontWeight: 700, color: "#FFD700", letterSpacing: 1.5 }}>
          {archiveTag}
        </span>
        <span style={{ fontSize: 17, color: "#9AA4BA" }}>{catalogueCode}</span>
      </div>

      <div style={{ fontFamily: "'Georgia', serif", lineHeight: 1.46 }}>
        <div style={{ fontSize: 21, color: `rgba(236,234,228,${dimOthers})`, marginBottom: 10 }}>
          {beforeLine}
        </div>

        <div
          style={{
            position: "relative",
            display: "inline-block",
            padding: "8px 14px",
            marginBottom: 10,
            borderRadius: 6,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              bottom: 0,
              width: `${highlightWipe * 100}%`,
              background:
                "linear-gradient(90deg, rgba(255,215,0,0.20) 0%, rgba(255,215,0,0.34) 85%, rgba(255,235,130,0.52) 100%)",
              borderLeft: "4px solid #FFD700",
            }}
          />
          {highlightWipe > 0.01 && highlightWipe < 0.995 && (
            <div
              style={{
                position: "absolute",
                left: `calc(${highlightWipe * 100}% - 2px)`,
                top: 2,
                bottom: 2,
                width: 3,
                background: "#FFF6B8",
                boxShadow: "0 0 14px 3px rgba(255,215,0,0.85)",
              }}
            />
          )}
          <span
            style={{
              position: "relative",
              fontSize: 28,
              fontWeight: 700,
              color: "#FFFDF2",
              letterSpacing: 0.2,
              textShadow: highlightWipe > 0.2 ? "0 0 16px rgba(255,215,0,0.28)" : "none",
            }}
          >
            {keyQuote}
          </span>
        </div>

        <div style={{ fontSize: 21, color: `rgba(236,234,228,${dimOthers})` }}>
          {afterLine}
        </div>
      </div>
    </div>
  );
};

/**
 * Native Move #2: Freeze, Circle & x2 Optical Magnify Callout.
 * Draws a clockwise signal ring around the subject, connects an elbow leader to a x2 zoom
 * callout card, and animates a forensic readout number.
 */
export const FreezeCircleMagnify: React.FC<{
  startSec: number;
  endSec: number;
  cx: number;
  cy: number;
  radius?: number;
  zoomImageSrc: string;
  kicker: string;
  targetNumber: number;
  numberSuffix?: string;
  headline: string;
  footnote: string;
  topPx?: number;
}> = ({
  startSec,
  endSec,
  cx,
  cy,
  radius = 155,
  zoomImageSrc,
  kicker,
  targetNumber,
  numberSuffix = "",
  headline,
  footnote,
  topPx = 182,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  if (t < startSec || t > endSec) return null;

  const dt = t - startSec;
  const exitFade = clamp01((endSec - t) / 0.22);
  const ringProg = easeOutCubic(dt / 0.42);
  const leaderProg = easeOutCubic((dt - 0.22) / 0.3);
  const loupeOp = easeOutCubic((dt - 0.3) / 0.22) * exitFade;
  const countNum = Math.round(targetNumber * easeOutCubic((dt - 0.2) / 0.95));
  const circum = 2 * Math.PI * radius;
  const cardBottomY = topPx + 248;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", opacity: exitFade }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          boxShadow: "inset 0 0 170px rgba(10,12,24,0.62)",
        }}
      />

      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="rgba(255, 74, 46, 0.08)"
          stroke="#FF4A2E"
          strokeWidth={7}
          strokeDasharray={circum}
          strokeDashoffset={circum * (1 - ringProg)}
          transform={`rotate(-90 ${cx} ${cy})`}
        />
        <circle
          cx={cx}
          cy={cy}
          r={radius + 14}
          fill="none"
          stroke="rgba(255, 215, 0, 0.58)"
          strokeWidth={2}
          strokeDasharray="10 10"
          opacity={ringProg}
        />
        <polyline
          points={`${cx - 80},${cy - radius + 22} ${cx - 140},${Math.max(cardBottomY + 80, cy - radius - 140)} 390,${Math.max(cardBottomY + 80, cy - radius - 140)} 390,${cardBottomY}`}
          fill="none"
          stroke="#FFD700"
          strokeWidth={4}
          strokeDasharray={1100}
          strokeDashoffset={1100 * (1 - leaderProg)}
        />
        <circle cx={cx - 80} cy={cy - radius + 22} r={8} fill="#FFD700" opacity={leaderProg} />
        <circle cx={390} cy={cardBottomY} r={7} fill="#FFD700" opacity={leaderProg} />
      </svg>

      <div
        style={{
          position: "absolute",
          top: topPx,
          left: 52,
          right: 52,
          opacity: loupeOp,
          transform: `translateY(${(1 - loupeOp) * 14}px)`,
          display: "flex",
          gap: 20,
          alignItems: "center",
          background: "rgba(26, 26, 46, 0.94)",
          border: "2.5px solid #FFD700",
          borderRadius: 16,
          padding: 18,
          boxShadow: "0 22px 48px rgba(0,0,0,0.72)",
        }}
      >
        <div
          style={{
            width: 236,
            height: 206,
            borderRadius: 12,
            overflow: "hidden",
            border: "2px solid #FF4A2E",
            position: "relative",
            flexShrink: 0,
          }}
        >
          <Img
            src={staticFile(zoomImageSrc)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              background: "linear-gradient(180deg, #E2BE84 0%, #B98A4E 100%)",
              transform: "scale(1.6)",
              filter: "contrast(1.12) saturate(1.06)",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 8,
              left: 8,
              background: "#FF4A2E",
              color: "#FFFFFF",
              fontFamily: "'Consolas', monospace",
              fontSize: 15,
              fontWeight: 900,
              padding: "3px 8px",
              borderRadius: 4,
            }}
          >
            ZOOM 2x &middot; FREEZE
          </div>
        </div>

        <div style={{ flex: 1 }}>
          <div
            style={{
              fontFamily: "'Consolas', monospace",
              fontSize: 18,
              fontWeight: 700,
              color: "#FF4A2E",
              letterSpacing: 1.5,
              marginBottom: 6,
            }}
          >
            {kicker}
          </div>
          <div
            style={{
              fontFamily: "'Arial Black', sans-serif",
              fontSize: 52,
              fontWeight: 900,
              color: "#FFD700",
              lineHeight: 1.02,
            }}
          >
            {countNum.toLocaleString("id-ID")}
            {numberSuffix}
          </div>
          <div
            style={{
              fontFamily: "'Segoe UI', sans-serif",
              fontSize: 24,
              fontWeight: 700,
              color: "#FFFFFF",
              marginTop: 6,
            }}
          >
            {headline}
          </div>
          <div
            style={{
              fontFamily: "'Consolas', monospace",
              fontSize: 17,
              color: "#B9C2D6",
              marginTop: 8,
            }}
          >
            {footnote}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

/**
 * Native Move #3: Then vs. Record (Claim Strikethrough).
 * Strikes through a popular myth in crimson and reveals the verified historical/scientific record.
 */
export const ThenVsRecordCard: React.FC<{
  claimLabel?: string;
  claimText: string;
  dismissBadge?: string;
  recordLabel: string;
  recordText: string;
  startSec: number;
  strikeSec: number;
  endSec: number;
  topPx?: number;
}> = ({
  claimLabel = "ASUMSI UMUM",
  claimText,
  dismissBadge = "✕ GUGUR",
  recordLabel,
  recordText,
  startSec,
  strikeSec,
  endSec,
  topPx = 186,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  if (t < startSec || t > endSec) return null;

  const exitFade = clamp01((endSec - t) / 0.22);
  const enter = clamp01((t - startSec) / 0.12) * exitFade;
  const strikeProg = easeOutCubic((t - strikeSec) / 0.28);
  const recordProg = easeOutCubic((t - (strikeSec + 0.22)) / 0.26);

  return (
    <div
      style={{
        position: "absolute",
        top: topPx,
        left: 52,
        right: 52,
        opacity: enter,
        display: "flex",
        flexDirection: "column",
        gap: 14,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          position: "relative",
          background: "rgba(26, 26, 46, 0.94)",
          border: `2px solid ${strikeProg > 0.2 ? "#FF4A2E" : "rgba(255,215,0,0.45)"}`,
          borderRadius: 16,
          padding: "18px 26px",
          boxShadow: "0 16px 36px rgba(0,0,0,0.65)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontFamily: "'Consolas', monospace",
            fontSize: 18,
            fontWeight: 700,
            color: "#9AA4BA",
            marginBottom: 8,
          }}
        >
          <span>{claimLabel}</span>
          {strikeProg > 0.3 && <span style={{ color: "#FF4A2E" }}>{dismissBadge}</span>}
        </div>
        <div style={{ position: "relative", display: "inline-block" }}>
          <span
            style={{
              fontFamily: "'Arial Black', sans-serif",
              fontSize: 42,
              color: strikeProg > 0.2 ? "rgba(255,255,255,0.45)" : "#FFFFFF",
              letterSpacing: 0.4,
            }}
          >
            {claimText}
          </span>
          <div
            style={{
              position: "absolute",
              left: -8,
              top: "50%",
              height: 9,
              width: `calc(${strikeProg * 100}% + 16px)`,
              background: "#FF4A2E",
              transform: "translateY(-50%) rotate(-1.5deg)",
              boxShadow: "0 0 14px rgba(255,74,46,0.7)",
              borderRadius: 4,
            }}
          />
        </div>
      </div>

      <div
        style={{
          opacity: recordProg,
          transform: `translateY(${(1 - recordProg) * 14}px)`,
          background: "linear-gradient(135deg, rgba(26,26,46,0.96), rgba(38,34,62,0.96))",
          border: "2.5px solid #FFD700",
          borderRadius: 16,
          padding: "18px 26px",
          boxShadow: "0 18px 42px rgba(0,0,0,0.7)",
        }}
      >
        <div
          style={{
            fontFamily: "'Consolas', monospace",
            fontSize: 18,
            fontWeight: 700,
            color: "#FFD700",
            letterSpacing: 1.4,
            marginBottom: 6,
          }}
        >
          ✓ {recordLabel}
        </div>
        <div
          style={{
            fontFamily: "'Segoe UI', sans-serif",
            fontSize: 27,
            fontWeight: 800,
            color: "#FFFFFF",
            lineHeight: 1.26,
          }}
        >
          {recordText}
        </div>
      </div>
    </div>
  );
};

/**
 * Native Move #4: Contextual Radar / LiDAR Map Reveal Card.
 * A vertical golden scan beam sweeps left-to-right across a framed map viewport,
 * revealing `revealedLayer` strictly behind the scan line via CSS clipPath.
 */
export const RadarMapRevealCard: React.FC<{
  title: string;
  depthTag: string;
  detectionBadge: string;
  pills: [string, string, string];
  baseLayer: React.ReactNode;
  revealedLayer: React.ReactNode;
  startSec: number;
  endSec: number;
  scanDurationSec?: number;
  topPx?: number;
  mapHeightPx?: number;
}> = ({
  title,
  depthTag,
  detectionBadge,
  pills,
  baseLayer,
  revealedLayer,
  startSec,
  endSec,
  scanDurationSec = 2.1,
  topPx = 182,
  mapHeightPx = 286,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  if (t < startSec || t > endSec) return null;

  const dt = t - startSec;
  const exitFade = clamp01((endSec - t) / 0.25);
  const reveal = easeOutCubic(dt / 0.28) * exitFade;
  const scanProg = interpolate(dt, [0.22, 0.22 + scanDurationSec], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const badgeOp = easeOutCubic((dt - (0.22 + scanDurationSec * 0.65)) / 0.4);

  return (
    <div
      style={{
        position: "absolute",
        top: topPx,
        left: 52,
        right: 52,
        opacity: reveal,
        background: "rgba(15, 18, 34, 0.95)",
        border: "2px solid #FFD700",
        borderRadius: 16,
        padding: "16px 22px 16px",
        boxShadow: "0 22px 52px rgba(0,0,0,0.78)",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: "'Consolas', monospace",
          fontSize: 18,
          fontWeight: 700,
          color: "#FFD700",
          letterSpacing: 1.4,
          marginBottom: 12,
        }}
      >
        <span>{title}</span>
        <span style={{ color: "#FF4A2E" }}>{depthTag}</span>
      </div>

      <div
        style={{
          position: "relative",
          width: "100%",
          height: mapHeightPx,
          borderRadius: 12,
          overflow: "hidden",
          border: "1.5px solid rgba(255,215,0,0.4)",
          background: "linear-gradient(135deg, #171A2C 0%, #101424 100%)",
        }}
      >
        <div style={{ position: "absolute", inset: 0 }}>{baseLayer}</div>
        <div
          style={{
            position: "absolute",
            inset: 0,
            clipPath: `inset(0 ${Math.max(0, 100 - scanProg * 100)}% 0 0)`,
          }}
        >
          {revealedLayer}
        </div>

        {scanProg > 0.005 && scanProg < 0.995 && (
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${scanProg * 100}%`,
              width: 4,
              background: "#FFD700",
              boxShadow: "0 0 24px 6px rgba(255,215,0,0.75), -28px 0 38px rgba(56,189,248,0.35)",
            }}
          />
        )}

        <div
          style={{
            position: "absolute",
            left: 14,
            top: 14,
            opacity: badgeOp,
            background: "rgba(42, 21, 32, 0.94)",
            border: "1.5px solid #FF4A2E",
            borderRadius: 8,
            padding: "5px 12px",
            fontFamily: "'Consolas', monospace",
            fontSize: 15,
            fontWeight: 700,
            color: "#FFD700",
          }}
        >
          ✓ {detectionBadge}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 12 }}>
        <div
          style={{
            flex: 1,
            background: "#141628",
            border: "1.5px solid rgba(255,215,0,0.5)",
            borderRadius: 8,
            padding: "8px 10px",
            textAlign: "center",
            fontFamily: "'Consolas', monospace",
            fontSize: 16,
            fontWeight: 700,
            color: "#ECEAE4",
          }}
        >
          {pills[0]}
        </div>
        <div style={{ color: "#FFD700", fontWeight: 900, fontSize: 18 }}>&rarr;</div>
        <div
          style={{
            flex: 1,
            background: "#141628",
            border: "1.5px solid rgba(255,215,0,0.5)",
            borderRadius: 8,
            padding: "8px 10px",
            textAlign: "center",
            fontFamily: "'Consolas', monospace",
            fontSize: 16,
            fontWeight: 700,
            color: "#ECEAE4",
          }}
        >
          {pills[1]}
        </div>
        <div style={{ color: "#FF4A2E", fontWeight: 900, fontSize: 18 }}>&rarr;</div>
        <div
          style={{
            flex: 1.1,
            background: "#2A1520",
            border: "1.5px solid #FF4A2E",
            borderRadius: 8,
            padding: "8px 10px",
            textAlign: "center",
            fontFamily: "'Consolas', monospace",
            fontSize: 16,
            fontWeight: 700,
            color: "#FFD700",
          }}
        >
          {pills[2]}
        </div>
      </div>
    </div>
  );
};

/**
 * Native Move #5: Framed Real Archival Photo / Relief Card (Public Domain / CC0 / CC BY).
 * Embeds real historical photography or museum scans inside a brand-locked Gold/Navy
 * evidence frame above the 2.5D painted world so documentary proof never clashes with art style.
 */
export const FramedArchivePhoto: React.FC<{
  imageSrc: string;
  archiveTag: string;
  sourceCode: string;
  caption: string;
  startSec: number;
  endSec: number;
  topPx?: number;
  photoHeightPx?: number;
  imageFilter?: string;
  callout?: { xPct: number; yPct: number; rPx?: number; label: string };
}> = ({
  imageSrc,
  archiveTag,
  sourceCode,
  caption,
  startSec,
  endSec,
  topPx = 182,
  photoHeightPx = 310,
  imageFilter = "contrast(1.10) saturate(0.86)",
  callout,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  if (t < startSec || t > endSec) return null;

  const dt = t - startSec;
  const exitFade = clamp01((endSec - t) / 0.22);
  const enter = clamp01(dt / 0.14) * exitFade;
  const pushScale = interpolate(dt, [0, Math.max(1, endSec - startSec)], [1.0, 1.055], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const calloutProg = easeOutCubic((dt - 0.55) / 0.42);

  return (
    <div
      style={{
        position: "absolute",
        top: topPx,
        left: 52,
        right: 52,
        opacity: enter,
        background: "rgba(15, 18, 34, 0.95)",
        border: "2px solid #FFD700",
        borderRadius: 16,
        padding: "14px 18px 14px",
        boxShadow: "0 22px 52px rgba(0,0,0,0.75)",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: "'Consolas', monospace",
          fontSize: 17,
          fontWeight: 700,
          color: "#FFD700",
          letterSpacing: 1.3,
          marginBottom: 10,
        }}
      >
        <span>{archiveTag}</span>
        <span style={{ color: "#9AA4BA" }}>{sourceCode}</span>
      </div>

      <div
        style={{
          position: "relative",
          width: "100%",
          height: photoHeightPx,
          borderRadius: 10,
          overflow: "hidden",
          border: "1.5px solid rgba(255,215,0,0.45)",
          background: "#0B0C14",
        }}
      >
        <Img
          src={staticFile(imageSrc)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: `scale(${pushScale})`,
            filter: imageFilter,
          }}
        />
        {callout && (
          <div
            style={{
              position: "absolute",
              left: `${callout.xPct}%`,
              top: `${callout.yPct}%`,
              transform: "translate(-50%, -50%)",
              opacity: calloutProg,
            }}
          >
            <div
              style={{
                width: (callout.rPx ?? 42) * 2,
                height: (callout.rPx ?? 42) * 2,
                borderRadius: "50%",
                border: "4px solid #FF4A2E",
                boxShadow: "0 0 0 2px rgba(255,215,0,0.8), 0 0 18px rgba(255,74,46,0.75)",
                background: "rgba(255,74,46,0.10)",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: "50%",
                top: -36,
                transform: "translateX(-50%)",
                whiteSpace: "nowrap",
                background: "#FF4A2E",
                color: "#FFFFFF",
                fontFamily: "'Consolas', monospace",
                fontSize: 15,
                fontWeight: 900,
                padding: "3px 10px",
                borderRadius: 6,
                boxShadow: "0 4px 12px rgba(0,0,0,0.65)",
              }}
            >
              {callout.label}
            </div>
          </div>
        )}
      </div>

      <div
        style={{
          marginTop: 10,
          fontFamily: "'Segoe UI', sans-serif",
          fontSize: 21,
          fontWeight: 700,
          color: "#ECEAE4",
          lineHeight: 1.28,
          textAlign: "center",
        }}
      >
        {caption}
      </div>
    </div>
  );
};
