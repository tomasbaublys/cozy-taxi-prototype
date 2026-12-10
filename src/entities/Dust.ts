import * as THREE from 'three';

const MAX = 120;

interface Particle {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; maxLife: number; size: number;
}

/** Cheap pooled dust puffs (one instanced draw call). */
export class Dust {
  readonly mesh: THREE.InstancedMesh;
  private readonly pool: Particle[] = [];
  private next = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor() {
    const geo = new THREE.IcosahedronGeometry(0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xf3e2c6, roughness: 1, flatShading: true });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX; i++) {
      this.pool.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, size: 0 });
    }
  }

  emit(at: THREE.Vector3, carVel: THREE.Vector3, strength: number): void {
    const pt = this.pool[this.next];
    this.next = (this.next + 1) % MAX;
    if (!pt) return;
    pt.x = at.x + (Math.random() - 0.5) * 0.4;
    pt.y = 0.2;
    pt.z = at.z + (Math.random() - 0.5) * 0.4;
    // Puffs lag behind the car and spread sideways.
    pt.vx = carVel.x * 0.15 + (Math.random() - 0.5) * 2.2;
    pt.vy = 0.8 + Math.random() * 1.2;
    pt.vz = carVel.z * 0.15 + (Math.random() - 0.5) * 2.2;
    pt.maxLife = pt.life = 0.45 + Math.random() * 0.35;
    pt.size = (0.45 + Math.random() * 0.4) * (0.6 + 0.4 * strength);
  }

  update(dt: number): void {
    const drag = Math.exp(-3 * dt);
    for (let i = 0; i < MAX; i++) {
      const pt = this.pool[i];
      if (!pt) continue;
      let scale = 0;
      if (pt.life > 0) {
        pt.life -= dt;
        pt.vx *= drag; pt.vy *= drag; pt.vz *= drag;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
        const t = 1 - Math.max(pt.life, 0) / pt.maxLife;
        scale = pt.size * Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.15));
      }
      this.p.set(pt.x, pt.y, pt.z);
      this.s.setScalar(Math.max(scale, 0));
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
