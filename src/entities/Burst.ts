import * as THREE from 'three';

const MAX = 280;

export interface BurstOptions {
  color: number;
  size: number;
  life: number;
  /** m/s² downward. */
  gravity: number;
  /** Tumbling (leaves / petals / splinters). */
  spin?: number;
  /** Size multiplier reached at end of life (foam rings grow, drops shrink). */
  grow?: number;
  /** Squashed flat on the ground / water (wake foam). */
  flat?: boolean;
}

interface Particle {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  rx: number; ry: number; spin: number;
  life: number; maxLife: number; size: number; grow: number;
  gravity: number; flat: boolean;
}

/** Pooled, coloured low-poly particles in one instanced draw: leaves, petals, splinters, splashes. */
export class Burst {
  readonly mesh: THREE.InstancedMesh;
  private readonly pool: Particle[] = [];
  private next = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e: THREE.Euler;
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();

  /**
   * `leaf`: a leaf-shaped pool (flat geometry, see LeafGeometry) that rocks side to side as it
   * flutters down and lies flat once landed, instead of tumbling like a chip.
   */
  constructor(private readonly leaf?: { geometry: THREE.BufferGeometry; material: THREE.Material }) {
    const geo = leaf?.geometry ?? new THREE.OctahedronGeometry(0.5, 0);
    const mat = leaf?.material ?? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
    this.e = new THREE.Euler(0, 0, 0, leaf ? 'YXZ' : 'XYZ');
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX; i++) {
      this.pool.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, spin: 0,
        life: 0, maxLife: 1, size: 0, grow: 1, gravity: 0, flat: false,
      });
      this.mesh.setColorAt(i, this.c.setHex(0xffffff));
    }
    this.update(0);
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, o: BurstOptions): void {
    const i = this.next;
    const pt = this.pool[i];
    this.next = (i + 1) % MAX;
    if (!pt) return;
    Object.assign(pt, {
      x, y, z, vx, vy, vz, rx: Math.random() * 6.28, ry: Math.random() * 6.28,
      spin: (o.spin ?? 0) * (Math.random() < 0.5 ? -1 : 1), life: o.life * (0.75 + Math.random() * 0.5),
      size: o.size * (0.7 + Math.random() * 0.6), grow: o.grow ?? 1, gravity: o.gravity, flat: o.flat ?? false,
    });
    pt.maxLife = pt.life;
    this.mesh.setColorAt(i, this.c.setHex(o.color));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /** `count` particles flung out from a point (velocity spread + upward kick + carried velocity). */
  spray(x: number, y: number, z: number, count: number, spread: number, up: number, carryX: number, carryZ: number,
    colors: readonly number[], o: Omit<BurstOptions, 'color'>): void {
    for (let n = 0; n < count; n++) {
      const a = Math.random() * Math.PI * 2;
      const r = spread * (0.4 + Math.random() * 0.6);
      const color = colors[n % colors.length] ?? 0xffffff;
      this.emit(x, y, z, Math.cos(a) * r + carryX, up * (0.5 + Math.random() * 0.7), Math.sin(a) * r + carryZ, { ...o, color });
    }
  }

  update(dt: number): void {
    const drag = Math.exp(-2.2 * dt);
    for (let i = 0; i < MAX; i++) {
      const pt = this.pool[i];
      if (!pt) continue;
      let scale = 0;
      if (pt.life > 0) {
        pt.life -= dt;
        pt.vy -= pt.gravity * dt;
        // Leaves and petals flutter: strong air drag once they fall.
        const fall = pt.spin !== 0 && pt.vy < 0 ? Math.exp(-5 * dt) : 1;
        pt.vx *= drag; pt.vz *= drag; pt.vy *= drag * fall;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
        if (this.leaf && pt.vy < 0 && pt.y > 0.03) {
          // Falling leaf: swing side to side across its heading.
          const swing = Math.cos(pt.rx * 0.45) * 0.9 * dt;
          pt.x += Math.cos(pt.ry) * swing; pt.z -= Math.sin(pt.ry) * swing;
        }
        if (pt.y < 0.03) { pt.y = 0.03; pt.vy = 0; pt.vx *= 0.5; pt.vz *= 0.5; if (this.leaf) pt.spin = 0; }
        pt.rx += pt.spin * dt;
        pt.ry += pt.spin * 0.7 * dt;
        const t = 1 - Math.max(pt.life, 0) / pt.maxLife;
        scale = pt.size * (1 + (pt.grow - 1) * t) * Math.min(1, (1 - t) * 4);
      }
      this.p.set(pt.x, pt.y, pt.z);
      if (this.leaf) {
        const air = pt.y > 0.03;
        this.q.setFromEuler(this.e.set(air ? Math.sin(pt.rx * 0.9) * 0.7 : 0, pt.ry, air ? Math.sin(pt.rx * 0.45) * 0.9 : 0));
        this.s.setScalar(scale);
      } else if (pt.flat) {
        this.q.setFromEuler(this.e.set(0, pt.ry, 0));
        this.s.set(scale, scale * 0.15, scale);
      } else {
        this.q.setFromEuler(this.e.set(pt.rx, pt.ry, 0));
        this.s.set(scale, scale * (pt.spin !== 0 ? 0.25 : 1), scale);
      }
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
