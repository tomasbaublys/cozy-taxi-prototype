import * as THREE from 'three';
import { assets } from './Assets';
import type { Fader } from './Fade';

/** One placed copy of a named model (y rotation + uniform or per-axis scale). */
export interface Placed {
  name: string;
  x: number;
  z: number;
  rotY: number;
  s: number;
  sx?: number;
  sz?: number;
  y?: number;
}

export interface InstanceOptions {
  /** Material for model instances that aren't faded (e.g. wind-swayed plants). */
  material?: THREE.Material;
  /** Register with the occlusion fader (buildings, trees). */
  fader?: Fader | null;
  castShadow?: boolean;
  /** World chunk size, so frustum + shadow culling still work for instanced scenery. */
  chunk?: number;
  /** Called once per instance (after its matrix is set): lets soft scenery animate it later. */
  onInstance?: (mesh: THREE.InstancedMesh, index: number, p: Placed) => void;
}

/** Simple stand-ins used when a GLB failed: the world still reads (and matches the colliders). */
const FALLBACK: Record<string, { geo: () => THREE.BufferGeometry; color: number }> = {
  Tree_Round: { geo: () => new THREE.IcosahedronGeometry(1.1, 0).translate(0, 2.1, 0), color: 0x8cc06a },
  Tree_Pine: { geo: () => new THREE.ConeGeometry(1.1, 3.4, 6).translate(0, 2.1, 0), color: 0x4f8a5b },
  Tree_Oval: { geo: () => new THREE.IcosahedronGeometry(0.9, 0).scale(1, 1.5, 1).translate(0, 2.8, 0), color: 0xb5d96a },
  Bush: { geo: () => new THREE.IcosahedronGeometry(0.65, 0).translate(0, 0.45, 0), color: 0x5f9e5c },
  Hedge: { geo: () => new THREE.BoxGeometry(2, 0.85, 0.8).translate(0, 0.425, 0), color: 0x5f9e5c },
  Fence: { geo: () => new THREE.BoxGeometry(2, 0.6, 0.06).translate(0, 0.3, 0), color: 0xfff8ec },
  StoneWall: { geo: () => new THREE.BoxGeometry(2, 0.75, 0.8).translate(0, 0.375, 0), color: 0x8f8a93 },
  Bridge_Rail: { geo: () => new THREE.BoxGeometry(4.2, 0.8, 0.14).translate(0, 0.4, 0), color: 0xb07a4f },
};
const fallbackCache = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material }>();

function source(name: string): { geo: THREE.BufferGeometry; mat: THREE.Material; model: boolean } | null {
  const geo = assets.geometry(name);
  if (geo && assets.palette) return { geo, mat: assets.palette, model: true };
  const fb = FALLBACK[name];
  if (!fb) return null;
  let c = fallbackCache.get(name);
  if (!c) {
    c = { geo: fb.geo(), mat: new THREE.MeshStandardMaterial({ color: fb.color, roughness: 0.85, flatShading: true }) };
    fallbackCache.set(name, c);
  }
  return { ...c, model: false };
}

/** Group placements by model and world chunk → one InstancedMesh each. Unknown models are skipped. */
export function buildInstances(list: readonly Placed[], opts: InstanceOptions = {}): THREE.Group {
  const group = new THREE.Group();
  const chunk = opts.chunk ?? 30;
  const buckets = new Map<string, Placed[]>();
  for (const p of list) {
    const key = `${p.name}|${Math.floor(p.x / chunk)}|${Math.floor(p.z / chunk)}`;
    const b = buckets.get(key);
    if (b) b.push(p);
    else buckets.set(key, [p]);
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  for (const [key, items] of buckets) {
    const name = key.split('|')[0] ?? '';
    const src = source(name);
    if (!src) continue;
    const fade = opts.fader && src.model ? opts.fader : null;
    const mesh = new THREE.InstancedMesh(src.geo, fade ? fade.material : src.model && opts.material ? opts.material : src.mat, items.length);
    mesh.name = name;
    items.forEach((p, i) => {
      q.setFromAxisAngle(up, p.rotY);
      m.compose(pos.set(p.x, p.y ?? 0, p.z), q, scl.set(p.sx ?? p.s, p.s, p.sz ?? p.s));
      mesh.setMatrixAt(i, m);
    });
    if (opts.onInstance) items.forEach((p, i) => opts.onInstance?.(mesh, i, p));
    mesh.castShadow = opts.castShadow ?? false;
    mesh.receiveShadow = true;
    if (fade) fade.add(mesh);
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}
