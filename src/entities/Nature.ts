import type { AABB } from '../core/Collision';
import type { Placed } from '../core/Instancing';
import type { GroundPainter } from './Ground';
import { GARDENS, HALF, PATHS, type Item } from './Layout';
import { paintPondBanks } from './Pond';

const inside = (x: number, z: number, b: AABB): boolean =>
  x > b.minX - 0.05 && x < b.maxX + 0.05 && z > b.minZ - 0.05 && z < b.maxZ + 0.05;

/** Model-length segments (~len m) along one edge, stretched to fit it exactly. */
function edge(x0: number, z0: number, x1: number, z1: number, name: string, len: number, depthScale: number): Placed[] {
  const total = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(total / len));
  const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
  const out: Placed[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    out.push({
      name, x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, rotY: alongX ? 0 : Math.PI / 2,
      s: 1, sx: total / n / 2, sz: depthScale,
    });
  }
  return out;
}

/** Picket fences round every garden (gap at the gate, none along house walls) + what's inside. */
export function gardenPlacements(houses: readonly AABB[]): Placed[] {
  const out: Placed[] = [];
  for (const g of GARDENS) {
    const b = g.rect;
    const sides = [
      edge(b.minX, b.minZ, b.maxX, b.minZ, 'Fence', 2, 1),
      edge(b.minX, b.maxZ, b.maxX, b.maxZ, 'Fence', 2, 1),
      edge(b.minX, b.minZ, b.minX, b.maxZ, 'Fence', 2, 1),
      edge(b.maxX, b.minZ, b.maxX, b.maxZ, 'Fence', 2, 1),
    ];
    const front = sides[0] ?? [];
    let gate = front[0];
    for (const f of front) if (gate && Math.abs(f.x - g.gateX) < Math.abs(gate.x - g.gateX)) gate = f;
    for (const f of sides.flat()) {
      if (f === gate || houses.some((h) => inside(f.x, f.z, h))) continue;
      out.push(f);
    }
    for (const i of g.items) out.push({ ...i });
  }
  return out;
}

/** Inner face of the solid boundary and its rounded-corner radius (see Arena colliders). */
export const BOUND_INNER = HALF - 0.75;
export const BOUND_CORNER = 9;

/** Low stone wall on the boundary: straight runs + rounded corners matching the colliders. */
export function perimeterWall(): Placed[] {
  const c = BOUND_INNER - BOUND_CORNER;
  const inset = BOUND_INNER + 0.4; // wall is 0.8 deep, inner face on the collider
  const out: Placed[] = [
    ...edge(-c, inset, c, inset, 'StoneWall', 2, 1),
    ...edge(-c, -inset, c, -inset, 'StoneWall', 2, 1),
    ...edge(inset, -c, inset, c, 'StoneWall', 2, 1),
    ...edge(-inset, -c, -inset, c, 'StoneWall', 2, 1),
  ];
  const r = BOUND_CORNER + 0.4;
  const n = 7;
  const seg = ((Math.PI / 2) * r) / n;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * (Math.PI / 2);
      const nx = sx * Math.cos(a);
      const nz = sz * Math.sin(a);
      // Segment runs along the tangent: model X axis = (cos rotY, -sin rotY).
      out.push({ name: 'StoneWall', x: sx * c + nx * r, z: sz * c + nz * r, rotY: Math.atan2(nx, nz),
        s: 1, sx: (seg / 2) * 1.04, sz: 1 });
    }
  }
  return out;
}

/** Everything flat painted into the grass texture: garden lawns, paths, meadow + tree shade, banks. */
export function paintGround(p: GroundPainter, flowers: readonly Item[], trees: readonly Item[]): void {
  const g = p.g;
  const blob = (x: number, z: number, r: number, color: string): void => {
    const grad = g.createRadialGradient(p.px(x), p.pz(z), 0, p.px(x), p.pz(z), p.m(r));
    grad.addColorStop(0, color);
    grad.addColorStop(1, `${color.slice(0, 7)}00`);
    g.fillStyle = grad;
    g.fillRect(p.px(x) - p.m(r), p.pz(z) - p.m(r), p.m(r * 2), p.m(r * 2));
  };
  for (const f of flowers) blob(f.x, f.z, 1.3, '#c4e88ecc');
  for (const t of trees) blob(t.x, t.z, 1.5 * t.s, '#79b14caa');
  g.fillStyle = '#93d05e';
  for (const gd of GARDENS) {
    const b = gd.rect;
    g.fillRect(p.px(b.minX), p.pz(b.minZ), p.m(b.maxX - b.minX), p.m(b.maxZ - b.minZ));
  }
  paintPondBanks(p);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [w, color] of [[1.7, '#c9a372'], [1.15, '#dcb886']] as const) {
    g.strokeStyle = color;
    g.lineWidth = p.m(w);
    for (const path of PATHS) {
      g.beginPath();
      path.forEach(([x, z], i) => (i === 0 ? g.moveTo(p.px(x), p.pz(z)) : g.lineTo(p.px(x), p.pz(z))));
      g.stroke();
    }
  }
}
