import type { InputState } from './Input';
import { clamp, damp, smoothstep, wrapAngle } from './MathUtils';

export interface DriveCommand {
  /** -1 (brake / reverse) .. 1 (gas). */
  throttle: number;
  /** -1 (right) .. 1 (left); positive increases yaw. */
  steer: number;
  handbrake: boolean;
}

export interface DriveContext {
  yaw: number;
  forwardSpeed: number;
  /** Cab touched a collider last step. */
  blocked: boolean;
  /** Converts a screen-space direction to a world XZ direction. */
  screenToWorld(x: number, y: number): { x: number; z: number };
}

/** Stick more than this far behind the nose (rad, ~146°) counts as "straight back". */
const REVERSE_ANGLE = 2.55;
/** …and must be held there this long before the cab commits to a U-turn / back-up. */
const UTURN_HOLD = 0.3;
/** Heading error (rad) that gives full lock; response is softened near centre (exponent). */
const STEER_RANGE = 0.8;
const STEER_CURVE = 1.35;
/** How fast the steering command follows the stick (1/s): filters thumb jitter. */
const STEER_FOLLOW = 9;
/** Reverse only if the cab was nearly stopped when the stick swung back… */
const NEAR_STOP = 0.8;
/** …and only briefly; after that it U-turns forwards. */
const MAX_REVERSE_TIME = 1.0;
/** Above this, a stick-back U-turn brakes while turning. */
const UTURN_BRAKE_SPEED = 8;
/** Pushing into a wall at ~0 speed for this long triggers an escape. */
const STUCK_TIME = 0.25;
const ESCAPE_TIME = 0.7;

/**
 * Touch, mouse and keys: "point where you want to go" steering: the car steers toward the stick
 * direction and the stick magnitude is the throttle. Stick held clearly behind the car for
 * UTURN_HOLD = forward U-turn (braking first at speed); a brief flick back only eases off. Reverse is reserved for a short back-up from standstill and the
 * wall-escape three-point turn, so the cab never drives long distances backwards.
 */
export class DriveController {
  private prevCommitted = false;
  private behindT = 0;
  private steer = 0;
  private reverseAllowed = false;
  private reverseT = 0;
  private uTurnSign = 1;
  private stuckT = 0;
  private escapeT = 0;
  readonly command: DriveCommand = { throttle: 0, steer: 0, handbrake: false };

  update(input: InputState, ctx: DriveContext, dt: number): DriveCommand {
    const cmd = this.command;
    cmd.handbrake = input.handbrake;

    if (input.magnitude < 0.02) {
      cmd.throttle = 0;
      cmd.steer = 0;
      this.steer = 0;
      this.behindT = 0;
      this.prevCommitted = false;
      this.stuckT = this.escapeT = 0;
      return cmd;
    }

    const dir = ctx.screenToWorld(input.x, input.y);
    const targetYaw = Math.atan2(dir.x, dir.z);
    const diff = wrapAngle(targetYaw - ctx.yaw);
    const absDiff = Math.abs(diff);

    if (this.escapeT > 0) {
      // Nose stuck on a wall: three-point-turn style reverse, swinging the nose toward the stick.
      this.escapeT -= dt;
      cmd.throttle = -Math.max(0.7, input.magnitude);
      cmd.steer = -Math.sign(diff);
      return cmd;
    }

    const behind = absDiff > REVERSE_ANGLE;
    this.behindT = behind ? this.behindT + dt : 0;
    const committed = behind && this.behindT >= UTURN_HOLD;
    if (committed && !this.prevCommitted) {
      // Stick held behind the nose: decide once how to respond.
      this.reverseAllowed = Math.abs(ctx.forwardSpeed) < NEAR_STOP;
      this.reverseT = 0;
      this.uTurnSign = diff >= 0 ? 1 : -1; // latched so it can't flip-flop across ±180°
    }
    this.prevCommitted = committed;

    if (behind && !committed) {
      // Not sure yet (could be a thumb slip): coast straight, no flip.
      cmd.throttle = 0;
      this.steer = damp(this.steer, 0, 6, dt);
      cmd.steer = this.steer;
    } else if (committed && this.reverseAllowed && this.reverseT < MAX_REVERSE_TIME) {
      // Short back-up from standstill, rear swinging toward the stick direction.
      this.reverseT += dt;
      const rearDiff = wrapAngle(targetYaw - (ctx.yaw + Math.PI));
      cmd.throttle = -0.5 * input.magnitude; // gentle: a nudge back, not a getaway
      cmd.steer = this.steer = -clamp(rearDiff / 0.7, -1, 1);
    } else if (committed) {
      // Forward U-turn: full lock, scrubbing speed first if moving fast.
      cmd.steer = this.steer = this.uTurnSign;
      cmd.throttle = input.magnitude * (ctx.forwardSpeed > UTURN_BRAKE_SPEED ? -0.6 : 0.65);
    } else {
      const raw = clamp(diff / STEER_RANGE, -1, 1);
      this.steer = damp(this.steer, Math.sign(raw) * Math.abs(raw) ** STEER_CURVE, STEER_FOLLOW, dt);
      cmd.steer = this.steer;
      // Ease off the gas a bit for very tight turns so the car pivots nicely.
      cmd.throttle = input.magnitude * (1 - 0.35 * smoothstep(0.9, 2.2, absDiff));

      // Grinding against a collider while the stick points elsewhere → escape in reverse.
      const grinding = ctx.blocked && cmd.throttle > 0.3 && Math.abs(ctx.forwardSpeed) < 0.8 && absDiff > 0.5;
      this.stuckT = grinding ? this.stuckT + dt : 0;
      if (this.stuckT > STUCK_TIME) {
        this.stuckT = 0;
        this.escapeT = ESCAPE_TIME;
      }
    }
    return cmd;
  }
}
