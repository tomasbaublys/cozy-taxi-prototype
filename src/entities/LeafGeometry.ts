import * as THREE from 'three';

/** Mostly greens (deeper than the grass, ≈ #a8cf5a, so a fallen leaf still reads) with the odd warm one. */
export const LEAF_GREENS = [0x4f8f36, 0x3f7f3a, 0x5e9e3c, 0x6aa842, 0x467f2f] as const;
export const LEAF_WARM = [0xe8b23e, 0xe08a35, 0xd8a03a] as const;
export const leafColor = (warmChance = 0.18): number => {
  const set = Math.random() < warmChance ? LEAF_WARM : LEAF_GREENS;
  return set[Math.floor(Math.random() * set.length)] ?? 0x7bb84c;
};

let shared: THREE.BufferGeometry | null = null;

/**
 * One low-poly leaf, 1 m long, lying flat (XZ) with its tip along +Z: a pointed oval folded a touch
 * along the midrib (so the two halves catch light differently) plus a thin stem. Vertex colours
 * shade the midrib lighter and the stem darker; the per-instance colour tints the rest. Pivot is
 * near the middle so it tumbles around its centre. 22 triangles.
 */
export function leafGeometry(): THREE.BufferGeometry {
  if (shared) return shared;
  const pos: number[] = [];
  const col: number[] = [];
  const SEG = 5;
  const z0 = -0.42;
  const at = (i: number): number => i / SEG;
  const half = (t: number): number => 0.36 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9);
  const vert = (x: number, y: number, z: number, c: number): void => { pos.push(x, y, z + z0); col.push(c, c, c); };
  for (let i = 0; i < SEG; i++) {
    const a = at(i);
    const b = at(i + 1);
    for (const side of [1, -1]) {
      const wa = half(a) * side;
      const wb = half(b) * side;
      const fa = Math.abs(wa) * 0.18; // fold: edges sit a little higher than the midrib
      const fb = Math.abs(wb) * 0.18;
      vert(0, 0, a, 1.15); vert(wa, fa, a, 0.88); vert(wb, fb, b, 0.88);
      vert(0, 0, a, 1.15); vert(wb, fb, b, 0.88); vert(0, 0, b, 1.15);
    }
  }
  // Stem: a thin sliver behind the base.
  const s = 0.025;
  vert(-s, 0, 0, 0.7); vert(s, 0, 0, 0.7); vert(0, 0, -0.2, 0.55);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  shared = geo;
  return geo;
}

export function leafMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 });
}
