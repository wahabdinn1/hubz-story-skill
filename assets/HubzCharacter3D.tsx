/**
 * Hubz Story (`v1.8.0`): Fluid Pure-Black Bezier 3D Stickman Character System (`HubzCharacter3D.tsx`)
 *
 * Reusable Full-3D character rig proven in `S2-09 Gunung Padang V7`:
 * - Pure sleek black stickman limbs rendered as continuous 3D Quadratic Bezier tubes
 *   (`shoulder -> elbow -> wrist`, `hip -> knee -> ankle`) — never stiff straight rods,
 *   never blocky colored jacket sleeves or clunky shoes
 * - Choreographed action envelopes driven by `dt = sec - shotStart` (anticipation -> strike
 *   -> follow-through -> settle) instead of robotic nonstop sine loops
 * - Hip-pivot upper-body rig (`around_hip` sway + torso yaw twist + subtle squash & stretch)
 * - Phase-shifted secondary head motion (`+1.0 rad` overlapping action) + `reaction_nod` punctuation
 * - Warm-cream `#FAF4E7` head with inverted-hull toon outline (`SphereGeometry` `rotY = -Math.PI/2`)
 *   and dead-center costumed bean torso (`CapsuleGeometry` `rotY = Math.PI`)
 * - 30fps audio-driven + Indonesian vowel-shaped lip-sync (`scripts/extract_lipsync.py` -> `lip_sync.json`)
 *   gated strictly by direct-dialogue `talkRanges` so mouths never flap during narrator lines
 */

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";

export type HubzCharPreset =
  | "aji"
  | "pak-joko"
  | "pilot"
  | "bos-joko"
  | "ibu"
  | "satpam"
  | "driver"
  | "tetangga"
  | "rail-officer"
  | "cindy"
  | "cindy-crew"
  | "sari"
  | "ranger"
  | "creator"
  | "surveyor"
  | "batik"
  | "coral"
  | "teal"
  | "lab"
  | "hoodie"
  | "ming-general"
  | "manchu-soldier";

export type HubzCharHat =
  | "none"
  | "safari"
  | "hardhat"
  | "cap"
  | "stewardess"
  | "ming-helm"
  | "manchu-helm"
  | "peci"
  | "helmet"
  | "headset";
export type HubzCharHairStyle = "short" | "bob" | "bun" | "hijab";
export type HubzCharGender = "male" | "female";
export type HubzCharExpr =
  | "calm"
  | "sad"
  | "smug"
  | "laugh"
  | "shock"
  | "angry"
  | "nod"
  | "awe"
  | "proud"
  | "deadpan"
  | "scared"
  | "scream"
  | "cry"
  | "suspicious"
  | "sleepy";
export type HubzCharAction =
  | "idle"
  | "shake-head"
  | "knock-stone"
  | "sweep"
  | "fly-drone"
  | "film-camera"
  | "clap"
  | "hold-phone"
  | "point-map"
  | "sit-calm"
  | "walk"
  | "wave"
  | "shrug"
  | "facepalm"
  | "pat-shoulder"
  | "touch-stone"
  | "pull-stone"
  | "kick-stone"
  | "step-onto"
  | "slip-balance"
  | "hold-waist"
  | "crouch-place"
  | "crouch-pick"
  | "crouch-put"
  | "listen-wall"
  | "grab-door"
  | "trip-back"
  | "peek-door"
  | "cross-arms"
  | "point-accuse"
  | "slump-sad"
  | "check-watch";

export type HubzCharGag = "none" | "exclaim" | "question" | "sweat" | "sparkle";

export interface HubzCharacter3DProps {
  preset?: HubzCharPreset;
  /** Optional custom overrides on top of `preset`. */
  hat?: HubzCharHat;
  gender?: HubzCharGender;
  hairStyle?: HubzCharHairStyle;
  mustache?: boolean;
  holdCakeBox?: boolean;
  holdRock?: boolean;
  holdClipboard?: boolean;
  holdSlipTex?: THREE.Texture;
  holdMug?: boolean;
  holdFlashlight?: boolean;
  phoneScreenColor?: string;
  hairColor?: string;
  torsoPrimary?: string;
  torsoAccent?: string;
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
  sec: number;
  /** Start timestamp (seconds) of the current shot so actions play anticipation -> strike -> settle cleanly. */
  shotStart?: number;
  expr?: HubzCharExpr;
  action?: HubzCharAction;
  /** True ONLY during this character's direct-dialogue `talkRanges` (false during narrator lines). */
  talking?: boolean;
  /** Optional direct-dialogue `[startSec, endSec]` intervals; auto-computes a smooth pause-bridged gesture envelope when `talkBlend` is omitted. */
  talkRanges?: Array<[number, number]>;
  /** Smooth 0..1 speaking turn envelope so arms and torso ease smoothly across brief pauses. */
  talkBlend?: number;
  /** Frame-exact audio-driven mouth openness from `lip_sync.json` (0=closed, 1=slight, 2=medium, 3=wide). */
  lipOpen?: number;
  /** Indonesian vowel shape from `lip_sync.json` (0=closed, 1=wide A/E, 2=round O/U, 3=narrow I). */
  lipShape?: number;
  /** Smoothed syllable speech energy (0..1) syncing head micro-nod & talking hand arcs to voice peaks. */
  voiceEnergy?: number;
  nodAt?: number[];
  tiltDeg?: number;
  gag?: HubzCharGag;
  seed?: number;
}

const OUTLINE_COLOR = "#14141A";
const LIMB_COLOR = "#14141A";
const CREAM_SKIN = "#FAF4E7";

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smoothstep = (t: number) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const easeInOutCubic = (t: number) => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t);
const lerp3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

/** Crisp `reaction_nod` accent (0.10s attack, 0.24s smooth settle). */
function reactionNodRad(sec: number, triggers: number[] | undefined, angleDeg = 12): number {
  if (!triggers || !triggers.length) return 0;
  let total = 0;
  for (const t0 of triggers) {
    const dt = sec - t0;
    if (dt < 0 || dt > 0.36) continue;
    const u = dt <= 0.10 ? smoothstep(dt / 0.10) : 1 - smoothstep((dt - 0.10) / 0.24);
    total += ((angleDeg * Math.PI) / 180) * u;
  }
  return total;
}

/** Smooth continuous 3D black stickman limb rendered along a Quadratic Bezier curve (`start -> ctrl -> end`). */
export const CurvedStickLimb: React.FC<{
  start: [number, number, number];
  ctrl: [number, number, number];
  end: [number, number, number];
  radius?: number;
  endCapRadius?: number;
}> = ({ start, ctrl, end, radius = 0.032, endCapRadius = 0.052 }) => {
  const geo = useMemo(() => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(start[0], start[1], start[2]),
      new THREE.Vector3(ctrl[0], ctrl[1], ctrl[2]),
      new THREE.Vector3(end[0], end[1], end[2])
    );
    return new THREE.TubeGeometry(curve, 12, radius, 10, false);
  }, [start[0], start[1], start[2], ctrl[0], ctrl[1], ctrl[2], end[0], end[1], end[2], radius]);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <group>
      <mesh geometry={geo} castShadow>
        <meshStandardMaterial color={LIMB_COLOR} roughness={0.72} />
      </mesh>
      <mesh position={start}>
        <sphereGeometry args={[radius * 1.05, 10, 8]} />
        <meshStandardMaterial color={LIMB_COLOR} roughness={0.72} />
      </mesh>
      <mesh position={end} castShadow>
        <sphereGeometry args={[endCapRadius, 12, 10]} />
        <meshStandardMaterial color={LIMB_COLOR} roughness={0.68} />
      </mesh>
    </group>
  );
};

