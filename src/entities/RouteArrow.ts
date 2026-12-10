import * as THREE from 'three';
import { damp, wrapAngle } from '../core/MathUtils';

const HIDE_DIST = 10; // hide only when the target is this close AND on screen
const ORBIT_RADIUS = 3.1;
const HEIGHT = 1.5;
const SCALE = 1.45;
/** Visible region (NDC); the top is tighter because the cash HUD sits there. */
const SCREEN_X = 0.85;
const SCREEN_TOP = 0.78;
const SCREEN_BOTTOM = -0.88;

/**
 * Chunky 3D arrow orbiting the cab ~3 m out on the side facing the target, its face
 * tilted toward the camera so it reads clearly at any heading.
 */
export class RouteArrow {
  readonly root = new THREE.Group();
  private readonly mesh: THREE.Mesh;
  private yaw = 0;
  private show = 0;
  private t = 0;
  /** True when the target is outside the visible region (edge indicator takes over). */
  targetOffScreen = false;
  private readonly ndc = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();

  constructor() {
    const s = new THREE.Shape();
    s.moveTo(0, 1.1);
    s.lineTo(0.9, 0.05);
    s.lineTo(0.34, 0.05);
    s.lineTo(0.34, -0.85);
    s.lineTo(-0.34, -0.85);
    s.lineTo(-0.34, 0.05);
    s.lineTo(-0.9, 0.05);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 });
    geo.rotateX(Math.PI / 2); // tip → +Z, face → +Y
    geo.center();
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: 0x4fd1b5, emissive: 0x2fb898, emissiveIntensity: 0.6, roughness: 0.5, flatShading: true,
        // Drawn over buildings and trees: never lose the arrow behind scenery.
        depthTest: false, depthWrite: false, transparent: true,
      }),
    );
    this.mesh.renderOrder = 20;
    this.root.add(this.mesh);
    this.root.visible = false;
  }

  /** Is a world point inside the comfortable on-screen region? */
  static onScreen(p: THREE.Vector3, camera: THREE.Camera, scratch: THREE.Vector3): boolean {
    scratch.copy(p).project(camera);
    return scratch.z < 1 && Math.abs(scratch.x) < SCREEN_X && scratch.y < SCREEN_TOP && scratch.y > SCREEN_BOTTOM;
  }

  update(dt: number, anchor: THREE.Vector3, target: THREE.Vector3 | null, camera: THREE.Camera, enabled: boolean): void {
    this.t += dt;
    let want = 0;
    this.targetOffScreen = false;
    if (enabled && target) {
      const dx = target.x - anchor.x;
      const dz = target.z - anchor.z;
      this.ndc.set(target.x, 0.5, target.z);
      const onScreen = RouteArrow.onScreen(this.ndc, camera, this.ndc);
      this.targetOffScreen = !onScreen;
      want = onScreen && Math.hypot(dx, dz) < HIDE_DIST ? 0 : 1;
      const targetYaw = Math.atan2(dx, dz);
      if (this.show < 0.05) this.yaw = targetYaw; // appear already pointing the right way
      this.yaw += wrapAngle(targetYaw - this.yaw) * (1 - Math.exp(-7 * dt));
    }
    this.show = damp(this.show, want, want ? 9 : 6, dt);
    this.root.visible = this.show > 0.02;
    if (!this.root.visible) return;

    // Orbit position on the target side of the cab, with a gentle forward nudge.
    this.fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const nudge = Math.sin(this.t * 5) * 0.18;
    this.root.position
      .copy(anchor)
      .addScaledVector(this.fwd, ORBIT_RADIUS + nudge)
      .setY(HEIGHT + Math.sin(this.t * 2.5) * 0.08);

    // Basis: tip along fwd, face normal tilted toward the camera (kept perpendicular to fwd).
    this.up.copy(camera.position).sub(this.root.position).normalize();
    this.up.addScaledVector(this.fwd, -this.up.dot(this.fwd)).normalize();
    this.side.crossVectors(this.up, this.fwd);
    this.basis.makeBasis(this.side, this.up, this.fwd);
    this.root.quaternion.setFromRotationMatrix(this.basis);

    const pop = this.show * (1 + 0.15 * Math.sin(Math.min(this.show, 1) * Math.PI));
    this.root.scale.setScalar(SCALE * pop);
  }
}
