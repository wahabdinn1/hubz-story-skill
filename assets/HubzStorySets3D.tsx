/**
 * Hubz Story (`v1.8.0`): Modular 5-Set Indonesian 3D Story Environments & Chameleon Props (`HubzStorySets3D.tsx`)
 *
 * Designed for Season 3+ Freeform Story Mode (`--mode story`) and Long-Form scenes:
 * - 5 reusable Indonesian locations (`KosRoomAndHallway3D`, `OfficeAndPantry3D`, `RumahIbuDining3D`,
 *   `WarkopTeras3D`, `NightRoadAndPosRonda3D`) built with procedural canvas textures, sculpted Lathe/Rounded props,
 *   and genre mood switching (`"slice" | "comedy" | "horror"`) so one modular kit renders three distinct vibes.
 * - 5 standalone Chameleon Props (`WoodenDoor3D`, `WallMirror3D`, `WaterGallon3D`, `PhoneNotification3D`, `WallClock3D`)
 *   reusable both inside the 5 sets and in standalone character-free macro insert shots.
 * - Obeys HubzCharacter3D spatial bounds (`floor y=0`, back walls `z <= -2.2`, desks/tables `y <= 0.85` or offset).
 */

import React, { useEffect, useMemo } from "react";
import * as THREE from "three";

export type StorySetMood = "slice" | "comedy" | "horror";

const INK = "#14141A";

function moodPalette(mood: StorySetMood) {
  if (mood === "horror") {
    return {
      wall: "#2B363C",
      wallLower: "#1C2428",
      trim: "#1D1917",
      floor: "#1E2229",
      tileAlt: "#14181E",
      wood: "#3D2B22",
      woodDark: "#241914",
      fabric: "#2F3D4C",
      lampGlow: "#E5B45B",
      lampIntensity: 0.72,
    };
  }
  if (mood === "comedy") {
    return {
      wall: "#F7F1E1",
      wallLower: "#D6C6AC",
      trim: "#6F4E37",
      floor: "#D8C9B4",
      tileAlt: "#C7B59E",
      wood: "#A67449",
      woodDark: "#704A2A",
      fabric: "#3B82C4",
      lampGlow: "#FFF7CC",
      lampIntensity: 1.0,
    };
  }
  return {
    wall: "#EFE6D5",
    wallLower: "#C8B8A2",
    trim: "#5A3E2B",
    floor: "#C4B49E",
    tileAlt: "#B3A189",
    wood: "#8D603D",
    woodDark: "#5C3C24",
    fabric: "#4B6F8E",
    lampGlow: "#FFE9B0",
    lampIntensity: 0.9,
  };
}

