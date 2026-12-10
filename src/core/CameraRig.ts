import * as THREE from 'three';
import { clamp, damp } from './MathUtils';

/**
 * Fixed-yaw, top-down angled chase camera with smooth damping, velocity
 * look-ahead and a gentle speed-based pull-back.
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  /** Driving offset from the focus point (fixed yaw: screen-up == world +Z). */
  /** Pulled well back so the cab is ~15% of a portrait screen's width and the road ahead shows. */
  private readonly offset = new THREE.Vector3(0, 38, -23);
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
  /** Impact shake (decays) and boost punch (brief extra pull-back). */
  private shakeAmp = 0;
  private punchK = 0;
  private readonly shakeOff = new THREE.Vector3();
  /** Smoothed camera position (shake + intro swoop are applied on top of it). */
  private readonly base = new THREE.Vector3();
  /** Intro swoop: 0 → 1 glide from a high view over the town down to the normal framing. */
  private swoopK = 1;
  private swoopDur = 1;
  private swoopFast = false;
  private readonly swoopPos = new THREE.Vector3();
  private readonly swoopLook = new THREE.Vector3();
  private readonly look = new THREE.Vector3();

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

  /** Screen shake, 0..1 (wall hits). */
  shake(amount: number): void {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  /** Brief pull-back kick, 0..1 (drift boost). */
  punch(amount: number): void {
    this.punchK = Math.max(this.punchK, amount);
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
    this.base.copy(target).add(this.blendedOffset);
    this.camera.position.copy(this.base);
    this.camera.lookAt(target);
  }

  /**
   * Opening shot: start high over the town looking at `look`, glide down to the normal framing
   * over `seconds` (same yaw throughout, so drag directions never flip).
   */
  introSwoop(from: THREE.Vector3, look: THREE.Vector3, seconds: number): void {
    this.swoopPos.copy(from);
    this.swoopLook.copy(look);
    this.swoopDur = seconds;
    this.swoopK = 0;
    this.swoopFast = false;
    this.camera.position.copy(from);
    this.camera.lookAt(look);
  }

  /** First touch during the swoop: finish it quickly instead of making the player wait. */
  skipSwoop(): void {
    this.swoopFast = true;
  }

  get swooping(): boolean {
    return this.swoopK < 1;
  }

  update(dt: number, target: THREE.Vector3, velocity: THREE.Vector3, speedRatio: number): void {
    // Look ahead in the direction of travel so the player sees what's coming: further along the
    // portrait screen's long axis (Z) than sideways (X), so the cab stays well inside the frame.
    this.tmp.copy(velocity).multiplyScalar(0.5);
    this.tmp.x = clamp(this.tmp.x, -4.5, 4.5);
    this.tmp.z = clamp(this.tmp.z, -8, 9);
    this.lookAhead.x = damp(this.lookAhead.x, this.tmp.x, 2.2, dt);
    this.lookAhead.z = damp(this.lookAhead.z, this.tmp.z, 2.2, dt);

    this.focus.x = damp(this.focus.x, target.x + this.lookAhead.x, 7, dt);
    this.focus.z = damp(this.focus.z, target.z + this.lookAhead.z, 7, dt);
    this.focus.y = 0;

    this.punchK = damp(this.punchK, 0, 2.5, dt);
    this.zoom = damp(this.zoom, 1 + clamp(speedRatio, 0, 1) * 0.2 + this.punchK * 0.1, 2, dt);
    this.footBlend = damp(this.footBlend, this.footTarget, 2.4, dt);
    const ease = this.footBlend * this.footBlend * (3 - 2 * this.footBlend);
    this.blendedOffset.lerpVectors(this.offset, this.footOffset, ease);
    this.desiredPos.copy(this.blendedOffset).multiplyScalar(this.zoom).add(this.focus);

    const p = this.base;
    p.x = damp(p.x, this.desiredPos.x, 9, dt);
    p.y = damp(p.y, this.desiredPos.y, 4, dt);
    p.z = damp(p.z, this.desiredPos.z, 9, dt);
    this.shakeAmp = damp(this.shakeAmp, 0, 9, dt);
    const a = this.shakeAmp * 0.45;
    this.shakeOff.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a * 0.5, (Math.random() - 0.5) * a);
    this.camera.position.copy(p).add(this.shakeOff);
    this.look.copy(this.focus);
    if (this.swoopK < 1) {
      this.swoopK = Math.min(1, this.swoopK + dt / (this.swoopFast ? 0.45 : this.swoopDur));
      const k = this.swoopK;
      const e = k * k * k * (k * (k * 6 - 15) + 10); // smootherstep
      this.camera.position.lerpVectors(this.swoopPos, this.camera.position, e);
      this.look.lerpVectors(this.swoopLook, this.focus, e);
    }
    this.camera.lookAt(this.look);
  }

  /** Ground point the camera looks at (target + look-ahead): shadows are centred here. */
  get focusPoint(): THREE.Vector3 {
    return this.focus;
  }

  /** Screen-space (x right, y up) → world XZ direction. */
  screenToWorld = (x: number, y: number): { x: number; z: number } => ({
    x: this.screenRight.x * x + this.screenUp.x * y,
    z: this.screenRight.z * x + this.screenUp.z * y,
  });
}
