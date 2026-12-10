import type { AABB } from '../core/Collision';
import { distToBox, distToPolyline, rng } from '../core/MathUtils';
import { GARAGE_POS, GARAGE_RADIUS } from '../game/GarageZone';
import { ZONE_RADIUS } from '../game/RideManager';
import { FIRST_SPOT, SPOTS } from '../game/RideSpots';

/**
 * Cosy-town layout as plain data, independent of whether the art loads. Only buildings, the
 * garage and the perimeter are solid; plants, fences and water are drive-through.
 */
/** Map half-size: the town sits in the middle, countryside stops out near the corners. */
export const HALF = 80;

export interface RoadDef {
  /** Center line start / end (axis-aligned). */
  x0: number; z0: number; x1: number; z1: number;
  width: number;
  /** Town roads are asphalt; countryside lanes are gravel (no centre line). */
  surface?: 'asphalt' | 'gravel';
}
/** Ring road through the countryside stops (inside the wall's rounded corners). */
export const RING = 66;
export const ROADS: readonly RoadDef[] = [
  { x0: 12, z0: -HALF, x1: 12, z1: HALF, width: 7 },
  { x0: -HALF, z0: -6, x1: HALF, z1: -6, width: 7 },
  // Cottage Lane: the cab starts parked on it at the taxi stand, beside the player's cottage.
  { x0: -0.5, z0: -6, x1: -0.5, z1: RING, width: 5 },
  { x0: -RING, z0: RING, x1: RING, z1: RING, width: 5, surface: 'gravel' },
  { x0: -RING, z0: -RING, x1: RING, z1: -RING, width: 5, surface: 'gravel' },
  { x0: RING, z0: -RING, x1: RING, z1: RING, width: 5, surface: 'gravel' },
  { x0: -RING, z0: -RING, x1: -RING, z1: RING, width: 5, surface: 'gravel' },
];
/** Taxi stand on the lane's east shoulder just ahead of the driver door, in the opening frame. */
export const TAXI_STAND = { x: 2.55, z: 2.8, rotY: Math.PI / 2 };
/** Round cobbled town square over the main crossroads (painted; clear of the start garden). */
export const TOWN_SQUARE = { x: 12, z: -6, half: 6.2, r: 6.2 };
export const ROAD_RECTS: readonly AABB[] = ROADS.map((r) => ({
  minX: Math.min(r.x0, r.x1) - (r.x0 === r.x1 ? r.width / 2 : 0),
  maxX: Math.max(r.x0, r.x1) + (r.x0 === r.x1 ? r.width / 2 : 0),
  minZ: Math.min(r.z0, r.z1) - (r.z0 === r.z1 ? r.width / 2 : 0),
  maxZ: Math.max(r.z0, r.z1) + (r.z0 === r.z1 ? r.width / 2 : 0),
}));

/**
 * Animals (hens, pigs) never stand on a road: pushes the point out of every road strip (plus a
 * margin) through its nearest edge. Returns true if it moved.
 */
export function keepOffRoad(p: { x: number; z: number }, pad = 0.7): boolean {
  let moved = false;
  for (const r of ROAD_RECTS) {
    const minX = r.minX - pad;
    const maxX = r.maxX + pad;
    const minZ = r.minZ - pad;
    const maxZ = r.maxZ + pad;
    if (p.x <= minX || p.x >= maxX || p.z <= minZ || p.z >= maxZ) continue;
    const exits = [p.x - minX, maxX - p.x, p.z - minZ, maxZ - p.z];
    const k = exits.indexOf(Math.min(...exits));
    if (k === 0) p.x = minX; else if (k === 1) p.x = maxX; else if (k === 2) p.z = minZ; else p.z = maxZ;
    moved = true;
  }
  return moved;
}

/** Every pickup / drop-off zone plus the garage pad: must stay collider-free. */
export const ZONES = [...SPOTS, FIRST_SPOT].map((s) => ({ x: s.x, z: s.z, r: ZONE_RADIUS }))
  .concat([{ x: GARAGE_POS.x, z: GARAGE_POS.z, r: GARAGE_RADIUS }]);
/** Cab spawn, player spawn and the walk to the driver door. */
export const SPAWN_CLEAR: AABB = { minX: -2.5, maxX: 2.9, minZ: -11, maxZ: 2.9 };

/** A placed visual (no collider of its own). */
export interface Item { name: string; x: number; z: number; rotY: number; s: number }

export interface Garden {
  rect: AABB;
  /** Gap in the front (-Z) fence, where the dirt path starts. */
  gateX: number;
  items: Item[];
  hens: number;
}
const it = (name: string, x: number, z: number, rotY = 0, s = 1): Item => ({ name, x, z, rotY, s });
const rect = (minX: number, maxX: number, minZ: number, maxZ: number): AABB => ({ minX, maxX, minZ, maxZ });

