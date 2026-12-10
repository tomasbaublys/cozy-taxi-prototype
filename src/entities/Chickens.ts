import * as THREE from 'three';
import { assets } from '../core/Assets';
import { type AABB, pushCircleOutOfAABB } from '../core/Collision';
import { clamp, rng, wrapAngle } from '../core/MathUtils';
import { sfx } from '../core/Sfx';
import { keepOffRoad } from './Layout';

/** Something chickens run from (cab or player); radius grows with speed. */
export interface Threat { x: number; z: number; r: number }

interface Home { x: number; z: number; r: number; rect: AABB | null }
type State = 'idle' | 'peck' | 'walk' | 'flee';
interface Hen {
  x: number; z: number; y: number; vy: number; yaw: number;
  vx: number; vz: number; tx: number; tz: number;
  state: State; t: number; panic: number; phase: number; home: Home;
}

const SCALE = 1.3;
const WALK = 0.9;
const FLEE = 5.2;
const LIMIT = 77;
const TINTS = [0xffffff, 0xffffff, 0xf1c48a, 0xc98a5a];

/**
 * Low-poly hens (3 instanced parts: body + two wings, so they can flap) that idle, peck and
 * potter around their garden or flock spot, then flap and scatter when the cab or player comes
 * close. Pure feedback: they never block anything.
 */
export class Chickens {
  readonly root = new THREE.Group();
  private readonly hens: Hen[] = [];
  private readonly parts: THREE.InstancedMesh[] = [];
  private readonly shoulders: THREE.Vector3[] = [];
  private readonly r = rng(31);
  private squawkT = 0;
  private readonly m = new THREE.Matrix4();
  private readonly tmp = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly pos = new THREE.Vector3();
  private readonly scl = new THREE.Vector3(SCALE, SCALE, SCALE);
  private readonly rotZ = new THREE.Matrix4();

