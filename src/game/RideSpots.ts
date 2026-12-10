/**
 * Every pickup / drop-off stop belongs to a named building: the stop sits on the roadside right
 * in front of it (never on grass), and the building faces that road.
 */
export interface Spot {
  /** Display name ("Post Office"), also the objective event's `dest`. */
  name: string;
  /** Model / sign node id in landmarks.glb (`Sign_<id>`). */
  id: string;
  /** Stop on the road shoulder. */
  x: number;
  z: number;
  /** Building lot centre, its authored size (w along its front) and yaw (front faces the road). */
  lot: { x: number; z: number; w: number; d: number; rotY: number };
}

/** Yaw that turns a model's -Z front toward: +X, -X, +Z, -Z. */
const FACE = { east: -Math.PI / 2, west: Math.PI / 2, north: Math.PI, south: 0 } as const;
const spot = (name: string, id: string, x: number, z: number, lx: number, lz: number, w: number, d: number, rotY: number): Spot =>
  ({ name, id, x, z, lot: { x: lx, z: lz, w, d, rotY } });

export const SPOTS: readonly Spot[] = [
  spot('Café', 'Cafe', -4.2, 10, -9.5, 10, 6, 6, FACE.east),
  spot('Bakery', 'Bakery', -21, -1.2, -21, 3.5, 6, 5, FACE.south),
  spot('Hospital', 'Hospital', -14, -10.8, -14, -16, 9, 6, FACE.north),
  spot('Library', 'Library', 7.2, -36, 1.5, -36, 7, 7, FACE.east),
  spot('School', 'School', 16.8, -50, 23, -50, 8, 8, FACE.west),
  spot('Station', 'Station', 16.8, 50, 23, 50, 10, 8, FACE.west),
  spot('Post Office', 'PostOffice', 44, -1.2, 44, 3.5, 7, 5, FACE.south),
  spot('Market', 'Market', 48, -10.8, 48, -16, 10, 6, FACE.north),
  // Countryside, on the ring road: town ↔ country rides are 15–30 s at the calm base speed.
  spot('Farm', 'Farm', -55, 69.8, -55, 73.5, 8, 6, FACE.south),
  spot('Orchard', 'Orchard', 55, 69.8, 55, 73.5, 8, 6, FACE.south),
  spot('Mill', 'Mill', 55, -62.2, 55, -57, 6, 6, FACE.south),
  spot('Chapel', 'Chapel', -55, -62.2, -55, -57, 6, 6, FACE.south),
];

/** World footprint of a stop's building (rotated lot). */
export function lotBox(s: Spot): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const side = Math.abs(Math.sin(s.lot.rotY)) > 0.5;
  const hw = (side ? s.lot.d : s.lot.w) / 2;
  const hd = (side ? s.lot.w : s.lot.d) / 2;
  return { minX: s.lot.x - hw, maxX: s.lot.x + hw, minZ: s.lot.z - hd, maxZ: s.lot.z + hd };
}

export const spotIndex = (name: string): number => SPOTS.findIndex((s) => s.name === name);

/** First fare: at the Café, ~10 m ahead-left of the parked cab, on screen the moment you get in. */
export const FIRST_SPOT: Spot = SPOTS[0]!;

export const FARE_BASE = 8;
/** Rides got longer (far corners): per-metre rate lowered so the upgrade pace stays the same. */
export const FARE_PER_METRE = 0.35;

/** Base + distance-based fare (straight-line pickup → destination), whole dollars. */
export function fareFor(a: Spot, b: Spot): number {
  return Math.round(FARE_BASE + Math.hypot(a.x - b.x, a.z - b.z) * FARE_PER_METRE);
}

const dist = (s: Spot, x: number, z: number): number => Math.hypot(s.x - x, s.z - z);

/** Random spot at least `minDist` from (x, z), excluding `exclude`; falls back to the farthest. */
export function pickSpot(x: number, z: number, minDist: number, exclude: number): number {
  const ok: number[] = [];
  let far = -1;
  let farD = -1;
  SPOTS.forEach((s, i) => {
    if (i === exclude) return;
    const d = dist(s, x, z);
    if (d >= minDist) ok.push(i);
    if (d > farD) {
      farD = d;
      far = i;
    }
  });
  if (ok.length === 0) return far;
  return ok[Math.floor(Math.random() * ok.length)] ?? far;
}