function useCheckerTileTexture(a: string, b: string, repeatX = 6, repeatY = 6): THREE.CanvasTexture {
  const tex = useMemo(() => {
    const s = 256;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d")!;
    g.fillStyle = a;
    g.fillRect(0, 0, s, s);
    g.fillStyle = b;
    g.fillRect(0, 0, 128, 128);
    g.fillRect(128, 128, 128, 128);
    g.strokeStyle = "rgba(18, 18, 24, 0.28)";
    g.lineWidth = 4;
    g.strokeRect(0, 0, 128, 128);
    g.strokeRect(128, 0, 128, 128);
    g.strokeRect(0, 128, 128, 128);
    g.strokeRect(128, 128, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.needsUpdate = true;
    return t;
  }, [a, b, repeatX, repeatY]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function usePlaqueTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const g = c.getContext("2d")!;
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = INK;
    g.lineWidth = 10;
    g.strokeRect(6, 6, 244, 116);
    g.fillStyle = fg;
    g.font = "900 54px 'Segoe UI', Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 128, 66);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [text, bg, fg]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function useClockDialTexture(hour: number, minute: number, dark: boolean): THREE.CanvasTexture {
  const tex = useMemo(() => {
    const s = 256;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d")!;
    g.fillStyle = dark ? "#D5D9DF" : "#FAF7EE";
    g.fillRect(0, 0, s, s);
    g.strokeStyle = INK;
    g.lineWidth = 10;
    g.beginPath();
    g.arc(128, 128, 116, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.lineWidth = i % 3 === 0 ? 7 : 4;
      g.beginPath();
      g.moveTo(128 + Math.sin(a) * 90, 128 - Math.cos(a) * 90);
      g.lineTo(128 + Math.sin(a) * 106, 128 - Math.cos(a) * 106);
      g.stroke();
    }
    const ma = (minute / 60) * Math.PI * 2;
    const ha = (((hour % 12) + minute / 60) / 12) * Math.PI * 2;
    g.lineCap = "round";
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 + Math.sin(ha) * 62, 128 - Math.cos(ha) * 62);
    g.stroke();
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 + Math.sin(ma) * 86, 128 - Math.cos(ma) * 86);
    g.stroke();
    g.fillStyle = "#B91C1C";
    g.beginPath();
    g.arc(128, 128, 9, 0, Math.PI * 2);
    g.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [hour, minute, dark]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function usePhoneMessageTexture(sender: string, message: string, timeLabel: string, mood: StorySetMood): THREE.CanvasTexture {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 896;
    const g = c.getContext("2d")!;
    g.fillStyle = mood === "horror" ? "#0B141A" : "#111B21";
    g.fillRect(0, 0, 512, 896);
    // Header bar
    g.fillStyle = mood === "horror" ? "#15252D" : "#1F2C34";
    g.fillRect(0, 0, 512, 132);
    g.fillStyle = "#E9EDEF";
    g.font = "700 38px 'Segoe UI', Arial, sans-serif";
    g.fillText(sender, 110, 74);
    g.fillStyle = "#4ADE80";
    g.beginPath();
    g.arc(62, 68, 28, 0, Math.PI * 2);
    g.fill();
    // Message bubble
    g.fillStyle = mood === "horror" ? "#1B2E36" : "#202C33";
    g.beginPath();
    g.roundRect(36, 200, 440, 290, 24);
    g.fill();
    g.fillStyle = "#F8FAFC";
    g.font = "600 32px 'Segoe UI', Arial, sans-serif";
    const words = message.split(/\s+/);
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      if (cand.length > 23) {
        lines.push(cur);
        cur = w;
      } else {
        cur = cand;
      }
    }
    if (cur) lines.push(cur);
    lines.slice(0, 5).forEach((ln, idx) => {
      g.fillText(ln, 64, 266 + idx * 48);
    });
    g.fillStyle = "#94A3B8";
    g.font = "500 24px 'Segoe UI', Arial, sans-serif";
    g.fillText(timeLabel, 382, 464);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [sender, message, timeLabel, mood]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function useWoodGrainTexture(baseHex: string, grainHex: string): THREE.CanvasTexture {
  const tex = useMemo(() => {
    const s = 256;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d")!;
    g.fillStyle = baseHex;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = grainHex;
    g.globalAlpha = 0.28;
    for (let y = 8; y < s; y += 14) {
      g.lineWidth = 2 + (y % 3);
      g.beginPath();
      g.moveTo(0, y);
      g.quadraticCurveTo(128, y + ((y % 2 === 0 ? 1 : -1) * 5), s, y);
      g.stroke();
    }
    g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  }, [baseHex, grainHex]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function useAsphaltTexture(darkHex: string): THREE.CanvasTexture {
  const tex = useMemo(() => {
    const s = 256;
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d")!;
    g.fillStyle = darkHex;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 420; i++) {
      const px = (i * 73) % s;
      const py = (i * 139 + (i % 17) * 11) % s;
      g.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.18)";
      g.fillRect(px, py, 2 + (i % 3), 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 6);
    t.needsUpdate = true;
    return t;
  }, [darkHex]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function useLaptopScreenTexture(mood: StorySetMood): THREE.CanvasTexture {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 160;
    const g = c.getContext("2d")!;
    g.fillStyle = mood === "horror" ? "#0F1E26" : "#F8FAFC";
    g.fillRect(0, 0, 256, 160);
    g.fillStyle = "#1E3A8A";
    g.fillRect(0, 0, 256, 22);
    g.fillStyle = mood === "horror" ? "#264754" : "#E2E8F0";
    for (let row = 0; row < 5; row++) {
      g.fillRect(14, 34 + row * 22, 140 + ((row * 31) % 70), 12);
    }
    g.fillStyle = "#38BDF8";
    g.fillRect(14, 144, 64, 8);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [mood]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function useFamilyPortraitTexture(): THREE.CanvasTexture {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 176;
    const g = c.getContext("2d")!;
    g.fillStyle = "#FEF3C7";
    g.fillRect(0, 0, 256, 176);
    g.fillStyle = "#D97706";
    g.fillRect(0, 128, 256, 48);
    for (const [fx, r, h, col] of [
      [82, 16, 44, "#1F2937"],
      [130, 15, 42, "#B85D43"],
      [176, 12, 34, "#2F69C4"],
    ] as [number, number, number, string][]) {
      g.fillStyle = col;
      g.fillRect(fx - 11, 130 - h, 22, h);
      g.fillStyle = "#FAF4E7";
      g.strokeStyle = INK;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(fx, 130 - h - r, r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

// ============================================================================
// Standalone Chameleon Props (reusable inside sets and character-free macro inserts)
// ============================================================================

export const WoodenDoor3D: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  roomLabel?: string;
  openAngle?: number;
  mood?: StorySetMood;
  glassPanel?: boolean;
}> = ({ position = [0, 0, 0], rotationY = 0, roomLabel, openAngle = 0, mood = "slice", glassPanel = false }) => {
  const pal = moodPalette(mood);
  const woodTex = useWoodGrainTexture(pal.wood, pal.woodDark);
  const plaqueTex = usePlaqueTexture(roomLabel ?? "03", "#F5E6C4", INK);
  const doorW = 1.06;
  const doorH = 2.38;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Outer door jamb frame sitting flush on floor y=0 */}
      <mesh position={[-doorW / 2 - 0.05, doorH / 2, 0]} castShadow>
        <boxGeometry args={[0.1, doorH + 0.08, 0.16]} />
        <meshStandardMaterial color={pal.woodDark} roughness={0.78} />
      </mesh>
      <mesh position={[doorW / 2 + 0.05, doorH / 2, 0]} castShadow>
        <boxGeometry args={[0.1, doorH + 0.08, 0.16]} />
        <meshStandardMaterial color={pal.woodDark} roughness={0.78} />
      </mesh>
      <mesh position={[0, doorH + 0.04, 0]} castShadow>
        <boxGeometry args={[doorW + 0.2, 0.1, 0.16]} />
        <meshStandardMaterial color={pal.woodDark} roughness={0.78} />
      </mesh>
      {/* Left-hinge pivot leaf */}
      <group position={[-doorW / 2, 0, 0]} rotation={[0, openAngle, 0]}>
        <mesh position={[doorW / 2, doorH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[doorW, doorH, 0.08]} />
          <meshStandardMaterial
            map={glassPanel ? undefined : woodTex}
            color={glassPanel ? "#475569" : "#FFFFFF"}
            roughness={0.68}
          />
        </mesh>
        {!glassPanel &&
          [0.62, 1.46].map((my) => (
            <mesh key={my} position={[doorW / 2, my, 0.043]}>
              <boxGeometry args={[0.74, 0.56, 0.018]} />
              <meshStandardMaterial color={pal.woodDark} roughness={0.74} />
            </mesh>
          ))}
        {glassPanel && (
          <mesh position={[doorW / 2, doorH * 0.62, 0.044]}>
            <planeGeometry args={[0.66, 1.1]} />
            <meshStandardMaterial color="#BAE6FD" transparent opacity={0.38} roughness={0.12} metalness={0.25} />
          </mesh>
        )}
        {roomLabel && (
          <mesh position={[doorW / 2, 1.82, 0.056]}>
            <planeGeometry args={[0.38, 0.20]} />
            <meshStandardMaterial map={plaqueTex} roughness={0.45} />
          </mesh>
        )}
        {/* Brass door handle & lock plate */}
        <mesh position={[doorW - 0.14, 1.02, 0.065]} castShadow>
          <boxGeometry args={[0.06, 0.18, 0.03]} />
          <meshStandardMaterial color="#D4A23E" metalness={0.68} roughness={0.28} />
        </mesh>
        <mesh position={[doorW - 0.18, 1.04, 0.105]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.018, 0.018, 0.14, 12]} />
          <meshStandardMaterial color="#F2C85B" metalness={0.75} roughness={0.22} />
        </mesh>
      </group>
    </group>
  );
};

export const WallClock3D: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  hour?: number;
  minute?: number;
  radius?: number;
  mood?: StorySetMood;
}> = ({ position = [0, 2.35, -2.35], rotationY = 0, hour = 3, minute = 0, radius = 0.28, mood = "slice" }) => {
  const dialTex = useClockDialTexture(hour, minute, mood === "horror");
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[radius + 0.04, radius + 0.04, 0.06, 28]} />
        <meshStandardMaterial color={mood === "horror" ? "#1E222A" : "#3E2B1E"} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0, 0.032]}>
        <circleGeometry args={[radius, 28]} />
        <meshStandardMaterial map={dialTex} roughness={0.42} />
      </mesh>
    </group>
  );
};

export const WallMirror3D: React.FC<{
  position?: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
  mood?: StorySetMood;
  reflectionLagGlow?: boolean;
}> = ({ position = [0, 1.55, -2.35], rotationY = 0, width = 0.9, height = 1.45, mood = "slice", reflectionLagGlow = false }) => {
  const pal = moodPalette(mood);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh castShadow>
        <boxGeometry args={[width + 0.14, height + 0.14, 0.07]} />
        <meshStandardMaterial color={pal.woodDark} roughness={0.62} />
      </mesh>
      <mesh position={[0, 0, 0.04]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial
          color={reflectionLagGlow ? "#6D98A8" : mood === "horror" ? "#547280" : "#C7E0EE"}
          metalness={0.85}
          roughness={0.08}
        />
      </mesh>
    </group>
  );
};

export const WaterGallon3D: React.FC<{
  position?: [number, number, number];
  rotation?: [number, number, number];
  tipped?: boolean;
}> = ({ position = [0, 0, 0], rotation = [0, 0, 0], tipped = false }) => {
  const gallonGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.14, 0.0),
      new THREE.Vector2(0.15, 0.34),
      new THREE.Vector2(0.12, 0.42),
      new THREE.Vector2(0.045, 0.47),
      new THREE.Vector2(0.045, 0.52),
      new THREE.Vector2(0.0, 0.52),
    ];
    return new THREE.LatheGeometry(pts, 20);
  }, []);
  useEffect(() => () => gallonGeo.dispose(), [gallonGeo]);

  const effRot: [number, number, number] = tipped ? [rotation[0], rotation[1], Math.PI / 2] : rotation;
  const effY = tipped ? 0.15 : position[1];
  return (
    <group position={[position[0], effY, position[2]]} rotation={effRot}>
      <mesh geometry={gallonGeo} castShadow>
        <meshStandardMaterial color="#38BDF8" transparent opacity={0.58} roughness={0.18} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.51, 0]}>
        <cylinderGeometry args={[0.048, 0.048, 0.035, 16]} />
        <meshStandardMaterial color="#0369A1" roughness={0.35} />
      </mesh>
    </group>
  );
};

