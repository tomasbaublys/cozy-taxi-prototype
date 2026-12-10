import type { Placed } from '../core/Instancing';
import { rng } from '../core/MathUtils';

const TREES = ['Tree_Round', 'Tree_Pine', 'Tree_Oval'] as const;

/**
 * Outside the perimeter hedge (nothing drives there): street lamps, benches, planters and
 * hydrants along the hedge, then a full and a sparse tree row behind them.
 */
export function ringPlacements(half: number): Placed[] {
  const r = rng(7);
  const out: Placed[] = [];
  const sides = [{ nx: 0, nz: 1 }, { nx: 0, nz: -1 }, { nx: 1, nz: 0 }, { nx: -1, nz: 0 }];
  const tree = (): string => TREES[Math.floor(r() * TREES.length)] ?? 'Tree_Round';
  for (const { nx, nz } of sides) {
    const at = (along: number, out_: number): { x: number; z: number } => ({
      x: nx * out_ - nz * along,
      z: nz * out_ + nx * along,
    });
    const inward = Math.atan2(nx, nz); // local -Z faces the play area
    for (let a = -half - 8, k = 0; a <= half + 8; a += 5, k++) {
      out.push({ name: tree(), ...at(a + (r() - 0.5) * 2, half + 4.5 + r() * 2.5), rotY: r() * 6.28, s: 0.85 + r() * 0.5 });
      if (k % 2) continue; // sparser back row: mostly fogged out
      out.push({ name: tree(), ...at(a + 2.5 + (r() - 0.5) * 2, half + 10 + r() * 3), rotY: r() * 6.28, s: 1 + r() * 0.45 });
    }
    for (let a = -half + 6; a <= half - 6; a += 12) {
      out.push({ name: 'Lamp', ...at(a, half + 2.2), rotY: inward, s: 1 });
      out.push({ name: 'Bench', ...at(a + 4, half + 2.4), rotY: inward, s: 1 });
      out.push({ name: r() < 0.5 ? 'Planter' : 'Hydrant', ...at(a + 7.5, half + 2.2), rotY: r() * 6.28, s: 1 });
    }
  }
  return out;
}
