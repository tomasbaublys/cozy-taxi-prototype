import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type RoadDef, TOWN_SQUARE } from './Layout';
import { asphaltTexture, cobbleTexture, gravelTexture } from './RoadTextures';
import { ROAD_LAYERS, offsetStep } from '../core/Decal';

type Surface = 'asphalt' | 'gravel';
/** Junction corner radius (m) per surface. */
const FILLET: Record<Surface, number> = { asphalt: 3, gravel: 2 };
/** Curb (asphalt) / grassy verge (gravel): extra width beyond the surface (m). */
const VERGE: Record<Surface, number> = { asphalt: 0.7, gravel: 1.1 };

const surf = (r: RoadDef): Surface => r.surface ?? 'asphalt';
const vertical = (r: RoadDef): boolean => r.x0 === r.x1;

interface Junction { x: number; z: number; v: RoadDef; h: RoadDef }

/** Every crossing of a vertical and a horizontal road (T, L and + junctions). */
export function junctions(roads: readonly RoadDef[]): Junction[] {
  const out: Junction[] = [];
  for (const v of roads.filter(vertical)) {
    for (const h of roads.filter((r) => !vertical(r))) {
      const inH = v.x0 >= Math.min(h.x0, h.x1) - 0.01 && v.x0 <= Math.max(h.x0, h.x1) + 0.01;
      const inV = h.z0 >= Math.min(v.z0, v.z1) - 0.01 && h.z0 <= Math.max(v.z0, v.z1) + 0.01;
      if (inH && inV) out.push({ x: v.x0, z: h.z0, v, h });
    }
  }
  return out;
}

const flat = (): THREE.BufferGeometry => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const disc = (x: number, z: number, r: number, segs = 20): THREE.BufferGeometry =>
  new THREE.CircleGeometry(r, segs).rotateX(-Math.PI / 2).translate(x, 0, z);
/** Axis-aligned strip along a road's centre line (width w, offset sideways, ends trimmed). */
function strip(r: RoadDef, w: number, side = 0, trim = 0): THREE.BufferGeometry {
  const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0) - trim * 2;
  const cx = (r.x0 + r.x1) / 2 + (vertical(r) ? side : 0);
  const cz = (r.z0 + r.z1) / 2 + (vertical(r) ? 0 : side);
  return flat().scale(vertical(r) ? w : len, 1, vertical(r) ? len : w).translate(cx, 0, cz);
}
/** Concave corner fillet of radius R in quadrant (sx, sz) of corner point (cx, cz). */
function fillet(cx: number, cz: number, sx: number, sz: number, R: number): THREE.BufferGeometry {
  const ox = cx + sx * R;
  const oz = cz + sz * R;
  const pts = [new THREE.Vector2(cx, -cz)];
  for (let i = 0; i <= 8; i++) {
    const t = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(ox - sx * R * Math.sin(t), -(oz - sz * R * Math.cos(t))));
  }
  return new THREE.ShapeGeometry(new THREE.Shape(pts)).rotateX(-Math.PI / 2);
}

/** One road layer: strips, round caps and junction fillets, merged into one geometry. */
function layer(roads: readonly RoadDef[], js: readonly Junction[], kind: Surface, extra: number): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];
  for (const r of roads) {
    if (surf(r) !== kind) continue;
    const w = r.width + extra;
    parts.push(strip(r, w), disc(r.x0, r.z0, w / 2), disc(r.x1, r.z1, w / 2));
  }
  for (const j of js) {
    // An asphalt corner wins over gravel where they cross.
    const k: Surface = surf(j.v) === 'asphalt' || surf(j.h) === 'asphalt' ? 'asphalt' : 'gravel';
    if (k !== kind) continue;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const hx = sx < 0 ? Math.min(j.h.x0, j.h.x1) < j.x - 0.5 : Math.max(j.h.x0, j.h.x1) > j.x + 0.5;
        const vz = sz < 0 ? Math.min(j.v.z0, j.v.z1) < j.z - 0.5 : Math.max(j.v.z0, j.v.z1) > j.z + 0.5;
        if (hx && vz) parts.push(fillet(j.x + (sx * (j.v.width + extra)) / 2, j.z + (sz * (j.h.width + extra)) / 2, sx, sz, FILLET[k]));
      }
    }
  }
  return parts.length ? worldUV(parts) : null;
}