export const PhoneNotification3D: React.FC<{
  position?: [number, number, number];
  rotation?: [number, number, number];
  sender?: string;
  message?: string;
  timeLabel?: string;
  mood?: StorySetMood;
  scale?: number;
}> = ({
  position = [0, 1.15, 0],
  rotation = [-0.25, 0, 0],
  sender = "Cindy",
  message = "Ji, sorry baru ngabarin. Gua udah nyampe rumah emak.",
  timeLabel = "03:04",
  mood = "horror",
  scale = 1,
}) => {
  const tex = usePhoneMessageTexture(sender, message, timeLabel, mood);
  return (
    <group position={position} rotation={rotation} scale={[scale, scale, scale]}>
      <mesh castShadow>
        <boxGeometry args={[0.42, 0.74, 0.038]} />
        <meshStandardMaterial color="#181A20" metalness={0.65} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0, 0.021]}>
        <planeGeometry args={[0.37, 0.66]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
};

// ============================================================================
// 5 Modular Indonesian Story Sets (Scene-First Variety + Zero Character Clipping)
// ============================================================================

export const KosRoomAndHallway3D: React.FC<{
  mood?: StorySetMood;
  sec?: number;
  flickerLight?: boolean;
  door03Angle?: number;
  door04Angle?: number;
  gallonTipped?: boolean;
  clockHour?: number;
  clockMinute?: number;
}> = ({
  mood = "slice",
  sec = 0,
  flickerLight = false,
  door03Angle = 0,
  door04Angle = 0,
  gallonTipped = false,
  clockHour = 3,
  clockMinute = 2,
}) => {
  const pal = moodPalette(mood);
  const floorTex = useCheckerTileTexture(pal.floor, pal.tileAlt, 7, 7);
  const flick = flickerLight ? (Math.sin(sec * 29.0) + Math.sin(sec * 47.0) > 0.35 ? 1 : 0.12) : 1;

  return (
    <group>
      {/* Floor y=0 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 10]} />
        <meshStandardMaterial map={floorTex} roughness={0.78} />
      </mesh>
      {/* Back partition wall at z=-2.45 (safe >=0.55m clearance behind characters) */}
      <mesh position={[0, 1.8, -2.45]} receiveShadow>
        <boxGeometry args={[11, 3.6, 0.18]} />
        <meshStandardMaterial color={pal.wall} roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.45, -2.35]} receiveShadow>
        <boxGeometry args={[11, 0.9, 0.04]} />
        <meshStandardMaterial color={pal.wallLower} roughness={0.82} />
      </mesh>
      {/* Doors 03 & 04 along kos corridor */}
      <WoodenDoor3D position={[-1.45, 0, -2.33]} roomLabel="03" openAngle={door03Angle} mood={mood} />
      <WoodenDoor3D position={[1.45, 0, -2.33]} roomLabel="04" openAngle={door04Angle} mood={mood} />
      {/* Wall clock & mirror */}
      <WallClock3D position={[0.0, 2.38, -2.32]} hour={clockHour} minute={clockMinute} mood={mood} />
      <WallMirror3D position={[-2.95, 1.48, -2.32]} width={0.75} height={1.35} mood={mood} />
      {/* Side desk kept safely offset at x=2.35, height 0.74 (below waist y=0.88) */}
      <group position={[2.35, 0, -1.65]}>
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.15, 0.06, 0.65]} />
          <meshStandardMaterial color={pal.wood} roughness={0.72} />
        </mesh>
        {[-0.5, 0.5].map((lx) =>
          [-0.25, 0.25].map((lz) => (
            <mesh key={`${lx}-${lz}`} position={[lx, 0.36, lz]} castShadow>
              <boxGeometry args={[0.06, 0.72, 0.06]} />
              <meshStandardMaterial color={pal.woodDark} roughness={0.8} />
            </mesh>
          ))
        )}
      </group>
      {/* Single wooden bed at far left x=-3.1 */}
      <group position={[-3.15, 0, -1.2]}>
        <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.25, 0.22, 1.95]} />
          <meshStandardMaterial color={pal.woodDark} roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.46, 0]} castShadow>
          <boxGeometry args={[1.15, 0.16, 1.84]} />
          <meshStandardMaterial color={pal.fabric} roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.58, -0.68]} castShadow>
          <boxGeometry args={[0.68, 0.12, 0.36]} />
          <meshStandardMaterial color="#E5E7EB" roughness={0.9} />
        </mesh>
      </group>
      {/* 19L Indonesian water gallon near corridor corner */}
      <WaterGallon3D position={[0.45, 0, -1.85]} tipped={gallonTipped} />
      {/* Ceiling hallway bulb */}
      <group position={[0, 3.05, -1.45]}>
        <mesh position={[0, 0.25, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 0.5, 8]} />
          <meshStandardMaterial color="#18181B" />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.09, 14, 12]} />
          <meshBasicMaterial color={pal.lampGlow} toneMapped={false} />
        </mesh>
        <pointLight color={pal.lampGlow} intensity={2.4 * pal.lampIntensity * flick} distance={9} decay={1.6} />
      </group>
    </group>
  );
};

