import * as THREE from 'three';

const MAX = 48;

interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number; }

/** Golden burst for purchases (one instanced draw call). */
export class Sparkles {
  readonly mesh: THREE.InstancedMesh;
  private readonly pool: Spark[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private t = 0;

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshStandardMaterial({ color: 0xffe27a, emissive: 0xffc531, emissiveIntensity: 1.2 }),
      MAX,
    );
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX; i++) this.pool.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0 });
    this.update(0);
  }

  burst(at: THREE.Vector3): void {
    for (const sp of this.pool) {
      const a = Math.random() * Math.PI * 2;
      const r = 2 + Math.random() * 3;
      sp.x = at.x; sp.y = 1.2; sp.z = at.z;
      sp.vx = Math.cos(a) * r; sp.vz = Math.sin(a) * r; sp.vy = 4 + Math.random() * 4;
      sp.life = 0.6 + Math.random() * 0.5;
      sp.size = 0.7 + Math.random() * 0.8;
    }
  }

  update(dt: number): void {
    this.t += dt;
    for (let i = 0; i < MAX; i++) {
      const sp = this.pool[i];
      if (!sp) continue;
      let scale = 0;
      if (sp.life > 0) {
        sp.life -= dt;
        sp.vy -= 12 * dt;
        sp.x += sp.vx * dt; sp.y = Math.max(0.1, sp.y + sp.vy * dt); sp.z += sp.vz * dt;
        scale = sp.size * Math.min(1, sp.life * 3);
      }
      this.p.set(sp.x, sp.y, sp.z);
      this.q.setFromEuler(this.e.set(this.t * 6 + i, this.t * 4, 0));
      this.s.setScalar(Math.max(0, scale));
      this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