/** Merge, then UVs from world XZ (metres) so tiling textures line up across every piece. */
function worldUV(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const geo = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  if (!geo) throw new Error('road merge failed');
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i);
    uv[i * 2 + 1] = pos.getZ(i);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** Flat ground decal material, pulled toward the camera by `bias` steps (no z-fighting). */
function decalMat(step: number, opts: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, ...opts });
  offsetStep(m, step); // 1..ROAD_LAYERS; gameplay decals (Decal.ts) always sit above
  return m;
}

/**
 * The road network as crisp flat meshes (one per layer, 8 draw calls): pale curb / grassy verge,
 * warm-grey asphalt and countryside gravel with small tiling textures, rounded caps and junction
 * corners, wheel ruts, dashed centre lines and a round cobbled square over the main crossroads.
 */
export function buildRoads(roads: readonly RoadDef[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Roads';
  const js = junctions(roads);
  const add = (geo: THREE.BufferGeometry | null, mat: THREE.Material, y: number): void => {
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = y;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(layer(roads, js, 'gravel', VERGE.gravel), decalMat(1, { color: 0x7fb84f }), 0.004);
  add(layer(roads, js, 'asphalt', VERGE.asphalt), decalMat(2, { color: 0xe3dccd }), 0.006);
  add(layer(roads, js, 'gravel', 0), decalMat(3, { map: gravelTexture() }), 0.008);
  add(layer(roads, js, 'asphalt', 0), decalMat(4, { map: asphaltTexture(), roughness: 0.9 }), 0.01);

  // Two soft wheel ruts on each gravel lane: between gravel and asphalt, so crossings hide them.
  const ruts = roads.filter((r) => surf(r) === 'gravel').flatMap((r) => [strip(r, 0.5, -0.85, 3), strip(r, 0.5, 0.85, 3)]);
  if (ruts.length) add(worldUV(ruts), decalMat(3.5, { color: 0x9c7a52, transparent: true, opacity: 0.3, depthWrite: false }), 0.009);

  const sq = TOWN_SQUARE;
  add(worldUV([disc(sq.x, sq.z, sq.half + 0.4, 48)]), decalMat(6, { color: 0xe3dccd }), 0.013);
  add(worldUV([disc(sq.x, sq.z, sq.half, 48)]), decalMat(7, { map: cobbleTexture() }), 0.015);
  add(buildDashes(roads, js), decalMat(ROAD_LAYERS, { color: 0xfff6e0, roughness: 0.85 }), 0.017);
  return group;
}

/** Is the point inside a junction box (plus corner radius) or the town square? */
function inJunction(x: number, z: number, js: readonly Junction[]): boolean {
  const sq = TOWN_SQUARE;
  if (Math.hypot(x - sq.x, z - sq.z) < sq.half + 1.2) return true;
  return js.some((j) => Math.abs(x - j.x) < j.v.width / 2 + 3.5 && Math.abs(z - j.z) < j.h.width / 2 + 3.5);
}

/** Dashed centre lines on asphalt only, broken at every junction (one merged geometry). */
function buildDashes(roads: readonly RoadDef[], js: readonly Junction[]): THREE.BufferGeometry | null {
  const dashLen = 2.2;
  const gap = 2.4;
  const parts: THREE.BufferGeometry[] = [];
  for (const r of roads) {
    if (surf(r) !== 'asphalt') continue;
    const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
    const ux = (r.x1 - r.x0) / len;
    const uz = (r.z1 - r.z0) / len;
    for (let d = dashLen; d < len - dashLen; d += dashLen + gap) {
      const t = d + dashLen / 2;
      const x = r.x0 + ux * t;
      const z = r.z0 + uz * t;
      if (inJunction(x, z, js)) continue;
      parts.push(flat().scale(vertical(r) ? 0.2 : dashLen, 1, vertical(r) ? dashLen : 0.2).translate(x, 0, z));
    }
  }
  return parts.length ? worldUV(parts) : null;
}
