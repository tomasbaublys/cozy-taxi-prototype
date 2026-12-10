import * as THREE from 'three';
import { smoothstep } from '../core/MathUtils';
import { sfx } from '../core/Sfx';
import type { Taxi } from '../entities/Taxi';
import { cabOverlapsCircle } from './CabDoor';
import type { PlayerState } from './PlayerState';
import { ASSIST_FULL, ASSIST_START, AUTO_BRAKE_SPEED, ZONE_RADIUS } from './RideManager';

export const GARAGE_POS = new THREE.Vector3(24, 0, -6);
/** Same zone size + assist + auto-brake as passenger targets when the garage is the arrow target. */
export const GARAGE_RADIUS = ZONE_RADIUS;
const STOP_SPEED = 5 / 3.6;
/** Driving faster than this with the panel open closes it ("drive away"). */
const CLOSE_SPEED = 2;
/** After the panel opens, the cab is held until the stick is released (max this long). */
const RELEASE_GRACE = 1.2;

/**
 * Stop on the pad → upgrade panel opens. Driving away (or ✕) closes it; it re-arms
 * once the cab leaves the pad. Never holds the cab for long, so it can't trap the player.
 */
export class GarageZone {
  open = false;
  inZone = false;
  private dismissed = false;
  private braking = false;
  private graceT = 0;

  constructor(private readonly taxi: Taxi, private readonly player: PlayerState) {}

  get holdsCab(): boolean {
    return this.braking || (this.open && this.graceT > 0);
  }

  close(): void {
    this.open = false;
    this.dismissed = true;
    this.graceT = 0;
  }

  /** @param guided garage is the current guidance target. @param stickMag current input magnitude. */
  update(dt: number, guided: boolean, stickMag: number): void {
    const cab = this.taxi.position;
    const d = Math.hypot(cab.x - GARAGE_POS.x, cab.z - GARAGE_POS.z);
    this.inZone = cabOverlapsCircle(this.taxi, GARAGE_POS.x, GARAGE_POS.z, GARAGE_RADIUS);
    const driving = this.player.acceptsDriveInput;

    if (guided && driving) this.taxi.assist = Math.max(this.taxi.assist, 1 - smoothstep(ASSIST_FULL, ASSIST_START, d));

    if (!this.inZone || !driving) {
      if (!this.inZone) this.dismissed = false;
      this.open = false;
      this.braking = false;
      this.graceT = 0;
    } else if (this.open) {
      if (this.graceT > 0) this.graceT = stickMag < 0.05 ? 0 : this.graceT - dt;
      if (this.graceT <= 0 && this.taxi.speed > CLOSE_SPEED) this.close();
    } else if (!this.dismissed) {
      // Guided approach auto-brakes like a pickup; otherwise just stop on the pad.
      if (guided && !this.braking && this.taxi.speed < AUTO_BRAKE_SPEED) this.braking = true;
      if (this.taxi.speed < STOP_SPEED) {
        this.open = true;
        this.braking = false;
        this.graceT = RELEASE_GRACE;
        sfx.play('pop');
      }
    }
    if (this.holdsCab) this.taxi.brakeHold = true;
  }
}
