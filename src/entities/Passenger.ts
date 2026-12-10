import * as THREE from 'three';
import { clamp, smoothstep } from '../core/MathUtils';
import { SHOULDER, buildPassengerVariants } from './CharacterMesh';

type Anim = 'hidden' | 'waiting' | 'walking';
export type Reaction = 'happy' | 'grumpy' | null;
const REACT_TIME = 0.8;


/**
 * Low-poly fare (3 looks, none teal like the player). Waves at the cab while
 * waiting under a bobbing pin marker; walks with simple tweens for pickup / drop-off.
 */
export class Passenger {
  readonly root = new THREE.Group();
  readonly position = new THREE.Vector3();
  private anim: Anim = 'hidden';
  private readonly body = new THREE.Group();
  private readonly arm = new THREE.Group();
  private readonly pin = new THREE.Group();
  private readonly variants = buildPassengerVariants();
  private variant = 0;
  private t = 0;
  private yaw = 0;
  private walkT = 0;
  private walkDur = 1;
  private growAtStart = false;
  private shrinkAtEnd = false;
  private reaction: Reaction = null;
  private reactT = 0;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();

  constructor() {
    this.root.name = 'Passenger';
    this.root.visible = false;
    this.root.add(this.body, this.pin);
    // Every look is built once; showWaiting() swaps which one is visible.
    for (const v of this.variants) {
      this.body.add(v.body);
      this.arm.add(v.arm);
    }
    this.setVariant(0);
    // Waving arm, pivot at the shoulder (character's right = local -X).
    this.arm.position.copy(SHOULDER);
    this.body.add(this.arm);

    // Pin marker: easy to spot from the car.
    const pinMat = new THREE.MeshStandardMaterial({
      color: 0xff6b5a, roughness: 0.8, flatShading: true, emissive: 0xff4a36, emissiveIntensity: 0.55,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 4).rotateX(Math.PI), pinMat);
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), pinMat);
    ball.position.y = 0.45;
    this.pin.add(cone, ball);
    this.pin.position.y = 2.7;
  }

  get isHidden(): boolean {
    return this.anim === 'hidden';
  }

  get walkDone(): boolean {
    return this.anim === 'walking' && this.walkT >= this.walkDur;
  }

  /** Next look in the cycle, so consecutive fares look different. */
  private setVariant(i: number): void {
    this.variant = i % this.variants.length;
    this.variants.forEach((v, k) => {
      v.body.visible = k === this.variant;
      v.arm.visible = k === this.variant;
    });
  }

  showWaiting(x: number, z: number): void {
    this.setVariant(this.variant + 1);
    this.position.set(x, 0, z);
    this.anim = 'waiting';
    this.root.visible = true;
    this.root.scale.setScalar(1);
    this.t = 0;
  }

  /** Optional `reaction` plays at the start point (happy jump / grumpy shrug) before walking. */
  walk(
    from: THREE.Vector3, to: THREE.Vector3, speed: number, growAtStart: boolean, shrinkAtEnd: boolean,
    reaction: Reaction = null,
  ): void {
    this.reaction = reaction;
    this.reactT = reaction ? REACT_TIME : 0;
    this.from.set(from.x, 0, from.z);
    this.to.set(to.x, 0, to.z);
    this.walkDur = Math.max(0.35, this.from.distanceTo(this.to) / speed);
    this.walkT = 0;
    this.growAtStart = growAtStart;
    this.shrinkAtEnd = shrinkAtEnd;
    this.yaw = Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z);
    this.anim = 'walking';
    this.root.visible = true;
  }

  hide(): void {
    this.anim = 'hidden';
    this.root.visible = false;
  }

  /** @param lookX,lookZ point to face while waiting (the cab). */
  update(dt: number, lookX: number, lookZ: number): void {
    if (this.anim === 'hidden') return;
    this.t += dt;
    let scale = 1;
    let bob = 0;

    if (this.anim === 'waiting') {
      const want = Math.atan2(lookX - this.position.x, lookZ - this.position.z);
      this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * (1 - Math.exp(-6 * dt));
      this.arm.rotation.set(0, 0, -2.5 + Math.sin(this.t * 9) * 0.45); // raised, waving
      bob = Math.abs(Math.sin(this.t * 3)) * 0.05; // little impatient bounce
      this.pin.visible = true;
      this.pin.position.y = 2.7 + Math.sin(this.t * 3) * 0.15;
      this.pin.rotation.y = this.t * 2;
    } else if (this.reactT > 0) {
      this.reactT -= dt;
      const k = 1 - this.reactT / REACT_TIME;
      this.position.copy(this.from);
      this.pin.visible = false;
      if (this.growAtStart) scale = 0.25 + 0.75 * smoothstep(0, 0.3, k);
      if (this.reaction === 'happy') {
        // Two little hops with the arm thrown up.
        bob = Math.abs(Math.sin(k * Math.PI * 2)) * 0.45;
        this.arm.rotation.set(0, 0, -2.8 + Math.sin(this.t * 16) * 0.3);
      } else {
        // Grumpy shrug: arm out, body sags, head shakes via body yaw wobble.
        this.arm.rotation.set(0, 0, -0.9);
        bob = -Math.sin(k * Math.PI) * 0.12;
        this.body.rotation.y = Math.sin(this.t * 14) * 0.25 * (1 - k);
      }
    } else {
      this.body.rotation.y = 0;
      this.walkT = Math.min(this.walkT + dt, this.walkDur);
      const k = this.walkT / this.walkDur;
      this.position.lerpVectors(this.from, this.to, k);
      this.arm.rotation.set(Math.sin(this.t * 14) * 0.5, 0, -0.1);
      bob = Math.abs(Math.sin(this.t * 14)) * 0.08;
      this.pin.visible = false;
      if (this.growAtStart) scale = Math.min(scale, 0.25 + 0.75 * smoothstep(0, 0.3, k));
      if (this.shrinkAtEnd) scale = Math.min(scale, 1 - smoothstep(0.7, 1, k));
    }

    this.body.position.y = bob;
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
    this.root.scale.setScalar(clamp(scale, 0.001, 1));
  }
}
