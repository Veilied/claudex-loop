import type React from "react";
import { useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  type InstancedMesh,
  Object3D,
  SRGBColorSpace,
} from "three";
import { makeRng } from "./rng";

export const BLOCK = 0.5;

type Block = { x: number; y: number; z: number; color: string };

// Draws many same-sized cubes in one draw call. Positions are static; set once.
export const Blocks: React.FC<{
  readonly blocks: Block[];
  readonly size?: number;
  readonly glow?: boolean;
  readonly castShadow?: boolean;
}> = ({ blocks, size = BLOCK, glow = false, castShadow = true }) => {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new Object3D();
    const c = new Color();
    blocks.forEach((b, i) => {
      o.position.set(b.x, b.y, b.z);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.set(b.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [blocks]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, blocks.length]} castShadow={castShadow} receiveShadow>
      <boxGeometry args={[size, size, size]} />
      {/* Glowing blocks ignore lighting so they read as light sources. */}
      {glow ? (
        <meshBasicMaterial toneMapped={false} />
      ) : (
        <meshLambertMaterial />
      )}
    </instancedMesh>
  );
};

// Soft additive glow sprite, used for mushroom caps, lantern and fireflies.
let haloTexture: CanvasTexture | null = null;
const getHalo = () => {
  if (haloTexture) return haloTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  haloTexture = new CanvasTexture(canvas);
  haloTexture.colorSpace = SRGBColorSpace;
  return haloTexture;
};

export const Halo: React.FC<{
  readonly position: [number, number, number];
  readonly color: string;
  readonly scale: number;
  readonly opacity?: number;
}> = ({ position, color, scale, opacity = 0.8 }) => (
  <sprite position={position} scale={[scale, scale, scale]}>
    <spriteMaterial map={getHalo()} color={color} transparent opacity={opacity} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
  </sprite>
);

// Uneven grass-block ground with dirt sides showing where it steps.
export const useGround = (seed: number) =>
  useMemo(() => {
    const rnd = makeRng(seed);
    const top: Block[] = [];
    const dirt: Block[] = [];
    const height = (x: number, z: number) =>
      Math.max(0, Math.round(Math.sin(x * 0.35) * 0.8 + Math.cos(z * 0.5 + x * 0.1) * 0.7 + (z < -3 ? 1 : 0)));
    for (let x = -24; x <= 60; x++) {
      for (let z = -22; z <= 16; z++) {
        // Keep the walking path flat.
        const onPath = z >= -1 && z <= 1;
        const h = onPath ? 0 : height(x, z);
        const shade = rnd();
        top.push({
          x: x * BLOCK,
          y: h * BLOCK,
          z: z * BLOCK,
          color: onPath ? (shade > 0.5 ? "#3c3a4a" : "#46424f") : shade > 0.6 ? "#2f5a3a" : shade > 0.3 ? "#2a4f35" : "#335f3f",
        });
        for (let y = 0; y < h; y++) {
          dirt.push({ x: x * BLOCK, y: y * BLOCK, z: z * BLOCK, color: rnd() > 0.5 ? "#4a3326" : "#3f2b20" });
        }
      }
    }
    return { top, dirt, height: (x: number, z: number) => ((z >= -1 && z <= 1) ? 0 : height(x, z)) * BLOCK };
  }, [seed]);

// A giant mushroom built from blocks: pale stem, wide glowing cap with lighter spots.
export const useMushroom = (cx: number, cz: number, stemBlocks: number, radius: number, seed: number) =>
  useMemo(() => {
    const rnd = makeRng(seed);
    const stem: Block[] = [];
    const cap: Block[] = [];
    for (let y = 1; y <= stemBlocks; y++) {
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        stem.push({ x: cx + dx * BLOCK, y: y * BLOCK, z: cz + dz * BLOCK, color: rnd() > 0.5 ? "#cbb8e8" : "#b9a4da" });
      }
    }
    const capY = (stemBlocks + 1) * BLOCK;
    for (let layer = 0; layer < 2; layer++) {
      const r = radius - layer * 1.5;
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r) + 1; dx++) {
        for (let dz = -Math.ceil(r); dz <= Math.ceil(r) + 1; dz++) {
          const d = Math.hypot(dx - 0.5, dz - 0.5);
          if (d > r) continue;
          const spot = layer === 1 && rnd() > 0.82;
          cap.push({
            x: cx + dx * BLOCK,
            y: capY + layer * BLOCK,
            z: cz + dz * BLOCK,
            color: spot ? "#f3d9ff" : d > r - 1 ? "#7b3fd1" : "#9b5cf0",
          });
        }
      }
    }
    return { stem, cap, capY, center: [cx + BLOCK / 2, capY, cz + BLOCK / 2] as [number, number, number] };
  }, [cx, cz, stemBlocks, radius, seed]);
