import type { InputState } from './Input';
import { clamp, smoothstep, wrapAngle } from './MathUtils';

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
  /** Converts a screen-space direction to a world XZ direction. */
  screenToWorld(x: number, y: number): { x: number; z: number };
}

/**
 * Touch, mouse and keys: "point where you want to go" steering: the car steers toward the stick
 * direction and the stick magnitude is the throttle. Pulling the stick
 * behind the car brakes, then reverses (with hysteresis to avoid flip-flop).
 */
export class DriveController {
  private reversing = false;
  readonly command: DriveCommand = { throttle: 0, steer: 0, handbrake: false };

  update(input: InputState, ctx: DriveContext): DriveCommand {
    const cmd = this.command;
    cmd.handbrake = input.handbrake;

    if (input.magnitude < 0.02) {
      cmd.throttle = 0;
      cmd.steer = 0;
      this.reversing = false;
      return cmd;
    }

    const dir = ctx.screenToWorld(input.x, input.y);
    const targetYaw = Math.atan2(dir.x, dir.z);
    const diff = wrapAngle(targetYaw - ctx.yaw);
    const absDiff = Math.abs(diff);

    if (!this.reversing && absDiff > 2.55 && ctx.forwardSpeed < 1.5) this.reversing = true;
    else if (this.reversing && absDiff < 1.9) this.reversing = false;

    if (this.reversing) {
      // Back up so the rear of the car swings toward the stick direction.
      const rearDiff = wrapAngle(targetYaw - (ctx.yaw + Math.PI));
      cmd.throttle = -input.magnitude;
      cmd.steer = -clamp(rearDiff / 0.7, -1, 1);
    } else if (absDiff > 2.55 && ctx.forwardSpeed > 1.5) {
      // Stick yanked backwards at speed: brake hard, keep wheels straight.
      cmd.throttle = -input.magnitude;
      cmd.steer = 0;
    } else {
      cmd.steer = clamp(diff / 0.55, -1, 1);
      // Ease off the gas a bit for very tight turns so the car pivots nicely.
      cmd.throttle = input.magnitude * (1 - 0.35 * smoothstep(0.9, 2.2, absDiff));
    }
    return cmd;
  }
}