/** Start-garden cottage (added to the arena blocks so it is a normal house). */
export const START_COTTAGE = { x: 6, z: 6.5 };
export const GARDENS: readonly Garden[] = [
  // In the opening frame, right beside the cab (screen-left): veg patches, flowers, a tree, hens.
  { rect: rect(3.2, 7.5, -1.5, 8), gateX: 4.2, hens: 4,
    // Contents packed into the strip the portrait spawn frame shows (x 3.2..5.7).
    items: [it('VegPatch', 4.7, -0.3), it('VegPatch', 4.7, 1.1), it('FlowerBed', 3.75, 2.9, Math.PI / 2),
      it('Tree_Round', 5.3, 3.7, 0.6, 0.75), it('Bush', 6.9, -0.8, 0, 0.8)] },
  { rect: rect(3, 7.5, 14.5, 20.5), gateX: 5, hens: 2,
    items: [it('VegPatch', 5.25, 19.4), it('FlowerBed', 5.25, 17.4)] },
  { rect: rect(-12, -7.5, 24, 29), gateX: -9, hens: 3,
    items: [it('VegPatch', -9.75, 27.9), it('VegPatch', -9.75, 26.6), it('FlowerBed', -11.4, 25.3, Math.PI / 2)] },
  { rect: rect(3, 7.5, 29.5, 34.5), gateX: 5, hens: 2,
    items: [it('VegPatch', 5.25, 33.4), it('FlowerBed', 4.1, 31.2), it('Bush', 6.8, 30.9, 1, 0.8)] },
  { rect: rect(-12, -7.5, 44, 49), gateX: -9, hens: 3,
    items: [it('VegPatch', -9.75, 47.9), it('VegPatch', -9.75, 46.6), it('Tree_Round', -11.2, 45, 0, 0.7)] },
];

/** Free-range hens (outside gardens): home centre + radius. */
export const HEN_FLOCKS = [
  { x: -5, z: 3.6, r: 1, n: 4 }, // on the grass front-right of the cab: the first drive startles them
  { x: -6.2, z: 19.5, r: 1.8, n: 3 },
  { x: -15, z: 40, r: 2.5, n: 3 },
  { x: -46.5, z: 73.5, r: 2.2, n: 3 }, // beside the Farm
  { x: 61.2, z: -55.5, r: 1.2, n: 2 }, // beside the Mill
];

/** Pigs beside the Farm: they wander, snort and scatter like the hens. */
export const PIG_HERD = { x: -64.5, z: 74, r: 2.4, n: 4 };

export interface Ellipse { x: number; z: number; rx: number; rz: number }
export const POND = {
  upper: { x: -41, z: 4.5, rx: 6, rz: 4 } as Ellipse,
  lower: { x: -41, z: -14.9, rx: 4, rz: 2.8 } as Ellipse,
  streamX: -41,
  streamW: 2.4,
  bridge: { x: -41, z: -6, length: 4.2 },
};

export const HEDGES: readonly AABB[] = [
  rect(-33, -27, 35, 35.8), // behind the west shop
  rect(31.5, 36.5, 36.5, 37.3), // behind the east shop
  rect(16.5, 24, 12, 12.8), // behind the shop by the garage
];

export const PATHS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[4.2, -1.5], [4.4, -2.5]],
  [[-33, -2.5], [-33.5, 2], [-34, 7.5], [-37, 10.5], [-42, 11], [-47, 9.5], [-49.5, 5], [-48.5, 0.5], [-46, -2.5]],
  [[-9, 24], [-11, 20], [-14, 16], [-15, 11], [-15, 5]],
  [[-9, 44], [-12, 40], [-13, 34], [-10.5, 29.2]],
  [[5, 29.5], [3.6, 28.2], [2.2, 28]],
  [[5, 14.5], [3.6, 12.8], [2.2, 12.5]],
  [[-31, 15], [-27, 20], [-24, 26], [-25, 31]],
];

/** Water footprint as boxes (keeps trees / flowers off it); the water itself is drivable. */
export function waterZones(): AABB[] {
  const out: AABB[] = [];
  for (const e of [POND.upper, POND.lower]) {
    for (const [kx, kz] of [[0.85, 0.5], [0.6, 0.78], [0.35, 0.93]] as const) {
      out.push(rect(e.x - e.rx * kx, e.x + e.rx * kx, e.z - e.rz * kz, e.z + e.rz * kz));
    }
  }
  const sx = POND.streamX;
  const road = ROAD_RECTS[1] ?? rect(0, 0, 0, 0);
  out.push(rect(sx - 1, sx + 1, road.maxZ + 0.45, POND.upper.z));
  out.push(rect(sx - 1, sx + 1, POND.lower.z, road.minZ - 0.45));
  return out;
}

