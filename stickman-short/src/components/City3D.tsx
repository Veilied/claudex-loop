import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import type React from "react";
import { useMemo } from "react";
import {
  CanvasTexture,
  type PerspectiveCamera,
  RepeatWrapping,
  SRGBColorSpace,
} from "three";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";

export type Shot = "street" | "overhead" | "closeup";

type Vec3 = [number, number, number];

// Camera moves for each shot: a slow push from `from` to `to`, aimed at `target`.
const SHOTS: Record<Shot, { from: Vec3; to: Vec3; target: Vec3; fov: number }> = {
  street: { from: [3.6, 1.6, 12], to: [3.4, 1.7, 7], target: [-1.5, 3.5, -30], fov: 55 },
  overhead: { from: [0, 15, 12], to: [-0.5, 14, 9], target: [-1.5, 0, -8], fov: 50 },
  closeup: { from: [3, 1.4, 3.4], to: [2.8, 1.45, 2.6], target: [9, 4, -14], fov: 45 },
};

const PALETTE = ["#f2a65a", "#e8577a", "#3d7dd8", "#8cc84b", "#ffd166", "#9b5de5", "#00bbf9", "#f15bb5"];

// Facade texture: building color with rows of dark, slightly reflective windows.
const useFacadeTexture = (color: string, width: number, height: number) =>
  useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#1f3b73";
    ctx.fillRect(28, 24, 72, 70);
    ctx.fillStyle = "rgba(120,200,255,0.55)";
    ctx.fillRect(28, 24, 72, 18);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(22, 94, 84, 8);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.repeat.set(Math.round(width / 3), Math.round(height / 3.2));
    return tex;
  }, [color, width, height]);

const Building: React.FC<{ position: Vec3; size: Vec3; color: string }> = ({ position, size, color }) => {
  const front = useFacadeTexture(color, size[2], size[1]);
  return (
    <mesh position={[position[0], size[1] / 2, position[2]]} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshLambertMaterial map={front} />
    </mesh>
  );
};

const useTileTexture = () =>
  useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#f39a4c";
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = "#c96a2a";
    ctx.fillRect(0, 0, 64, 3);
    ctx.fillRect(0, 0, 3, 64);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.repeat.set(6, 140);
    return tex;
  }, []);

const PalmTree: React.FC<{ position: Vec3; height: number }> = ({ position, height }) => (
  <group position={position}>
    <mesh position={[0, height / 2, 0]} castShadow>
      <cylinderGeometry args={[0.15, 0.25, height, 8]} />
      <meshLambertMaterial color="#8a5a35" />
    </mesh>
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <mesh
        key={i}
        position={[Math.cos((i / 6) * Math.PI * 2) * 1.1, height, Math.sin((i / 6) * Math.PI * 2) * 1.1]}
        rotation={[0, -(i / 6) * Math.PI * 2, -0.5]}
        castShadow
      >
        <boxGeometry args={[2.4, 0.08, 0.6]} />
        <meshLambertMaterial color="#2f9e44" />
      </mesh>
    ))}
  </group>
);

const Convertible: React.FC<{ position: Vec3 }> = ({ position }) => (
  <group position={position}>
    <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
      <boxGeometry args={[1.9, 0.6, 4.4]} />
      <meshLambertMaterial color="#e03131" />
    </mesh>
    <mesh position={[0, 0.9, 0.2]} castShadow>
      <boxGeometry args={[1.6, 0.25, 1.8]} />
      <meshLambertMaterial color="#f4d9b0" />
    </mesh>
    <mesh position={[0, 1.15, -0.8]} rotation={[-0.5, 0, 0]}>
      <boxGeometry args={[1.6, 0.5, 0.05]} />
      <meshLambertMaterial color="#9ad7ff" transparent opacity={0.6} />
    </mesh>
    {[
      [-0.95, 1.4],
      [0.95, 1.4],
      [-0.95, -1.4],
      [0.95, -1.4],
    ].map(([x, z]) => (
      <mesh key={`${x}${z}`} position={[x, 0.35, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.35, 0.35, 0.3, 16]} />
        <meshLambertMaterial color="#1a1a1a" />
      </mesh>
    ))}
  </group>
);

