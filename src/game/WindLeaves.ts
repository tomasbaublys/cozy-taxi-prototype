import * as THREE from 'three';
import { WIND } from '../core/Wind';
import { leafColor, leafGeometry, leafMaterial } from '../entities/LeafGeometry';

export interface LeafSource { x: number; z: number; top: number }

const MAX = 22;
/** Trees shedding leaves: roughly the visible area around the focus, reaching a little upwind (−X). */
const AREA = { xMin: -10, xMax: 6, zMin: -9, zMax: 15 };
/** Leaves drifting further than this from the focus are recycled. */
const KEEP = 22;
/** Wind blows towards +X, a little +Z (matches the plant sway shader). */
const WIND_DIR = new THREE.Vector2(0.95, 0.3).normalize();
const REST = [1.6, 3] as const;
const FADE = 0.6;

interface Leaf {
  on: boolean; x: number; y: number; z: number; vx: number; vz: number;
  yaw: number; phase: number; rate: number; amp: number; fall: number; tumble: number; tilt: number;
  size: number; rest: number;
}

/**
 * Leaves the wind tears off nearby trees: a light trickle in calm air, a flurry in gusts, drifting
 * downwind. Each one swings like a falling leaf (side-to-side pendulum, tilting at the ends, falling
 * fastest through the middle of the swing), some tumble end over end, then they lie on the ground a
 * moment and shrink away. One instanced draw, ≤ 22 leaves.
 */
export class WindLeaves {
  readonly mesh: THREE.InstancedMesh;
  private readonly pool: Leaf[] = [];
  private near: LeafSource[] = [];
  private scanT = 0;
  private spawnAcc = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();

  constructor(private readonly trees: readonly LeafSource[]) {
    this.mesh = new THREE.InstancedMesh(leafGeometry(), leafMaterial(), MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX; i++) {
      this.pool.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, phase: 0, rate: 0, amp: 0, fall: 0, tumble: 0, tilt: 0, size: 0, rest: 0 });
      this.mesh.setColorAt(i, this.c.setHex(leafColor()));
      this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
    }
  }

  /** 0 in calm air .. 1 at the top of a gust. */
  static gust(): number {
    return THREE.MathUtils.clamp((WIND.strength.value - 0.95) / 0.35, 0, 1);
  }

  update(dt: number, f: THREE.Vector3): void {
    const g = WindLeaves.gust();
    if ((this.scanT -= dt) <= 0) {
      this.scanT = 0.5;
      this.near = this.trees.filter((t) => t.x - f.x > AREA.xMin && t.x - f.x < AREA.xMax && t.z - f.z > AREA.zMin && t.z - f.z < AREA.zMax);
    }
    // A slow trickle in calm air, a flurry in gusts; nothing at all without trees nearby.
    this.spawnAcc += dt * (0.35 + 3.2 * g * g) * Math.min(1, this.near.length / 4);
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      this.spawn();
    }
    const windX = WIND_DIR.x * (0.35 + 1.6 * g);
    const windZ = WIND_DIR.y * (0.35 + 1.6 * g);
    const follow = Math.min(1, dt * 1.4);
    for (let i = 0; i < MAX; i++) {
      const l = this.pool[i];
      if (!l?.on) continue;
      let scale = l.size;
      if (l.y > 0.03) {
        // Airborne: drift with the wind (lagging behind gusts), swing side to side, flutter down.
        l.vx += (windX - l.vx) * follow;
        l.vz += (windZ - l.vz) * follow;
        l.phase += l.rate * dt;
        const swing = Math.cos(l.phase) * l.amp;
        l.x += (l.vx + Math.cos(l.yaw) * swing) * dt;
        l.z += (l.vz - Math.sin(l.yaw) * swing) * dt;
        l.y -= l.fall * (0.45 + 0.75 * Math.abs(Math.cos(l.phase))) * dt;
        l.yaw += Math.sin(l.phase * 0.5) * 0.6 * dt;
        l.tilt += l.tumble * dt;
        if (l.y <= 0.03) { l.y = 0.03; l.rest = REST[0] + Math.random() * (REST[1] - REST[0]); }
        this.e.set(0.35 * Math.sin(l.phase * 0.7) + l.tilt, l.yaw, Math.sin(l.phase) * 0.85);
      } else {
        // Settled: lie flat, nudged along by strong gusts, then shrink away.
        l.x += windX * 0.12 * g * dt;
        l.z += windZ * 0.12 * g * dt;
        l.rest -= dt;
        scale *= Math.min(1, Math.max(0, l.rest / FADE));
        if (l.rest <= 0) l.on = false;
        this.e.set(0, l.yaw, 0);
      }
      if (Math.abs(l.x - f.x) > KEEP || Math.abs(l.z - f.z) > KEEP) l.on = false;
      if (!l.on) scale = 0;
      this.q.setFromEuler(this.e);
      this.m.compose(this.p.set(l.x, l.y, l.z), this.q, this.s.setScalar(scale));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private spawn(): void {
    const tree = this.near[Math.floor(Math.random() * this.near.length)];
    const i = this.pool.findIndex((l) => !l.on);
    const l = this.pool[i];
    if (!tree || !l) return;
    // From the downwind rim of the crown, so they're seen leaving the tree, not hidden under it.
    const a = Math.atan2(WIND_DIR.y, WIND_DIR.x) + (Math.random() - 0.5) * 2.2;
    const r = tree.top * (0.42 + Math.random() * 0.2);
    const k = Math.random();
    Object.assign(l, {
      on: true, x: tree.x + Math.cos(a) * r, z: tree.z + Math.sin(a) * r, y: tree.top * (0.55 + Math.random() * 0.35),
      vx: 0, vz: 0, yaw: Math.random() * Math.PI * 2, phase: Math.random() * 6.28,
      rate: 2.4 + k * 1.6, amp: 0.7 + Math.random() * 0.5, fall: 0.5 + Math.random() * 0.3,
      // About one in four tumbles end over end instead of rocking.
      tumble: Math.random() < 0.25 ? (Math.random() < 0.5 ? -1 : 1) * (4 + k * 4) : 0, tilt: 0,
      size: 0.2 + Math.random() * 0.11, rest: 0,
    });
    this.mesh.setColorAt(i, this.c.setHex(leafColor(0.3)));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
