import * as THREE from 'three';
import type { DriveCommand } from '../core/DriveController';
import { type AABB, pushCircleOutOfAABB } from '../core/Collision';
import { clamp, damp, lerp, moveToward, smoothstep } from '../core/MathUtils';
import { buildTaxiMesh, type TaxiRig, WHEEL_RADIUS } from './TaxiMesh';

/** All driving-feel knobs in one place (units: m, s, rad). */
export const TAXI_TUNING = {
  maxSpeed: 21,
  maxReverse: 8,
  accel: 30,
  reverseAccel: 18,
  brakeDecel: 48,
  coastDecel: 5,
  drag: 0.35,
  handbrakeDecel: 9,
  parkedDecel: 30,
  // Target assist (near pickup / drop-off): turning circle well inside the 6 m zone.
  assistSpeed: 35 / 3.6,
  assistSteerHigh: 0.45,
  assistBrake: 14,
  wheelBase: 2.3,
  maxSteerLow: 0.62,
  maxSteerHigh: 0.26,
  steerResponse: 12,
  yawResponse: 11,
  // Traction curve: full grip → drift grip as lateral slip builds.
  grip: 12.5,
  driftGrip: 6.5,
  handbrakeGrip: 1.8,
  driftSlipEnter: 5.2,
  driftSlipExit: 2.2,
  driftYawBoost: 0.25,
  driftScrub: 2.5,
  slideToForward: 0.35,
  // Suspension feel.
  pitchPerAccel: 0.0032,
  rollPerAccel: 0.0065,
  springK: 140,
  springC: 13,
  // Collision.
  radius: 1.0,
  circleOffset: 0.85,
  restitution: 0.25,
} as const;

export class Taxi {
  readonly rig: TaxiRig = buildTaxiMesh();
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  readonly forward = new THREE.Vector3(0, 0, 1);
  readonly right = new THREE.Vector3(1, 0, 0); // local +X ("left" side of the car)

  yaw = 0;
  forwardSpeed = 0;
  lateralSpeed = 0;
  steerAngle = 0;
  yawRate = 0;
  driftAmount = 0;
  throttle = 0;
  /** Strongest impact this frame (m/s), for future screen shake / SFX. */
  lastImpact = 0;
  /** Parked & empty: parking brake holds the car, steering recentres. */
  parked = false;
  /** Auto-brake requested by gameplay (pickup / drop-off); independent of `parked`. */
  brakeHold = false;
  /** Touched any collider during the last step (used for stuck detection). */
  inContact = false;
  /** 0..1 target assist requested by gameplay; eased internally so it never jerks. */
  assist = 0;
  private assistSmoothed = 0;
  /** Upgrade multipliers (see game/Upgrades.ts). */
  readonly perf = { accel: 1, topSpeed: 1, grip: 1, handbrakeGrip: 1, slideToForward: 1 };

  private pitch = 0;
  private pitchVel = 0;
  private roll = 0;
  private rollVel = 0;
  private longAccel = 0;
  private wheelSpin = 0;

