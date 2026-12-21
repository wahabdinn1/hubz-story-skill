/**
 * Hubz Science Kit V2 (`HubzScienceKitV2.tsx`):
 * Reusable Lemo-Class 3D Studio Stage + Projected 2D Editorial Hairline Callouts.
 * - `StudioBackdropAndIBL3D`: radial dark-graphite sweep `scene.background`, PMREM `RoomEnvironment` IBL,
 *   3-point studio lighting + invisible studio shadow-catcher floor.
 * - `projectWorldToScreen`: pure deterministic 3D -> 2D perspective camera projection.
 * - `LemoCalloutOverlay2D`: projected SVG hairline anchor + elbow leaders + editorial monospace callouts
 *   and perspective engineering dimension bars (zero chunky 3D billboard boxes).
 */
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const _projCam = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 100);
const _projVec = new THREE.Vector3();

export function projectWorldToScreen(
  worldPos: [number, number, number],
  camPos: [number, number, number],
  camTarget: [number, number, number],
  fovDeg: number,
  width: number,
  height: number
): [number, number, number] {
  _projCam.fov = fovDeg;
  _projCam.aspect = width / Math.max(1, height);
  _projCam.near = 0.1;
  _projCam.far = 100;
  _projCam.position.set(camPos[0], camPos[1], camPos[2]);
  _projCam.up.set(0, 1, 0);
  _projCam.lookAt(camTarget[0], camTarget[1], camTarget[2]);
  _projCam.updateProjectionMatrix();
  _projCam.updateMatrixWorld(true);

  _projVec.set(worldPos[0], worldPos[1], worldPos[2]).project(_projCam);
  const sx = (_projVec.x * 0.5 + 0.5) * width;
  const sy = (-_projVec.y * 0.5 + 0.5) * height;
  return [sx, sy, _projVec.z];
}

export interface StudioBackdropAndIBL3DProps {
  floorY?: number;
  envIntensity?: number;
  keyPos?: [number, number, number];
  keyIntensity?: number;
  rimPos?: [number, number, number];
  rimIntensity?: number;
  shadowOpacity?: number;
}

export const StudioBackdropAndIBL3D: React.FC<StudioBackdropAndIBL3DProps> = ({
  floorY = 0,
  envIntensity = 0.50,
  keyPos = [4.5, 7.5, 5.2],
  keyIntensity = 1.9,
  rimPos = [-5.5, 4.8, -5.0],
  rimIntensity = 1.1,
  shadowOpacity = 0.35,
}) => {
  const { gl, scene } = useThree();

  const bgTex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 910;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(256, 405, 36, 256, 455, 620);
    grad.addColorStop(0, "#4A5262");
    grad.addColorStop(0.46, "#272C37");
    grad.addColorStop(1, "#0B0E14");
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    const prevBg = scene.background;
    const prevEnv = scene.environment;
    const prevEnvInt = scene.environmentIntensity;
    const prevTM = gl.toneMapping;
    const prevTME = gl.toneMappingExposure;

    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.0;

    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();

    scene.background = bgTex;
    scene.environment = envRT.texture;
    scene.environmentIntensity = envIntensity;

    return () => {
      scene.background = prevBg;
      scene.environment = prevEnv;
      scene.environmentIntensity = prevEnvInt;
      gl.toneMapping = prevTM;
      gl.toneMappingExposure = prevTME;
      envRT.dispose();
      bgTex.dispose();
    };
  }, [bgTex, envIntensity, gl, scene]);

  return (
    <>
      <directionalLight
        position={keyPos}
        intensity={keyIntensity}
        color="#FFF2E2"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={24}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-normalBias={0.02}
        shadow-bias={-0.0002}
      />
      <directionalLight position={rimPos} intensity={rimIntensity} color="#CBE2FF" />
      <hemisphereLight args={["#C9D8EE", "#161B26", 0.22]} />

      {/* Invisible studio sweep floor catching soft contact shadows over radial backdrop */}
      <mesh position={[0, floorY, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 18]} />
        <shadowMaterial transparent opacity={shadowOpacity} />
      </mesh>
    </>
  );
};