export const OfficeAndPantry3D: React.FC<{
  mood?: StorySetMood;
  bossDoorOpen?: number;
}> = ({ mood = "comedy", bossDoorOpen = 0.35 }) => {
  const pal = moodPalette(mood);
  const floorTex = useCheckerTileTexture(pal.floor, pal.tileAlt, 8, 8);
  const woodTex = useWoodGrainTexture(pal.wood, pal.woodDark);
  const screenTex = useLaptopScreenTexture(mood);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[13, 10]} />
        <meshStandardMaterial map={floorTex} roughness={0.65} />
      </mesh>
      <mesh position={[0, 1.85, -2.55]} receiveShadow>
        <boxGeometry args={[12, 3.7, 0.18]} />
        <meshStandardMaterial color={mood === "horror" ? "#1F2933" : "#E8EEF5"} roughness={0.8} />
      </mesh>
      {/* Glass office door behind workers for Bos Joko eavesdrop twist (S3-03) */}
      <WoodenDoor3D position={[1.95, 0, -2.42]} glassPanel openAngle={bossDoorOpen} mood={mood} />
      {/* Presentation whiteboard */}
      <group position={[-0.65, 1.85, -2.42]}>
        <mesh castShadow>
          <boxGeometry args={[2.4, 1.25, 0.06]} />
          <meshStandardMaterial color="#475569" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.036]}>
          <planeGeometry args={[2.24, 1.1]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.35} />
        </mesh>
      </group>
      {/* Office desks at z=-1.15 and height y=0.72 (below waist y=0.88) */}
      {[-1.55, 1.55].map((dx) => (
        <group key={dx} position={[dx, 0, -1.15]}>
          <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.45, 0.06, 0.72]} />
            <meshStandardMaterial map={woodTex} roughness={0.58} />
          </mesh>
          <mesh position={[0, 0.36, -0.3]} castShadow>
            <boxGeometry args={[1.38, 0.72, 0.06]} />
            <meshStandardMaterial color="#94A3B8" roughness={0.7} />
          </mesh>
          {/* Office swivel chair seated behind desk */}
          <mesh position={[0, 0.44, -0.62]} castShadow>
            <boxGeometry args={[0.48, 0.07, 0.46]} />
            <meshStandardMaterial color="#1E293B" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.72, -0.82]} castShadow>
            <boxGeometry args={[0.44, 0.52, 0.06]} />
            <meshStandardMaterial color="#334155" roughness={0.68} />
          </mesh>
          {/* Stylized open laptop with UI screen texture */}
          <mesh position={[0, 0.765, 0]} castShadow>
            <boxGeometry args={[0.38, 0.02, 0.26]} />
            <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.90, -0.12]} rotation={[-0.18, 0, 0]} castShadow>
            <boxGeometry args={[0.38, 0.24, 0.015]} />
            <meshStandardMaterial color="#1E293B" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.90, -0.111]} rotation={[-0.18, 0, 0]}>
            <planeGeometry args={[0.34, 0.20]} />
            <meshBasicMaterial map={screenTex} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