  get speed(): number {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  get speedRatio(): number {
    return clamp(this.speed / TAXI_TUNING.maxSpeed, 0, 1);
  }

  /** True when tires should leave marks / kick up dust. */
  get isDrifting(): boolean {
    return this.driftAmount > 0.5 && this.speed > 6;
  }

  get isSkidding(): boolean {
    return (this.driftAmount > 0.4 && this.speed > 4) || (this.throttle > 0.8 && this.longAccel > 18 && this.forwardSpeed < 7);
  }

  update(dt: number, cmd: DriveCommand, colliders: readonly AABB[]): void {
    const T = TAXI_TUNING;
    this.throttle = cmd.throttle;
    const prevForward = this.forwardSpeed;

    // 1) Steering: speed-sensitive max angle, kinematic yaw rate, drift adds extra rotation.
    this.assistSmoothed = damp(this.assistSmoothed, this.assist, 4, dt);
    const a = this.assistSmoothed;
    const maxSpeed = T.maxSpeed * this.perf.topSpeed;
    const topSpeed = lerp(maxSpeed, T.assistSpeed, a);
    const speedRatio = clamp(Math.abs(this.forwardSpeed) / T.maxSpeed, 0, 1);
    const maxSteer = lerp(T.maxSteerLow, lerp(T.maxSteerHigh, T.assistSteerHigh, a), smoothstep(0, 1, speedRatio));
    this.steerAngle = damp(this.steerAngle, cmd.steer * maxSteer, T.steerResponse, dt);
    const targetYawRate =
      ((this.forwardSpeed * Math.tan(this.steerAngle)) / T.wheelBase) * (1 + T.driftYawBoost * this.driftAmount);
    this.yawRate = damp(this.yawRate, targetYawRate, T.yawResponse, dt);
    this.yaw += this.yawRate * dt;
    this.updateBasis();

    // 2) Decompose velocity in the new heading: rotating the body creates lateral slip.
    let vF = this.velocity.dot(this.forward);
    let vL = this.velocity.dot(this.right);

    // 3) Longitudinal: gas / brake / reverse / coast.
    const t = cmd.throttle;
    if (t > 0) {
      if (vF < -0.3) vF = Math.min(vF + T.brakeDecel * t * dt, 0);
      else vF += T.accel * this.perf.accel * t * accelCurve(vF / topSpeed) * dt;
    } else if (t < 0) {
      if (vF > 0.3) vF = Math.max(vF + T.brakeDecel * t * dt, 0);
      else vF += T.reverseAccel * t * accelCurve(-vF / T.maxReverse) * dt;
    }
    const resist = (Math.abs(t) < 0.05 ? T.coastDecel : 0) + Math.abs(vF) * T.drag + (cmd.handbrake ? T.handbrakeDecel : 0);
    vF = moveToward(vF, 0, resist * dt);
    if (vF > topSpeed) vF = moveToward(vF, topSpeed, T.assistBrake * dt); // gentle ease-down, no slam
    if (this.parked || this.brakeHold) {
      vF = moveToward(vF, 0, T.parkedDecel * dt);
      vL = moveToward(vL, 0, T.parkedDecel * dt);
    }

    // 4) Lateral traction curve with hysteresis → controlled drift, never ice.
    const slip = Math.abs(vL);
    const keepDrifting = this.driftAmount > 0.3 && slip > T.driftSlipExit && Math.abs(cmd.steer) > 0.25;
    const wantDrift = cmd.handbrake || slip > T.driftSlipEnter || keepDrifting ? 1 : 0;
    this.driftAmount = damp(this.driftAmount, wantDrift, wantDrift ? 7 : 3, dt);
    const P = this.perf;
    const slideGrip = cmd.handbrake ? T.handbrakeGrip * P.handbrakeGrip : T.driftGrip * P.grip;
    const grip = lerp(T.grip * P.grip, slideGrip, this.driftAmount);
    const vLAfter = vL * Math.exp(-grip * dt);
    // Arcade trick: part of the scrubbed sideways speed is fed back forward so drifts keep momentum.
    if (vF > 1) vF += (Math.abs(vL) - Math.abs(vLAfter)) * T.slideToForward * P.slideToForward * this.driftAmount;
    vL = vLAfter;
    vF = moveToward(vF, 0, T.driftScrub * this.driftAmount * dt);
    vF = clamp(vF, -T.maxReverse, maxSpeed);

    // 5) Integrate.
    this.velocity.copy(this.forward).multiplyScalar(vF).addScaledVector(this.right, vL);
    this.position.addScaledVector(this.velocity, dt);
    this.resolveCollisions(colliders);

    this.forwardSpeed = this.velocity.dot(this.forward);
    this.lateralSpeed = this.velocity.dot(this.right);
    this.longAccel = damp(this.longAccel, (this.forwardSpeed - prevForward) / dt, 14, dt);
    this.updateVisuals(dt);
  }

  private updateBasis(): void {
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    this.forward.set(s, 0, c);
    this.right.set(c, 0, -s);
  }

  private resolveCollisions(colliders: readonly AABB[]): void {
    const T = TAXI_TUNING;
    this.lastImpact = 0;
    this.inContact = false;
    for (let pass = 0; pass < 2; pass++) {
      for (const sign of [1, -1]) {
        for (const box of colliders) {
          const cx = this.position.x + this.forward.x * T.circleOffset * sign;
          const cz = this.position.z + this.forward.z * T.circleOffset * sign;
          const push = pushCircleOutOfAABB(cx, cz, T.radius, box);
          if (!push) continue;
          this.inContact = true;
          this.position.x += push.nx * push.depth;
          this.position.z += push.nz * push.depth;
          const vn = this.velocity.x * push.nx + this.velocity.z * push.nz;
          if (vn < 0) {
            const k = (1 + T.restitution) * vn;
            this.velocity.x -= k * push.nx;
            this.velocity.z -= k * push.nz;
            this.lastImpact = Math.max(this.lastImpact, -vn);
          }
        }
      }
    }
    if (this.lastImpact > 2) {
      // Jolt the suspension on impact.
      this.pitchVel += clamp(this.lastImpact * 0.12, 0, 2) * Math.sign(this.forwardSpeed || 1);
      this.yawRate *= 0.5;
    }
  }

  private updateVisuals(dt: number): void {
    const T = TAXI_TUNING;
    const latAccel = this.forwardSpeed * this.yawRate;
    const pitchTarget = clamp(-this.longAccel * T.pitchPerAccel, -0.085, 0.085);
    const rollTarget = clamp(latAccel * T.rollPerAccel, -0.11, 0.11);

    this.pitchVel += (T.springK * (pitchTarget - this.pitch) - T.springC * this.pitchVel) * dt;
    this.pitch += this.pitchVel * dt;
    this.rollVel += (T.springK * (rollTarget - this.roll) - T.springC * this.rollVel) * dt;
    this.roll += this.rollVel * dt;

    const { root, body, frontPivots, wheels } = this.rig;
    root.position.copy(this.position);
    root.rotation.y = this.yaw;
    body.rotation.set(this.pitch, 0, this.roll);
    body.position.y = 0.45 - (Math.abs(this.pitch) + Math.abs(this.roll)) * 0.25;

    for (const p of frontPivots) p.rotation.y = this.steerAngle;
    this.wheelSpin += (this.forwardSpeed * dt) / WHEEL_RADIUS;
    for (const w of wheels) w.rotation.x = this.wheelSpin;
  }

  /** Suspension kick, e.g. someone getting in (side: +1 = car's +X / driver side). */
  bump(side: number, strength = 1): void {
    this.rollVel -= side * 0.9 * strength;
    this.pitchVel += 0.35 * strength;
  }

  /** World positions of the rear tires' contact patches. */
  rearWheelPoints(outLeft: THREE.Vector3, outRight: THREE.Vector3): void {
    const back = -1.15;
    const side = 0.92;
    outLeft.copy(this.position).addScaledVector(this.forward, back).addScaledVector(this.right, side);
    outRight.copy(this.position).addScaledVector(this.forward, back).addScaledVector(this.right, -side);
  }
}

/** Strong low-end punch that tapers toward top speed. */
function accelCurve(ratio: number): number {
  return Math.pow(clamp(1 - ratio, 0, 1), 0.6);
}
