import * as THREE from 'three';

const MAX = 40;

interface Line { x: number; y: number; z: number; yaw: number; life: number; maxLife: number; len: number }

/**
 * Wind streaks for speed sensation: thin white lines spawned ahead of / beside the cab, aligned
 * with its velocity and fixed in the world, so the cab rushes past them. One instanced draw.
 */
export class SpeedLines {
  readonly mesh: THREE.InstancedMesh;
  private readonly lines: Line[] = [];
  private next = 0;
  private acc = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor() {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, fog: false });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 1), mat, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX; i++) this.lines.push({ x: 0, y: 0, z: 0, yaw: 0, life: 0, maxLife: 1, len: 1 });
  }

  /** intensity 0..1 (speed above ~50 km/h, boosts). */
  update(dt: number, pos: THREE.Vector3, vel: THREE.Vector3, intensity: number): void {
    const speed = Math.hypot(vel.x, vel.z);
    this.acc += dt * intensity * 55;
    while (this.acc >= 1 && speed > 1) {
      this.acc -= 1;
      const l = this.lines[this.next];
      this.next = (this.next + 1) % MAX;
      if (!l) continue;
      const fx = vel.x / speed;
      const fz = vel.z / speed;
      const ahead = 4 + Math.random() * 10;
      const side = (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 4.5);
      l.x = pos.x + fx * ahead - fz * side;
      l.z = pos.z + fz * ahead + fx * side;
      l.y = 0.5 + Math.random() * 2.8;
      l.yaw = Math.atan2(fx, fz);
      l.maxLife = l.life = 0.3 + Math.random() * 0.2;
      l.len = 1.2 + speed * 0.12;
    }
    this.acc = Math.min(this.acc, 1);
    for (let i = 0; i < MAX; i++) {
      const l = this.lines[i];
      if (!l) continue;
      l.life = Math.max(0, l.life - dt);
      const t = l.life / l.maxLife;
      const k = l.life > 0 ? Math.sin(t * Math.PI) : 0; // grow then shrink: no popping
      this.q.setFromAxisAngle(this.up, l.yaw);
      this.m.compose(this.p.set(l.x, l.y, l.z), this.q, this.s.set(k, k, l.len * k));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
