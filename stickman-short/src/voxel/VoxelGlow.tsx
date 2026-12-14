import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import type React from "react";
import { useMemo } from "react";
import type { PerspectiveCamera } from "three";
import { Interactive, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { CubeHead } from "./CubeHead";
import { makeRng } from "./rng";
import { BLOCK, Blocks, Halo, useGround, useMushroom } from "./World";

const WALK_SPEED = 1.1; // world units per second

const FollowCamera: React.FC<{ readonly targetX: number; readonly frame: number }> = ({ targetX, frame }) => {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  // Side-on tracking shot that drifts slightly, like a game camera easing behind the player.
  const sway = Math.sin(frame / 50) * 0.3;
  camera.position.set(targetX - 1.6 + sway, 2.1, 7.2);
  camera.lookAt(targetX + 0.7, 1.25, -0.8);
  return null;
};

const Mushroom: React.FC<{ readonly x: number; readonly z: number; readonly stem: number; readonly radius: number; readonly seed: number; readonly glow: string }> = ({
  x,
  z,
  stem,
  radius,
  seed,
  glow,
}) => {
  const m = useMushroom(x, z, stem, radius, seed);
  return (
    <>
      <Blocks blocks={m.stem} />
      <Blocks blocks={m.cap} glow />
      <Halo position={[m.center[0], m.center[1] + 0.3, m.center[2]]} color={glow} scale={radius * 1.6} opacity={0.45} />
      <pointLight position={[m.center[0], m.center[1] - 0.6, m.center[2]]} color={glow} intensity={14} distance={9} decay={1.5} />
    </>
  );
};

const Fireflies: React.FC<{ readonly frame: number; readonly color: string }> = ({ frame, color }) => {
  const flies = useMemo(() => {
    const rnd = makeRng(7);
    return Array.from({ length: 45 }, () => ({
      x: -6 + rnd() * 26,
      y: 0.6 + rnd() * 3,
      z: -7 + rnd() * 8,
      speed: 0.02 + rnd() * 0.03,
      offset: rnd() * Math.PI * 2,
    }));
  }, []);
  return (
    <>
      {flies.map((f, i) => {
        const t = frame * f.speed + f.offset;
        const pos: [number, number, number] = [f.x + Math.sin(t) * 0.4, f.y + Math.sin(t * 1.7) * 0.25, f.z + Math.cos(t) * 0.3];
        const twinkle = 0.45 + 0.4 * Math.sin(t * 3);
        return (
          <group key={i}>
            <mesh position={pos}>
              <boxGeometry args={[0.06, 0.06, 0.06]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
            <Halo position={pos} color={color} scale={0.5} opacity={twinkle} />
          </group>
        );
      })}
    </>
  );
};

const GrassTufts: React.FC<{ readonly ground: ReturnType<typeof useGround> }> = ({ ground }) => {
  const tufts = useMemo(() => {
    const rnd = makeRng(21);
    const out: { x: number; y: number; z: number; color: string }[] = [];
    for (let i = 0; i < 900; i++) {
      const gx = Math.round(-20 + rnd() * 76);
      const gz = Math.round(-20 + rnd() * 26);
      if (gz >= -1 && gz <= 1) continue; // keep the path clear
      if (gz > 1 && rnd() > 0.35) continue; // sparse foreground
      const base = ground.height(gx, gz) + BLOCK / 2;
      // Short tufts in front of the path so they never block the character.
      const h = gz > 1 ? 1 : 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < h; k++) {
        out.push({ x: gx * BLOCK + (rnd() - 0.5) * 0.3, y: base + 0.1 + k * 0.2, z: gz * BLOCK + (rnd() - 0.5) * 0.3, color: rnd() > 0.5 ? "#1f4a32" : "#2b5e3e" });
      }
    }
    return out;
  }, [ground]);
  return <Blocks blocks={tufts} size={0.2} castShadow={false} />;
};

const VoxelWorld: React.FC<{ readonly capGlow: string; readonly lanternColor: string; readonly fogColor: string }> = ({
  capGlow,
  lanternColor,
  fogColor,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const ground = useGround(3);
  const t = frame / fps;
  // Ease into the walk over the first half second.
  const walking = interpolate(frame, [0, 15], [0, 1], { extrapolateRight: "clamp" });
  const x = t * WALK_SPEED - 0.25 * (1 - walking);
  const phase = t * 2 * Math.PI * 1.6;

  return (
    <ThreeCanvas width={width} height={height} shadows camera={{ fov: 40, near: 0.1, far: 200 }}>
      <color attach="background" args={[fogColor]} />
      <fog attach="fog" args={[fogColor, 6, 26]} />
      <FollowCamera targetX={x} frame={frame} />
      <ambientLight color="#5a4a9a" intensity={0.55} />
      <directionalLight position={[-6, 12, 8]} color="#8fa0ff" intensity={0.7} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-20} shadow-camera-right={30} shadow-camera-top={15} shadow-camera-bottom={-15} />
      <Blocks blocks={ground.top} />
      <Blocks blocks={ground.dirt} />
      <GrassTufts ground={ground} />
      <Mushroom x={-2} z={-4.5} stem={9} radius={4.5} seed={1} glow={capGlow} />
      <Mushroom x={3.5} z={-7} stem={13} radius={5.5} seed={2} glow={capGlow} />
      <Mushroom x={7.5} z={-3.5} stem={6} radius={3} seed={3} glow={capGlow} />
      <Mushroom x={11} z={-8} stem={11} radius={5} seed={4} glow={capGlow} />
      <Mushroom x={15} z={-4.5} stem={8} radius={4} seed={5} glow={capGlow} />
      <Mushroom x={19} z={-7.5} stem={12} radius={5} seed={6} glow={capGlow} />
      <Mushroom x={9.5} z={-2.6} stem={4} radius={2.6} seed={8} glow={capGlow} />
      <Fireflies frame={frame} color="#ffd27a" />
      <CubeHead position={[x, BLOCK / 2, 0]} phase={phase} walking={walking} lanternColor={lanternColor} />
    </ThreeCanvas>
  );
};

export const VoxelGlowScene = Interactive.create({
  Component: VoxelWorld,
  layout: "absolute-fill",
  schema: {
    capGlow: { type: "color", default: "#c084ff", description: "Mushroom glow" },
    lanternColor: { type: "color", default: "#ffb347", description: "Lantern light" },
    fogColor: { type: "color", default: "#1a1433", description: "Night fog" },
  },
});

export const VoxelGlow: React.FC = () => (
  <VoxelGlowScene name="Mushroom forest walk" capGlow="#c084ff" lanternColor="#ffb347" fogColor="#1a1433" />
);