/** Procedural 512x256 warm-cream facial expression texture mapped cleanly to +Z front of the head sphere. */
function makeFaceTexture(
  expr: HubzCharExpr,
  hairColor: string,
  mustache: boolean,
  blinkAmt: number,
  lipOpen: number,
  lipShape: number,
  gender: HubzCharGender = "male",
  hideBangs: boolean = false
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;

  g.fillStyle = CREAM_SKIN;
  g.fillRect(0, 0, w, h);

  // Distinct hairlines: omit bangs completely when wrapped in hijab so 0 forehead hair leaks
  if (!hideBangs) {
    g.fillStyle = hairColor;
    g.fillRect(0, 0, w, gender === "female" ? 72 : 68);
    g.beginPath();
    if (gender === "female") {
      g.moveTo(132, 66);
      g.quadraticCurveTo(185, 108, 240, 82);
      g.quadraticCurveTo(286, 62, 344, 102);
      g.lineTo(380, 70);
      g.lineTo(380, 44);
      g.lineTo(132, 44);
    } else {
      g.moveTo(145, 66);
      g.quadraticCurveTo(208, 94, 256, 72);
      g.quadraticCurveTo(304, 94, 367, 66);
      g.lineTo(367, 46);
      g.lineTo(145, 46);
    }
    g.closePath();
    g.fill();
  }

  const cx = 256;
  const eyeY = 126;
  const eyeSep = 31;

  if (gender === "female" || expr === "angry" || expr === "laugh" || expr === "smug" || expr === "proud") {
    g.fillStyle =
      expr === "angry"
        ? "rgba(232, 78, 64, 0.42)"
        : gender === "female"
          ? "rgba(244, 138, 138, 0.34)"
          : "rgba(244, 146, 132, 0.30)";
    g.beginPath();
    g.ellipse(cx - 49, eyeY + 26, 19, 10, 0, 0, Math.PI * 2);
    g.ellipse(cx + 49, eyeY + 26, 19, 10, 0, 0, Math.PI * 2);
    g.fill();
  }

  g.strokeStyle = OUTLINE_COLOR;
  g.fillStyle = OUTLINE_COLOR;
  g.lineCap = "round";

  for (const side of [-1, 1]) {
    const ex = cx + side * eyeSep;
    if (blinkAmt > 0.65 || expr === "laugh") {
      g.lineWidth = 7.2;
      g.beginPath();
      if (expr === "laugh") {
        g.arc(ex, eyeY + 6, 14, Math.PI * 1.12, Math.PI * 1.88);
      } else {
        g.moveTo(ex - 13, eyeY);
        g.lineTo(ex + 13, eyeY);
      }
      g.stroke();
    } else if (expr === "shock" || expr === "awe" || expr === "scared") {
      g.fillStyle = "#FFFFFF";
      g.lineWidth = 6.0;
      g.beginPath();
      g.ellipse(ex, eyeY, expr === "scared" ? 18 : 16, (expr === "scared" ? 22 : 20) * (1 - blinkAmt * 0.7), 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = OUTLINE_COLOR;
      g.beginPath();
      g.arc(ex, eyeY + (expr === "scared" ? 1 : 0), expr === "scared" ? 3.2 : 5.4, 0, Math.PI * 2);
      g.fill();
    } else if (expr === "scream") {
      // Squeezed comic-scrunch eyes during Tekotok shark-teeth yelling
      g.lineWidth = 7.0;
      g.beginPath();
      g.moveTo(ex - side * 14, eyeY - 9);
      g.lineTo(ex + side * 6, eyeY);
      g.lineTo(ex - side * 14, eyeY + 9);
      g.stroke();
    } else if (expr === "cry") {
      g.lineWidth = 6.8;
      g.beginPath();
      g.arc(ex, eyeY + 5, 12, Math.PI * 1.14, Math.PI * 1.86);
      g.stroke();
      g.fillStyle = "#5CC8FF";
      g.fillRect(ex - 8, eyeY + 6, 16, 42);
      g.beginPath();
      g.ellipse(ex, eyeY + 50, 9.5, 6.5, 0, 0, Math.PI * 2);
      g.fill();
    } else if (expr === "deadpan") {
      // Iconic Tekotok komuk santuy: small wide dots under flat half-lids
      g.beginPath();
      g.arc(ex + side * 4, eyeY + 2, 5.8, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 5.5;
      g.beginPath();
      g.moveTo(ex + side * 4 - 11, eyeY - 5);
      g.lineTo(ex + side * 4 + 11, eyeY - 5);
      g.stroke();
    } else if (expr === "suspicious" || expr === "sleepy") {
      g.lineWidth = 5.8;
      g.beginPath();
      g.ellipse(ex, eyeY + 2, 12, expr === "sleepy" ? 4.5 : 5.5, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = CREAM_SKIN;
      g.fillRect(ex - 14, eyeY - 12, 28, expr === "sleepy" ? 13 : 11);
      g.fillStyle = OUTLINE_COLOR;
      g.beginPath();
      g.moveTo(ex - 14, eyeY + (expr === "sleepy" ? 1 : -1));
      g.lineTo(ex + 14, eyeY + (expr === "sleepy" ? 1 : -1));
      g.stroke();
      if (expr === "sleepy") {
        g.lineWidth = 3.2;
        g.beginPath();
        g.arc(ex, eyeY + 9, 10, 0.1 * Math.PI, 0.9 * Math.PI);
        g.stroke();
      }
    } else if (expr === "smug") {
      g.lineWidth = 6.0;
      g.beginPath();
      g.moveTo(ex - 15, eyeY - 4);
      g.lineTo(ex + 15, eyeY - 4);
      g.stroke();
      g.beginPath();
      g.arc(ex + side * 2, eyeY + 2, 8.0, 0, Math.PI);
      g.fill();
    } else {
      g.beginPath();
      g.ellipse(ex, eyeY + 1, 9.5, Math.max(2.5, 12.0 * (1 - blinkAmt * 0.8)), 0, 0, Math.PI * 2);
      g.fill();
      if (blinkAmt < 0.3) {
        g.fillStyle = "#FFFFFF";
        g.beginPath();
        g.arc(ex - 3, eyeY - 3.5, 3.0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = OUTLINE_COLOR;
      }
    }

    // Delicate curved outer eyelashes for female characters (clean instant gender readability)
    if (gender === "female" && blinkAmt < 0.65 && expr !== "scream") {
      g.strokeStyle = OUTLINE_COLOR;
      g.lineWidth = 4.4;
      g.beginPath();
      g.moveTo(ex + side * 8, eyeY - 7);
      g.quadraticCurveTo(ex + side * 14, eyeY - 12, ex + side * 18, eyeY - 11);
      g.moveTo(ex + side * 9, eyeY - 2);
      g.quadraticCurveTo(ex + side * 15, eyeY - 5, ex + side * 19, eyeY - 3);
      g.stroke();
    }

    g.strokeStyle = OUTLINE_COLOR;
    g.lineWidth = gender === "female" ? 6.2 : 8.2;
    g.beginPath();
    if (expr === "angry" || expr === "scream" || expr === "suspicious") {
      g.moveTo(ex - side * 17, eyeY - 20);
      g.lineTo(ex + side * 15, eyeY - 31);
    } else if (expr === "sad" || expr === "cry") {
      g.moveTo(ex - side * 15, eyeY - 30);
      g.lineTo(ex + side * 16, eyeY - 21);
    } else if (expr === "shock" || expr === "awe" || expr === "scared") {
      g.moveTo(ex - 15, eyeY - 34);
      g.quadraticCurveTo(ex, eyeY - 43, ex + 15, eyeY - 34);
    } else if (expr === "smug") {
      g.moveTo(ex - 16, eyeY - 20 + (side === 1 ? -7 : 2));
      g.lineTo(ex + 16, eyeY - 22 + (side === 1 ? -2 : 0));
    } else if (expr === "proud") {
      g.moveTo(ex - 15, eyeY - 25);
      g.quadraticCurveTo(ex, eyeY - 30, ex + 15, eyeY - 25);
    } else if (expr === "deadpan") {
      g.moveTo(ex - 14, eyeY - 22);
      g.lineTo(ex + 14, eyeY - 22);
    } else {
      g.moveTo(ex - 16, eyeY - 23);
      g.lineTo(ex + 16, eyeY - 23);
    }
    g.stroke();
  }

  if (expr === "scared") {
    // Pale nervous brow highlight + stylized temple sweat streak
    g.fillStyle = "rgba(104, 152, 224, 0.28)";
    g.fillRect(cx - 88, 66, 176, 46);
    g.fillStyle = "#62D4FF";
    g.beginPath();
    g.ellipse(cx + 68, eyeY - 12, 5.5, 11, 0.2, 0, Math.PI * 2);
    g.fill();
  }

  if (mustache) {
    g.fillStyle = "#2E2B30";
    g.beginPath();
    g.ellipse(cx - 11, eyeY + 35, 14, 5.2, -0.14, 0, Math.PI * 2);
    g.ellipse(cx + 11, eyeY + 35, 14, 5.2, 0.14, 0, Math.PI * 2);
    g.fill();
  }

  const my = eyeY + (mustache ? 50 : 44);
  g.strokeStyle = OUTLINE_COLOR;
  g.fillStyle = OUTLINE_COLOR;
  g.lineWidth = 6.0;
  if (expr === "scream") {
    // Tekotok iconic wide shark-teeth screaming mouth
    g.fillStyle = "#5B1822";
    g.beginPath();
    g.roundRect(cx - 28, my - 13, 56, 30, 12);
    g.fill();
    g.lineWidth = 5.0;
    g.stroke();
    g.fillStyle = "#FFFFFF";
    for (let ti = 0; ti < 4; ti++) {
      const tx = cx - 20 + ti * 13;
      g.beginPath();
      g.moveTo(tx - 5, my - 12);
      g.lineTo(tx, my - 1);
      g.lineTo(tx + 5, my - 12);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(tx - 5, my + 16);
      g.lineTo(tx, my + 5);
      g.lineTo(tx + 5, my + 16);
      g.closePath();
      g.fill();
    }
  } else if (lipOpen > 0) {
    const amp = lipOpen / 3.0;
    if (lipShape === 2) {
      const rx = 7.5 + amp * 4.5;
      const ry = 7.0 + amp * 9.5;
      g.beginPath();
      g.ellipse(cx, my + 2, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#D85F5F";
      g.beginPath();
      g.ellipse(cx, my + 5, rx * 0.55, ry * 0.45, 0, 0, Math.PI * 2);
      g.fill();
    } else if (lipShape === 3) {
      const rx = 14.5 + amp * 5.0;
      const ry = 4.2 + amp * 4.8;
      g.beginPath();
      g.ellipse(cx, my, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#FFFFFF";
      g.fillRect(cx - rx * 0.62, my - ry * 0.72, rx * 1.24, Math.max(3, ry * 0.55));
    } else {
      const rx = 12.0 + amp * 5.5;
      const ry = 5.0 + amp * 11.5;
      g.beginPath();
      g.ellipse(cx, my + 1, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      if (lipOpen >= 2) {
        g.fillStyle = "#FFFFFF";
        g.fillRect(cx - rx * 0.55, my - ry + 1.5, rx * 1.1, 4.2);
      }
      g.fillStyle = "#DA6262";
      g.beginPath();
      g.ellipse(cx, my + ry * 0.45, rx * 0.55, ry * 0.42, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else if (expr === "shock") {
    g.fillStyle = OUTLINE_COLOR;
    g.beginPath();
    g.ellipse(cx, my + 2, 14, 17, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#FFFFFF";
    g.fillRect(cx - 8.5, my - 10.5, 17, 5.5);
  } else if (expr === "scared") {
    g.lineWidth = 5.5;
    g.beginPath();
    g.moveTo(cx - 18, my + 3);
    g.quadraticCurveTo(cx - 9, my - 5, cx, my + 3);
    g.quadraticCurveTo(cx + 9, my + 10, cx + 18, my + 2);
    g.stroke();
  } else if (expr === "laugh" || expr === "proud") {
    g.beginPath();
    g.arc(cx, my - 4, 17, 0.14 * Math.PI, 0.86 * Math.PI);
    g.stroke();
  } else if (expr === "smug") {
    g.beginPath();
    g.moveTo(cx - 12, my + 2);
    g.quadraticCurveTo(cx + 4, my + 5, cx + 17, my - 7);
    g.stroke();
  } else if (expr === "angry" || expr === "cry") {
    g.beginPath();
    g.arc(cx, my + 12, 14, 1.15 * Math.PI, 1.85 * Math.PI);
    g.stroke();
  } else if (expr === "sad") {
    g.beginPath();
    g.arc(cx, my + 13, 13, 1.22 * Math.PI, 1.78 * Math.PI);
    g.stroke();
  } else if (expr === "deadpan" || expr === "suspicious" || expr === "sleepy") {
    g.beginPath();
    g.moveTo(cx - 9, my + 1);
    g.lineTo(cx + 9, my + (expr === "suspicious" ? -2 : 1));
    g.stroke();
  } else {
    g.beginPath();
    g.moveTo(cx - 11, my);
    g.lineTo(cx + 11, my);
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Dead-center inked costume texture (`CapsuleGeometry` `rotY = Math.PI` puts x=256 cleanly at +Z front!). */
function makeTorsoTexture(
  preset: HubzCharPreset,
  primaryOverride?: string,
  accentOverride?: string
): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;

  const ink = (lw = 7) => {
    g.strokeStyle = OUTLINE_COLOR;
    g.lineWidth = lw;
    g.lineCap = "round";
    g.lineJoin = "round";
  };

  if (preset === "pak-joko" || preset === "ranger") {
    g.fillStyle = primaryOverride ?? "#627653";
    g.fillRect(0, 0, s, s);
    g.fillStyle = accentOverride ?? "#C4AB80";
    g.fillRect(108, 46, 296, 320);
    ink(7);
    g.strokeRect(108, 46, 296, 320);
    g.fillStyle = "#4D5F41";
    g.beginPath();
    g.moveTo(212, 46);
    g.lineTo(256, 128);
    g.lineTo(300, 46);
    g.closePath();
    g.fill();
    ink(6);
    g.stroke();
    g.beginPath();
    g.moveTo(256, 128);
    g.lineTo(256, 366);
    g.stroke();
    for (const px of [146, 286]) {
      g.fillStyle = "#AC9267";
      g.fillRect(px, 232, 80, 74);
      ink(6);
      g.strokeRect(px, 232, 80, 74);
      g.fillStyle = "#B99E72";
      g.fillRect(px - 4, 226, 88, 24);
      g.strokeRect(px - 4, 226, 88, 24);
    }
    g.fillStyle = "#3B2D22";
    g.fillRect(0, 354, s, 34);
    ink(6);
    g.strokeRect(0, 354, s, 34);
    g.fillStyle = "#E8BA46";
    g.fillRect(228, 350, 56, 42);
    g.strokeRect(228, 350, 56, 42);
    g.fillStyle = "#252934";
    g.fillRect(0, 388, s, 124);
  } else if (preset === "aji" || preset === "creator" || preset === "hoodie") {
    const base = primaryOverride ?? (preset === "aji" || preset === "creator" ? "#2F69C4" : "#3A4E6E");
    const acc = accentOverride ?? "#FFD426";
    g.fillStyle = base;
    g.fillRect(0, 0, s, 376);
    g.fillStyle = "rgba(0,0,0,0.16)";
    g.fillRect(s * 0.63, 0, s * 0.37, 376);
    g.strokeStyle = "#F8F7F2";
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(228, 96);
    g.quadraticCurveTo(222, 162, 226, 214);
    g.moveTo(284, 96);
    g.quadraticCurveTo(290, 162, 286, 214);
    g.stroke();
    g.fillStyle = acc;
    g.fillRect(221, 210, 10, 16);
    g.fillRect(281, 210, 10, 16);
    g.fillStyle = "rgba(0,0,0,0.18)";
    g.beginPath();
    g.moveTo(166, 256);
    g.lineTo(346, 256);
    g.lineTo(366, 344);
    g.lineTo(146, 344);
    g.closePath();
    g.fill();
    ink(6);
    g.stroke();
    g.fillStyle = "#1D2230";
    g.fillRect(0, 380, s, 132);
  } else if (preset === "rail-officer") {
    // Native Indonesian railway track inspector (PPJ): dark navy collared shirt + high-vis orange vest + reflective stripes + whistle lanyard
    g.fillStyle = primaryOverride ?? "#F26B1D";
    g.fillRect(0, 0, s, 366);
    // Subtle vertical mesh-weave shading on vest
    g.fillStyle = "rgba(0,0,0,0.06)";
    for (let x = 0; x < s; x += 12) {
      g.fillRect(x, 0, 3, 366);
    }
    g.fillStyle = "rgba(0,0,0,0.14)";
    g.fillRect(s * 0.68, 0, s * 0.32, 366);
    // Dark navy inner collared work shirt V-neck
    g.fillStyle = "#1B2E4B";
    g.beginPath();
    g.moveTo(192, 42);
    g.lineTo(256, 178);
    g.lineTo(320, 42);
    g.closePath();
    g.fill();
    ink(6);
    g.stroke();
    // Shirt collar flaps
    g.fillStyle = "#264066";
    g.beginPath();
    g.moveTo(196, 54);
    g.lineTo(252, 118);
    g.lineTo(214, 134);
    g.closePath();
    g.moveTo(316, 54);
    g.lineTo(260, 118);
    g.lineTo(298, 134);
    g.closePath();
    g.fill();
    ink(4.5);
    g.stroke();
    // Center front vest zipper seam
    g.strokeStyle = "#1E2530";
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(256, 178);
    g.lineTo(256, 358);
    g.stroke();
    // Dual vertical shoulder reflective stripes
    for (const vx of [154, 326]) {
      g.fillStyle = accentOverride ?? "#E8EFF7";
      g.fillRect(vx, 52, 32, 134);
      g.fillStyle = "#FFFFFF";
      g.fillRect(vx + 10, 52, 12, 134);
      ink(4.5);
      g.strokeRect(vx, 52, 32, 134);
    }
    // Dual horizontal 360-deg silver reflective safety bands
    for (const ry of [186, 268]) {
      g.fillStyle = accentOverride ?? "#E8EFF7";
      g.fillRect(0, ry, s, 34);
      g.fillStyle = "#FFFFFF";
      g.fillRect(0, ry + 11, s, 11);
      ink(5);
      g.strokeRect(0, ry, s, 34);
    }
    // Chest ID/role nameplate + pocket radio clip
    g.fillStyle = "#14243B";
    g.fillRect(280, 134, 72, 34);
    ink(4);
    g.strokeRect(280, 134, 72, 34);
    g.fillStyle = "#FFD700";
    g.font = "900 20px 'Segoe UI', Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("PPJ", 316, 152);
    // Whistle lanyard loop + silver whistle resting cleanly at lower V-neck
    g.strokeStyle = "#FACC15";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(216, 76);
    g.quadraticCurveTo(256, 206, 296, 76);
    g.stroke();
    g.fillStyle = "#CBD5E1";
    g.beginPath();
    g.roundRect(243, 154, 26, 16, 6);
    g.fill();
    ink(3.5);
    g.stroke();
    // Heavy black utility belt + steel buckle
    g.fillStyle = "#1B2028";
    g.fillRect(0, 348, s, 34);
    ink(5);
    g.strokeRect(0, 348, s, 34);
    g.fillStyle = "#CBD5E1";
    g.fillRect(228, 345, 56, 40);
    g.strokeRect(228, 345, 56, 40);
    // Dark charcoal inspector trousers
    g.fillStyle = "#202733";
    g.fillRect(0, 382, s, 130);
  } else if (preset === "surveyor") {
    g.fillStyle = primaryOverride ?? "#F07022";
    g.fillRect(0, 0, s, 376);
    for (const ry of [176, 266]) {
      g.fillStyle = "#EEF3F8";
      g.fillRect(0, ry, s, 36);
      ink(5);
      g.strokeRect(0, ry, s, 36);
    }
    g.fillStyle = "#EEF3F8";
    g.fillRect(172, 62, 28, 114);
    g.fillRect(312, 62, 28, 114);
    ink(5);
    g.strokeRect(172, 62, 28, 114);
    g.strokeRect(312, 62, 28, 114);
    g.fillStyle = "#1F2633";
    g.fillRect(0, 376, s, 136);
  } else if (preset === "cindy-crew") {
    // Native inked flight attendant uniform blazer (navy tailored jacket + white V-neck + crimson-gold scarf + gold wings pin)
    g.fillStyle = primaryOverride ?? "#133E6B";
    g.fillRect(0, 0, s, 376);
    // Crisp white blouse V-collar (positioned cleanly below head overhang!)
    g.fillStyle = "#F7FAFC";
    g.beginPath();
    g.moveTo(202, 86);
    g.lineTo(256, 212);
    g.lineTo(310, 86);
    g.closePath();
    g.fill();
    ink(6);
    g.stroke();
    // Tailored navy jacket lapels framing V-neck
    g.fillStyle = "#0F3157";
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(256 + side * 54, 86);
      g.lineTo(256 + side * 88, 152);
      g.lineTo(256 + side * 62, 168);
      g.lineTo(256 + side * 4, 212);
      g.closePath();
      g.fill();
      ink(5);
      g.stroke();
    }
    // Vivid crimson-and-gold silk cabin neck scarf cleanly visible on upper chest!
    g.fillStyle = "#D92139";
    g.beginPath();
    g.moveTo(196, 108);
    g.quadraticCurveTo(256, 168, 316, 108);
    g.lineTo(322, 146);
    g.quadraticCurveTo(256, 204, 190, 146);
    g.closePath();
    g.fill();
    ink(5);
    g.stroke();
    // Gold stripe accent & draped scarf ribbon tails clearly visible below collar
    g.fillStyle = accentOverride ?? "#FFD700";
    g.beginPath();
    g.moveTo(276, 142);
    g.lineTo(312, 224);
    g.lineTo(292, 232);
    g.lineTo(264, 156);
    g.closePath();
    g.fill();
    ink(4.5);
    g.stroke();
    g.fillStyle = "#E11D48";
    g.beginPath();
    g.moveTo(286, 138);
    g.lineTo(336, 214);
    g.lineTo(314, 226);
    g.lineTo(272, 152);
    g.closePath();
    g.fill();
    ink(5);
    g.stroke();
    // Gold airline wings pin + silver crew nameplate on left lapel
    g.fillStyle = "#FFD700";
    g.fillRect(150, 186, 54, 15);
    ink(4);
    g.strokeRect(150, 186, 54, 15);
    g.fillStyle = "#E2E8F0";
    g.fillRect(156, 214, 44, 18);
    g.strokeRect(156, 214, 44, 18);
    // Double-breasted gold blazer buttons
    g.fillStyle = "#FFD700";
    for (const bx of [224, 288]) {
      for (const by of [258, 312]) {
        g.beginPath();
        g.arc(bx, by, 10, 0, Math.PI * 2);
        g.fill();
        ink(4);
        g.stroke();
      }
    }
    // Navy uniform skirt lower band
    g.fillStyle = "#0E2A4A";
    g.fillRect(0, 358, s, 154);
    ink(6);
    g.beginPath();
    g.moveTo(0, 358);
    g.lineTo(s, 358);
    g.stroke();
  } else if (preset === "cindy" || preset === "lab") {
    g.fillStyle = primaryOverride ?? "#F2F4F8";
    g.fillRect(0, 0, s, 376);
    g.fillStyle = accentOverride ?? "#1F6E7A";
    g.beginPath();
    g.moveTo(214, 48);
    g.lineTo(256, 150);
    g.lineTo(298, 48);
    g.closePath();
    g.fill();
    ink(6);
    g.stroke();
    g.beginPath();
    g.moveTo(256, 150);
    g.lineTo(256, 376);
    g.stroke();
    g.fillStyle = "#222A38";
    g.fillRect(0, 376, s, 136);
  } else if (preset === "batik") {
    g.fillStyle = primaryOverride ?? "#8E4A26";
    g.fillRect(0, 0, s, 376);
    g.strokeStyle = accentOverride ?? "#ECC683";
    g.lineWidth = 4.2;
    for (let y = 24; y < 376; y += 52) {
      for (let x = 24; x < s; x += 52) {
        g.beginPath();
        g.ellipse(x, y - 14, 7.5, 14, 0, 0, Math.PI * 2);
        g.ellipse(x, y + 14, 7.5, 14, 0, 0, Math.PI * 2);
        g.ellipse(x - 14, y, 14, 7.5, 0, 0, Math.PI * 2);
        g.ellipse(x + 14, y, 14, 7.5, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    ink(6);
    g.beginPath();
    g.moveTo(256, 62);
    g.lineTo(256, 376);
    g.stroke();
    g.fillStyle = "#1E222D";
    g.fillRect(0, 376, s, 136);
  } else if (preset === "sari") {
    // Distinct feminine casual coral-rose cardigan over cream blouse with rounded collar & pastel buttons
    g.fillStyle = primaryOverride ?? "#E06370";
    g.fillRect(0, 0, s, 376);
    // Cream inner blouse V-panel
    g.fillStyle = "#FFF7EC";
    g.beginPath();
    g.moveTo(212, 48);
    g.lineTo(256, 152);
    g.lineTo(300, 48);
    g.closePath();
    g.fill();
    ink(5.5);
    g.stroke();
    // Soft cardigan center seam + 3 pearl buttons
    ink(5.5);
    g.beginPath();
    g.moveTo(256, 152);
    g.lineTo(256, 368);
    g.stroke();
    g.fillStyle = "#FFF7EC";
    for (const by of [198, 256, 314]) {
      g.beginPath();
      g.arc(256, by, 9, 0, Math.PI * 2);
      g.fill();
      ink(4);
      g.stroke();
    }
    // Subtle dark denim bottom
    g.fillStyle = "#26344C";
    g.fillRect(0, 368, s, 144);
  } else if (preset === "ming-general") {
    // Crimson-scarlet Ming commander robe + bronze/gold lamellar breastplate + jade belt buckle
    g.fillStyle = primaryOverride ?? "#8C2224";
    g.fillRect(0, 0, s, 376);
    g.fillStyle = accentOverride ?? "#6D5129";
    g.fillRect(108, 66, 296, 266);
    ink(6.5);
    g.strokeRect(108, 66, 296, 266);
    g.fillStyle = "#D8A438";
    g.fillRect(184, 48, 144, 34);
    ink(5);
    g.strokeRect(184, 48, 144, 34);
    for (let row = 0; row < 4; row++) {
      const y0 = 104 + row * 52;
      for (let col = 0; col < 5; col++) {
        const x0 = 126 + col * 52;
        g.fillStyle = (row + col) % 2 === 0 ? "#856634" : "#A68042";
        g.fillRect(x0, y0, 42, 40);
        ink(3.5);
        g.strokeRect(x0, y0, 42, 40);
      }
    }
    g.fillStyle = "#E8BC4A";
    g.beginPath();
    g.arc(256, 196, 42, 0, Math.PI * 2);
    g.fill();
    ink(6);
    g.stroke();
    g.fillStyle = "#2A1B14";
    g.fillRect(0, 336, s, 40);
    ink(6);
    g.strokeRect(0, 336, s, 40);
    g.fillStyle = "#E8BC4A";
    g.fillRect(222, 330, 68, 50);
    g.strokeRect(222, 330, 68, 50);
    g.fillStyle = "#1E1C22";
    g.fillRect(0, 376, s, 136);
  } else if (preset === "manchu-soldier") {
    // Deep Eight Banners indigo-slate iron-riveted brigandine armor + leather cross-strap
    g.fillStyle = primaryOverride ?? "#26364D";
    g.fillRect(0, 0, s, 376);
    for (let row = 0; row < 5; row++) {
      const y0 = 76 + row * 52;
      for (let col = 0; col < 6; col++) {
        const x0 = 116 + col * 56;
        g.fillStyle = "#CBD5E1";
        g.beginPath();
        g.arc(x0, y0, 7.5, 0, Math.PI * 2);
        g.fill();
        ink(3);
        g.stroke();
      }
    }
    g.strokeStyle = "#5B3C22";
    g.lineWidth = 28;
    g.beginPath();
    g.moveTo(118, 42);
    g.lineTo(394, 342);
    g.stroke();
    g.fillStyle = accentOverride ?? "#C4843E";
    g.beginPath();
    g.arc(256, 188, 28, 0, Math.PI * 2);
    g.fill();
    ink(5);
    g.stroke();
    g.fillStyle = "#1E1A16";
    g.fillRect(0, 342, s, 34);
    ink(5.5);
    g.strokeRect(0, 342, s, 34);
    g.fillStyle = "#181C26";
    g.fillRect(0, 376, s, 136);
  } else if (preset === "ibu") {
    // Warm Indonesian floral-terracotta daster/blouse + soft shoulder shawl
    g.fillStyle = primaryOverride ?? "#B85D43";
    g.fillRect(0, 0, s, 376);
    g.fillStyle = accentOverride ?? "#F4D092";
    for (let y = 78; y < 350; y += 64) {
      for (let x = 132; x < 390; x += 68) {
        g.beginPath();
        g.arc(x + ((y / 64) % 2) * 28, y, 9, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.fillStyle = "#F5EFE6";
    g.beginPath();
    g.moveTo(212, 46);
    g.lineTo(256, 128);
    g.lineTo(300, 46);
    g.closePath();
    g.fill();
    ink(5);
    g.stroke();
    g.fillStyle = "#3A2622";
    g.fillRect(0, 376, s, 136);
  } else if (preset === "pilot") {
    // Crisp white commercial airline captain shirt + navy tie + 4-stripe gold epaulettes + gold wings pin + navy trousers
    g.fillStyle = primaryOverride ?? "#F4F6FA";
    g.fillRect(0, 0, s, 356);
    // Subtle front button placket line
    ink(3.5);
    g.beginPath();
    g.moveTo(256, 86);
    g.lineTo(256, 354);
    g.stroke();
    // Crisp shirt collar wings framing tie knot
    g.fillStyle = "#FFFFFF";
    g.beginPath();
    g.moveTo(206, 56);
    g.lineTo(256, 108);
    g.lineTo(212, 134);
    g.closePath();
    g.fill();
    ink(4.5);
    g.stroke();
    g.beginPath();
    g.moveTo(306, 56);
    g.lineTo(256, 108);
    g.lineTo(300, 134);
    g.closePath();
    g.fill();
    ink(4.5);
    g.stroke();
    // Tailored dark navy pilot tie
    g.fillStyle = accentOverride ?? "#142642";
    g.beginPath();
    g.moveTo(244, 92);
    g.lineTo(268, 92);
    g.lineTo(274, 244);
    g.lineTo(256, 276);
    g.lineTo(238, 244);
    g.closePath();
    g.fill();
    ink(4.5);
    g.stroke();
    // Twin chest flap pockets
    for (const px of [156, 294]) {
      g.fillStyle = "#EAEFF6";
      g.fillRect(px, 168, 62, 66);
      ink(4);
      g.strokeRect(px, 168, 62, 66);
      g.beginPath();
      g.moveTo(px, 188);
      g.lineTo(px + 31, 198);
      g.lineTo(px + 62, 188);
      g.stroke();
    }
    // 4-stripe gold captain shoulder epaulettes (visible cleanly on upper shoulder dome)
    for (const ex of [128, 326]) {
      g.fillStyle = "#142642";
      g.fillRect(ex, 64, 58, 86);
      ink(4);
      g.strokeRect(ex, 64, 58, 86);
      g.fillStyle = "#FFD700";
      for (let k = 0; k < 4; k++) {
        g.fillRect(ex + 5, 76 + k * 17, 48, 8);
      }
    }
    // Gold airline captain wings badge above left chest pocket
    g.fillStyle = "#142642";
    g.fillRect(154, 134, 66, 24);
    ink(3.5);
    g.strokeRect(154, 134, 66, 24);
    g.fillStyle = "#FFD700";
    g.fillRect(160, 141, 54, 9);
    g.beginPath();
    g.arc(187, 145, 7, 0, Math.PI * 2);
    g.fill();
    // Navy belt + silver buckle + navy uniform trousers
    g.fillStyle = "#111827";
    g.fillRect(0, 352, s, 28);
    g.fillStyle = "#CBD5E1";
    g.fillRect(232, 350, 48, 32);
    ink(4);
    g.strokeRect(232, 350, 48, 32);
    g.fillStyle = "#172033";
    g.fillRect(0, 380, s, 132);
  } else if (preset === "bos-joko") {
    // Tailored dark charcoal office blazer + crisp white shirt + crimson tie
    g.fillStyle = primaryOverride ?? "#262B38";
    g.fillRect(0, 0, s, 376);
    g.fillStyle = "#F8FAFC";
    g.beginPath();
    g.moveTo(208, 44);
    g.lineTo(256, 186);
    g.lineTo(304, 44);
    g.closePath();
    g.fill();
    ink(6);
    g.stroke();
    g.fillStyle = accentOverride ?? "#B91C1C";
    g.beginPath();
    g.moveTo(246, 86);
    g.lineTo(266, 86);
    g.lineTo(272, 238);
    g.lineTo(256, 268);
    g.lineTo(240, 238);
    g.closePath();
    g.fill();
    ink(4.5);
    g.stroke();
    g.fillStyle = "#191D28";
    g.fillRect(0, 376, s, 136);
  } else if (preset === "satpam") {
    // Indonesian security guard crisp cream-white top + navy trousers + lanyard & badge
    g.fillStyle = primaryOverride ?? "#ECECE6";
    g.fillRect(0, 0, s, 354);
    g.fillStyle = accentOverride ?? "#1E2F4F";
    g.fillRect(184, 44, 144, 24);
    g.strokeStyle = "#FACC15";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(222, 68);
    g.quadraticCurveTo(256, 210, 290, 68);
    g.stroke();
    g.fillStyle = "#1E2F4F";
    g.fillRect(284, 132, 68, 34);
    ink(4);
    g.strokeRect(284, 132, 68, 34);
    g.fillStyle = "#1B2028";
    g.fillRect(0, 350, s, 30);
    g.fillStyle = "#1A253D";
    g.fillRect(0, 380, s, 132);
  } else if (preset === "driver") {
    // Indonesian emerald-black ojol/rider zip jacket with neon safety piping
    g.fillStyle = primaryOverride ?? "#168049";
    g.fillRect(0, 0, s, 376);
    g.fillStyle = "#171B22";
    g.fillRect(188, 46, 136, 330);
    g.fillStyle = accentOverride ?? "#A3E635";
    g.fillRect(174, 46, 14, 330);
    g.fillRect(324, 46, 14, 330);
    ink(5.5);
    g.beginPath();
    g.moveTo(256, 62);
    g.lineTo(256, 376);
    g.stroke();
    g.fillStyle = "#191E29";
    g.fillRect(0, 376, s, 136);
  } else if (preset === "tetangga") {
    // Casual Indonesian polo/batik motif shirt for recurring kos/neighborhood friends
    g.fillStyle = primaryOverride ?? "#D97736";
    g.fillRect(0, 0, s, 376);
    g.fillStyle = accentOverride ?? "#FEF3C7";
    g.fillRect(0, 176, s, 26);
    g.fillRect(0, 224, s, 14);
    g.fillStyle = "#3B281E";
    g.beginPath();
    g.moveTo(212, 48);
    g.lineTo(256, 124);
    g.lineTo(300, 48);
    g.closePath();
    g.fill();
    ink(5);
    g.stroke();
    g.fillStyle = "#222938";
    g.fillRect(0, 376, s, 136);
  } else {
    const base = primaryOverride ?? (preset === "coral" ? "#DC5A62" : "#2D8E86");
    g.fillStyle = base;
    g.fillRect(0, 0, s, 376);
    g.fillStyle = "rgba(255,255,255,0.22)";
    for (let x = 0; x < s; x += 34) g.fillRect(x, 0, 8, 376);
    g.fillStyle = CREAM_SKIN;
    g.beginPath();
    g.ellipse(256, 54, 52, 22, 0, 0, Math.PI * 2);
    g.fill();
    ink(6);
    g.stroke();
    g.fillStyle = "#1F2430";
    g.fillRect(0, 376, s, 136);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeGagTexture(gag: Exclude<HubzCharGag, "none">): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, s, s);
  g.lineJoin = "round";
  g.lineCap = "round";

  if (gag === "exclaim" || gag === "question") {
    const ch = gag === "exclaim" ? "!" : "?";
    g.font = "900 92px 'Montserrat', 'Arial Black', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 14;
    g.strokeStyle = OUTLINE_COLOR;
    g.strokeText(ch, 64, 66);
    g.fillStyle = gag === "exclaim" ? "#FF4238" : "#FFD426";
    g.fillText(ch, 64, 66);
  } else if (gag === "sweat") {
    g.fillStyle = "#62D4FF";
    g.strokeStyle = OUTLINE_COLOR;
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(64, 18);
    g.quadraticCurveTo(100, 66, 92, 92);
    g.arc(64, 90, 28, 0, Math.PI);
    g.quadraticCurveTo(28, 66, 64, 18);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#FFFFFF";
    g.beginPath();
    g.ellipse(54, 78, 6, 12, -0.3, 0, Math.PI * 2);
    g.fill();
  } else {
    g.fillStyle = "#FFD426";
    g.strokeStyle = OUTLINE_COLOR;
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(64, 12);
    g.quadraticCurveTo(68, 58, 114, 64);
    g.quadraticCurveTo(68, 70, 64, 116);
    g.quadraticCurveTo(60, 70, 14, 64);
    g.quadraticCurveTo(60, 58, 64, 12);
    g.closePath();
    g.fill();
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const HubzCharacter3D: React.FC<HubzCharacter3DProps> = ({
  preset = "creator",
  hat,
  gender,
  hairStyle,
  mustache,
  holdCakeBox = false,
  holdRock = false,
  holdClipboard = false,
  holdSlipTex,
  holdMug = false,
  holdFlashlight = false,
  phoneScreenColor = "#6CE0FF",
  hairColor,
  torsoPrimary,
  torsoAccent,
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  sec,
  shotStart = 0,
  expr = "calm",
  action = "idle",
  talking = false,
  talkRanges,
  talkBlend,
  lipOpen = 0,
  lipShape = 0,
  voiceEnergy = 0,
  nodAt,
  tiltDeg = 0,
  gag = "none",
  seed = 1,
}) => {
  const dt = Math.max(0, sec - shotStart);
  const effGender: HubzCharGender =
    gender ??
    (preset === "sari" || preset === "cindy" || preset === "cindy-crew" || preset === "coral" || preset === "ibu"
      ? "female"
      : "male");
  const effHairStyle: HubzCharHairStyle =
    hairStyle ??
    (preset === "ibu"
      ? "hijab"
      : preset === "sari" || preset === "coral"
        ? "bob"
        : preset === "cindy" || preset === "cindy-crew"
          ? "bun"
          : "short");
  const effHat: HubzCharHat =
    hat ??
    (preset === "pak-joko" || preset === "ranger"
      ? "safari"
      : preset === "surveyor" || preset === "rail-officer"
        ? "hardhat"
        : preset === "cindy-crew"
          ? "stewardess"
          : preset === "satpam" || preset === "pilot"
            ? "cap"
            : preset === "driver"
              ? "helmet"
              : preset === "ming-general"
                ? "ming-helm"
                : preset === "manchu-soldier"
                  ? "manchu-helm"
                  : "none");
  const effMustache =
    mustache ??
    (preset === "pak-joko" ||
      preset === "pilot" ||
      preset === "bos-joko" ||
      preset === "satpam" ||
      preset === "ranger" ||
      preset === "rail-officer" ||
      preset === "ming-general");
  const effHair =
    hairColor ??
    (preset === "pak-joko" || preset === "pilot" || preset === "bos-joko" || preset === "ibu" || preset === "ranger" || preset === "rail-officer"
      ? "#3A3940"
      : "#1D1B22");

  const blinkPhase = (sec + seed * 1.13) % 3.4;
  const rawBlink = blinkPhase > 3.18 ? Math.sin(((blinkPhase - 3.18) / 0.22) * Math.PI) : 0;
  const blinkBucket = Math.round(clamp(rawBlink) * 2) / 2;

  // Smooth C1-continuous speaking gesture envelope: bridges short intra-sentence breaths (<0.42s)
  // at a soft 0.52 readiness floor and eases across longer pauses so gestures never snap.
  let autoBlend = talking ? 1 : 0;
  if (talkBlend === undefined && talkRanges && talkRanges.length > 0) {
    const fadeIn = 0.28;
    const fadeOut = 0.34;
    let best = 0;
    for (let i = 0; i < talkRanges.length; i++) {
      const [s, e] = talkRanges[i];
      if (sec >= s - fadeIn && sec <= e + fadeOut) {
        const rIn = sec < s ? smoothstep((sec - (s - fadeIn)) / fadeIn) : 1;
        const rOut = sec > e ? smoothstep(1 - (sec - e) / fadeOut) : 1;
        best = Math.max(best, Math.min(rIn, rOut));
      }
      if (i + 1 < talkRanges.length) {
        const nextS = talkRanges[i + 1][0];
        const gap = nextS - e;
        if (gap > 0 && gap < 0.42 && sec > e && sec < nextS) {
          best = Math.max(best, 1 - 0.48 * Math.sin(((sec - e) / gap) * Math.PI));
        }
      }
    }
    autoBlend = best;
  }
  const speakWeight = smoothstep(clamp(talkBlend !== undefined ? talkBlend : autoBlend));
  const effLipOpen = talking ? Math.max(0, Math.min(3, Math.round(lipOpen))) : 0;
  const effLipShape = talking ? Math.max(0, Math.min(3, Math.round(lipShape))) : 0;
  // Softly floor voiceEnergy while speaking so syllable pauses modulate gently without head/torso jerks
  const effEnergy = speakWeight > 0.01 ? lerp(0.32, 1.0, clamp(voiceEnergy)) * speakWeight : 0;

  const faceTex = useMemo(
    () => makeFaceTexture(expr, effHair, effMustache, blinkBucket, effLipOpen, effLipShape, effGender, effHairStyle === "hijab"),
    [expr, effHair, effMustache, blinkBucket, effLipOpen, effLipShape, effGender, effHairStyle]
  );
  useEffect(() => () => faceTex.dispose(), [faceTex]);

  const torsoTex = useMemo(
    () => makeTorsoTexture(preset, torsoPrimary, torsoAccent),
    [preset, torsoPrimary, torsoAccent]
  );
  useEffect(() => () => torsoTex.dispose(), [torsoTex]);

  const gagTex = useMemo(() => (gag !== "none" ? makeGagTexture(gag) : null), [gag]);
  useEffect(() => () => gagTex?.dispose(), [gagTex]);

  const walkPh = sec * 1.45 * Math.PI * 2 + seed;
  const isWalking = action === "walk";
  const breath = Math.sin(sec * 2.1 + seed) * 0.011;
  const idleSway = Math.sin(sec * 1.45 + seed) * 0.024 + Math.sin(sec * 0.72 + seed * 2) * 0.014;

  let knockRaise = 0;
  let knockSquash = 0;
  if (action === "knock-stone") {
    if (dt < 0.35) {
      knockRaise = easeInOutCubic(dt / 0.35);
    } else if (dt < 0.50) {
      const u = (dt - 0.35) / 0.15;
      knockRaise = 1 - u * u;
      knockSquash = u > 0.75 ? Math.sin(((u - 0.75) / 0.25) * Math.PI) : 0;
    } else if (dt < 0.72) {
      knockRaise = 0.72 * easeOutCubic((dt - 0.50) / 0.22);
    } else if (dt < 0.86) {
      const u = (dt - 0.72) / 0.14;
      knockRaise = 0.72 * (1 - u * u);
      knockSquash = u > 0.75 ? Math.sin(((u - 0.75) / 0.25) * Math.PI) : 0;
    } else {
      knockRaise = 0.15 * Math.sin((dt - 0.86) * 2.8) * Math.exp(-(dt - 0.86) * 0.7);
    }
  }

  let shakeYaw = 0;
  if (action === "shake-head") {
    const cycle = (dt + 0.35) % 2.4;
    const env = cycle < 1.35 ? Math.sin((cycle / 1.35) * Math.PI) : 0;
    shakeYaw = Math.sin(cycle * 9.2) * 0.34 * env * env;
  }

  const sweepCycle = action === "sweep" ? Math.sin(sec * 3.4 + seed) : 0;
  const sweepWeight = action === "sweep" ? Math.sin(sec * 3.4 + seed - 0.4) : 0;

  const walkBob = isWalking ? Math.abs(Math.sin(walkPh)) * 0.048 : 0.008 * Math.sin(sec * 2.1 + seed);
  const sitDrop = action === "sit-calm" ? -0.32 : 0;

  // Native S2-12 physical choreography envelopes (deterministic from shot-local dt)
  let kickSwing = 0; // <0 wind-up back, >0 snap forward kick
  if (action === "kick-stone") {
    if (dt < 0.18) {
      kickSwing = -0.78 * easeInOutCubic(dt / 0.18);
    } else if (dt < 0.34) {
      kickSwing = lerp(-0.78, 1.0, easeOutCubic((dt - 0.18) / 0.16));
    } else if (dt < 0.78) {
      kickSwing = lerp(1.0, 0.0, easeInOutCubic((dt - 0.34) / 0.44));
    }
  }
  const kickShakeYaw =
    action === "kick-stone" && dt > 0.85
      ? Math.sin((dt - 0.85) * 8.2) * 0.28 * Math.exp(-(dt - 0.85) * 0.55)
      : 0;

  const stepPlant = action === "step-onto" ? easeInOutCubic(clamp(dt / 0.62)) : 0;
  const stepLift = action === "step-onto" ? Math.sin(stepPlant * Math.PI) * 0.28 : 0;

  const slipT = action === "slip-balance" ? easeOutCubic(clamp(dt / 0.36)) : 0;
  const slipFlail = action === "slip-balance" ? Math.sin(dt * 15.5) * (0.45 + 0.55 * Math.exp(-dt * 0.6)) : 0;

  let crouchAmt = 0;
  if (action === "crouch-place") {
    crouchAmt = dt < 0.45 ? easeInOutCubic(dt / 0.45) : dt < 1.35 ? 1.0 : lerp(1.0, 0.28, easeInOutCubic((dt - 1.35) / 0.7));
  } else if (action === "crouch-pick") {
    crouchAmt = dt < 0.55 ? easeInOutCubic(dt / 0.55) : dt < 1.25 ? 1.0 : lerp(1.0, 0.78, easeInOutCubic((dt - 1.25) / 0.7));
  } else if (action === "crouch-put") {
    crouchAmt = dt < 0.98 ? 1.0 : lerp(1.0, 0.0, easeInOutCubic((dt - 0.98) / 0.78));
  }
  const crouchDrop = -0.30 * crouchAmt - 0.12 * slipT;
  const showHeldRock =
    holdRock ||
    (action === "crouch-place" && dt < 0.92) ||
    (action === "crouch-pick" && dt >= 0.78) ||
    (action === "crouch-put" && dt < 0.92);

  const stepSquash = action === "step-onto" && dt > 0.56 ? Math.sin(clamp((dt - 0.56) / 0.22) * Math.PI) * 0.055 : 0;
  const squashY = 1 + (isWalking ? Math.cos(walkPh * 2) * 0.025 : breath * 0.7) - knockSquash * 0.045 - stepSquash - slipT * 0.04;
  const squashXZ = 1 / Math.sqrt(squashY);

  const isPulling = action === "pull-stone";
  const pullEffort = isPulling ? 0.5 + 0.5 * Math.sin(dt * 8.5) : 0;
  const pullShake = isPulling ? Math.sin(sec * 36.0) * 0.018 * (0.4 + 0.6 * pullEffort) : 0;

  const hipSway =
    (isWalking ? 0.058 * Math.sin(walkPh) : idleSway) +
    sweepWeight * 0.065 +
    pullShake -
    kickSwing * 0.09 +
    slipT * 0.18 +
    slipFlail * 0.08 +
    (action === "hold-waist" ? 0.085 : 0) +
    (action === "listen-wall" ? 0.22 : 0) +
    (action === "peek-door" ? 0.26 : 0) +
    (action === "trip-back" ? -0.22 * easeOutCubic(clamp(dt / 0.35)) : 0) +
    (tiltDeg * Math.PI) / 180;
  const hipPitch =
    (action === "knock-stone" ? 0.10 - knockRaise * 0.05 : 0) +
    (action === "sweep" ? 0.14 + Math.abs(sweepCycle) * 0.04 : 0) +
    (isPulling ? -0.14 - pullEffort * 0.12 : 0) +
    (expr === "shock" && !isPulling && action !== "slip-balance" ? -0.09 * easeOutCubic(dt / 0.25) : 0) +
    (action === "kick-stone" ? -kickSwing * 0.11 + (dt > 0.78 ? 0.14 * smoothstep((dt - 0.78) / 0.35) : 0) : 0) +
    (action === "slip-balance" ? -0.34 * slipT + slipFlail * 0.04 : 0) +
    (action === "trip-back" ? -0.26 * easeOutCubic(clamp(dt / 0.32)) : 0) +
    (action === "slump-sad" ? 0.20 : 0) +
    (action === "point-accuse" ? 0.11 : 0) +
    (action === "grab-door" ? 0.08 : 0) +
    (action === "hold-waist" ? -0.05 : 0) +
    crouchAmt * 0.44 +
    effEnergy * 0.020 * speakWeight;
  const torsoYaw =
    (isWalking ? -0.09 * Math.sin(walkPh) : 0) +
    (action === "listen-wall" ? -0.38 : 0) +
    (action === "peek-door" ? -0.24 : 0) +
    sweepCycle * 0.16 +
    lerp(
      Math.sin(sec * 0.95 + seed) * 0.03,
      Math.sin(sec * 2.1 + seed) * (0.045 + effEnergy * 0.03),
      speakWeight
    );

  const headBob = 0.009 * Math.sin(sec * 2.1 + seed + 1.0) + effEnergy * 0.007 * speakWeight;
  const headRoll = 0.045 * Math.sin(sec * 1.25 + seed + 1.0) - shakeYaw * 0.16 + (action === "listen-wall" ? 0.24 : 0);
  const headYaw =
    action === "shake-head"
      ? shakeYaw
      : action === "listen-wall"
        ? 0.22
      : action === "peek-door"
        ? 0.28
      : action === "kick-stone" && dt > 0.82
        ? kickShakeYaw
      : action === "fly-drone"
        ? Math.sin(sec * 1.8) * 0.16
        : Math.sin(sec * 1.35 + seed + 0.8) * 0.065;
  const headPitch =
    (action === "hold-phone" || action === "check-watch"
      ? 0.28
      : action === "slump-sad"
        ? 0.34
      : crouchAmt > 0.1
        ? 0.28 * crouchAmt
      : action === "kick-stone"
        ? 0.26 * smoothstep(dt / 0.3)
      : action === "step-onto"
        ? 0.20
      : action === "fly-drone"
        ? -0.22
        : expr === "nod"
          ? Math.sin(sec * 4.2) * 0.18 * smoothstep(1 - Math.max(0, dt - 1.5))
          : effEnergy * 0.042 * speakWeight + Math.sin(sec * 1.7 + seed) * 0.022) + reactionNodRad(sec, nodAt, 12);

  const lSh: [number, number, number] = [-0.28, 0.13, 0.0];
  const rSh: [number, number, number] = [0.28, 0.13, 0.0];
  const driftL = Math.sin(sec * 1.8 + seed) * 0.025;
  const driftR = Math.cos(sec * 1.7 + seed) * 0.025;
  let lCtrl: [number, number, number] = [-0.38, -0.08 + driftL, 0.07];
  let lEnd: [number, number, number] = [-0.32, -0.30 + driftL, 0.12];
  let rCtrl: [number, number, number] = [0.38, -0.08 + driftR, 0.07];
  let rEnd: [number, number, number] = [0.32, -0.30 + driftR, 0.12];

  if (action === "knock-stone") {
    const settleU = smoothstep((dt - 0.95) / 0.55);
    const knockCtrl: [number, number, number] = [0.42, 0.06 + knockRaise * 0.14, 0.22];
    const knockEnd: [number, number, number] = [0.40, -0.08 + knockRaise * 0.26, 0.42];
    const talkCtrl: [number, number, number] = [0.44, -0.02 + Math.sin(sec * 3.8) * 0.04, 0.16];
    const talkEnd: [number, number, number] = [0.38, 0.04 + Math.sin(sec * 3.8 - 0.6) * 0.06, 0.34];
    rCtrl = lerp3(knockCtrl, talkCtrl, settleU);
    rEnd = lerp3(knockEnd, talkEnd, settleU);
    lCtrl = [-0.39, -0.08, 0.06];
    lEnd = [-0.33, -0.29, 0.10];
  } else if (action === "sweep") {
    const sw = sweepCycle * 0.18;
    lCtrl = [-0.34 + sw * 0.5, -0.06, 0.20];
    lEnd = [-0.04 + sw, -0.16, 0.34];
    rCtrl = [0.32 + sw * 0.5, -0.08, 0.18];
    rEnd = [0.06 + sw, -0.24, 0.32];
  } else if (action === "fly-drone" || action === "hold-phone") {
    const bob = Math.sin(sec * 2.4 + seed) * 0.018;
    lCtrl = [-0.38, -0.10 + bob, 0.16];
    lEnd = [-0.10, -0.04 + bob, 0.36];
    rCtrl = [0.38, -0.10 + bob, 0.16];
    rEnd = [0.10, -0.04 + bob, 0.36];
  } else if (action === "film-camera") {
    const camBob = Math.sin(sec * 2.6) * 0.025;
    rCtrl = [0.42, 0.04 + camBob, 0.20];
    rEnd = [0.24, 0.14 + camBob, 0.44];
    const gWave = Math.sin(sec * 4.2 + seed);
    const gTrail = Math.sin(sec * 4.2 + seed - 0.65);
    lCtrl = [-0.46, 0.02 + gWave * 0.05, 0.14];
    lEnd = [-0.42 + gTrail * 0.06, 0.16 + gTrail * 0.08, 0.32];
  } else if (action === "clap") {
    const cl = Math.pow(Math.abs(Math.sin(sec * 7.8 + seed)), 1.6);
    lCtrl = [-0.36, -0.06, 0.22];
    lEnd = [-0.04 - cl * 0.15, -0.02, 0.36];
    rCtrl = [0.36, -0.06, 0.22];
    rEnd = [0.04 + cl * 0.15, -0.02, 0.36];
  } else if (action === "point-map") {
    const reach = easeOutCubic(dt / 0.38);
    rCtrl = lerp3([0.38, -0.08, 0.08], [0.44, 0.08, 0.22], reach);
    rEnd = lerp3([0.32, -0.28, 0.12], [0.36, 0.16 + Math.sin(sec * 3.0) * 0.025, 0.48], reach);
  } else if (action === "wave") {
    const wv = Math.sin(sec * 9.0 + seed);
    rCtrl = [0.46, 0.18, 0.12];
    rEnd = [0.42 + wv * 0.12, 0.42 + Math.abs(wv) * 0.03, 0.18];
  } else if (action === "shrug") {
    const sh = easeOutCubic(dt / 0.32);
    lCtrl = lerp3(lCtrl, [-0.46, -0.04, 0.12], sh);
    lEnd = lerp3(lEnd, [-0.48, 0.14, 0.24], sh);
    rCtrl = lerp3(rCtrl, [0.46, -0.04, 0.12], sh);
    rEnd = lerp3(rEnd, [0.48, 0.14, 0.24], sh);
  } else if (action === "facepalm") {
    const fp = easeOutCubic(dt / 0.28);
    rCtrl = lerp3(rCtrl, [0.40, 0.12, 0.24], fp);
    rEnd = lerp3(rEnd, [0.06, 0.44, 0.34], fp);
  } else if (action === "pat-shoulder") {
    // Reaches LEFT arm cleanly UP & OVER onto companion's upper shoulder (zero torso clipping!), RIGHT arm gestures gently toward stone seam
    const reach = easeOutCubic(dt / 0.35);
    const tap = dt > 0.35 ? Math.pow(Math.abs(Math.sin((dt - 0.35) * 4.8)), 1.4) * 0.065 : 0;
    lCtrl = lerp3(lCtrl, [-0.52, 0.30 + tap * 0.5, 0.14], reach);
    lEnd = lerp3(lEnd, [-0.74, 0.24 + tap, 0.12], reach);
    const pt = easeOutCubic(clamp((dt - 0.75) / 0.45));
    rCtrl = lerp3(rCtrl, [0.42, 0.10, -0.06], pt);
    rEnd = lerp3(rEnd, [0.46, 0.22, -0.26], pt);
  } else if (action === "pull-stone") {
    // Both arms reach forward to grip left & right dovetail stone blocks and pull outward with full-body strain!
    const grip = easeOutCubic(dt / 0.28);
    const tug = Math.sin(dt * 8.5) * 0.055;
    const tremble = Math.sin(sec * 36.0) * 0.014;
    lCtrl = lerp3(lCtrl, [-0.46 - tug * 0.5, -0.06 + tremble, 0.26], grip);
    lEnd = lerp3(lEnd, [-0.27 - tug, -0.22 + tremble, 0.56], grip);
    rCtrl = lerp3(rCtrl, [0.46 + tug * 0.5, -0.06 - tremble, 0.26], grip);
    rEnd = lerp3(rEnd, [0.27 + tug, -0.22 - tremble, 0.56], grip);
  } else if (action === "touch-stone") {
    // First tucks yellow tape measure into right pocket (dt 0..1.4s), then reaches left hand gently onto Borobudur stone pillar!
    const tuck = easeOutCubic(clamp((dt - 0.25) / 1.05));
    rCtrl = lerp3([0.40, 0.04, 0.20], [0.34, -0.14, 0.10], tuck);
    rEnd = lerp3([0.20, 0.02, 0.36], [0.24, -0.28, 0.10], tuck);
    const reachStone = easeOutCubic(clamp((dt - 0.65) / 0.75));
    const rub = dt > 1.4 ? Math.sin((dt - 1.4) * 2.4) * 0.035 : 0;
    lCtrl = lerp3(lCtrl, [-0.46, 0.12 + rub * 0.4, 0.14], reachStone);
    lEnd = lerp3(lEnd, [-0.58, 0.16 + rub, 0.22], reachStone);
  } else if (action === "kick-stone") {
    lCtrl = [-0.46, 0.02 + Math.abs(kickSwing) * 0.12, -kickSwing * 0.12 + 0.06];
    lEnd = [-0.50, 0.04 + Math.abs(kickSwing) * 0.18, -kickSwing * 0.22 + 0.10];
    rCtrl = [0.44, -0.02 + Math.abs(kickSwing) * 0.10, kickSwing * 0.10 + 0.06];
    rEnd = [0.42, -0.14 + Math.abs(kickSwing) * 0.16, kickSwing * 0.18 + 0.12];
  } else if (action === "step-onto") {
    lCtrl = [-0.44, -0.04 + stepLift * 0.25, 0.10];
    lEnd = [-0.46, -0.02 + stepLift * 0.38, 0.18];
    rCtrl = [0.44, -0.04 + stepLift * 0.22, -0.04];
    rEnd = [0.46, -0.06 + stepLift * 0.32, 0.04];
  } else if (action === "slip-balance") {
    lCtrl = lerp3(lCtrl, [-0.52, 0.18 + slipFlail * 0.10, 0.16], slipT);
    lEnd = lerp3(lEnd, [-0.62, 0.38 + slipFlail * 0.18, 0.24], slipT);
    rCtrl = lerp3(rCtrl, [0.52, 0.20 - slipFlail * 0.10, 0.14], slipT);
    rEnd = lerp3(rEnd, [0.62, 0.42 - slipFlail * 0.16, 0.22], slipT);
  } else if (action === "hold-waist") {
    const hw = easeOutCubic(clamp(dt / 0.28));
    const rub = Math.sin(dt * 4.5) * 0.022;
    // Left hand touches outer capsule edge (x = -0.30, capsule r = 0.275) -> zero torso penetration
    lCtrl = lerp3(lCtrl, [-0.50, -0.10 + rub, 0.02], hw);
    lEnd = lerp3(lEnd, [-0.305, -0.25 + rub, 0.06], hw);
    rCtrl = lerp3(rCtrl, [0.44, -0.02, 0.16], hw);
    rEnd = lerp3(rEnd, [0.42, 0.06 + Math.sin(dt * 2.8) * 0.03, 0.28], hw);
  } else if (action === "crouch-place" || action === "crouch-pick" || action === "crouch-put") {
    const reach =
      action === "crouch-place"
        ? crouchAmt
        : action === "crouch-pick"
          ? easeInOutCubic(clamp(dt / 0.72)) * (dt > 1.0 ? lerp(1.0, 0.62, easeOutCubic(clamp((dt - 1.0) / 0.7))) : 1.0)
          : dt < 0.92
            ? 1.0
            : lerp(1.0, 0.0, easeInOutCubic(clamp((dt - 0.92) / 0.72)));
    rCtrl = lerp3([0.38, -0.08, 0.08], [0.32, -0.24, 0.30], reach);
    rEnd = lerp3([0.30, -0.26, 0.12], [0.12, -0.46, 0.48], reach);
    lCtrl = lerp3([-0.38, -0.08, 0.08], [-0.36, -0.22, 0.24], crouchAmt * 0.85);
    lEnd = lerp3([-0.32, -0.28, 0.12], [-0.22, -0.36, 0.34], crouchAmt * 0.85);
  } else if (action === "listen-wall") {
    const lean = easeOutCubic(clamp(dt / 0.32));
    lCtrl = lerp3(lCtrl, [-0.46, 0.04, 0.14], lean);
    lEnd = lerp3(lEnd, [-0.44, 0.26, 0.16], lean);
    rCtrl = lerp3(rCtrl, [0.44, 0.14, 0.10], lean);
    rEnd = lerp3(rEnd, [0.36, 0.44, 0.14], lean);
  } else if (action === "grab-door") {
    const reach = easeOutCubic(clamp(dt / 0.28));
    rCtrl = lerp3(rCtrl, [0.38, -0.02, 0.24], reach);
    rEnd = lerp3(rEnd, [0.24, -0.06, 0.48], reach);
    lCtrl = [-0.36, -0.10, 0.08];
    lEnd = [-0.31, -0.28, 0.12];
  } else if (action === "trip-back") {
    const tr = easeOutCubic(clamp(dt / 0.32));
    const wobble = Math.sin(dt * 13.0) * 0.06;
    lCtrl = lerp3(lCtrl, [-0.52, 0.12 + wobble, 0.14], tr);
    lEnd = lerp3(lEnd, [-0.62, 0.34 + wobble, 0.24], tr);
    rCtrl = lerp3(rCtrl, [0.52, 0.14 - wobble, 0.14], tr);
    rEnd = lerp3(rEnd, [0.60, 0.38 - wobble, 0.22], tr);
  } else if (action === "peek-door") {
    const pk = easeOutCubic(clamp(dt / 0.32));
    rCtrl = lerp3(rCtrl, [0.44, 0.04, 0.18], pk);
    rEnd = lerp3(rEnd, [0.40, 0.24, 0.34], pk);
    lCtrl = lerp3(lCtrl, [-0.38, -0.06, 0.10], pk);
    lEnd = lerp3(lEnd, [-0.34, -0.22, 0.16], pk);
  } else if (action === "cross-arms") {
    // Clear forward-chest folded stance (z = 0.34, outside r = 0.275 capsule so 0 clipping)
    const cr = easeOutCubic(clamp(dt / 0.30));
    lCtrl = lerp3(lCtrl, [-0.42, -0.04, 0.28], cr);
    lEnd = lerp3(lEnd, [0.16, -0.08, 0.34], cr);
    rCtrl = lerp3(rCtrl, [0.42, -0.02, 0.31], cr);
    rEnd = lerp3(rEnd, [-0.16, -0.04, 0.36], cr);
  } else if (action === "point-accuse") {
    const pa = easeOutCubic(clamp(dt / 0.26));
    rCtrl = lerp3(rCtrl, [0.36, 0.04, 0.24], pa);
    rEnd = lerp3(rEnd, [0.18, 0.14 + Math.sin(sec * 5.0) * 0.02, 0.56], pa);
    lCtrl = [-0.38, -0.10, 0.08];
    lEnd = [-0.32, -0.28, 0.12];
  } else if (action === "slump-sad") {
    lCtrl = [-0.35, -0.16, 0.05];
    lEnd = [-0.28, -0.42, 0.10];
    rCtrl = [0.35, -0.16, 0.05];
    rEnd = [0.28, -0.42, 0.10];
  } else if (action === "check-watch") {
    const cw = easeOutCubic(clamp(dt / 0.30));
    lCtrl = lerp3(lCtrl, [-0.38, -0.04, 0.22], cw);
    lEnd = lerp3(lEnd, [-0.12, 0.08, 0.38], cw);
    rCtrl = [0.36, -0.12, 0.06];
    rEnd = [0.30, -0.32, 0.10];
  } else if (isWalking) {
    const swL = Math.sin(walkPh);
    const swR = -swL;
    lCtrl = [-0.36, -0.08, swL * 0.14 + 0.04];
    lEnd = [-0.32, -0.28 + Math.max(0, swL) * 0.06, swL * 0.28 + 0.08];
    rCtrl = [0.36, -0.08, swR * 0.14 + 0.04];
    rEnd = [0.32, -0.28 + Math.max(0, swR) * 0.06, swR * 0.28 + 0.08];
  } else if (speakWeight > 0.001) {
    const w1 = Math.sin(sec * 3.2 + seed);
    const w2 = Math.sin(sec * 3.2 + seed - 0.65);
    const lift = 0.04 + effEnergy * 0.055;
    const isSeated = action === "sit-calm";
    const amp = isSeated ? 0.65 : 1.0;
    const yOff = isSeated ? -0.08 : 0.0;
    const rCtrlTarget: [number, number, number] = [0.43, -0.02 + yOff + w1 * 0.035 * amp + lift * 0.5 * amp, 0.16];
    const rEndTarget: [number, number, number] = [0.34 + w2 * 0.045 * amp, 0.02 + yOff + w2 * 0.05 * amp + lift * amp, isSeated ? 0.28 : 0.34];
    const lCtrlTarget: [number, number, number] = [-0.40, -0.07 + yOff - w1 * 0.025 * amp, 0.12];
    const lEndTarget: [number, number, number] = [-0.32 - w2 * 0.035 * amp, -0.14 + yOff - w2 * 0.035 * amp + lift * 0.4 * amp, isSeated ? 0.20 : 0.24];
    rCtrl = lerp3(rCtrl, rCtrlTarget, speakWeight);
    rEnd = lerp3(rEnd, rEndTarget, speakWeight);
    lCtrl = lerp3(lCtrl, lCtrlTarget, speakWeight);
    lEnd = lerp3(lEnd, lEndTarget, speakWeight);
  }

  if ((holdClipboard || holdSlipTex) && action !== "crouch-place" && action !== "slip-balance") {
    lCtrl = [-0.42, -0.06, 0.20];
    lEnd = [-0.34, -0.04 + Math.sin(sec * 1.9 + seed) * 0.015, holdSlipTex ? 0.40 : 0.36];
  }

  // Opuscar shoulder-girdle lift (`TECHNIQUE.md` §10): shoulders rise & shift subtly forward whenever arms lift above waist
  const lLift = clamp((lEnd[1] - 0.02) / 0.35);
  const rLift = clamp((rEnd[1] - 0.02) / 0.35);
  const lShDyn: [number, number, number] = [lSh[0] + lLift * 0.015, lSh[1] + lLift * 0.042, lSh[2] + lLift * 0.024];
  const rShDyn: [number, number, number] = [rSh[0] - rLift * 0.015, rSh[1] + rLift * 0.042, rSh[2] + rLift * 0.024];

  const hipY = 0.62 + crouchDrop;
  const lHip: [number, number, number] = [-0.13, hipY, -crouchAmt * 0.10 - slipT * 0.08];
  const rHip: [number, number, number] = [0.13, hipY, -crouchAmt * 0.10 - slipT * 0.08];
  const stepL = isWalking ? Math.sin(walkPh) : 0;
  const stepR = isWalking ? -stepL : 0;
  const liftL = isWalking ? Math.max(0, Math.cos(walkPh)) * 0.11 : 0;
  const liftR = isWalking ? Math.max(0, -Math.cos(walkPh)) * 0.11 : 0;

  let lAnkle: [number, number, number] =
    action === "sit-calm" ? [-0.14, 0.12, 0.42] : [-0.13, 0.04 + liftL, stepL * 0.26];
  let rAnkle: [number, number, number] =
    action === "sit-calm" ? [0.14, 0.12, 0.42] : [0.13, 0.04 + liftR, stepR * 0.26];
  let lKnee: [number, number, number] =
    action === "sit-calm"
      ? [-0.14, 0.56, 0.40]
      : [-0.13, 0.33 + liftL * 0.7 - crouchAmt * 0.08, stepL * 0.14 + (isWalking ? Math.max(0, Math.cos(walkPh)) * 0.16 : 0.03) + crouchAmt * 0.32];
  let rKnee: [number, number, number] =
    action === "sit-calm"
      ? [0.14, 0.56, 0.40]
      : [0.13, 0.33 + liftR * 0.7 - crouchAmt * 0.12, stepR * 0.14 + (isWalking ? Math.max(0, -Math.cos(walkPh)) * 0.16 : 0.03) + crouchAmt * 0.26];

  if (action === "kick-stone") {
    rAnkle = [0.14, 0.04 + Math.max(0, Math.abs(kickSwing)) * 0.14, kickSwing * 0.44];
    rKnee = [0.14, 0.34 + Math.max(0, kickSwing) * 0.08, kickSwing * 0.18 + 0.08];
  } else if (action === "step-onto") {
    lAnkle = [-0.14, 0.04, -0.14 * stepPlant];
    lKnee = [-0.14, 0.33, 0.04];
    rAnkle = [0.14, 0.04 + stepLift + 0.13 * stepPlant, 0.36 * stepPlant];
    rKnee = [0.14, 0.35 + stepLift * 0.8 + 0.10 * stepPlant, 0.30 * stepPlant + 0.06];
  } else if (action === "slip-balance") {
    lAnkle = [-0.18, 0.04, -0.18 * slipT];
    lKnee = [-0.18, 0.27, 0.18 * slipT];
    rAnkle = [0.22 + slipFlail * 0.04, 0.06 + 0.26 * slipT, 0.56 * slipT];
    rKnee = [0.20, 0.32 + 0.12 * slipT, 0.34 * slipT];
  } else if (action === "trip-back") {
    const tb = easeOutCubic(clamp(dt / 0.32));
    lAnkle = [-0.15, 0.04, -0.22 * tb];
    lKnee = [-0.15, 0.30, -0.04 * tb];
    rAnkle = [0.16, 0.04 + 0.22 * tb, 0.32 * tb];
    rKnee = [0.16, 0.36 + 0.10 * tb, 0.24 * tb];
  }

  return (
    <group position={[position[0], position[1] + sitDrop + walkBob, position[2]]} rotation={[0, rotationY, 0]} scale={[scale, scale, scale]}>
      {action !== "sit-calm" && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02 - walkBob, 0]}>
          <circleGeometry args={[0.38, 24]} />
          <meshBasicMaterial color="#0A0C12" transparent opacity={0.34} depthWrite={false} />
        </mesh>
      )}

      <CurvedStickLimb start={lHip} ctrl={lKnee} end={lAnkle} radius={0.034} endCapRadius={0.036} />
      <CurvedStickLimb start={rHip} ctrl={rKnee} end={rAnkle} radius={0.034} endCapRadius={0.036} />
      <mesh position={[lAnkle[0], lAnkle[1] - 0.015, lAnkle[2] + 0.045]} castShadow>
        <capsuleGeometry args={[0.032, 0.08, 6, 10]} />
        <meshStandardMaterial color={LIMB_COLOR} roughness={0.7} />
      </mesh>
      <mesh position={[rAnkle[0], rAnkle[1] - 0.015, rAnkle[2] + 0.045]} castShadow>
        <capsuleGeometry args={[0.032, 0.08, 6, 10]} />
        <meshStandardMaterial color={LIMB_COLOR} roughness={0.7} />
      </mesh>

      <group position={[0, hipY, -crouchAmt * 0.10 - slipT * 0.08]} rotation={[hipPitch, torsoYaw, hipSway]} scale={[squashXZ, squashY, squashXZ]}>
        <group position={[0, 0.41 + breath, 0]}>
          <mesh rotation={[0, Math.PI, 0]} castShadow>
            <capsuleGeometry args={[0.275, 0.34, 16, 32]} />
            <meshStandardMaterial map={torsoTex} roughness={0.62} metalness={0.02} />
          </mesh>
          <mesh rotation={[0, Math.PI, 0]} scale={[1.078, 1.048, 1.078]}>
            <capsuleGeometry args={[0.275, 0.34, 12, 24]} />
            <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
          </mesh>

          <CurvedStickLimb start={lShDyn} ctrl={lCtrl} end={lEnd} radius={0.031} endCapRadius={0.052} />
          <CurvedStickLimb start={rShDyn} ctrl={rCtrl} end={rEnd} radius={0.031} endCapRadius={0.052} />

          {showHeldRock && (
            <group position={[rEnd[0], rEnd[1] - 0.03, rEnd[2] + 0.045]} rotation={[0.4, 0.7, 0.2]}>
              <mesh castShadow scale={[1.2, 0.85, 1.0]}>
                <dodecahedronGeometry args={[0.068, 0]} />
                <meshStandardMaterial color="#5A6068" roughness={0.9} flatShading />
              </mesh>
              <mesh scale={[1.32, 0.94, 1.1]}>
                <dodecahedronGeometry args={[0.068, 0]} />
                <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
              </mesh>
            </group>
          )}

          {holdClipboard && action !== "crouch-place" && action !== "slip-balance" && (
            <group position={[lEnd[0] - 0.02, lEnd[1] + 0.06, lEnd[2] + 0.04]} rotation={[-0.45, 0.32, 0.18]}>
              <mesh castShadow>
                <boxGeometry args={[0.20, 0.27, 0.018]} />
                <meshStandardMaterial color="#7C4D2B" roughness={0.78} />
              </mesh>
              <mesh position={[0, -0.008, 0.011]}>
                <boxGeometry args={[0.168, 0.225, 0.004]} />
                <meshStandardMaterial color="#F8F6F0" roughness={0.9} />
              </mesh>
              <mesh position={[0, 0.11, 0.015]}>
                <boxGeometry args={[0.075, 0.028, 0.016]} />
                <meshStandardMaterial color="#CBD5E1" metalness={0.75} roughness={0.28} />
              </mesh>
            </group>
          )}

          {holdSlipTex && action !== "crouch-place" && action !== "slip-balance" && (
            <group position={[lEnd[0] - 0.01, lEnd[1] + 0.11, lEnd[2] + 0.05]} rotation={[-0.18, 0.26, 0.06]}>
              <mesh castShadow>
                <boxGeometry args={[0.25, 0.33, 0.012]} />
                <meshStandardMaterial color="#FEF08A" roughness={0.65} />
              </mesh>
              <mesh position={[0, 0, 0.008]}>
                <planeGeometry args={[0.23, 0.31]} />
                <meshStandardMaterial map={holdSlipTex} roughness={0.55} />
              </mesh>
            </group>
          )}

          {action === "touch-stone" && dt < 1.35 && (
            /* Contractor yellow-and-black tape measure smoothly tucked into Aji's pocket! */
            <group position={[rEnd[0], rEnd[1], rEnd[2] + 0.04]} scale={[1 - easeOutCubic(clamp((dt - 0.85) / 0.45)), 1 - easeOutCubic(clamp((dt - 0.85) / 0.45)), 1]}>
              <mesh castShadow>
                <boxGeometry args={[0.14, 0.14, 0.08]} />
                <meshStandardMaterial color="#FACC15" roughness={0.35} />
              </mesh>
              <mesh position={[0, 0, 0.042]}>
                <boxGeometry args={[0.09, 0.09, 0.015]} />
                <meshStandardMaterial color="#18181B" roughness={0.6} />
              </mesh>
              <mesh position={[-0.08, -0.04, 0]}>
                <boxGeometry args={[0.06, 0.02, 0.04]} />
                <meshStandardMaterial color="#E5E7EB" metalness={0.7} roughness={0.25} />
              </mesh>
            </group>
          )}

          {action === "sweep" && (
            <group position={[rEnd[0] - 0.05, rEnd[1], rEnd[2]]} rotation={[0.28, 0, sweepCycle * 0.25 - 0.14]}>
              <mesh position={[0, -0.05, 0]} castShadow>
                <cylinderGeometry args={[0.022, 0.024, 1.38, 8]} />
                <meshStandardMaterial color="#8B6842" roughness={0.85} />
              </mesh>
              <mesh position={[0, -0.78, 0]} castShadow>
                <coneGeometry args={[0.16, 0.34, 10]} />
                <meshStandardMaterial color="#C49E5A" roughness={0.92} />
              </mesh>
            </group>
          )}

          {holdCakeBox && (
            /* White NASA JPL Celebration Cake Box with Gold Ribbon held cleanly in Sari's hands */
            <group position={[0, -0.06, 0.46]} rotation={[0.06, 0, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.42, 0.24, 0.36]} />
                <meshStandardMaterial color="#FAF6EC" roughness={0.62} />
              </mesh>
              <mesh position={[0, 0.005, 0]}>
                <boxGeometry args={[0.43, 0.25, 0.055]} />
                <meshStandardMaterial color="#E6B23C" roughness={0.4} metalness={0.25} />
              </mesh>
              <mesh position={[0, 0.005, 0]}>
                <boxGeometry args={[0.055, 0.25, 0.37]} />
                <meshStandardMaterial color="#E6B23C" roughness={0.4} metalness={0.25} />
              </mesh>
              <mesh position={[0, 0.145, 0]}>
                <sphereGeometry args={[0.045, 12, 10]} />
                <meshStandardMaterial color="#FFD426" roughness={0.35} />
              </mesh>
            </group>
          )}

          {(action === "film-camera" || action === "hold-phone") && (
            <group
              position={action === "hold-phone" ? [0, rEnd[1] + 0.02, rEnd[2] + 0.05] : [rEnd[0], rEnd[1] + 0.04, rEnd[2] + 0.05]}
              rotation={action === "hold-phone" ? [-0.35, 0, 0] : [0, 0, 0]}
            >
              <mesh castShadow>
                <boxGeometry args={[0.15, 0.26, 0.028]} />
                <meshStandardMaterial color="#181B24" roughness={0.3} metalness={0.5} />
              </mesh>
              <mesh position={[0, 0, 0.016]}>
                <planeGeometry args={[0.125, 0.22]} />
                <meshBasicMaterial color={phoneScreenColor} toneMapped={false} />
              </mesh>
            </group>
          )}

          {holdMug && (
            <group position={[rEnd[0], rEnd[1] + 0.03, rEnd[2] + 0.04]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.075, 0.068, 0.13, 18]} />
                <meshStandardMaterial color="#F7F2E8" roughness={0.35} />
              </mesh>
              <mesh position={[0, 0.055, 0]}>
                <cylinderGeometry args={[0.066, 0.066, 0.022, 16]} />
                <meshStandardMaterial color="#3B2314" roughness={0.22} />
              </mesh>
            </group>
          )}

          {holdFlashlight && (
            <group position={[rEnd[0], rEnd[1], rEnd[2] + 0.05]} rotation={[Math.PI / 2, 0, 0]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.042, 0.034, 0.22, 16]} />
                <meshStandardMaterial color="#27272A" metalness={0.65} roughness={0.3} />
              </mesh>
              <mesh position={[0, 0.115, 0]}>
                <cylinderGeometry args={[0.052, 0.044, 0.035, 16]} />
                <meshBasicMaterial color="#FFFBEB" toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.92, 0]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[0.45, 1.6, 18, 1, true]} />
                <meshBasicMaterial color="#FEF3C7" transparent opacity={0.14} depthWrite={false} side={THREE.DoubleSide} />
              </mesh>
            </group>
          )}

          <group position={[0, 0.56 + headBob, 0]} rotation={[headPitch, headYaw, headRoll]}>
            <mesh rotation={[0, -Math.PI / 2, 0]} castShadow>
              <sphereGeometry args={[0.36, 36, 28]} />
              <meshStandardMaterial map={faceTex} roughness={0.52} metalness={0.0} />
            </mesh>
            <mesh scale={[1.072, 1.072, 1.072]}>
              <sphereGeometry args={[0.36, 28, 22]} />
              <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
            </mesh>

            {gagTex && (
              <mesh position={[0.42, 0.26 + Math.sin(sec * 7.5) * 0.04, 0.08]}>
                <planeGeometry args={[0.28, 0.28]} />
                <meshBasicMaterial map={gagTex} transparent depthWrite={false} />
              </mesh>
            )}

            {/* Native 3D Female Hairstyles parented cleanly to rotating <head> with matching cel-ink outline! */}
            {effHairStyle === "bob" && (
              <group>
                {/* Rear rounded bob hair volume hugging back & sides */}
                <mesh position={[0, -0.02, -0.06]} castShadow>
                  <sphereGeometry args={[0.382, 24, 18, Math.PI * 0.92, Math.PI * 1.16]} />
                  <meshStandardMaterial color={effHair} roughness={0.68} side={THREE.DoubleSide} />
                </mesh>
                {/* Soft sculpted side bob locks framing cheeks left & right */}
                {[-1, 1].map((side) => (
                  <group key={side} position={[side * 0.34, -0.10, -0.02]} rotation={[0.08, 0, side * 0.14]}>
                    <mesh castShadow>
                      <capsuleGeometry args={[0.095, 0.28, 8, 14]} />
                      <meshStandardMaterial color={effHair} roughness={0.68} />
                    </mesh>
                    <mesh scale={[1.14, 1.08, 1.14]}>
                      <capsuleGeometry args={[0.095, 0.28, 6, 12]} />
                      <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
                    </mesh>
                  </group>
                ))}
              </group>
            )}

            {effHairStyle === "bun" && (
              <group>
                {/* Sleek chignon / flight-attendant hair bun at back of head + gold hairband */}
                <mesh position={[0, -0.02, -0.39]} castShadow>
                  <sphereGeometry args={[0.145, 20, 16]} />
                  <meshStandardMaterial color={effHair} roughness={0.64} />
                </mesh>
                <mesh position={[0, -0.02, -0.39]} scale={[1.12, 1.12, 1.12]}>
                  <sphereGeometry args={[0.145, 16, 12]} />
                  <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
                </mesh>
                <mesh position={[0, -0.02, -0.32]} rotation={[0, 0, 0]}>
                  <torusGeometry args={[0.105, 0.022, 10, 20]} />
                  <meshStandardMaterial color="#FFD700" metalness={0.55} roughness={0.32} />
                </mesh>
                {/* Subtle sleek side hair tucks */}
                {[-1, 1].map((side) => (
                  <mesh key={side} position={[side * 0.34, 0.02, -0.06]} rotation={[0, 0, side * 0.18]}>
                    <capsuleGeometry args={[0.068, 0.18, 6, 12]} />
                    <meshStandardMaterial color={effHair} roughness={0.66} />
                  </mesh>
                ))}
              </group>
            )}

            {effHairStyle === "hijab" && (
              /* Clean Indonesian wrapped hijab with upper crown wrap, inner ciput band, and soft chin drape */
              <group>
                <mesh position={[0, 0.02, -0.05]} castShadow>
                  <sphereGeometry args={[0.392, 26, 20, Math.PI * 0.72, Math.PI * 1.56]} />
                  <meshStandardMaterial color="#5E456B" roughness={0.78} side={THREE.DoubleSide} />
                </mesh>
                <mesh position={[0, 0.02, -0.05]} scale={[1.055, 1.055, 1.055]}>
                  <sphereGeometry args={[0.392, 22, 16, Math.PI * 0.72, Math.PI * 1.56]} />
                  <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
                </mesh>
                <mesh castShadow>
                  <sphereGeometry args={[0.394, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.34]} />
                  <meshStandardMaterial color="#5E456B" roughness={0.78} side={THREE.DoubleSide} />
                </mesh>
                <mesh position={[0, 0.14, 0.03]} rotation={[-0.24, 0, 0]}>
                  <cylinderGeometry args={[0.365, 0.378, 0.06, 24, 1, true]} />
                  <meshStandardMaterial color="#3F2D49" roughness={0.85} side={THREE.DoubleSide} />
                </mesh>
                <mesh position={[0, -0.24, 0.08]} rotation={[0.18, 0, 0]} castShadow>
                  <cylinderGeometry args={[0.26, 0.34, 0.26, 22]} />
                  <meshStandardMaterial color="#5E456B" roughness={0.78} />
                </mesh>
              </group>
            )}

            {effHat === "peci" && (
              <group position={[0, 0.24, -0.01]} rotation={[-0.06, 0, 0]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.26, 0.30, 0.16, 24]} />
                  <meshStandardMaterial color="#18181F" roughness={0.88} />
                </mesh>
                <mesh scale={[1.07, 1.08, 1.07]}>
                  <cylinderGeometry args={[0.26, 0.30, 0.16, 20]} />
                  <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
                </mesh>
              </group>
            )}

            {effHat === "helmet" && (
              /* Half-face stylized motorcycle helmet with concentric visor flush over helmet front */
              <group position={[0, 0.06, -0.02]}>
                <mesh castShadow>
                  <sphereGeometry args={[0.41, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                  <meshStandardMaterial color="#168049" roughness={0.28} metalness={0.18} />
                </mesh>
                <mesh scale={[1.055, 1.055, 1.055]}>
                  <sphereGeometry args={[0.41, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                  <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
                </mesh>
                <mesh position={[0, 0.02, 0]} rotation={[0.08, 0, 0]}>
                  <cylinderGeometry args={[0.418, 0.422, 0.14, 24, 1, true, -Math.PI * 0.36, Math.PI * 0.72]} />
                  <meshStandardMaterial color="#0F172A" transparent opacity={0.62} roughness={0.14} metalness={0.35} side={THREE.DoubleSide} />
                </mesh>
              </group>
            )}

            {effHat === "headset" && (
              /* Ear-to-ear studio/call headset arching across top of head with left mic boom */
              <group position={[0, 0.04, 0]}>
                <mesh>
                  <torusGeometry args={[0.38, 0.022, 10, 24, Math.PI]} />
                  <meshStandardMaterial color="#27272A" metalness={0.4} roughness={0.4} />
                </mesh>
                {[-1, 1].map((side) => (
                  <mesh key={side} position={[side * 0.38, -0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.085, 0.085, 0.06, 16]} />
                    <meshStandardMaterial color="#1F2937" roughness={0.5} />
                  </mesh>
                ))}
                <mesh position={[-0.34, -0.09, 0.14]} rotation={[Math.PI / 2.2, 0, -0.22]}>
                  <cylinderGeometry args={[0.01, 0.01, 0.24, 8]} />
                  <meshStandardMaterial color="#18181B" metalness={0.5} roughness={0.4} />
                </mesh>
              </group>
            )}

            {effHat === "stewardess" && (
              /* Native Head-Parented Navy Pillbox Stewardess Cap with matching cel-ink outline (rotates & nods natively with head!) */
              <group position={[0.04, 0.31, 0.02]} rotation={[0.06, 0, -0.16]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.20, 0.24, 0.13, 24]} />
                  <meshStandardMaterial color="#133E6B" roughness={0.55} />
                </mesh>
                <mesh scale={[1.08, 1.12, 1.08]}>
                  <cylinderGeometry args={[0.20, 0.24, 0.13, 20]} />
                  <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
                </mesh>
                <mesh position={[0, -0.036, 0]}>
                  <cylinderGeometry args={[0.242, 0.244, 0.028, 24]} />
                  <meshStandardMaterial color="#FFD700" metalness={0.65} roughness={0.3} />
                </mesh>
                <mesh position={[0, 0.01, 0.235]}>
                  <boxGeometry args={[0.12, 0.028, 0.02]} />
                  <meshStandardMaterial color="#FFE169" metalness={0.75} roughness={0.25} />
                </mesh>
              </group>
            )}

            {effHat === "safari" && (
              <group position={[0, 0.25, 0]} rotation={[-0.08, 0, 0.04]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.27, 0.31, 0.17, 24]} />
                  <meshStandardMaterial color="#A6875D" roughness={0.82} />
                </mesh>
                <mesh scale={[1.07, 1.08, 1.07]}>
                  <cylinderGeometry args={[0.27, 0.31, 0.17, 20]} />
                  <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
                </mesh>
                <mesh position={[0, -0.065, 0]} castShadow>
                  <cylinderGeometry args={[0.53, 0.55, 0.036, 28]} />
                  <meshStandardMaterial color="#91734C" roughness={0.85} />
                </mesh>
                <mesh position={[0, -0.065, 0]} scale={[1.045, 1.45, 1.045]}>
                  <cylinderGeometry args={[0.53, 0.55, 0.036, 24]} />
                  <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
                </mesh>
                <mesh position={[0, -0.02, 0]}>
                  <cylinderGeometry args={[0.315, 0.315, 0.045, 24]} />
                  <meshStandardMaterial color="#3A2D1E" roughness={0.9} />
                </mesh>
              </group>
            )}

            {effHat === "ming-helm" && (
              /* Sculpted Ming Commander Domed Helmet with Winged Rim, Gold Forehead Crest & Crimson Plume */
              <group position={[0, 0.14, 0]}>
                <mesh castShadow>
                  <sphereGeometry args={[0.39, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
                  <meshStandardMaterial color="#8A6C38" metalness={0.55} roughness={0.34} />
                </mesh>
                <mesh scale={[1.06, 1.06, 1.06]}>
                  <sphereGeometry args={[0.39, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
                  <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
                </mesh>
                <mesh position={[0, 0.01, -0.02]} rotation={[-0.08, 0, 0]} castShadow>
                  <cylinderGeometry args={[0.42, 0.47, 0.055, 24]} />
                  <meshStandardMaterial color="#4A3820" roughness={0.62} />
                </mesh>
                <mesh position={[0, 0.13, 0.385]} rotation={[-0.18, 0, 0]}>
                  <boxGeometry args={[0.14, 0.09, 0.03]} />
                  <meshStandardMaterial color="#E5B94C" metalness={0.7} roughness={0.28} />
                </mesh>
                <mesh position={[0, 0.41, 0]}>
                  <cylinderGeometry args={[0.028, 0.042, 0.11, 12]} />
                  <meshStandardMaterial color="#E5B94C" metalness={0.75} roughness={0.26} />
                </mesh>
                <mesh position={[0, 0.50, -0.03]} rotation={[0.25, 0, 0]} castShadow>
                  <coneGeometry args={[0.085, 0.22, 12]} />
                  <meshStandardMaterial color="#B91C1C" roughness={0.78} />
                </mesh>
              </group>
            )}

            {effHat === "manchu-helm" && (
              /* Sculpted Manchu Conical Iron Helmet with Brass Spike & Dark Fur Ear Trim */
              <group position={[0, 0.16, 0]}>
                <mesh position={[0, 0.13, 0]} castShadow>
                  <coneGeometry args={[0.40, 0.36, 16]} />
                  <meshStandardMaterial color="#3B4859" metalness={0.58} roughness={0.38} />
                </mesh>
                <mesh position={[0, 0.13, 0]} scale={[1.07, 1.06, 1.07]}>
                  <coneGeometry args={[0.40, 0.36, 14]} />
                  <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
                </mesh>
                <mesh position={[0, -0.04, 0]} castShadow>
                  <cylinderGeometry args={[0.41, 0.42, 0.10, 20]} />
                  <meshStandardMaterial color="#3B2B1E" roughness={0.88} />
                </mesh>
                <mesh position={[0, 0.35, 0]}>
                  <cylinderGeometry args={[0.015, 0.032, 0.14, 10]} />
                  <meshStandardMaterial color="#C89B3C" metalness={0.72} roughness={0.28} />
                </mesh>
              </group>
            )}

            {(effHat === "hardhat" || effHat === "cap") && (
              <group position={[0, 0.16, 0]}>
                <mesh castShadow>
                  <sphereGeometry args={[0.385, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
                  <meshStandardMaterial color={effHat === "hardhat" ? "#F2C22E" : "#28395C"} roughness={0.35} metalness={0.06} />
                </mesh>
                <mesh scale={[1.055, 1.06, 1.055]}>
                  <sphereGeometry args={[0.385, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
                  <meshBasicMaterial color={OUTLINE_COLOR} side={THREE.BackSide} />
                </mesh>
                <mesh position={[0, 0.01, 0.15]} rotation={[0.12, 0, 0]} castShadow>
                  <cylinderGeometry args={[0.385, 0.395, 0.038, 24]} />
                  <meshStandardMaterial color={effHat === "hardhat" ? "#E0AE1B" : "#1F2E4D"} roughness={0.38} />
                </mesh>
                {effHat === "hardhat" && (
                  <>
                    <mesh position={[0, 0.32, 0.0]} castShadow>
                      <boxGeometry args={[0.11, 0.14, 0.54]} />
                      <meshStandardMaterial color="#F7CF46" roughness={0.32} metalness={0.08} />
                    </mesh>
                    <mesh position={[0, 0.07, 0.0]}>
                      <cylinderGeometry args={[0.391, 0.393, 0.032, 24]} />
                      <meshStandardMaterial color="#F8FAFC" roughness={0.25} metalness={0.12} />
                    </mesh>
                    <mesh position={[0, 0.18, 0.365]} rotation={[-0.38, 0, 0]}>
                      <boxGeometry args={[0.12, 0.055, 0.015]} />
                      <meshStandardMaterial color="#F26B1D" roughness={0.35} />
                    </mesh>
                  </>
                )}
              </group>
            )}
          </group>
        </group>
      </group>
    </group>
  );
};