  constructor(homes: ReadonlyArray<{ x: number; z: number; r: number; n: number; rect?: AABB }>) {
    for (const h of homes) {
      const home: Home = { x: h.x, z: h.z, r: h.r, rect: h.rect ?? null };
      for (let i = 0; i < h.n; i++) {
        const [x, z] = this.pointIn(home);
        this.hens.push({ x, z, y: 0, vy: 0, yaw: this.r() * 6.28, vx: 0, vz: 0, tx: x, tz: z,
          state: 'idle', t: this.r() * 2, panic: 0, phase: this.r() * 10, home });
      }
    }
    const material = assets.palette;
    const names = ['Chicken_Body', 'Chicken_WingL', 'Chicken_WingR'];
    if (!material || !assets.has(...names)) return; // no model → no chickens (purely cosmetic)
    for (const n of names) {
      const geo = assets.geometry(n);
      if (!geo) return;
      const mesh = new THREE.InstancedMesh(geo, material, this.hens.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.frustumCulled = false; // they move; a stale bounding sphere would cull them wrongly
      this.hens.forEach((_, i) => mesh.setColorAt(i, new THREE.Color(TINTS[i % TINTS.length] ?? 0xffffff)));
      this.parts.push(mesh);
      this.root.add(mesh);
      this.shoulders.push(assets.clone(n)?.position.clone() ?? new THREE.Vector3());
    }
  }

  private pointIn(h: Home): [number, number] {
    if (h.rect) {
      const b = h.rect;
      return [b.minX + 0.5 + this.r() * (b.maxX - b.minX - 1), b.minZ + 0.5 + this.r() * (b.maxZ - b.minZ - 1)];
    }
    const a = this.r() * Math.PI * 2;
    const d = Math.sqrt(this.r()) * h.r;
    const p = { x: h.x + Math.cos(a) * d, z: h.z + Math.sin(a) * d };
    keepOffRoad(p, 1);
    return [p.x, p.z];
  }

  update(dt: number, threats: readonly Threat[], colliders: readonly AABB[]): void {
    this.squawkT -= dt;
    for (const h of this.hens) this.step(h, dt, threats, colliders);
    if (this.parts.length === 3) this.writeMatrices();
  }

  private step(h: Hen, dt: number, threats: readonly Threat[], colliders: readonly AABB[]): void {
    h.t -= dt;
    h.phase += dt;
    for (const th of threats) {
      const dx = h.x - th.x;
      const dz = h.z - th.z;
      const d = Math.hypot(dx, dz);
      if (d < th.r && h.panic <= 0.15) {
        const a = Math.atan2(dx, dz) + (this.r() - 0.5) * 1.2;
        h.vx = Math.sin(a) * FLEE;
        h.vz = Math.cos(a) * FLEE;
        if (h.y < 0.05) h.vy = 2.4 + this.r() * 1.2;
        h.state = 'flee';
        h.panic = 0.9 + this.r() * 0.5;
        if (this.squawkT <= 0) {
          sfx.play('cluck');
          this.squawkT = 1.6 + this.r() * 1.2; // one cluck per scatter, not per hen
        }
      }
    }
    if (h.state === 'flee') {
      h.panic -= dt;
      h.vx *= Math.exp(-1.6 * dt);
      h.vz *= Math.exp(-1.6 * dt);
      if (h.panic <= 0) { h.state = 'idle'; h.t = 0.5 + this.r(); }
    } else if (h.state === 'walk') {
      const dx = h.tx - h.x;
      const dz = h.tz - h.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.15 || h.t <= 0) { h.state = 'idle'; h.t = 0.6 + this.r() * 2; h.vx = h.vz = 0; }
      else { h.vx = (dx / d) * WALK; h.vz = (dz / d) * WALK; }
    } else if (h.t <= 0) {
      const k = this.r();
      if (k < 0.45) { h.state = 'peck'; h.t = 0.6 + this.r() * 0.8; }
      else if (k < 0.9) { [h.tx, h.tz] = this.pointIn(h.home); h.state = 'walk'; h.t = 4; }
      else { h.state = 'idle'; h.t = 0.8 + this.r() * 1.5; }
      h.vx = h.vz = 0;
    }
    h.x += h.vx * dt;
    h.z += h.vz * dt;
    h.vy -= 14 * dt;
    h.y = Math.max(0, h.y + h.vy * dt);
    if (h.y === 0) h.vy = 0;
    const speed = Math.hypot(h.vx, h.vz);
    if (speed > 0.1) h.yaw += wrapAngle(Math.atan2(h.vx, h.vz) - h.yaw) * (1 - Math.exp(-10 * dt));
    // Stay in the garden, out of solid things, inside the town, off the roads.
    if (h.home.rect) {
      const b = h.home.rect;
      h.x = clamp(h.x, b.minX + 0.35, b.maxX - 0.35);
      h.z = clamp(h.z, b.minZ + 0.35, b.maxZ - 0.35);
    } else {
      for (const c of colliders) {
        const p = pushCircleOutOfAABB(h.x, h.z, 0.3, c);
        if (p) { h.x += p.nx * p.depth; h.z += p.nz * p.depth; }
      }
      h.x = clamp(h.x, -LIMIT, LIMIT);
      h.z = clamp(h.z, -LIMIT, LIMIT);
    }
    // Never on a road: scattering hens bounce back off the verge.
    if (keepOffRoad(h)) {
      h.vx *= -0.4;
      h.vz *= -0.4;
      if (h.state === 'walk') { h.state = 'idle'; h.t = 0.5; }
    }
  }

  private writeMatrices(): void {
    const [body, wingL, wingR] = this.parts;
    if (!body || !wingL || !wingR) return;
    this.hens.forEach((h, i) => {
      const peck = h.state === 'peck' ? Math.max(0, Math.sin(h.phase * 9)) * 0.75 : 0;
      const pitch = h.state === 'flee' ? 0.3 : peck + Math.abs(Math.sin(h.phase * 9)) * 0.05 * (h.state === 'walk' ? 1 : 0);
      const flap = h.state === 'flee' || h.y > 0.02 ? 0.5 + Math.sin(h.phase * 38) * 0.7 : 0;
      this.q.setFromEuler(this.e.set(pitch, h.yaw, 0, 'YXZ'));
      this.m.compose(this.pos.set(h.x, h.y, h.z), this.q, this.scl);
      body.setMatrixAt(i, this.m);
      [wingL, wingR].forEach((w, k) => {
        const s = this.shoulders[k + 1];
        this.tmp.makeTranslation(s?.x ?? 0, s?.y ?? 0, s?.z ?? 0).multiply(this.rotZ.makeRotationZ(k === 0 ? flap : -flap));
        w.setMatrixAt(i, this.tmp.premultiply(this.m));
      });
    });
    for (const p of this.parts) p.instanceMatrix.needsUpdate = true;
  }
}
