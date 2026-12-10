import * as THREE from 'three';
import { clamp, damp } from './MathUtils';

/**
 * Fixed-yaw, top-down angled chase camera with smooth damping, velocity
 * look-ahead and a gentle speed-based pull-back.
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  /** Driving offset from the focus point (fixed yaw: screen-up == world +Z). */
  private readonly offset = new THREE.Vector3(0, 23, -14);
  /** Closer on-foot framing; same yaw so screen-relative controls never flip. */
  private readonly footOffset = new THREE.Vector3(0, 13.5, -8.2);
  private readonly blendedOffset = new THREE.Vector3();
  /** 0 = driving framing, 1 = on-foot framing (smoothly damped). */
  private footBlend = 1;
  private footTarget = 1;
  private readonly lookAhead = new THREE.Vector3();
  private readonly focus = new THREE.Vector3();
  private readonly desiredPos = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private zoom = 1;

  private readonly screenUp: { x: number; z: number };
  private readonly screenRight: { x: number; z: number };

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.5, 300);
    const len = Math.hypot(this.offset.x, this.offset.z);
    this.screenUp = { x: -this.offset.x / len, z: -this.offset.z / len };
    // Camera looks along screenUp; screen-right is screenUp rotated -90° about +Y.
    this.screenRight = { x: -this.screenUp.z, z: this.screenUp.x };
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    // Keep horizontal coverage comfortable on very narrow screens.
    this.camera.fov = aspect < 0.5 ? 48 : 42;
    this.camera.updateProjectionMatrix();
  }

  /** Blend toward on-foot (true) or driving (false) framing. */
  setOnFoot(onFoot: boolean): void {
    this.footTarget = onFoot ? 1 : 0;
  }

  snapTo(target: THREE.Vector3): void {
    this.focus.copy(target);
    this.lookAhead.set(0, 0, 0);
    this.footBlend = this.footTarget;
    this.blendedOffset.lerpVectors(this.offset, this.footOffset, this.footBlend);
    this.camera.position.copy(target).add(this.blendedOffset);
    this.camera.lookAt(target);
  }

  update(dt: number, target: THREE.Vector3, velocity: THREE.Vector3, speedRatio: number): void {
    // Look ahead in the direction of travel so the player sees what's coming.
    // Kept modest so targets ahead don't slide under the top HUD.
    this.tmp.copy(velocity).multiplyScalar(0.28);
    const maxAhead = 4.5;
    if (this.tmp.length() > maxAhead) this.tmp.setLength(maxAhead);
    this.lookAhead.x = damp(this.lookAhead.x, this.tmp.x, 2.6, dt);
    this.lookAhead.z = damp(this.lookAhead.z, this.tmp.z, 2.6, dt);

    this.focus.x = damp(this.focus.x, target.x + this.lookAhead.x, 7, dt);
    this.focus.z = damp(this.focus.z, target.z + this.lookAhead.z, 7, dt);
    this.focus.y = 0;

    this.zoom = damp(this.zoom, 1 + clamp(speedRatio, 0, 1) * 0.16, 2, dt);
    this.footBlend = damp(this.footBlend, this.footTarget, 2.4, dt);
    const ease = this.footBlend * this.footBlend * (3 - 2 * this.footBlend);
    this.blendedOffset.lerpVectors(this.offset, this.footOffset, ease);
    this.desiredPos.copy(this.blendedOffset).multiplyScalar(this.zoom).add(this.focus);

    const p = this.camera.position;
    p.x = damp(p.x, this.desiredPos.x, 9, dt);
    p.y = damp(p.y, this.desiredPos.y, 4, dt);
    p.z = damp(p.z, this.desiredPos.z, 9, dt);
    this.camera.lookAt(this.focus);
  }

  /** Screen-space (x right, y up) → world XZ direction. */
  screenToWorld = (x: number, y: number): { x: number; z: number } => ({
    x: this.screenRight.x * x + this.screenUp.x * y,
    z: this.screenRight.z * x + this.screenUp.z * y,
  });
}
