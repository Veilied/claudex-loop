import type React from "react";
import { Halo } from "./World";

const INK = "#141218";

// Limb that swings from its top end (shoulder or hip).
const Limb: React.FC<{
  readonly position: [number, number, number];
  readonly length: number;
  readonly swing: number;
  readonly children?: React.ReactNode;
}> = ({ position, length, swing, children }) => (
  <group position={position} rotation={[0, 0, swing]}>
    <mesh position={[0, -length / 2, 0]} castShadow>
      <boxGeometry args={[0.06, length, 0.06]} />
      <meshLambertMaterial color={INK} />
    </mesh>
    {children}
  </group>
);

// Original cube-headed stick character. `phase` drives the walk cycle (radians).
export const CubeHead: React.FC<{
  readonly position: [number, number, number];
  readonly phase: number;
  readonly lanternColor: string;
  readonly walking: number; // 0 = standing, 1 = full stride
}> = ({ position, phase, lanternColor, walking }) => {
  const stride = 0.55 * walking;
  const legA = Math.sin(phase) * stride;
  const legB = -legA;
  const armSwing = -Math.sin(phase) * 0.35 * walking;
  // Body dips twice per stride, like a real step.
  const bob = Math.abs(Math.cos(phase)) * 0.06 * walking;
  const hipY = 0.95;

  return (
    <group position={position}>
      <group position={[0, bob, 0]}>
        {/* Legs */}
        <Limb position={[0, hipY, 0.08]} length={0.95} swing={legA} />
        <Limb position={[0, hipY, -0.08]} length={0.95} swing={legB} />
        {/* Torso */}
        <mesh position={[0, hipY + 0.42, 0]} castShadow>
          <boxGeometry args={[0.08, 0.85, 0.08]} />
          <meshLambertMaterial color={INK} />
        </mesh>
        {/* Back arm */}
        <Limb position={[0, hipY + 0.78, -0.1]} length={0.7} swing={-armSwing} />
        {/* Front arm holds the lantern out ahead, swinging gently */}
        <Limb position={[0, hipY + 0.78, 0.1]} length={0.5} swing={1.15 + armSwing * 0.3}>
          <group position={[0, -0.5, 0]}>
            <mesh position={[0, -0.16, 0]}>
              <boxGeometry args={[0.24, 0.26, 0.24]} />
              <meshBasicMaterial color={lanternColor} toneMapped={false} />
            </mesh>
            <mesh position={[0, -0.01, 0]}>
              <boxGeometry args={[0.28, 0.05, 0.28]} />
              <meshLambertMaterial color="#3a2a1a" />
            </mesh>
            <Halo position={[0, -0.16, 0.02]} color={lanternColor} scale={1.6} opacity={0.9} />
            <pointLight position={[0, -0.16, 0.3]} color={lanternColor} intensity={6} distance={6} decay={1.6} />
          </group>
        </Limb>
        {/* Cube head with two square eyes and a little sprout */}
        <group position={[0, hipY + 1.18, 0]} rotation={[0, 0, -0.06]}>
          <mesh castShadow>
            <boxGeometry args={[0.62, 0.62, 0.62]} />
            <meshLambertMaterial color="#ece8f2" />
          </mesh>
          <mesh position={[0.12, 0.05, 0.312]}>
            <boxGeometry args={[0.09, 0.13, 0.01]} />
            <meshBasicMaterial color={INK} />
          </mesh>
          <mesh position={[-0.12, 0.05, 0.312]}>
            <boxGeometry args={[0.09, 0.13, 0.01]} />
            <meshBasicMaterial color={INK} />
          </mesh>
          <mesh position={[0.312, 0.05, 0.12]}>
            <boxGeometry args={[0.01, 0.13, 0.09]} />
            <meshBasicMaterial color={INK} />
          </mesh>
          <mesh position={[0.312, 0.05, -0.12]}>
            <boxGeometry args={[0.01, 0.13, 0.09]} />
            <meshBasicMaterial color={INK} />
          </mesh>
          <mesh position={[0, 0.42, 0]} rotation={[0, 0, 0.2]}>
            <boxGeometry args={[0.04, 0.24, 0.04]} />
            <meshLambertMaterial color={INK} />
          </mesh>
        </group>
      </group>
    </group>
  );
};
