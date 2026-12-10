import * as THREE from 'three';
import type { AABB } from '../core/Collision';
import { clamp, smoothstep } from '../core/MathUtils';
import { sfx } from '../core/Sfx';
import type { Player } from '../entities/Player';
import { PLAYER_TUNING } from '../entities/Player';
import type { Taxi } from '../entities/Taxi';
import { DRIVER_SIDE, ENTER_ZONE_RADIUS, doorPoint, findExitSpot, taxiBlocker } from './CabDoor';

export type PlayerMode = 'OnFoot' | 'Entering' | 'Driving' | 'Exiting';

export const ENTER_FILL_TIME = 1.0;
const ENTER_ANIM_TIME = 0.5;
const EXIT_ANIM_TIME = 0.42;
/** Exit allowed below ~3 km/h; hysteresis avoids button flicker. */
const EXIT_SHOW_SPEED = 3 / 3.6;
const EXIT_HIDE_SPEED = 5 / 3.6;
/** "Walking slowly" — fills regardless of heading. */
const SLOW_SPEED = 1.3;

/**
 * OnFoot → Entering → Driving → Exiting → OnFoot.
 * Every state has a guaranteed timed or player-driven way out, so it can't soft-lock.
 */
export class PlayerState {
  mode: PlayerMode = 'OnFoot';
  /** 0..1 enter-ring fill. */
  enterProgress = 0;
  inZone = false;
  /** True while the ring is actively filling (false = paused). */
  filling = false;
  /** Exit button / E key available. */
  canExit = false;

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

  /** World door position used by the enter ring. */
  doorAnchor(out: THREE.Vector3): THREE.Vector3 {
    return doorPoint(this.taxi, DRIVER_SIDE, 0.1, out);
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
        this.updateDriving(action);
        break;
      case 'Exiting':
        this.updateExiting(dt);
        break;
    }
  }

  private updateEnterZone(dt: number, moveX: number, moveZ: number): void {
    const p = this.player.position;
    doorPoint(this.taxi, DRIVER_SIDE, 0.55, this.tmp);
    this.inZone = Math.hypot(p.x - this.tmp.x, p.z - this.tmp.z) <= ENTER_ZONE_RADIUS;

    const toCabX = this.taxi.position.x - p.x;
    const toCabZ = this.taxi.position.z - p.z;
    const toCabLen = Math.hypot(toCabX, toCabZ) || 1;
    const intentToward = (moveX * toCabX + moveZ * toCabZ) / toCabLen > 0.2;

    if (!this.inZone) {
      this.enterProgress = 0;
      this.filling = false;
      this.entryLock = false;
      return;
    }
    if (this.entryLock && intentToward) this.entryLock = false;

    const speed = this.player.speed;
    const movingToward = speed > 0.05 && (this.player.velocity.x * toCabX + this.player.velocity.z * toCabZ) / (speed * toCabLen) > 0.2;
    this.filling = !this.entryLock && (speed < SLOW_SPEED || movingToward);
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

  private updateDriving(action: boolean): void {
    // Keep the hidden player glued to the cab so camera / audio anchors stay valid.
    this.player.position.copy(this.taxi.position);
    const speed = this.taxi.speed;
    if (speed < EXIT_SHOW_SPEED) this.canExit = true;
    else if (speed > EXIT_HIDE_SPEED) this.canExit = false;
    if (!action || !this.canExit) return;

    const spot = findExitSpot(this.taxi, this.colliders, PLAYER_TUNING.radius);
    if (!spot) return; // fully boxed in: stay in the cab, the player can drive out
    this.canExit = false;
    this.taxi.parked = true;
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
