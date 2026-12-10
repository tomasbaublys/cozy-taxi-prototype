import * as THREE from 'three';
import type { AABB } from '../core/Collision';
import { smoothstep } from '../core/MathUtils';
import { sfx } from '../core/Sfx';
import type { Beacon } from '../entities/Beacon';
import type { Passenger } from '../entities/Passenger';
import type { Taxi } from '../entities/Taxi';
import { DRIVER_SIDE, cabOverlapsCircle, doorPoint } from './CabDoor';
import { approaching } from './Approach';
import type { PlayerState } from './PlayerState';
import { FIRST_SPOT, SPOTS, type Spot, fareFor, pickSpot } from './RideSpots';
import { type Payout, RideTracker } from './Tips';

export type RideMode = 'NoPassenger' | 'Waiting' | 'PickingUp' | 'Riding' | 'DroppingOff';

export const ZONE_RADIUS = 6;
const STOP_SPEED = 5 / 3.6;
/** Entering the zone below this auto-brakes to a stop; above the 35 km/h assist cap, so no orbiting. */
export const AUTO_BRAKE_SPEED = 45 / 3.6;
/** Target assist ramps in from this distance (full at ASSIST_FULL): lower top speed, tighter steering. */
export const ASSIST_START = 15;
export const ASSIST_FULL = 9;
const RING_TIME = 0.6;
const RESPAWN_DELAY = 1.2;
const DROP_HOLD_TIME = 0.5; // cab held only until the passenger clears the door
const MIN_PICKUP_DIST = 18;
/** Destinations at least this far (m): 15–30 s of driving (the named town is compact, hence 75). */
const MIN_RIDE_DIST = 75;
const FAR = 1e5;

/**
 * NoPassenger → Waiting → PickingUp → Riding → DroppingOff → NoPassenger.
 * Leaving the cab mid-ride simply pauses progress (passenger stays aboard).
 * Every animated state ends on a tween, so nothing can hang.
 */
export class RideManager {
  mode: RideMode = 'NoPassenger';
  /** Pickup / drop-off ring fill 0..1. */
  progress = 0;
  filling = false;
  inZone = false;
  /** Current guidance target (passenger, then destination). */
  readonly target = new THREE.Vector3();
  hasTarget = false;
  /** Paid on drop-off: fare + tip breakdown, and where to show the pop-up. */
  onPayout: ((payout: Payout, at: THREE.Vector3) => void) | null = null;
  /** Fare-meter upgrade multiplier (fares and tips). */
  fareMult = 1;
  /** False while the arrow points elsewhere (garage): only dims the beacon (pickup uses heading). */
  isGuidanceTarget = true;
  /** Optional destination picker (objectives steer the next fare, e.g. to the countryside). */
  pickDest: ((from: Spot) => number | null) | null = null;
  /** Optional pickup picker (objectives: "a parcel customer at the Post Office"); null = random. */
  pickPickup: (() => number | null) | null = null;
  private readonly tracker = new RideTracker();

  private timer = 0;
  private braking = false;
  /** Hand-placed first fare beside the cab (CoreLoop: fresh saves only). */ firstRide = true;
  private pickup: Spot | null = null;
  private dest: Spot | null = null;
  private lastDest = -1;
  private fare = 0;
  /** Waiting passenger blocks the cab / player like a small post. */
  private readonly passengerBox: AABB = { minX: FAR, maxX: FAR, minZ: FAR, maxZ: FAR };
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();

  constructor(
    private readonly passenger: Passenger,
    private readonly taxi: Taxi,
    private readonly player: PlayerState,
    colliders: AABB[],
    private readonly pickupBeacon: Beacon,
    private readonly destBeacon: Beacon,
  ) {
    colliders.push(this.passengerBox);
  }

  get destName(): string { return this.dest?.name ?? ''; }
  get pickupName(): string { return this.pickup?.name ?? ''; }

  /** Objective wants the waiting fare elsewhere (Post Office): only while Waiting, never mid-approach. */
  relocateWaiting(index: number): void {
    const spot = SPOTS[index];
    if (this.mode !== 'Waiting' || !spot || spot === this.pickup || this.braking) return;
    this.spawnPassenger(spot);
  }

  /** Cab must stay put while someone climbs in / out. */
  get holdsCab(): boolean {
    return (
      this.mode === 'PickingUp' ||
      (this.mode === 'DroppingOff' && this.timer < DROP_HOLD_TIME) ||
      ((this.mode === 'Waiting' || this.mode === 'Riding') && this.braking)
    );
  }

  get ringVisible(): boolean {
    return (this.mode === 'Waiting' || this.mode === 'Riding') && this.inZone && this.player.acceptsDriveInput;
  }

