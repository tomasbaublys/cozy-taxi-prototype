/** Fixed pickup / drop-off spots on open ground (checked against Arena blocks). */
export interface Spot {
  name: string;
  x: number;
  z: number;
}

export const SPOTS: readonly Spot[] = [
  { name: 'Bakery', x: -8, z: -10 },
  { name: 'Station', x: 17, z: -32 },
  { name: 'Park', x: -32, z: 14 },
  { name: 'Market', x: 31, z: 22 },
  { name: 'Library', x: 8, z: 46 },
  { name: 'Harbour', x: -40, z: -24 },
  { name: 'Meadow', x: 44, z: -44 },
  { name: 'Pond Lane', x: -44, z: 44 },
  // Countryside stops near the corners: town ↔ country rides are 15–30 s at the calm base speed.
  { name: 'Mill', x: 66, z: -66 },
  { name: 'Farm', x: -66, z: 66 },
  { name: 'Orchard', x: 66, z: 66 },
  { name: 'Chapel', x: -66, z: -66 },
];

/**
 * First fare only: ~11 m ahead-left of the starting cab, so it's on screen the moment
 * the player gets in (start cab faces screen-up / +Z).
 */
export const FIRST_SPOT: Spot = { name: 'Corner', x: -3, z: 10 };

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
