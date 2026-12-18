/**
 * Hubz Story (`v1.8.0`): Lightweight 5-Layer 3D Room Ambience Pack (`HubzRoomAmbience3D.tsx`)
 *
 * Designed for fast Intel iGPU / 16 GB RAM Long-Form 16:9 & Shorts 9:16 renders (zero GTAO/DoF overhead):
 * 1. `RoomHemisphereBounce`: Soft sky-to-warm-floor HemisphereLight eliminating sterile flat shadows.
 * 2. `WindowSunbeams3D`: 2-3 angled translucent gradient light shafts streaming from windows (`depthWrite: false`).
 * 3. `FloorContactBlob3D` & `LampLightPool3D`: Soft radial floor contact shadows under desks/chairs/characters
 *    and warm tabletop lamp glow pools (`y = 0.006`, zero shadow-map cost).
 * 4. `WindowBackdropView3D`: Exterior sky gradient + soft clouds (day), warm skyline dusk (afternoon),
 *    or starry indigo night moonscape visible cleanly through interior windows.
 * 5. `AmbientDustMotes3D` & `SteamWisps3D`: Single-draw-call `InstancedMesh` floating sunlit dust motes
 *    and subtle rising vapor wisps for hot food/drinks (deterministic `sec` math, `frustumCulled={false}`).
 * 6. `AmbienceGradeOverlay`: Lightweight 2D CSS mood wash & warm/cool edge tint for cinema cohesion.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

export type AmbienceMood = "day" | "afternoon" | "night" | "boardroom" | "studio" | "horror" | "comedy";

/** 1. Soft sky-to-floor bounce lighting (warm interior bounce, prevents muddy grey shadows). */
export const RoomHemisphereBounce: React.FC<{ mood: AmbienceMood }> = ({ mood }) => {
  const [sky, ground, intensity] =
    mood === "horror"
      ? ["#1E3B42", "#090B0E", 0.28]
      : mood === "comedy"
        ? ["#E0F2FE", "#B89A78", 0.72]
        : mood === "night"
          ? ["#4B6FA8", "#1E293B", 0.52]
          : mood === "afternoon"
            ? ["#FFF3D1", "#9C7350", 0.62]
            : mood === "boardroom"
              ? ["#E8F1FA", "#9A8774", 0.55]
              : mood === "studio"
                ? ["#FFFFFF", "#C4B49A", 0.58]
                : ["#E0F2FE", "#A88A6B", 0.58];
  return <hemisphereLight args={[sky, ground, intensity]} />;
};