const StreetLamp: React.FC<{ position: Vec3 }> = ({ position }) => (
  <group position={position}>
    <mesh position={[0, 2.5, 0]} castShadow>
      <cylinderGeometry args={[0.08, 0.1, 5, 8]} />
      <meshLambertMaterial color="#1f5f3a" />
    </mesh>
    <mesh position={[-0.8, 5, 0]} castShadow>
      <boxGeometry args={[1.7, 0.12, 0.12]} />
      <meshLambertMaterial color="#1f5f3a" />
    </mesh>
  </group>
);

const CameraRig: React.FC<{ shot: Shot; progress: number }> = ({ shot, progress }) => {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const { from, to, target, fov } = SHOTS[shot];
  const p = from.map((v, i) => v + (to[i] - v) * progress) as Vec3;
  camera.position.set(...p);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.lookAt(...target);
  return null;
};

const Street: React.FC = () => {
  const tiles = useTileTexture();
  const right = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => ({
        z: 6 - i * 13,
        h: [12, 22, 16, 28, 14, 24, 18, 30, 15, 26][i],
        color: PALETTE[i % PALETTE.length],
      })),
    [],
  );
  const left = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => ({
        z: 2 - i * 13,
        h: [18, 14, 26, 12, 22, 16, 28, 20, 13, 25][i],
        color: PALETTE[(i + 3) % PALETTE.length],
      })),
    [],
  );

  return (
    <>
      {/* Road */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2, 0, -50]} receiveShadow>
        <planeGeometry args={[6, 160]} />
        <meshLambertMaterial color="#5b2f2a" />
      </mesh>
      {/* Lane dashes */}
      {Array.from({ length: 30 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-2, 0.01, 10 - i * 5]}>
          <planeGeometry args={[0.15, 2.2]} />
          <meshBasicMaterial color="#ffd166" />
        </mesh>
      ))}
      {/* Crosswalk */}
      {Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-4.4 + i * 0.8, 0.012, -6]} receiveShadow>
          <planeGeometry args={[0.45, 3]} />
          <meshLambertMaterial color="#fff4e0" />
        </mesh>
      ))}
      {/* Sidewalks (raised curbs) */}
      <mesh position={[4, 0.1, -50]} receiveShadow>
        <boxGeometry args={[6, 0.2, 160]} />
        <meshLambertMaterial map={tiles} />
      </mesh>
      <mesh position={[-8, 0.1, -50]} receiveShadow>
        <boxGeometry args={[6, 0.2, 160]} />
        <meshLambertMaterial map={tiles} />
      </mesh>
      {right.map((b) => (
        <Building key={`r${b.z}`} position={[11, 0, b.z]} size={[8, b.h, 12]} color={b.color} />
      ))}
      {left.map((b) => (
        <Building key={`l${b.z}`} position={[-15, 0, b.z]} size={[8, b.h, 12]} color={b.color} />
      ))}
      <PalmTree position={[6, 0.2, -10]} height={7} />
      <PalmTree position={[6, 0.2, -30]} height={8} />
      <PalmTree position={[-10, 0.2, -18]} height={7.5} />
      <PalmTree position={[-10, 0.2, -40]} height={8} />
      <StreetLamp position={[1.6, 0.2, -2]} />
      <StreetLamp position={[1.6, 0.2, -26]} />
      <Convertible position={[-0.4, 0, -12]} />
      {/* Trash can */}
      <mesh position={[5.5, 0.7, 0]} castShadow>
        <cylinderGeometry args={[0.35, 0.3, 1, 12]} />
        <meshLambertMaterial color="#2b8a3e" />
      </mesh>
    </>
  );
};

// The full 3D backdrop. Everything is driven by the current frame, so renders never flicker.
export const City3D: React.FC<{
  readonly shot: Shot;
  readonly skyColor: string;
  readonly sunColor: string;
}> = ({ shot, skyColor, sunColor }) => {
  const frame = useCurrentFrame();
  const { width, height, durationInFrames } = useVideoConfig();
  const progress = interpolate(frame, [0, durationInFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <ThreeCanvas width={width} height={height} shadows camera={{ fov: 55, near: 0.1, far: 400 }}>
      <color attach="background" args={[skyColor]} />
      <fog attach="fog" args={[skyColor, 40, 140]} />
      <CameraRig shot={shot} progress={progress} />
      <hemisphereLight args={["#ffe2c4", "#6b3fa0", 0.85]} />
      <directionalLight
        position={[-34, 16, 14]}
        color={sunColor}
        intensity={3.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-far={200}
        shadow-bias={-0.0005}
      />
      <Street />
    </ThreeCanvas>
  );
};
