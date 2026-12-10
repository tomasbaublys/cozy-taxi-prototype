import type { AABB } from '../core/Collision';
import { distToBox } from '../core/MathUtils';
import { MIN_GAP, ROAD_RECTS, SPAWN_CLEAR, ZONES } from './Layout';

const overlaps = (a: AABB, b: AABB): boolean =>
  a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

function gap(a: AABB, b: AABB): number {
  const dx = Math.max(a.minX - b.maxX, 0, b.minX - a.maxX);
  const dz = Math.max(a.minZ - b.maxZ, 0, b.minZ - a.maxZ);
  return Math.hypot(dx, dz);
}

const name = (b: AABB): string =>
  `[${b.minX.toFixed(1)}..${b.maxX.toFixed(1)} × ${b.minZ.toFixed(1)}..${b.maxZ.toFixed(1)}]`;

/**
 * Dev-only guard for the cosy layout: every collider added for nature / water must keep roads,
 * all pickup + drop-off zones, the garage pad and the spawn clear, and must never leave a gap the
 * cab could wedge into. Returns human-readable problems (empty = OK).
 */
export function checkLayout(added: readonly AABB[], existing: readonly AABB[], roadExempt: readonly AABB[]): string[] {
  const out: string[] = [];
  for (const b of added) {
    if (!roadExempt.includes(b)) {
      for (const r of ROAD_RECTS) {
        if (gap(b, r) < 1 || overlaps(b, r)) out.push(`${name(b)} within 1 m of a road`);
      }
    }
    for (const z of ZONES) {
      const d = distToBox(z.x, z.z, b);
      if (d < z.r) out.push(`${name(b)} inside zone at (${z.x}, ${z.z}) by ${(z.r - d).toFixed(2)} m`);
    }
    if (overlaps(b, SPAWN_CLEAR)) out.push(`${name(b)} overlaps the spawn area`);
  }
  // Trap check: a gap narrower than the cab but wider than nothing.
  const all = [...existing, ...added];
  for (const a of added) {
    for (const b of all) {
      if (a === b) continue;
      const g = gap(a, b);
      if (g > 0.05 && g < MIN_GAP - 0.3) out.push(`${name(a)} ↔ ${name(b)} gap ${g.toFixed(2)} m (cab could wedge)`);
    }
  }
  return out;
}