/** Is this point in the ponds or the stream (the bridge deck is dry)? */
export function inWater(x: number, z: number): boolean {
  const road = ROAD_RECTS[1];
  if (road && z > road.minZ && z < road.maxZ) return false;
  if (inEllipse(x, z, POND.upper, -0.2) || inEllipse(x, z, POND.lower, -0.2)) return true;
  return Math.abs(x - POND.streamX) < POND.streamW / 2 && z > POND.lower.z && z < POND.upper.z;
}

/** Tree / bush with its footprint (used for spacing only: the cab drives through plants). */
export interface Plant extends Item { half: number }
/** Hand-placed plants (the opening frame); the groves fill in around everything else. */
export const EXTRA_PLANTS: readonly Plant[] = [
  { name: 'Tree_Round', x: -7, z: 1.6, rotY: 1.2, s: 1, half: 0.75 },
];
const PLANT_HALF: Record<string, number> = { Tree_Round: 0.75, Tree_Pine: 0.8, Tree_Oval: 0.6, Bush: 0.6 };
/** Minimum gap between colliders so the cab (r = 1 m) can never wedge between two. */
export const MIN_GAP = 2.6;

function inEllipse(x: number, z: number, e: Ellipse, grow: number): boolean {
  return ((x - e.x) / (e.rx + grow)) ** 2 + ((z - e.z) / (e.rz + grow)) ** 2 < 1;
}

/** Can a plant of half-size h stand here without touching gameplay space? */
export function plantFits(x: number, z: number, h: number, blocked: readonly AABB[]): boolean {
  const edge = HALF - 0.75 - h - MIN_GAP;
  if (Math.abs(x) > edge || Math.abs(z) > edge) return false;
  for (const r of ROAD_RECTS) if (distToBox(x, z, r) < 2.4 + h) return false;
  for (const zn of ZONES) if (Math.hypot(x - zn.x, z - zn.z) < zn.r + h + 1.2) return false;
  if (distToBox(x, z, SPAWN_CLEAR) < h + 2.5) return false;
  for (const b of blocked) if (distToBox(x, z, b) < h + MIN_GAP) return false;
  for (const p of PATHS) if (distToPolyline(x, z, p) < h + 1.1) return false;
  return !inEllipse(x, z, POND.upper, h + MIN_GAP) && !inEllipse(x, z, POND.lower, h + MIN_GAP);
}

/** Groves of trees and bushes: jittered grid (≥ 4.3 m apart) masked by soft noise. */
export function plantGroves(blocked: readonly AABB[]): Plant[] {
  const r = rng(11);
  const out: Plant[] = [];
  const cell = 5.5;
  for (let gx = -HALF; gx <= HALF; gx += cell) {
    for (let gz = -HALF; gz <= HALF; gz += cell) {
      const x = gx + (r() - 0.5) * 1.2;
      const z = gz + (r() - 0.5) * 1.2;
      const k = r();
      const mask = Math.sin(x * 0.13 + 1.3) * Math.sin(z * 0.11 + 0.4) + 0.6 * Math.sin((x - z) * 0.07 + 2.1);
      if (mask < -0.35) continue;
      // Countryside (outside the old town square) is a little sparser: open meadows, tri budget.
      if (Math.max(Math.abs(x), Math.abs(z)) > 52 && k > 0.7) continue;
      const name = k < 0.36 ? 'Tree_Round' : k < 0.64 ? 'Tree_Pine' : k < 0.84 ? 'Tree_Oval' : 'Bush';
      const s = name === 'Bush' ? 0.9 + r() * 0.35 : 0.8 + r() * 0.55;
      const half = (PLANT_HALF[name] ?? 0.7) * s;
      if (!plantFits(x, z, half, blocked)) continue;
      out.push({ name, x, z, rotY: r() * Math.PI * 2, s, half });
    }
  }
  return out;
}

/** Flower clusters on open grass (no colliders: drive straight over them). */
export function flowerPatches(blocked: readonly AABB[]): Item[] {
  const r = rng(23);
  const out: Item[] = [];
  for (let n = 0; n < Math.round(22 * (HALF / 55) ** 2); n++) {
    const cx = (r() - 0.5) * (HALF * 2 - 8);
    const cz = (r() - 0.5) * (HALF * 2 - 8);
    if (ROAD_RECTS.some((b) => distToBox(cx, cz, b) < 2.5) || blocked.some((b) => distToBox(cx, cz, b) < 1.5)) continue;
    if (inEllipse(cx, cz, POND.upper, 1.5) || inEllipse(cx, cz, POND.lower, 1.5)) continue;
    const count = 4 + Math.floor(r() * 4);
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 1.8;
      out.push(it(r() < 0.5 ? 'Flowers_A' : 'Flowers_B', cx + Math.cos(a) * d, cz + Math.sin(a) * d, r() * 6.28, 0.9 + r() * 0.5));
    }
  }
  return out;
}