export const RumahIbuDining3D: React.FC<{
  mood?: StorySetMood;
  clockHour?: number;
  clockMinute?: number;
}> = ({ mood = "slice", clockHour = 19, clockMinute = 30 }) => {
  const pal = moodPalette(mood);
  const floorTex = useCheckerTileTexture(pal.floor, pal.tileAlt, 7, 7);
  const woodTex = useWoodGrainTexture(pal.wood, pal.woodDark);
  const portraitTex = useFamilyPortraitTexture();
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 10]} />
        <meshStandardMaterial map={floorTex} roughness={0.74} />
      </mesh>
      <mesh position={[0, 1.85, -2.55]} receiveShadow>
        <boxGeometry args={[12, 3.7, 0.18]} />
        <meshStandardMaterial color={pal.wall} roughness={0.85} />
      </mesh>
      <WoodenDoor3D position={[-2.2, 0, -2.42]} mood={mood} />
      <WallClock3D position={[0.0, 2.35, -2.42]} hour={clockHour} minute={clockMinute} mood={mood} />
      {/* Framed family stickman portrait on wall */}
      <group position={[1.45, 1.88, -2.42]}>
        <mesh castShadow>
          <boxGeometry args={[0.85, 0.62, 0.05]} />
          <meshStandardMaterial color={pal.woodDark} roughness={0.62} />
        </mesh>
        <mesh position={[0, 0, 0.03]}>
          <planeGeometry args={[0.72, 0.48]} />
          <meshStandardMaterial map={portraitTex} roughness={0.72} />
        </mesh>
      </group>
      {/* Dining table with wood grain and woven table runner */}
      <group position={[0, 0, -1.35]}>
        <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.1, 0.06, 0.95]} />
          <meshStandardMaterial map={woodTex} roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.755, 0]}>
          <boxGeometry args={[1.65, 0.012, 0.34]} />
          <meshStandardMaterial color={pal.fabric} roughness={0.88} />
        </mesh>
        {[-0.92, 0.92].map((lx) =>
          [-0.38, 0.38].map((lz) => (
            <mesh key={`${lx}-${lz}`} position={[lx, 0.36, lz]} castShadow>
              <boxGeometry args={[0.07, 0.72, 0.07]} />
              <meshStandardMaterial color={pal.woodDark} roughness={0.75} />
            </mesh>
          ))
        )}
      </group>
    </group>
  );
};