/** Helper creating a soft vertical alpha-gradient texture for volumetric sunbeam shafts. */
function useBeamGradientTexture(hex: string): THREE.CanvasTexture {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 256;
    const g = c.getContext("2d")!;
    const col = new THREE.Color(hex);
    const r = Math.round(col.r * 255);
    const gr = Math.round(col.g * 255);
    const b = Math.round(col.b * 255);
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, `rgba(${r},${gr},${b},0.0)`);
    grad.addColorStop(0.14, `rgba(${r},${gr},${b},0.34)`);
    grad.addColorStop(0.55, `rgba(${r},${gr},${b},0.16)`);
    grad.addColorStop(1.0, `rgba(${r},${gr},${b},0.0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [hex]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

/** 2. Volumetric-look angled window light shafts (2-3 lightweight gradient planes). */
export const WindowSunbeams3D: React.FC<{
  position?: [number, number, number];
  mood: AmbienceMood;
  sec: number;
  width?: number;
  length?: number;
  opacity?: number;
}> = ({ position = [-1.4, 2.0, -2.55], mood, sec, width = 2.4, length = 3.8, opacity = 0.42 }) => {
  const hex =
    mood === "horror"
      ? "#5EEAD4"
      : mood === "night"
        ? "#60A5FA"
        : mood === "afternoon"
          ? "#FDBA74"
          : "#FEF3C7";
  const tex = useBeamGradientTexture(hex);
  const pulse = 0.92 + 0.08 * Math.sin(sec * 0.6);

  return (
    <group position={position} rotation={[0.58, 0.14, -0.22]}>
      {[-0.42, 0.12, 0.56].map((dx, i) => (
        <mesh key={i} position={[dx * width * 0.4, -length * 0.42, i * 0.16]}>
          <planeGeometry args={[width * (0.42 + i * 0.08), length]} />
          <meshBasicMaterial
            map={tex}
            transparent
            opacity={opacity * pulse * (i === 1 ? 1.0 : 0.72)}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
};

/** Helper creating a soft radial gradient blob texture (used for floor contact shadows and lamp glow pools). */
function useRadialBlobTexture(hex: string, peakAlpha: number): THREE.CanvasTexture {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const g = c.getContext("2d")!;
    const col = new THREE.Color(hex);
    const r = Math.round(col.r * 255);
    const gr = Math.round(col.g * 255);
    const b = Math.round(col.b * 255);
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0.0, `rgba(${r},${gr},${b},${peakAlpha})`);
    grad.addColorStop(0.52, `rgba(${r},${gr},${b},${peakAlpha * 0.48})`);
    grad.addColorStop(1.0, `rgba(${r},${gr},${b},0.0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [hex, peakAlpha]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

/** 3a. Soft floor contact shadow blob grounding characters, desks, chairs, and plants without shadow-map cost. */
export const FloorContactBlob3D: React.FC<{
  position: [number, number, number];
  radiusX?: number;
  radiusZ?: number;
  opacity?: number;
}> = ({ position, radiusX = 0.65, radiusZ = 0.48, opacity = 0.34 }) => {
  const tex = useRadialBlobTexture("#1E1812", opacity);
  return (
    <mesh position={[position[0], position[1] + 0.006, position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[radiusX * 2, radiusZ * 2]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} />
    </mesh>
  );
};

/** 3b. Warm desk-lamp or monitor glow pool on tabletops (additive soft pool). */
export const LampLightPool3D: React.FC<{
  position: [number, number, number];
  radius?: number;
  color?: string;
  opacity?: number;
}> = ({ position, radius = 0.65, color = "#FDE047", opacity = 0.34 }) => {
  const tex = useRadialBlobTexture(color, opacity);
  return (
    <mesh position={[position[0], position[1] + 0.008, position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[radius * 2, radius * 2]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  );
};

/** 4. Rich exterior window backdrop texture (sky gradient, clouds, city skyline silhouettes, or starry moon). */
export function useWindowBackdropTexture(mood: AmbienceMood): THREE.CanvasTexture {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 320;
    const g = c.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 0, 320);
    if (mood === "night") {
      grad.addColorStop(0, "#091124");
      grad.addColorStop(0.65, "#16294A");
      grad.addColorStop(1, "#233C63");
    } else if (mood === "afternoon") {
      grad.addColorStop(0, "#60A5FA");
      grad.addColorStop(0.5, "#FCD34D");
      grad.addColorStop(1, "#FB923C");
    } else {
      grad.addColorStop(0, "#38BDF8");
      grad.addColorStop(0.6, "#BAE6FD");
      grad.addColorStop(1, "#F0F9FF");
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 320);

    if (mood === "night") {
      // Moon + deterministic stars
      g.fillStyle = "#FEF9C3";
      g.beginPath();
      g.arc(395, 78, 26, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#E0F2FE";
      for (let i = 0; i < 28; i++) {
        const sx = ((i * 89 + 31) % 480) + 16;
        const sy = ((i * 53 + 19) % 180) + 12;
        g.fillRect(sx, sy, i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2);
      }
    } else {
      // Soft painterly clouds
      g.fillStyle = mood === "afternoon" ? "rgba(255,244,214,0.65)" : "rgba(255,255,255,0.78)";
      for (const [cx, cy, rx, ry] of [[110, 82, 62, 22], [156, 76, 48, 19], [365, 98, 72, 24], [412, 92, 46, 18]]) {
        g.beginPath();
        g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    // Subtle distant Indonesian city skyline silhouettes at bottom
    g.fillStyle = mood === "night" ? "#0B1325" : mood === "afternoon" ? "rgba(120, 74, 48, 0.42)" : "rgba(100, 116, 139, 0.28)";
    const bldgs = [[10, 210, 58, 110], [74, 185, 64, 135], [146, 225, 52, 95], [208, 170, 74, 150], [290, 205, 56, 115], [354, 188, 68, 132], [430, 215, 72, 105]];
    for (const [bx, by, bw, bh] of bldgs) {
      g.fillRect(bx, by, bw, bh);
      if (mood === "night") {
        g.fillStyle = "rgba(253, 224, 71, 0.55)";
        for (let wy = by + 12; wy < 305; wy += 18) {
          for (let wx = bx + 10; wx < bx + bw - 12; wx += 14) {
            if ((wx + wy) % 3 !== 0) g.fillRect(wx, wy, 6, 8);
          }
        }
        g.fillStyle = "#0B1325";
      }
    }

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [mood]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

/** 5a. Subtle floating dust motes inside sunlit windows (single-draw-call InstancedMesh). */
export const AmbientDustMotes3D: React.FC<{
  sec: number;
  center?: [number, number, number];
  spread?: [number, number, number];
  count?: number;
  color?: string;
}> = ({ sec, center = [-0.8, 1.85, -1.2], spread = [4.4, 2.2, 2.6], count = 24, color = "#FEF08A" }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const rx = ((i * 0.6180339) % 1) - 0.5;
      const ry = ((i * 0.381966 + sec * 0.03) % 1) - 0.5;
      const rz = ((i * 0.754877) % 1) - 0.5;
      const driftX = Math.sin(sec * 0.55 + i * 1.7) * 0.14;
      const driftY = Math.cos(sec * 0.42 + i * 1.3) * 0.10;
      dummy.position.set(
        center[0] + rx * spread[0] + driftX,
        center[1] + ry * spread[1] + driftY,
        center[2] + rz * spread[2]
      );
      const pulse = 0.6 + 0.4 * Math.sin(sec * 1.6 + i * 2.1);
      dummy.scale.setScalar(0.016 * pulse);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [sec, center[0], center[1], center[2], spread[0], spread[1], spread[2], count]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 6, 6]} />
      <meshBasicMaterial color={color} transparent opacity={0.55} depthWrite={false} />
    </instancedMesh>
  );
};

/** 5b. Subtle rising vapor / steam wisps above hot bowls, coffee, or pans (`InstancedMesh`). */
export const SteamWisps3D: React.FC<{
  sec: number;
  origin: [number, number, number];
  count?: number;
  height?: number;
}> = ({ sec, origin, count = 8, height = 0.55 }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const p = (sec * 0.48 + i / count) % 1;
      const sx = Math.sin(p * 5.2 + i) * 0.045;
      const sz = Math.cos(p * 4.4 + i) * 0.035;
      dummy.position.set(origin[0] + sx, origin[1] + p * height, origin[2] + sz);
      const sc = 0.025 + Math.sin(p * Math.PI) * 0.042;
      dummy.scale.set(sc, sc * 1.3, sc);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [sec, origin[0], origin[1], origin[2], count, height]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color="#FFFFFF" transparent opacity={0.28} depthWrite={false} />
    </instancedMesh>
  );
};

/** 6. Time-of-day 2D CSS mood grade wash giving 3D rooms unmistakable Siang / Sore / Malam cinematic atmosphere. */
export const AmbienceGradeOverlay: React.FC<{ mood: AmbienceMood }> = ({ mood }) => {
  const cfg =
    mood === "horror"
      ? {
          wash: "linear-gradient(180deg, rgba(6,22,28,0.38) 0%, rgba(15,38,44,0.22) 50%, rgba(2,5,8,0.58) 100%)",
          vignette: "radial-gradient(ellipse at 50% 42%, rgba(217,168,78,0.06) 0%, rgba(2,4,8,0.68) 100%)",
        }
      : mood === "comedy"
        ? {
            wash: "linear-gradient(155deg, rgba(224,242,254,0.16) 0%, rgba(254,249,195,0.10) 52%, rgba(15,23,42,0.06) 100%)",
            vignette: "radial-gradient(ellipse at 50% 35%, rgba(255,255,255,0.12) 0%, rgba(15,23,42,0.09) 100%)",
          }
        : mood === "day"
      ? {
          wash: "linear-gradient(155deg, rgba(224,242,254,0.14) 0%, rgba(255,251,235,0.08) 46%, rgba(15,23,42,0.12) 100%)",
          vignette: "radial-gradient(ellipse at 32% 22%, rgba(255,253,240,0.10) 0%, rgba(15,23,42,0.14) 100%)",
        }
      : mood === "afternoon"
        ? {
            wash: "linear-gradient(140deg, rgba(251,146,60,0.20) 0%, rgba(253,224,71,0.10) 44%, rgba(67,20,7,0.18) 100%)",
            vignette: "radial-gradient(ellipse at 24% 18%, rgba(254,215,170,0.18) 0%, rgba(30,20,14,0.24) 100%)",
          }
        : mood === "night"
          ? {
              wash: "linear-gradient(180deg, rgba(15,23,42,0.28) 0%, rgba(30,58,138,0.16) 52%, rgba(2,6,23,0.42) 100%)",
              vignette: "radial-gradient(ellipse at 52% 40%, rgba(253,224,71,0.06) 0%, rgba(4,9,22,0.46) 100%)",
            }
          : mood === "boardroom"
            ? {
                wash: "linear-gradient(160deg, rgba(241,245,249,0.08) 0%, rgba(148,163,184,0.04) 55%, rgba(15,23,42,0.16) 100%)",
                vignette: "radial-gradient(ellipse at center, rgba(255,255,255,0.0) 58%, rgba(15,23,42,0.18) 100%)",
              }
            : {
                wash: "linear-gradient(180deg, rgba(255,253,247,0.05) 0%, rgba(15,23,42,0.08) 100%)",
                vignette: "radial-gradient(ellipse at center, rgba(255,255,255,0.0) 64%, rgba(15,23,42,0.12) 100%)",
              };

  return (
    <>
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background: cfg.wash,
          zIndex: 39,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background: cfg.vignette,
          zIndex: 40,
        }}
      />
    </>
  );
};

// ============================================================================
// 7. ZACK-D CUTAWAY PACING HELPERS (Adopted from explainer3d-reel, $0)
// ============================================================================

export type CameraMove8 = "push" | "drift-left" | "drift-up" | "pull" | "drift-right" | "drift-down";

export const CAMERA_MOVES_8: CameraMove8[] = [
  "push", "drift-left", "push", "drift-up", "pull", "drift-right", "push", "drift-down",
];

/**
 * Deterministic mid-shot punch-in & 8-move camera helper (prevents >3.8s still-frame warnings).
 * Returns `{ scale, txPct, tyPct }` for CSS/2.5D layers or Three.js camera framing.
 */
export function calcShotPunchIn(
  shotIndex: number,
  elapsedSec: number,
  durationSec: number,
  punchAfterSec = 3.8
): { scale: number; txPct: number; tyPct: number; punched: boolean } {
  const move = CAMERA_MOVES_8[shotIndex % CAMERA_MOVES_8.length];
  const p = Math.max(0, Math.min(1, elapsedSec / Math.max(0.1, durationSec)));
  const isLong = durationSec > punchAfterSec;
  const punched = isLong && p >= 0.5;
  const e = punched ? (p - 0.5) * 2 : p;

  let scale = 1.0;
  let txPct = 0;
  let tyPct = 0;
  if (move === "push") scale = 1.0 + 0.07 * e;
  else if (move === "pull") scale = 1.07 - 0.07 * e;
  else if (move === "drift-left") { scale = 1.06; txPct = 2.6 - 5.2 * e; }
  else if (move === "drift-right") { scale = 1.06; txPct = -2.6 + 5.2 * e; }
  else if (move === "drift-up") { scale = 1.06; tyPct = 2.6 - 5.2 * e; }
  else if (move === "drift-down") { scale = 1.06; tyPct = -2.6 + 5.2 * e; }
  if (punched) scale *= 1.12;
  return { scale, txPct, tyPct, punched };
}

/**
 * Lightweight 3-frame directional motion-blur whip flash overlay for Remotion cuts
 * (pair with `sfx.whoosh()` at each `cutSec`; every 3rd cut whips vertically).
 */
export const WhipTransitionOverlay: React.FC<{
  frame: number;
  fps: number;
  cutSecs: number[];
}> = ({ frame, fps, cutSecs }) => {
  for (let i = 0; i < cutSecs.length; i++) {
    const cf = Math.round(cutSecs[i] * fps);
    const d = Math.abs(frame - cf);
    if (d <= 2) {
      const vertical = i % 3 === 2;
      const strength = d === 0 ? 0.52 : d === 1 ? 0.30 : 0.14;
      const deg = vertical ? 180 : (i % 2 === 0 ? 90 : 270);
      return (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 48,
            background: `linear-gradient(${deg}deg, rgba(15,23,42,${strength * 0.6}) 0%, rgba(255,255,255,${strength}) 48%, rgba(15,23,42,${strength * 0.6}) 100%)`,
          }}
        />
      );
    }
  }
  return null;
};
