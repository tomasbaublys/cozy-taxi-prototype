import type * as THREE from 'three';
import { assets } from '../core/Assets';
import type { Fader } from '../core/Fade';
import { type Placed, buildInstances } from '../core/Instancing';
import type { BlockDef } from './Arena';

const ROWS = ['Row_A', 'Row_B', 'Row_C'] as const;
/** Size of the lot each model was authored on (its slab = the collider footprint). */
const LOT = { house: 3, shop: 6, row: 2, garageW: 4, garageD: 12 } as const;
/** Shop front apron (z -3..-1.6 on the 6 m lot): props that sit inside the footprint. */
const SHOP_APRON = [
  { name: 'Bench', lx: -0.6, lz: -2.45, rotY: 0 },
  { name: 'Planter', lx: -2.45, lz: -2.45, rotY: 0.3 },
  { name: 'Planter', lx: 2.55, lz: -2.45, rotY: 1.1 },
] as const;

/**
 * Places the Blender buildings on the arena blocks, scaled to fill each footprint exactly
 * (colliders untouched). All buildings are instanced and fade (dithered) when they hide the
 * cab or player. Returns null if the models are missing, so Arena keeps its greybox blocks.
 */
export function buildTown(blocks: readonly BlockDef[], decor: Placed[], fader: Fader): THREE.Group | null {
  if (!assets.has('House_A', 'House_B', 'Shop', 'Garage', ...ROWS)) return null;
  const list: Placed[] = [];
  let houseN = 0;
  let rowN = 0;
  for (const b of blocks) {
    if (b.kind === 'house') {
      const sx = b.w / LOT.house;
      const sz = b.d / LOT.house;
      list.push({ name: houseN++ % 2 ? 'House_B' : 'House_A', x: b.x, z: b.z, rotY: 0, s: (sx + sz) / 2, sx, sz });
    } else if (b.kind === 'shop') {
      const sx = b.w / LOT.shop;
      const sz = b.d / LOT.shop;
      const s = Math.min(sx, sz);
      list.push({ name: 'Shop', x: b.x, z: b.z, rotY: 0, s, sx, sz });
      for (const a of SHOP_APRON) decor.push({ name: a.name, x: b.x + a.lx * sx, z: b.z + a.lz * sz, rotY: a.rotY, s });
    } else if (b.kind === 'garage') {
      list.push({ name: 'Garage', x: b.x, z: b.z, rotY: 0, s: 1, sx: b.w / LOT.garageW, sz: b.d / LOT.garageD });
    } else if (b.kind === 'row') {
      // Tile 2 m modules along the long axis, stretched slightly so the row fills the lot exactly.
      const alongX = b.w >= b.d;
      const len = alongX ? b.w : b.d;
      const depth = alongX ? b.d : b.w;
      const n = Math.max(1, Math.round(len / LOT.row));
      const seg = len / n;
      for (let i = 0; i < n; i++) {
        const t = -len / 2 + seg * (i + 0.5);
        list.push({
          name: ROWS[rowN++ % ROWS.length] ?? 'Row_A',
          x: alongX ? b.x + t : b.x, z: alongX ? b.z : b.z + t,
          rotY: alongX ? 0 : Math.PI / 2, s: 1, sx: seg / LOT.row, sz: depth / LOT.row,
        });
      }
    }
  }
  const group = buildInstances(list, { fader, castShadow: true });
  group.name = 'Town';
  return group;
}