export interface ScienceCalloutSpec {
  id: string;
  index: string;
  title: string;
  spec: string;
  worldAnchor: [number, number, number];
  labelX: number;
  labelY: number;
  align?: "left" | "right";
}

export interface ScienceDimensionSpec {
  id: string;
  worldA: [number, number, number];
  worldB: [number, number, number];
  offsetPx: [number, number];
  label: string;
  sub?: string;
}

export interface LemoCalloutOverlay2DProps {
  width: number;
  height: number;
  camPos: [number, number, number];
  camTarget: [number, number, number];
  fovDeg: number;
  callouts: ScienceCalloutSpec[];
  dimensions?: ScienceDimensionSpec[];
  kickerTop?: string;
  kickerSub?: string;
  bottomDisclaimer?: string;
  accentColor?: string;
  reveal?: number;
}

export const LemoCalloutOverlay2D: React.FC<LemoCalloutOverlay2DProps> = ({
  width,
  height,
  camPos,
  camTarget,
  fovDeg,
  callouts,
  dimensions = [],
  kickerTop,
  kickerSub,
  bottomDisclaimer,
  accentColor = "#FF6B3D",
  reveal = 1,
}) => {
  const k = Math.max(0, Math.min(1, reveal));
  const projectedCallouts = callouts.map((c) => {
    const [ax, ay] = projectWorldToScreen(c.worldAnchor, camPos, camTarget, fovDeg, width, height);
    const align = c.align ?? "left";
    const dir = align === "left" ? 1 : -1;
    const elbowX = c.labelX - dir * 32;
    const endX = c.labelX - dir * 10;
    return { ...c, ax, ay, align, elbowX, endX };
  });

  const projectedDims = dimensions.map((d) => {
    const [ax0, ay0] = projectWorldToScreen(d.worldA, camPos, camTarget, fovDeg, width, height);
    const [bx0, by0] = projectWorldToScreen(d.worldB, camPos, camTarget, fovDeg, width, height);
    const ax = ax0 + d.offsetPx[0];
    const ay = ay0 + d.offsetPx[1];
    const bx = bx0 + d.offsetPx[0];
    const by = by0 + d.offsetPx[1];
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const angDeg = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
    return { ...d, ax0, ay0, bx0, by0, ax, ay, bx, by, mx, my, angDeg };
  });

  const monoFont = "'JetBrains Mono', 'Cascadia Mono', Consolas, monospace";
  const sansFont = "'Inter', 'Segoe UI', system-ui, sans-serif";

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity: k,
        fontFamily: sansFont,
      }}
    >
      {/* Top Minimal Editorial Kicker */}
      {kickerTop && (
        <div
          style={{
            position: "absolute",
            top: 84,
            left: 56,
            right: 56,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 6,
            textShadow: "0 2px 12px rgba(0,0,0,0.85)",
          }}
        >
          <span
            style={{
              fontFamily: monoFont,
              fontSize: 18,
              letterSpacing: "0.18em",
              color: accentColor,
              fontWeight: 700,
              textTransform: "uppercase",
            }}
          >
            {kickerTop}
          </span>
          {kickerSub && (
            <span
              style={{
                fontSize: 32,
                fontWeight: 800,
                letterSpacing: "0.02em",
                color: "#F1EFE9",
              }}
            >
              {kickerSub}
            </span>
          )}
        </div>
      )}

      {/* Projected 3D -> 2D Hairline Leaders & Perspective Dimension Lines */}
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", inset: 0, overflow: "visible" }}
      >
        {projectedCallouts.map((c) => (
          <g key={c.id}>
            <circle cx={c.ax} cy={c.ay} r={10} fill="none" stroke="rgba(241,239,233,0.34)" strokeWidth={1.3} />
            <circle cx={c.ax} cy={c.ay} r={4.2} fill="#F1EFE9" />
            <polyline
              points={`${c.ax.toFixed(1)},${c.ay.toFixed(1)} ${c.elbowX.toFixed(1)},${c.labelY.toFixed(1)} ${c.endX.toFixed(1)},${c.labelY.toFixed(1)}`}
              fill="none"
              stroke="rgba(241,239,233,0.78)"
              strokeWidth={1.7}
              strokeLinejoin="round"
            />
          </g>
        ))}

        {projectedDims.map((d) => (
          <g key={d.id}>
            <line
              x1={d.ax0}
              y1={d.ay0}
              x2={d.ax}
              y2={d.ay}
              stroke={accentColor}
              strokeWidth={1.2}
              strokeDasharray="4 4"
              opacity={0.75}
            />
            <line
              x1={d.bx0}
              y1={d.by0}
              x2={d.bx}
              y2={d.by}
              stroke={accentColor}
              strokeWidth={1.2}
              strokeDasharray="4 4"
              opacity={0.75}
            />
            <line x1={d.ax} y1={d.ay} x2={d.bx} y2={d.by} stroke={accentColor} strokeWidth={1.9} />
            {[
              [d.ax, d.ay],
              [d.bx, d.by],
            ].map(([px, py], i) => (
              <line
                key={i}
                x1={px - 7}
                y1={py + 7}
                x2={px + 7}
                y2={py - 7}
                stroke={accentColor}
                strokeWidth={2}
              />
            ))}
          </g>
        ))}
      </svg>

      {/* Editorial Monospace + Sans Annotations */}
      {projectedCallouts.map((c) => (
        <div
          key={c.id}
          style={{
            position: "absolute",
            top: c.labelY - 26,
            left: c.align === "left" ? c.labelX : undefined,
            right: c.align === "right" ? width - c.labelX : undefined,
            textAlign: c.align,
            textShadow: "0 2px 10px rgba(0,0,0,0.92)",
            maxWidth: 400,
          }}
        >
          <div style={{ display: "inline-flex", alignItems: "baseline", gap: 10 }}>
            {c.align === "left" && (
              <span style={{ fontFamily: monoFont, fontSize: 18, fontWeight: 700, color: accentColor }}>
                {c.index}
              </span>
            )}
            <span style={{ fontSize: 27, fontWeight: 700, color: "#F8FAFC", letterSpacing: "-0.01em" }}>
              {c.title}
            </span>
            {c.align === "right" && (
              <span style={{ fontFamily: monoFont, fontSize: 18, fontWeight: 700, color: accentColor }}>
                {c.index}
              </span>
            )}
          </div>
          <div
            style={{
              fontFamily: monoFont,
              fontSize: 17,
              color: "rgba(226,232,240,0.74)",
              marginTop: 2,
              paddingLeft: c.align === "left" ? 30 : 0,
              paddingRight: c.align === "right" ? 30 : 0,
            }}
          >
            {c.spec}
          </div>
        </div>
      ))}

      {/* Dimension Labels */}
      {projectedDims.map((d) => (
        <div
          key={d.id}
          style={{
            position: "absolute",
            left: d.mx,
            top: d.my,
            transform: "translate(18%, -50%)",
            backgroundColor: "rgba(11,15,24,0.88)",
            border: `1px solid ${accentColor}`,
            borderRadius: 4,
            padding: "4px 10px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <span style={{ fontFamily: monoFont, fontSize: 20, fontWeight: 700, color: "#F8FAFC" }}>{d.label}</span>
          {d.sub && (
            <span style={{ fontFamily: monoFont, fontSize: 13, color: "rgba(226,232,240,0.72)" }}>{d.sub}</span>
          )}
        </div>
      ))}

      {/* Subtle Bottom Scale Micro-Disclaimer */}
      {bottomDisclaimer && (
        <div
          style={{
            position: "absolute",
            bottom: 396,
            left: 56,
            right: 56,
            textAlign: "center",
            fontFamily: monoFont,
            fontSize: 15,
            letterSpacing: "0.14em",
            color: "rgba(226,232,240,0.58)",
            textTransform: "uppercase",
          }}
        >
          {bottomDisclaimer}
        </div>
      )}
    </div>
  );
};
