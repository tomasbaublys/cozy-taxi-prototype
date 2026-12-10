import * as THREE from 'three';
import type { Placed } from '../core/Instancing';

/** How a soft item reacts (and what bursts out of it). */
export type SoftKind = 'tree' | 'bush' | 'flower' | 'wood' | 'veg' | 'stone';

interface Spec {
  kind: SoftKind; r: number; top: number; kick: number; k: number; c: number; max: number;
  /** Segment model length along X (fences, hedges, rails); round things are points. */
  len?: number;
  /** Seconds a fresh hit keeps it knocked flat before it springs back. */
  hold?: number;
}
/** r = contact radius (m, before scale), top = burst height, kick = tilt per m/s, k/c = spring. */
const SPECS: Record<string, Spec> = {
  Tree_Round: { kind: 'tree', r: 0.6, top: 2.2, kick: 0.03, k: 55, c: 4.5, max: 0.35 },
  Tree_Pine: { kind: 'tree', r: 0.6, top: 2.4, kick: 0.03, k: 55, c: 4.5, max: 0.35 },
  Tree_Oval: { kind: 'tree', r: 0.5, top: 2.6, kick: 0.03, k: 55, c: 4.5, max: 0.35 },
  Bush: { kind: 'bush', r: 0.6, top: 0.7, kick: 0.06, k: 70, c: 6, max: 0.6 },
  Hedge: { kind: 'bush', r: 0.4, top: 0.8, kick: 0.04, k: 80, c: 7, max: 0.4, len: 2 },
  Reeds: { kind: 'bush', r: 0.4, top: 0.6, kick: 0.08, k: 60, c: 5, max: 0.8 },
  Flowers_A: { kind: 'flower', r: 0.35, top: 0.3, kick: 0.12, k: 90, c: 7, max: 1.1 },
  Flowers_B: { kind: 'flower', r: 0.35, top: 0.3, kick: 0.12, k: 90, c: 7, max: 1.1 },
  FlowerBed: { kind: 'flower', r: 0.7, top: 0.3, kick: 0.05, k: 90, c: 8, max: 0.35 },
  VegPatch: { kind: 'veg', r: 0.7, top: 0.25, kick: 0.04, k: 90, c: 8, max: 0.3 },
  Fence: { kind: 'wood', r: 0.12, top: 0.5, kick: 0.12, k: 22, c: 6, max: 1.45, len: 2, hold: 3 },
  Bridge_Rail: { kind: 'wood', r: 0.12, top: 0.7, kick: 0.12, k: 22, c: 6, max: 1.45, len: 4.2, hold: 3 },
  Rock: { kind: 'stone', r: 0.35, top: 0.2, kick: 0.03, k: 120, c: 10, max: 0.25 },
};
const DEFAULT: Spec = { kind: 'wood', r: 0.4, top: 0.5, kick: 0.06, k: 40, c: 6, max: 0.6 };

export interface SoftHit { x: number; y: number; z: number; kind: SoftKind; speed: number; vx: number; vz: number }

interface Item {
  mesh: THREE.InstancedMesh; index: number; spec: Spec;
  x: number; y: number; z: number; rotY: number; sx: number; sy: number; sz: number;
  /** Half-length along the local X axis (fences / hedges are segments, the rest points). */
  half: number; ax: number; az: number; r: number;
  tilt: number; tiltVel: number; dirX: number; dirZ: number; held: number;
  touched: boolean; wasTouched: boolean; active: boolean;
}

const CELL = 4;
const key = (ix: number, iz: number): number => (ix + 512) * 1024 + (iz + 512);

/**
 * Drive-through scenery: trees, bushes, flowers, fences and veg patches have no colliders. Anything
 * pushing through them (cab, player) tilts them on a damped spring and reports a hit for FX.
 */
export class SoftScenery {
  onHit: (hit: SoftHit) => void = () => {};
  private readonly grid = new Map<number, Item[]>();
  private readonly active: Item[] = [];
  private readonly dirty = new Set<THREE.InstancedMesh>();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly qy = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly pos = new THREE.Vector3();
  private readonly scl = new THREE.Vector3();

  readonly register = (mesh: THREE.InstancedMesh, index: number, p: Placed): void => {
    const spec = SPECS[p.name] ?? DEFAULT;
    const sx = p.sx ?? p.s;
    const segment = spec.len !== undefined;
    const item: Item = {
      mesh, index, spec, x: p.x, y: p.y ?? 0, z: p.z, rotY: p.rotY, sx, sy: p.s, sz: p.sz ?? p.s,
      half: segment ? (sx * (spec.len ?? 0)) / 2 : 0, ax: Math.cos(p.rotY), az: -Math.sin(p.rotY),
      r: spec.r * (segment ? (p.sz ?? 1) : p.s),
      tilt: 0, tiltVel: 0, dirX: 0, dirZ: 1, held: 0, touched: false, wasTouched: false, active: false,
    };
    const reach = item.half + item.r;
    for (let ix = Math.floor((p.x - reach) / CELL); ix <= Math.floor((p.x + reach) / CELL); ix++) {
      for (let iz = Math.floor((p.z - reach) / CELL); iz <= Math.floor((p.z + reach) / CELL); iz++) {
        const k = key(ix, iz);
        const list = this.grid.get(k);
        if (list) list.push(item);
        else this.grid.set(k, [item]);
      }
    }
  };

