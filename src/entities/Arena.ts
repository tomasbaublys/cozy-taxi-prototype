import * as THREE from 'three';
import type { AABB } from '../core/Collision';

interface BlockDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: number;
}

const HALF = 55;
const PALETTE = [0xe9a07a, 0x9cc9b4, 0xf2c57c, 0xb9a6d9, 0xe58b8b, 0x8fb8d8];

/** Low blocks to weave around — a slalom, a chicane and some scatter. */
const BLOCKS: BlockDef[] = [
  { x: 0, z: 16, w: 3, d: 3, h: 1.0, color: 0 },
  { x: -6, z: 26, w: 3, d: 3, h: 1.0, color: 1 },
  { x: 6, z: 36, w: 3, d: 3, h: 1.0, color: 2 },
  { x: -6, z: 46, w: 3, d: 3, h: 1.0, color: 3 },
  { x: -22, z: 4, w: 14, d: 2, h: 0.8, color: 4 },
  { x: -18, z: -14, w: 2, d: 14, h: 0.8, color: 5 },
  { x: 20, z: 8, w: 8, d: 8, h: 1.4, color: 1 },
  { x: 26, z: -20, w: 4, d: 12, h: 1.1, color: 0 },
  { x: 0, z: -26, w: 18, d: 2.5, h: 0.9, color: 2 },
  { x: -30, z: 32, w: 6, d: 6, h: 1.2, color: 3 },
  { x: 34, z: 34, w: 5, d: 5, h: 1.0, color: 4 },
  { x: -36, z: -36, w: 7, d: 4, h: 1.0, color: 5 },
];

export interface Arena {
  group: THREE.Group;
  colliders: AABB[];
}

export function buildArena(): Arena {
  const group = new THREE.Group();
  const colliders: AABB[] = [];

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF * 4, HALF * 4),
    new THREE.MeshStandardMaterial({ color: 0xe9d3b0, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const grid = new THREE.GridHelper(HALF * 2, 44, 0xc9a982, 0xd8bf9b);
  grid.position.y = 0.01;
  const gridMat = grid.material as THREE.Material;
  gridMat.transparent = true;
  gridMat.opacity = 0.55;
  group.add(grid);

  const addBlock = (b: BlockDef, colorHex: number): void => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(b.w, b.h, b.d),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.8, flatShading: true }),
    );
    mesh.position.set(b.x, b.h / 2, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    colliders.push({ minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2 });
  };

  for (const b of BLOCKS) addBlock(b, PALETTE[b.color % PALETTE.length] ?? 0xcccccc);

  // Low perimeter curbs keep the player inside the test area.
  const wallColor = 0xa98f78;
  const t = 1.5;
  addBlock({ x: 0, z: HALF, w: HALF * 2 + t * 2, d: t, h: 0.7, color: 0 }, wallColor);
  addBlock({ x: 0, z: -HALF, w: HALF * 2 + t * 2, d: t, h: 0.7, color: 0 }, wallColor);
  addBlock({ x: HALF, z: 0, w: t, d: HALF * 2, h: 0.7, color: 0 }, wallColor);
  addBlock({ x: -HALF, z: 0, w: t, d: HALF * 2, h: 0.7, color: 0 }, wallColor);

  return { group, colliders };
}
