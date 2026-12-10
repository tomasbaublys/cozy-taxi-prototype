import * as THREE from 'three';
import { assets } from '../core/Assets';
import { clamp, rng, wrapAngle } from '../core/MathUtils';
import { sfx } from '../core/Sfx';
import type { Threat } from './Chickens';
import { keepOffRoad } from './Layout';

interface Pig {
  x: number; z: number; yaw: number; vx: number; vz: number; tx: number; tz: number;
  state: 'idle' | 'root' | 'walk' | 'flee'; t: number; panic: number; phase: number;
}

const WALK = 0.7;
const FLEE = 4.2;
const SCALE = 1.25;

/**
 * Pigs by the Farm: they root around and potter like the hens, then trot off snorting when the
 * cab or player comes close. One instanced mesh; purely cosmetic (they never block anything).
 */
export class Pigs {
  readonly root = new THREE.Group();
  private readonly pigs: Pig[] = [];
  private readonly mesh: THREE.InstancedMesh | null = null;
  private readonly r = rng(57);
  private snortT = 2;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly pos = new THREE.Vector3();
  private readonly scl = new THREE.Vector3(SCALE, SCALE, SCALE);

  constructor(private readonly home: { x: number; z: number; r: number; n: number }) {
    for (let i = 0; i < home.n; i++) {
      const [x, z] = this.point();
      this.pigs.push({ x, z, yaw: this.r() * 6.28, vx: 0, vz: 0, tx: x, tz: z, state: 'idle', t: this.r() * 2, panic: 0, phase: this.r() * 9 });
    }
    const geo = assets.geometry('Pig');
    if (!geo || !assets.palette) return;
    this.mesh = new THREE.InstancedMesh(geo, assets.palette, home.n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh);
  }

  private point(): [number, number] {
    const a = this.r() * Math.PI * 2;
    const d = Math.sqrt(this.r()) * this.home.r;
    const p = { x: this.home.x + Math.cos(a) * d, z: this.home.z + Math.sin(a) * d };
    keepOffRoad(p, 1.2);
    return [p.x, p.z];
  }

  update(dt: number, threats: readonly Threat[]): void {
    this.snortT -= dt;
    let near = false;
    for (const p of this.pigs) near = this.step(p, dt, threats) || near;
    // Now and then a contented snort while someone is close by.
    if (near && this.snortT <= 0) {
      sfx.play('snort', 0.7);
      this.snortT = 3 + this.r() * 3;
    }
    if (this.mesh) this.write(this.mesh);
  }

  /** Returns true when a threat is within earshot (~12 m). */
  private step(p: Pig, dt: number, threats: readonly Threat[]): boolean {
    p.t -= dt;
    p.phase += dt;
    let near = false;
    for (const th of threats) {
      const dx = p.x - th.x;
      const dz = p.z - th.z;
      const d = Math.hypot(dx, dz);
      if (d < 12) near = true;
      if (d < th.r * 1.1 && p.panic <= 0.2) {
        const a = Math.atan2(dx, dz) + (this.r() - 0.5);
        p.vx = Math.sin(a) * FLEE;
        p.vz = Math.cos(a) * FLEE;
        p.state = 'flee';
        p.panic = 1.1 + this.r() * 0.5;
        if (this.snortT <= 1.2) {
          sfx.play('snort');
          this.snortT = 1.6;
        }
      }
    }
    if (p.state === 'flee') {
      p.panic -= dt;
      p.vx *= Math.exp(-1.3 * dt);
      p.vz *= Math.exp(-1.3 * dt);
      if (p.panic <= 0) { p.state = 'idle'; p.t = 0.8 + this.r(); }
    } else if (p.state === 'walk') {
      const dx = p.tx - p.x;
      const dz = p.tz - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.2 || p.t <= 0) { p.state = 'idle'; p.t = 1 + this.r() * 2; p.vx = p.vz = 0; }
      else { p.vx = (dx / d) * WALK; p.vz = (dz / d) * WALK; }
    } else if (p.t <= 0) {
      const k = this.r();
      if (k < 0.4) { p.state = 'root'; p.t = 1 + this.r() * 1.5; }
      else if (k < 0.85) { [p.tx, p.tz] = this.point(); p.state = 'walk'; p.t = 5; }
      else { p.state = 'idle'; p.t = 1 + this.r() * 2; }
      p.vx = p.vz = 0;
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    // Stay near the pen (a soft leash), inside the wall and off the roads.
    const ox = p.x - this.home.x;
    const oz = p.z - this.home.z;
    const od = Math.hypot(ox, oz);
    const leash = this.home.r + 4;
    if (od > leash) { p.x = this.home.x + (ox / od) * leash; p.z = this.home.z + (oz / od) * leash; }
    p.x = clamp(p.x, -77, 77);
    p.z = clamp(p.z, -77, 77);
    if (keepOffRoad(p, 0.9)) {
      p.vx *= -0.4;
      p.vz *= -0.4;
      if (p.state === 'walk') { p.state = 'idle'; p.t = 0.6; }
    }
    if (Math.hypot(p.vx, p.vz) > 0.1) p.yaw += wrapAngle(Math.atan2(p.vx, p.vz) - p.yaw) * (1 - Math.exp(-6 * dt));
    return near;
  }

  private write(mesh: THREE.InstancedMesh): void {
    this.pigs.forEach((p, i) => {
      const moving = p.state === 'walk' || p.state === 'flee';
      const rate = p.state === 'flee' ? 16 : 9;
      const bob = moving ? Math.abs(Math.sin(p.phase * rate)) * 0.07 : 0;
      const roll = moving ? Math.sin(p.phase * rate) * 0.08 : 0;
      const nose = p.state === 'root' ? 0.18 + Math.sin(p.phase * 7) * 0.06 : 0;
      // Model's snout points -Z; yaw is the travel heading (+Z forward) → turn it round.
      this.q.setFromEuler(this.e.set(-nose, p.yaw + Math.PI, roll, 'YXZ'));
      this.m.compose(this.pos.set(p.x, bob, p.z), this.q, this.scl);
      mesh.setMatrixAt(i, this.m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
}