  /** World point for the pickup / drop-off ring. */
  ringAnchor(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.target).setY(this.mode === 'Waiting' ? 3.6 : 2.2);
  }

  update(dt: number): void {
    this.timer += dt;
    const cab = this.taxi.position;
    this.passenger.update(dt, cab.x, cab.z);

    switch (this.mode) {
      case 'NoPassenger':
        this.hasTarget = false;
        if (this.firstRide) {
          // First fare appears the moment the player gets in, close and on screen.
          if (this.player.isDriving) this.spawnPassenger(FIRST_SPOT);
        } else if (this.timer >= RESPAWN_DELAY && this.passenger.isHidden) {
          const i = this.pickPickup?.() ?? pickSpot(cab.x, cab.z, MIN_PICKUP_DIST, this.lastDest);
          const spot = SPOTS[i];
          if (spot) this.spawnPassenger(spot);
        }
        break;
      case 'Waiting':
        if (this.updateZone(dt, this.approaching()) && this.pickup) this.startPickup();
        break;
      case 'PickingUp':
        if (this.passenger.walkDone) this.finishPickup();
        break;
      case 'Riding':
        this.tracker.update(dt, this.taxi, this.player.acceptsDriveInput);
        if (this.updateZone(dt, true)) this.startDropOff();
        break;
      case 'DroppingOff':
        if (this.passenger.walkDone) {
          this.passenger.hide();
          this.enter('NoPassenger');
        }
        break;
    }
    this.taxi.brakeHold = this.holdsCab;
    const seeking = this.player.acceptsDriveInput
      && (this.mode === 'Riding' || (this.mode === 'Waiting' && (this.braking || this.approaching())));
    const d = Math.hypot(cab.x - this.target.x, cab.z - this.target.z);
    this.taxi.assist = seeking ? 1 - smoothstep(ASSIST_FULL, ASSIST_START, d) : 0;
    this.pickupBeacon.update(dt, this.mode === 'Waiting' && this.inZone, !this.isGuidanceTarget);
    this.destBeacon.update(dt, this.mode === 'Riding' && this.inZone);
  }

  private enter(mode: RideMode): void {
    this.mode = mode;
    this.timer = 0;
    this.progress = 0;
    this.filling = false;
    this.inZone = false;
    this.braking = false;
  }

  /** A waiting passenger grabs the cab only when it comes for them (see Approach). */
  private approaching(): boolean {
    return approaching(this.taxi, this.target.x, this.target.z);
  }

  /** Ring logic shared by pickup and drop-off. Returns true when the ring completes. */
  private updateZone(dt: number, engaged: boolean): boolean {
    // Any part of the cab's body over the ring counts, not only its centre.
    this.inZone = cabOverlapsCircle(this.taxi, this.target.x, this.target.z, ZONE_RADIUS);
    const driving = this.player.acceptsDriveInput; // on foot or exiting = ride paused
    if (!this.inZone || !driving) {
      this.progress = 0;
      this.filling = false;
      this.braking = false;
      return false;
    }
    // Coming for this zone and slow enough → latch the auto-brake until the ring completes
    // (destinations always; waiting passengers when approached, whatever the arrow shows).
    if (!this.braking && engaged && this.taxi.speed < AUTO_BRAKE_SPEED) this.braking = true;
    this.filling = this.braking && this.taxi.speed < STOP_SPEED;
    if (this.filling) this.progress = Math.min(1, this.progress + dt / RING_TIME);
    return this.progress >= 1;
  }

  private spawnPassenger(spot: Spot): void {
    this.firstRide = false;
    this.pickup = spot;
    this.passenger.showWaiting(spot.x, spot.z);
    this.setBox(spot.x, spot.z);
    this.target.set(spot.x, 0, spot.z);
    this.hasTarget = true;
    this.pickupBeacon.place(spot.x, spot.z);
    this.pickupBeacon.setVisible(true);
    this.enter('Waiting');
  }

  private startPickup(): void {
    this.pickupBeacon.setVisible(false);
    this.setBox(FAR, FAR);
    this.hasTarget = false;
    doorPoint(this.taxi, -DRIVER_SIDE, 0.15, this.tmp); // passenger side
    this.passenger.walk(this.passenger.position, this.tmp, 3.4, false, true);
    sfx.play('pickup');
    this.enter('PickingUp');
  }

  private finishPickup(): void {
    this.passenger.hide();
    this.taxi.bump(-DRIVER_SIDE, 0.6);
    sfx.play('door');
    const from = this.pickup;
    const di = from ? (this.pickDest?.(from) ?? pickSpot(from.x, from.z, MIN_RIDE_DIST, SPOTS.indexOf(from))) : 0;
    this.dest = SPOTS[di] ?? SPOTS[0] ?? null;
    this.lastDest = di;
    if (!from || !this.dest) {
      this.enter('NoPassenger');
      return;
    }
    this.fare = fareFor(from, this.dest);
    this.tracker.start(Math.hypot(from.x - this.dest.x, from.z - this.dest.z));
    this.target.set(this.dest.x, 0, this.dest.z);
    this.hasTarget = true;
    this.destBeacon.place(this.dest.x, this.dest.z);
    this.destBeacon.setVisible(true);
    this.enter('Riding');
  }

  private startDropOff(): void {
    this.destBeacon.setVisible(false);
    this.hasTarget = false;
    // Out of the passenger door, then stroll off away from the cab.
    doorPoint(this.taxi, -DRIVER_SIDE, 0.1, this.tmp);
    this.tmp2.copy(this.tmp).sub(this.taxi.position).setY(0).normalize().multiplyScalar(5).add(this.tmp);
    const payout = this.tracker.payout(Math.round(this.fare * this.fareMult), this.fareMult);
    this.passenger.walk(this.tmp, this.tmp2, 2.6, true, true, payout.happy ? 'happy' : 'grumpy');
    this.taxi.bump(-DRIVER_SIDE, 0.5);
    sfx.play('door');
    sfx.play('coin');
    this.onPayout?.(payout, this.taxi.position);
    this.enter('DroppingOff');
  }

  private setBox(x: number, z: number): void {
    const h = 0.4;
    this.passengerBox.minX = x - h;
    this.passengerBox.maxX = x + h;
    this.passengerBox.minZ = z - h;
    this.passengerBox.maxZ = z + h;
  }
}
