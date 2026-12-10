import * as THREE from 'three';
import type { AABB } from '../core/Collision';
import { clamp, smoothstep } from '../core/MathUtils';
import { sfx } from '../core/Sfx';
import type { Player } from '../entities/Player';
import { PLAYER_TUNING } from '../entities/Player';
import type { Taxi } from '../entities/Taxi';
import { DRIVER_SIDE, ENTER_ZONE_RADIUS, doorPoint, findExitSpot, taxiBlocker } from './CabDoor';

export type PlayerMode = 'OnFoot' | 'Entering' | 'Driving' | 'Exiting';

export const ENTER_FILL_TIME = 0.7;
const ENTER_ANIM_TIME = 0.5;
const EXIT_ANIM_TIME = 0.42;
/** Exit offered below ~10 km/h; hysteresis avoids button flicker. */
const EXIT_SHOW_SPEED = 10 / 3.6;
const EXIT_HIDE_SPEED = 13 / 3.6;
/** Auto-brake finishes when the cab is this slow, or after the timeout (never hangs). */
const STOPPED_SPEED = 0.15;
const AUTO_BRAKE_TIMEOUT = 1.5;
/** "Walking slowly" — fills regardless of heading. */
const SLOW_SPEED = 2.0;
/** Inside the ground ring itself the player is clearly at the door: fills regardless of heading. */
const ENTER_CORE_RADIUS = 1.25;
/** Ring centre, metres out from the driver door (shared by zone, heading check and markers). */
const RING_OUTWARD = 0.55;

/**
 * OnFoot → Entering → Driving → Exiting → OnFoot.
 * Every state has a guaranteed timed or player-driven way out, so it can't soft-lock.
 */
export class PlayerState {
  mode: PlayerMode = 'OnFoot';
  /** 0..1 enter-ring fill. */
  enterProgress = 0;
  inZone = false;
  /** On-foot distance to the driver-door spot (drives the door glow). */
  doorDist = Infinity;
  /** True while the ring is actively filling (false = paused). */
  filling = false;
  /** Exit button / E key available. */
  canExit = false;
  /** Exit requested: auto-braking to a stop, then the Exiting animation starts. */
  exitPending = false;
  /**
   * Objective walk in progress (stroll to the ducks): after hopping out, re-entry stays locked until
   * the player has left the door zone, so walking round the cab toward the far side never hops back in.
   */
  stayLocked = false;

  private animT = 0;
  /** Blocks auto re-entry right after exiting until the player walks off or heads back in. */
  private entryLock = false;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly exitDoor = new THREE.Vector3();

  constructor(
    private readonly player: Player,
    private readonly taxi: Taxi,
    private readonly colliders: readonly AABB[],
  ) {
    taxi.parked = true;
  }

  get isDriving(): boolean {
    return this.mode === 'Driving';
  }

  /** Player steers the cab (false while auto-braking for an exit). */
  get acceptsDriveInput(): boolean {
    return this.mode === 'Driving' && !this.exitPending;
  }

  /** World door position used by the enter ring. */
  doorAnchor(out: THREE.Vector3): THREE.Vector3 {
    return doorPoint(this.taxi, DRIVER_SIDE, RING_OUTWARD, out);
  }

  /** @param moveX,moveZ world-space move intent (0..1). @param action one-shot E / Exit press. */
  update(dt: number, moveX: number, moveZ: number, action: boolean): void {
    switch (this.mode) {
      case 'OnFoot':
        this.player.update(dt, moveX, moveZ, this.colliders, taxiBlocker(this.taxi));
        this.updateEnterZone(dt, moveX, moveZ);
        break;
      case 'Entering':
        this.updateEntering(dt);
        break;
      case 'Driving':
        this.updateDriving(dt, action);
        break;
      case 'Exiting':
        this.updateExiting(dt);
        break;
    }
  }