export const WarkopTeras3D: React.FC<{
  mood?: StorySetMood;
}> = ({ mood = "slice" }) => {
  const pal = moodPalette(mood);
  const bannerTex = usePlaqueTexture("WARKOP", "#F59E0B", INK);
  const floorTex = useCheckerTileTexture("#4B5563", "#374151", 8, 8);
  const woodTex = useWoodGrainTexture(pal.wood, pal.woodDark);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[14, 11]} />
        <meshStandardMaterial map={floorTex} roughness={0.88} />
      </mesh>
      {/* Tenda awning roof & diegetic banner behind characters z=-2.4 */}
      <mesh position={[0, 2.75, -2.0]} rotation={[0.18, 0, 0]} castShadow>
        <boxGeometry args={[6.4, 0.08, 2.2]} />
        <meshStandardMaterial color="#1D4ED8" roughness={0.85} />
      </mesh>
      <mesh position={[0, 2.48, -2.55]}>
        <planeGeometry args={[2.6, 0.65]} />
        <meshStandardMaterial map={bannerTex} roughness={0.6} />
      </mesh>
      {/* Long wooden warung counter/table + front wooden bench */}
      <group position={[0, 0, -1.65]}>
        <mesh position={[0, 0.75, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.4, 0.07, 0.85]} />
          <meshStandardMaterial map={woodTex} roughness={0.72} />
        </mesh>
        {[-1.5, 0, 1.5].map((lx) => (
          <mesh key={lx} position={[lx, 0.37, 0]} castShadow>
            <boxGeometry args={[0.08, 0.74, 0.68]} />
            <meshStandardMaterial color={pal.woodDark} roughness={0.8} />
          </mesh>
        ))}
        <mesh position={[0, 0.44, 0.78]} castShadow receiveShadow>
          <boxGeometry args={[2.8, 0.05, 0.36]} />
          <meshStandardMaterial map={woodTex} roughness={0.76} />
        </mesh>
        {/* Gorengan plate & crispy fried snacks */}
        <mesh position={[-0.4, 0.80, 0.05]} castShadow>
          <cylinderGeometry args={[0.24, 0.16, 0.04, 18]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.35} />
        </mesh>
        {[
          [-0.46, 0.83, 0.02],
          [-0.34, 0.83, 0.08],
          [-0.42, 0.84, 0.12],
          [-0.36, 0.85, -0.02],
        ].map(([gx, gy, gz], idx) => (
          <mesh key={idx} position={[gx, gy, gz]} scale={[1.2, 0.55, 0.9]} castShadow>
            <sphereGeometry args={[0.055, 10, 8]} />
            <meshStandardMaterial color="#D97706" roughness={0.72} />
          </mesh>
        ))}
        {[0.35, 0.65].map((cx) => (
          <mesh key={cx} position={[cx, 0.84, 0.08]} castShadow>
            <cylinderGeometry args={[0.065, 0.055, 0.12, 16]} />
            <meshStandardMaterial color="#E2E8F0" roughness={0.3} />
          </mesh>
        ))}
      </group>
      {/* Warm hanging bulb */}
      <mesh position={[0, 2.35, -0.8]}>
        <sphereGeometry args={[0.085, 14, 12]} />
        <meshBasicMaterial color="#FDE047" toneMapped={false} />
      </mesh>
      <pointLight position={[0, 2.25, -0.8]} color="#FDE047" intensity={2.2} distance={10} decay={1.5} />
    </group>
  );
};