  /** A moving circle (cab wheel-base circle, player) brushing through scenery this frame. */
  push(x: number, z: number, radius: number, vx: number, vz: number, strength = 1): void {
    const speed = Math.hypot(vx, vz);
    const list = this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    const near = [list];
    // Neighbouring cells only matter when the circle crosses into them.
    const fx = x / CELL - Math.floor(x / CELL);
    const fz = z / CELL - Math.floor(z / CELL);
    const sx = fx < 0.5 ? -1 : 1;
    const sz = fz < 0.5 ? -1 : 1;
    near.push(this.grid.get(key(Math.floor(x / CELL) + sx, Math.floor(z / CELL))));
    near.push(this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL) + sz)));
    near.push(this.grid.get(key(Math.floor(x / CELL) + sx, Math.floor(z / CELL) + sz)));
    for (const cell of near) {
      if (!cell) continue;
      for (const it of cell) {
        if (it.touched) continue;
        // Closest point on the item's segment (a point for round things).
        const t = it.half > 0 ? Math.max(-it.half, Math.min(it.half, (x - it.x) * it.ax + (z - it.z) * it.az)) : 0;
        const dx = x - (it.x + it.ax * t);
        const dz = z - (it.z + it.az * t);
        if (dx * dx + dz * dz > (radius + it.r) ** 2) continue;
        if (speed < 0.4) continue;
        it.touched = true;
        const s = it.spec;
        if (it.half > 0) {
          // Segments (fences / hedges) tip over across their length, away from the pusher.
          const side = Math.sign(-vx * it.az + vz * it.ax) || 1;
          it.dirX = -it.az * side;
          it.dirZ = it.ax * side;
        } else {
          it.dirX = vx / speed;
          it.dirZ = vz / speed;
        }
        // Lean away from the pusher; a fresh contact also gets a kick + reports a hit.
        const target = Math.min(s.max, speed * s.kick * 1.5 * strength);
        if (it.tilt < target) it.tiltVel += (target - it.tilt) * 18 * strength;
        if (!it.wasTouched) {
          it.tiltVel += Math.min(speed, 18) * s.kick * 9 * strength;
          if (s.hold && speed > 2.5) it.held = s.hold;
          this.onHit({ x: it.x + it.ax * t, y: s.top * it.sy, z: it.z + it.az * t, kind: s.kind, speed: speed * strength, vx, vz });
        }
        if (!it.active) {
          it.active = true;
          this.active.push(it);
        }
      }
    }
  }

  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const it = this.active[i];
      if (!it) continue;
      const s = it.spec;
      // Knocked flat: held down at max tilt, then the spring brings it back up.
      it.held = Math.max(0, it.held - dt);
      const rest = it.held > 0 ? s.max : 0;
      it.tiltVel += (-s.k * (it.tilt - rest) - s.c * it.tiltVel) * dt;
      it.tilt = Math.max(-s.max, Math.min(s.max, it.tilt + it.tiltVel * dt));
      it.wasTouched = it.touched;
      const settled = !it.touched && it.held === 0 && Math.abs(it.tilt) < 0.002 && Math.abs(it.tiltVel) < 0.01;
      it.touched = false;
      if (settled) {
        it.tilt = it.tiltVel = 0;
        it.active = false;
        this.active.splice(i, 1);
      }
      this.write(it);
    }
    for (const mesh of this.dirty) mesh.instanceMatrix.needsUpdate = true;
    this.dirty.clear();
  }

  /** Base transform, tilted about the ground pivot so the top leans along the push direction. */
  private write(it: Item): void {
    this.axis.set(it.dirZ, 0, -it.dirX);
    this.q.setFromAxisAngle(this.axis, it.tilt).multiply(this.qy.setFromAxisAngle(this.up, it.rotY));
    const squash = Math.min(0.25, Math.abs(it.tiltVel) * 0.015);
    this.scl.set(it.sx * (1 + squash * 0.5), it.sy * (1 - squash), it.sz * (1 + squash * 0.5));
    this.m.compose(this.pos.set(it.x, it.y, it.z), this.q, this.scl);
    it.mesh.setMatrixAt(it.index, this.m);
    this.dirty.add(it.mesh);
  }
}
