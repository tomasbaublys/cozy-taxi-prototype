import * as THREE from 'three';
import { assets } from '../core/Assets';
import type { AABB } from '../core/Collision';
import { Fader } from '../core/Fade';
import { type Placed, buildInstances } from '../core/Instancing';
import { Chickens, type Threat } from './Chickens';
import { backdropPlacements, ringPlacements } from './Decor';
import { windify } from '../core/Wind';
import { buildGround } from './Ground';
import { EXTRA_PLANTS, GARDENS, HALF, HEDGES, HEN_FLOCKS, PIG_HERD, ROADS, START_COTTAGE, flowerPatches, inWater, plantGroves, waterZones } from './Layout';
import { checkLayout } from './LayoutCheck';
import { BOUND_CORNER, BOUND_INNER, gardenPlacements, paintGround, perimeterWall } from './Nature';
import { Pond } from './Pond';
import { SoftScenery } from './SoftScenery';
import { buildLandmarks } from './Landmarks';
import { Pigs } from './Pigs';
import { buildTown } from './Town';
import { SPOTS, type Spot, lotBox } from '../game/RideSpots';

/** What stands on a block. The block itself (footprint) is the collider. */
export type BlockKind = 'house' | 'shop' | 'row' | 'garage' | 'curb' | 'landmark';

export interface BlockDef {
  /** Centre and world footprint (w along X, d along Z). */
  x: number; z: number; w: number; d: number; h: number;
  color: number;
  kind: BlockKind;
  /** Landmark: the stop it belongs to (model id, yaw). */
  spot?: Spot;
}

/** Low plants that sway in the wind (fences, veg patches and props stay still). */
const SWAY = new Set(['Bush', 'Hedge', 'Reeds', 'Flowers_A', 'Flowers_B', 'FlowerBed']);

const PALETTE = [0xe9a07a, 0x9cc9b4, 0xf2c57c, 0xb9a6d9, 0xe58b8b, 0x8fb8d8];

/** Buildings to weave around — a slalom of cottages, a chicane and some scatter. */
const BLOCKS: BlockDef[] = [
  { x: 5.5, z: 22, w: 3, d: 3, h: 1.0, color: 0, kind: 'house' },
  { x: -6, z: 26, w: 3, d: 3, h: 1.0, color: 1, kind: 'house' },
  { x: 6, z: 36, w: 3, d: 3, h: 1.0, color: 2, kind: 'house' },
  { x: -6, z: 46, w: 3, d: 3, h: 1.0, color: 3, kind: 'house' },
  { x: 20, z: 8, w: 8, d: 8, h: 1.4, color: 1, kind: 'shop' },
  { x: 26, z: -20, w: 4, d: 12, h: 1.1, color: 0, kind: 'garage' },
  { x: -30, z: 32, w: 6, d: 6, h: 1.2, color: 3, kind: 'shop' },
  { x: 34, z: 34, w: 5, d: 5, h: 1.0, color: 4, kind: 'shop' },
  { x: -36, z: -36, w: 7, d: 4, h: 1.0, color: 5, kind: 'row' },
  // Named landmarks: every stop's building, on the roadside behind its stop.
  ...SPOTS.map((spot, i): BlockDef => {
    const b = lotBox(spot);
    return { x: spot.lot.x, z: spot.lot.z, w: b.maxX - b.minX, d: b.maxZ - b.minZ, h: 2.5, color: i, kind: 'landmark', spot };
  }),
  // Cottage in the opening frame (inside the start garden).
  { x: START_COTTAGE.x, z: START_COTTAGE.z, w: 3, d: 3, h: 1.0, color: 0, kind: 'house' },
];

/** Lot the garage workshop stands on (its SHOP sign is animated by Garage.ts). */
export const GARAGE_LOT = BLOCKS.find((b) => b.kind === 'garage') ?? BLOCKS[0]!;

const box = (b: { x: number; z: number; w: number; d: number }): AABB =>
  ({ minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2 });

export interface Arena {
  group: THREE.Group;
  /** Solid only: buildings, the garage and the perimeter wall (with rounded corners). */
  colliders: AABB[];
  /** Drive-through trees, bushes, flowers, fences, veg patches, reeds. */
  soft: SoftScenery;
  inWater: (x: number, z: number) => boolean;
  /** Tree canopies the wind can shake leaves from. */
  trees: { x: number; z: number; top: number }[];
  /** Water, ducks, chickens and the occlusion fade. `targets` = points that must stay visible. */
  update(dt: number, camera: THREE.Camera, targets: readonly THREE.Vector3[], threats: readonly Threat[]): void;
}