  private updateEnterZone(dt: number, moveX: number, moveZ: number): void {
    const p = this.player.position;
    const ring = this.doorAnchor(this.tmp);
    const toRingX = ring.x - p.x;
    const toRingZ = ring.z - p.z;
    const ringDist = Math.hypot(toRingX, toRingZ);
    this.inZone = ringDist <= ENTER_ZONE_RADIUS;
    this.doorDist = ringDist;

    // Re-entry lock (after exiting) clears on deliberate stick input into the cab body.
    const toCabX = this.taxi.position.x - p.x;
    const toCabZ = this.taxi.position.z - p.z;
    const toCabLen = Math.hypot(toCabX, toCabZ) || 1;
    const intentToward = (moveX * toCabX + moveZ * toCabZ) / toCabLen > 0.2;

    if (!this.inZone) {
      this.enterProgress = 0;
      this.filling = false;
      // Objective walk: brushing past the zone edge while going round the cab doesn't re-arm entry.
      if (!this.stayLocked || ringDist > ENTER_ZONE_RADIUS + 2.5) this.entryLock = false;
      return;
    }
    if (this.entryLock && intentToward && !this.stayLocked) this.entryLock = false;

    // Fill when: inside the ring, walking slowly, or heading toward the ring centre.
    // Fast walkers passing wide of the door head away from the centre and pause instead.
    const speed = this.player.speed;
    const v = this.player.velocity;
    const movingToward = speed > 0.05 && ringDist > 1e-3 && (v.x * toRingX + v.z * toRingZ) / (speed * ringDist) > 0.2;
    const inCore = ringDist <= ENTER_CORE_RADIUS;
    this.filling = !this.entryLock && (inCore || speed < SLOW_SPEED || movingToward);
    if (this.filling) this.enterProgress = Math.min(1, this.enterProgress + dt / ENTER_FILL_TIME);

    if (this.enterProgress >= 1) {
      this.mode = 'Entering';
      this.animT = 0;
      this.filling = false;
      this.from.copy(p);
      sfx.play('pop');
    }
  }

  private updateEntering(dt: number): void {
    this.animT += dt;
    const t = clamp(this.animT / ENTER_ANIM_TIME, 0, 1);
    doorPoint(this.taxi, DRIVER_SIDE, 0.25, this.to);
    this.player.position.lerpVectors(this.from, this.to, smoothstep(0, 0.65, t));
    this.player.velocity.set(0, 0, 0);
    this.player.faceToward(this.taxi.position.x, this.taxi.position.z, dt);
    this.player.setScale(1 - smoothstep(0.55, 1, t));
    this.player.syncMesh(dt);

    if (t >= 1) {
      this.player.setVisible(false);
      this.player.setScale(1);
      this.enterProgress = 0;
      this.inZone = false;
      this.taxi.parked = false;
      this.taxi.bump(DRIVER_SIDE);
      sfx.play('door');
      this.mode = 'Driving';
    }
  }

  private updateDriving(dt: number, action: boolean): void {
    // Keep the hidden player glued to the cab so camera / audio anchors stay valid.
    this.player.position.copy(this.taxi.position);

    if (this.exitPending) {
      this.animT += dt;
      if (this.taxi.speed < STOPPED_SPEED || this.animT > AUTO_BRAKE_TIMEOUT) this.beginExit();
      return;
    }

    const speed = this.taxi.speed;
    if (speed < EXIT_SHOW_SPEED) this.canExit = true;
    else if (speed > EXIT_HIDE_SPEED) this.canExit = false;
    if (!action || !this.canExit) return;

    // Parking brake on: Taxi.parked brakes the cab to a stop, then we hop out.
    this.exitPending = true;
    this.canExit = false;
    this.animT = 0;
    this.taxi.parked = true;
  }

  private beginExit(): void {
    this.exitPending = false;
    const spot = findExitSpot(this.taxi, this.colliders, PLAYER_TUNING.radius);
    if (!spot) {
      // Fully boxed in: release the brake and hand control back; the player can drive out.
      this.taxi.parked = false;
      return;
    }
    this.taxi.velocity.set(0, 0, 0);
    this.to.set(spot.x, 0, spot.z);
    doorPoint(this.taxi, spot.side, 0.05, this.exitDoor);
    this.from.copy(this.exitDoor);
    this.player.place(this.from.x, this.from.z, Math.atan2(spot.x - this.from.x, spot.z - this.from.z));
    this.player.setScale(0.2);
    this.player.setVisible(true);
    this.taxi.bump(spot.side, 0.7);
    sfx.play('door');
    this.animT = 0;
    this.mode = 'Exiting';
  }

  private updateExiting(dt: number): void {
    this.animT += dt;
    const t = clamp(this.animT / EXIT_ANIM_TIME, 0, 1);
    this.player.position.lerpVectors(this.from, this.to, smoothstep(0, 1, t));
    this.player.setScale(0.2 + 0.8 * smoothstep(0, 0.6, t));
    this.player.syncMesh(dt);
    if (t >= 1) {
      this.player.place(this.to.x, this.to.z, this.player.yaw);
      this.player.setScale(1);
      this.entryLock = true;
      this.enterProgress = 0;
      this.mode = 'OnFoot';
    }
  }
}