export const NightRoadAndPosRonda3D: React.FC<{
  mood?: StorySetMood;
}> = ({ mood = "horror" }) => {
  const pal = moodPalette(mood);
  const roadTex = useAsphaltTexture(mood === "horror" ? "#161B22" : "#2D333D");
  const woodTex = useWoodGrainTexture(pal.wood, pal.woodDark);
  return (
    <group>
      {/* Wet night asphalt road + textured grit */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 22]} />
        <meshStandardMaterial map={roadTex} roughness={0.42} metalness={0.1} />
      </mesh>
      {/* Dashed white road center stripes */}
      {[-6, -3, 0, 3, 6].map((zPos) => (
        <mesh key={zPos} position={[0, 0.01, zPos]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.18, 1.3]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.8} />
        </mesh>
      ))}
      {/* Traditional Indonesian wooden Pos Ronda + hanging bamboo kentongan */}
      <group position={[2.15, 0, -2.25]}>
        <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.1, 0.14, 1.65]} />
          <meshStandardMaterial map={woodTex} roughness={0.82} />
        </mesh>
        {[-0.95, 0.95].map((px) =>
          [-0.72, 0.72].map((pz) => (
            <mesh key={`${px}-${pz}`} position={[px, 1.15, pz]} castShadow>
              <cylinderGeometry args={[0.06, 0.07, 2.3, 10]} />
              <meshStandardMaterial color={pal.woodDark} roughness={0.85} />
            </mesh>
          ))
        )}
        {/* Bamboo kentongan hanging inside Pos Ronda */}
        <mesh position={[0.72, 1.48, 0.56]} castShadow>
          <cylinderGeometry args={[0.065, 0.065, 0.52, 14]} />
          <meshStandardMaterial color="#CA8A04" roughness={0.65} />
        </mesh>
        {/* Sloped pitched roof */}
        <mesh position={[0, 2.55, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[1.65, 0.85, 4]} />
          <meshStandardMaterial color="#7C2D12" roughness={0.88} />
        </mesh>
        {/* Warm hanging guardhouse lamp */}
        <mesh position={[-0.45, 2.05, 0.45]}>
          <sphereGeometry args={[0.08, 12, 10]} />
          <meshBasicMaterial color="#FBBF24" toneMapped={false} />
        </mesh>
        <pointLight position={[-0.45, 1.98, 0.45]} color="#FBBF24" intensity={2.4} distance={9} decay={1.6} />
      </group>
      {/* Multi-cluster organic trees lining road (zero bare primitive cone trees) */}
      {[-4.2, -2.8, 4.4].map((tx, idx) => (
        <group key={tx} position={[tx, 0, -5.2 - (idx % 2) * 0.8]}>
          <mesh position={[0, 1.6, 0]} castShadow>
            <cylinderGeometry args={[0.18, 0.28, 3.2, 10]} />
            <meshStandardMaterial color="#1F1612" roughness={0.95} />
          </mesh>
          <mesh position={[0, 3.45, 0]} scale={[1.15, 0.9, 1.05]} castShadow>
            <sphereGeometry args={[1.12, 14, 10]} />
            <meshStandardMaterial color="#0F2418" roughness={0.92} />
          </mesh>
          <mesh position={[-0.55, 3.1, 0.35]} scale={[0.9, 0.85, 0.9]} castShadow>
            <sphereGeometry args={[0.85, 12, 10]} />
            <meshStandardMaterial color="#143222" roughness={0.92} />
          </mesh>
          <mesh position={[0.58, 3.85, -0.22]} scale={[0.95, 0.85, 0.9]} castShadow>
            <sphereGeometry args={[0.9, 12, 10]} />
            <meshStandardMaterial color="#0D1F15" roughness={0.92} />
          </mesh>
        </group>
      ))}
    </group>
  );
};
