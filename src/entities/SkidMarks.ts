import * as THREE from 'three';

const MAX_SEGMENTS = 700;
const MIN_SEGMENT = 0.25;

/** Ring-buffered tire-mark segments drawn with a single instanced mesh. */
export class SkidMarks {
  readonly mesh: THREE.InstancedMesh;
  private next = 0;
  private readonly last: Array<THREE.Vector3 | null> = [null, null];
  private readonly matrix = new THREE.Matrix4();
  private readonly quat = new THREE.Quaternion();
  private readonly pos = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x5a4636,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_SEGMENTS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.matrix.makeScale(0, 0, 0);
    for (let i = 0; i < MAX_SEGMENTS; i++) this.mesh.setMatrixAt(i, this.matrix);
  }

  /** Call every frame per wheel; `active` false breaks the trail. */
  track(wheel: 0 | 1, point: THREE.Vector3, active: boolean): void {
    if (!active) {
      this.last[wheel] = null;
      return;
    }
    const prev = this.last[wheel];
    if (!prev) {
      this.last[wheel] = point.clone();
      return;
    }
    const dx = point.x - prev.x;
    const dz = point.z - prev.z;
    const len = Math.hypot(dx, dz);
    if (len < MIN_SEGMENT) return;

    this.pos.set((point.x + prev.x) / 2, 0.025, (point.z + prev.z) / 2);
    this.quat.setFromAxisAngle(this.up, Math.atan2(dx, dz));
    this.scale.set(0.3, 1, len + 0.05);
    this.matrix.compose(this.pos, this.quat, this.scale);
    this.mesh.setMatrixAt(this.next, this.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.next = (this.next + 1) % MAX_SEGMENTS;
    prev.copy(point);
  }
}