export function buildArena(): Arena {
  const group = new THREE.Group();
  const t = 1.5;
  const curbs: BlockDef[] = [
    { x: 0, z: HALF, w: HALF * 2 + t * 2, d: t, h: 0.7, color: 0, kind: 'curb' },
    { x: 0, z: -HALF, w: HALF * 2 + t * 2, d: t, h: 0.7, color: 0, kind: 'curb' },
    { x: HALF, z: 0, w: t, d: HALF * 2, h: 0.7, color: 0, kind: 'curb' },
    { x: -HALF, z: 0, w: t, d: HALF * 2, h: 0.7, color: 0, kind: 'curb' },
  ];

  // --- Colliders: buildings + perimeter only (identical with or without art). ---
  const blockBoxes = [...BLOCKS, ...curbs].map(box);
  // Rounded inner corners so the cab slides round them instead of wedging in.
  const c = BOUND_INNER - BOUND_CORNER;
  const o = HALF + t;
  const corners: AABB[] = ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).map(([sx, sz]) => ({
    minX: sx > 0 ? c : -o, maxX: sx > 0 ? o : -c, minZ: sz > 0 ? c : -o, maxZ: sz > 0 ? o : -c,
    corner: { x: sx * c, z: sz * c, r: BOUND_CORNER },
  }));
  const colliders: AABB[] = [...blockBoxes, ...corners];
  // Plants, gardens and water are drive-through, but still kept off roads / zones / spawn.
  const water = waterZones();
  const nature = [...GARDENS.map((g) => g.rect), ...HEDGES];
  const extraBoxes = EXTRA_PLANTS.map((p) => ({ minX: p.x - p.half, maxX: p.x + p.half, minZ: p.z - p.half, maxZ: p.z + p.half }));
  const plants = [...EXTRA_PLANTS, ...plantGroves([...blockBoxes, ...nature, ...water, ...extraBoxes])];
  const plantBoxes = plants.map((p) => ({ minX: p.x - p.half, maxX: p.x + p.half, minZ: p.z - p.half, maxZ: p.z + p.half }));
  if (import.meta.env.DEV) {
    const problems = checkLayout([...nature, ...plantBoxes], blockBoxes, []);
    if (problems.length) console.warn(`[layout] ${problems.length} problem(s):\n${problems.join('\n')}`);
    else console.info(`[layout] OK: ${colliders.length} solid colliders, ${plants.length} soft trees/bushes`);
  }

  // --- Visuals ---
  const houses = blockBoxes.slice(0, BLOCKS.length).filter((_, i) => BLOCKS[i]?.kind === 'house');
  const flowers = flowerPatches([...blockBoxes, ...nature]);
  const ring = ringPlacements(HALF);
  const ringTrees = ring.filter((p) => p.name.startsWith('Tree'));
  group.add(buildGround(HALF, ROADS, (p) => paintGround(p, flowers, [...plants, ...ringTrees])));

  const fader = assets.palette ? new Fader(assets.palette) : null;
  // Trees fade like buildings and sway in the wind; low plants only sway.
  const plantFader = assets.palette ? new Fader(assets.palette, true) : null;
  const windMat = assets.palette ? windify(assets.palette.clone(), 'plain') : undefined;
  const decor: Placed[] = ring.filter((p) => !p.name.startsWith('Tree'));
  const town = fader ? buildTown(BLOCKS, decor, fader) : null;
  if (town) group.add(town);
  const landmarks = fader ? buildLandmarks(fader) : null;
  if (landmarks) group.add(landmarks.group);
  const greybox = town ? [] : BLOCKS.filter((b) => b.kind !== 'landmark');
  if (!landmarks) greybox.push(...BLOCKS.filter((b) => b.kind === 'landmark'));
  if (!assets.has('StoneWall')) greybox.push(...curbs);
  for (const b of greybox) {
    group.add(greyBlock(b, b.kind === 'curb' ? 0xa98f78 : (PALETTE[b.color % PALETTE.length] ?? 0xcccccc)));
  }

  const pond = new Pond(decor);
  group.add(pond.root);
  const soft = new SoftScenery();
  group.add(buildInstances([...plants, ...ringTrees], { fader: plantFader, castShadow: true, onInstance: soft.register }));
  const low = [...gardenPlacements(houses), ...HEDGES.flatMap(hedgeRun), ...flowers, ...decor];
  const sways = (p: Placed): boolean => SWAY.has(p.name);
  group.add(buildInstances(low.filter(sways), { castShadow: false, onInstance: soft.register, ...(windMat ? { material: windMat } : {}) }));
  group.add(buildInstances(low.filter((p) => !sways(p)), { castShadow: false, onInstance: soft.register }));
  group.add(buildInstances(backdropPlacements(HALF), { castShadow: false }));
  group.add(buildInstances(perimeterWall(), { castShadow: false }));

  const hens = new Chickens([
    ...HEN_FLOCKS,
    ...GARDENS.map((g) => ({ x: 0, z: 0, r: 0, n: g.hens, rect: g.rect })),
  ]);
  group.add(hens.root);
  const pigs = new Pigs(PIG_HERD);
  group.add(pigs.root);

  return {
    group,
    colliders,
    soft,
    inWater,
    trees: [...plants, ...ringTrees].filter((p) => p.name.startsWith('Tree')).map((p) => ({ x: p.x, z: p.z, top: 3 * p.s })),
    update(dt, camera, targets, threats) {
      soft.update(dt);
      pond.update(dt, threats);
      hens.update(dt, threats, colliders);
      pigs.update(dt, threats);
      landmarks?.update(dt);
      fader?.update(dt, camera, targets);
      plantFader?.update(dt, camera, targets);
    },
  };
}

/** A hedge collider box drawn as 2 m hedge segments along its long side. */
function hedgeRun(b: AABB): Placed[] {
  const w = b.maxX - b.minX;
  const d = b.maxZ - b.minZ;
  const alongX = w >= d;
  const len = alongX ? w : d;
  const n = Math.max(1, Math.round(len / 2));
  return Array.from({ length: n }, (_, i): Placed => {
    const t = -len / 2 + (len / n) * (i + 0.5);
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    return {
      name: 'Hedge', x: alongX ? cx + t : cx, z: alongX ? cz : cz + t,
      rotY: alongX ? 0 : Math.PI / 2, s: 1, sx: len / n / 2, sz: (alongX ? d : w) / 0.8,
    };
  });
}

function greyBlock(b: BlockDef, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(b.w, b.h, b.d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true }),
  );
  mesh.position.set(b.x, b.h / 2, b.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
