import * as THREE from 'three';
import type { AABB } from '../core/Collision';
import { sfx } from '../core/Sfx';
import { Beacon } from '../entities/Beacon';
import { Garage } from '../entities/Garage';
import { Passenger } from '../entities/Passenger';
import { RouteArrow } from '../entities/RouteArrow';
import { Sparkles } from '../entities/Sparkles';
import type { Taxi } from '../entities/Taxi';
import { CashHud } from '../ui/CashHud';
import { EdgeIndicator } from '../ui/EdgeIndicator';
import type { IconName } from '../ui/Icons';
import { ProgressRing } from '../ui/ProgressRing';
import { UpgradePanel } from '../ui/UpgradePanel';
import { Economy } from './Economy';
import { GARAGE_POS, GARAGE_RADIUS, GarageZone } from './GarageZone';
import type { ObjectiveEvent, RideState } from './Objectives';
import type { PlayerState } from './PlayerState';
import { RideManager, ZONE_RADIUS } from './RideManager';
import type { Spot } from './RideSpots';
import { type UpgradeId, applyUpgrades, fareMultiplier } from './Upgrades';

/**
 * The money loop: rides pay fares + tips, the garage spends them on upgrades.
 * Owns ride / garage / economy state and all their world + HUD feedback.
 */
export class CoreLoop {
  readonly economy = new Economy();
  private readonly passenger = new Passenger();
  private readonly pickupBeacon = new Beacon(0xff6b5a, ZONE_RADIUS, false);
  private readonly destBeacon = new Beacon(0x4fd1b5, ZONE_RADIUS, true);
  /** Objective spot visited on foot (e.g. the Bakery). */
  private readonly placeBeacon = new Beacon(0xffc531, 2.2, true);
  private readonly garage = new Garage(GARAGE_POS.x, GARAGE_POS.z, GARAGE_RADIUS);
  private readonly routeArrow = new RouteArrow();
  private readonly sparkles = new Sparkles();
  private readonly ride: RideManager;
  private readonly garageZone: GarageZone;
  private readonly rideRing: ProgressRing;
  readonly cash: CashHud;
  private readonly edge: EdgeIndicator;
  /** Small secondary badge: garage is affordable but not the main target. */
  private readonly garageBadge: EdgeIndicator;
  /** On foot: points back to the cab when it's off-screen. */
  private readonly taxiBadge: EdgeIndicator;
  /** Set on drop-off when an upgrade is affordable; cleared on next pickup or garage visit. */
  private garageNudge = false;
  /** Objectives: 'off' = never guide to the garage, 'nudge' = after drop-offs, 'goal' = whenever no fare is aboard. */
  garageMode: 'off' | 'nudge' | 'goal' = 'nudge';
  /** Objective place to guide to (between fares), or null. */
  place: THREE.Vector3 | null = null;
  placeIcon: IconName = 'croissant';
  /** Name shown under the place badge ("Bakery"). */
  placeName = '';
  /** Game events for objectives / stats. */
  onEvent: ((e: ObjectiveEvent) => void) | null = null;
  private lastMode = '';
  private readonly scratch = new THREE.Vector3();
  private readonly panel: UpgradePanel;
  private readonly ringPos = new THREE.Vector3();
  private camera: THREE.Camera | null = null;
  private viewW = 1;
  private viewH = 1;

  constructor(
    scene: THREE.Scene,
    container: HTMLElement,
    private readonly taxi: Taxi,
    player: PlayerState,
    colliders: AABB[],
  ) {
    this.economy.load();
    this.ride = new RideManager(this.passenger, taxi, player, colliders, this.pickupBeacon, this.destBeacon);
    this.garageZone = new GarageZone(taxi, player);
    this.applyLevels();
    // Hand-placed first fare next to the cab only on a fresh save; otherwise a normal stop (garage first is fine).
    this.ride.firstRide = this.economy.isFresh;

    this.rideRing = new ProgressRing(container);
    this.garageBadge = new EdgeIndicator(container, 'edge-small');
    this.edge = new EdgeIndicator(container);
    this.taxiBadge = new EdgeIndicator(container);
    this.cash = new CashHud(container, this.economy);
    this.panel = new UpgradePanel(container, this.economy);

    this.ride.onPayout = (pay, at) => {
      this.economy.earn(pay.fare + pay.tip);
      this.onEvent?.({ type: 'deliver', dest: this.ride.destName, tip: pay.tip, tags: pay.tags });
      this.onEvent?.({ type: 'earn', amount: pay.fare + pay.tip });
      this.garageNudge = true;
      if (this.camera) this.cash.payout(pay, at, this.camera, this.viewW, this.viewH, this.ride.destName);
    };
    this.panel.onBuy = (id) => this.buy(id);
    this.panel.onClose = () => this.garageZone.close();
    scene.add(
      this.passenger.root, this.pickupBeacon.root, this.destBeacon.root,
      this.garage.root, this.routeArrow.root, this.sparkles.mesh, this.placeBeacon.root,
    );
  }

  /** Cab must stay put (passenger climbing in/out, auto-brake, panel grace). */
  get holdsCab(): boolean {
    return this.ride.holdsCab || this.garageZone.holdsCab;
  }

  /**
   * Passengers come first: the garage is the main target only right after a drop-off,
   * while an upgrade is affordable, until the next pickup (or the garage is visited).
   */
  private get garageGuided(): boolean {
    if (this.garageMode === 'off' || this.aboard || !this.economy.canAffordAny() || this.garageZone.open) return false;
    return this.garageMode === 'goal' || this.garageNudge;
  }

  /** A passenger is in (or climbing into / out of) the cab. */
  get aboard(): boolean {
    const m = this.ride.mode;
    return m === 'PickingUp' || m === 'Riding' || m === 'DroppingOff';
  }

  /** The objective place is the guidance target (no fare aboard, garage not guided). */
  private get placeGuided(): boolean {
    return this.place !== null && !this.aboard && !this.garageGuided;
  }

  /** Ride phase + stop names for the objective card's hint line. */
  get rideState(): RideState {
    return { aboard: this.aboard, waiting: this.ride.mode === 'Waiting', pickup: this.ride.pickupName, dest: this.ride.destName };
  }

  /** Objectives can choose where the next passenger waits (null = random); moves a waiting one. */
  set pickupPicker(pick: (() => number | null) | null) {
    this.ride.pickPickup = pick;
    const i = pick?.();
    if (i !== undefined && i !== null) this.ride.relocateWaiting(i);
  }

  /** Objectives can steer the next fare's destination (null = random). */
  set destPicker(pick: ((from: Spot) => number | null) | null) {
    this.ride.pickDest = pick;
  }

  /** A passenger is waiting and on screen (ends the intro). */
  passengerInView(camera: THREE.Camera): boolean {
    return this.ride.mode === 'Waiting' && RouteArrow.onScreen(this.ride.target, camera, this.scratch);
  }

  /** Shown in the cash banner (objective rewards etc.). */
  flash(text: string): void {
    this.cash.flash(text);
  }

  /** Small bonus (objective reward): counter ticks up with a bounce; not a fare. */
  bonus(amount: number): void {
    if (amount > 0) this.economy.earn(amount);
  }

  /** Fixed-step logic. */
  step(dt: number, stickMag: number): void {
    const guided = this.garageGuided;
    this.ride.isGuidanceTarget = !guided && !this.placeGuided;
    this.ride.update(dt);
    if (this.ride.mode !== this.lastMode) {
      this.lastMode = this.ride.mode;
      if (this.lastMode === 'PickingUp') this.onEvent?.({ type: 'pickup' });
    }
    if (this.ride.mode === 'PickingUp' || this.ride.mode === 'Riding') this.garageNudge = false;
    const aboard = this.ride.mode === 'PickingUp' || this.ride.mode === 'Riding' || this.ride.mode === 'DroppingOff';
    this.garageZone.update(dt, guided, stickMag, this.economy.canAffordAny() && !aboard);
    if (this.garageZone.open) this.garageNudge = false;
  }

  /** Per-frame visuals + HUD. */
  render(dt: number, camera: THREE.Camera, w: number, h: number, driving: boolean, from: THREE.Vector3): void {
    this.camera = camera;
    this.viewW = w;
    this.viewH = h;
    const ride = this.ride;
    const toGarage = this.garageGuided;
    const toPlace = this.placeGuided;
    const target = toGarage ? GARAGE_POS : toPlace ? this.place : ride.hasTarget ? ride.target : null;
    this.routeArrow.update(dt, this.taxi.position, target, camera, driving);

    const pickup = ride.mode === 'Waiting';
    // On foot the objective place keeps its badge (the arrow is a driving aid).
    const placeOnFoot = !driving && this.place !== null && !RouteArrow.onScreen(this.place, camera, this.scratch);
    const variant = toGarage || toPlace || placeOnFoot ? 'garage' : pickup ? 'pickup' : 'dropoff';
    const icon: IconName = toGarage ? 'wrench' : toPlace || placeOnFoot ? this.placeIcon : pickup ? 'hail' : 'flag';
    const label = toGarage ? 'Garage' : toPlace || placeOnFoot ? this.placeName : pickup ? ride.pickupName : ride.destName;
    this.edge.update((driving && target !== null && this.routeArrow.targetOffScreen) || placeOnFoot,
      (placeOnFoot ? this.place : target) ?? GARAGE_POS, icon, variant, camera, w, h, label, from);
    if (this.place) this.placeBeacon.place(this.place.x, this.place.z);
    this.placeBeacon.setVisible(this.place !== null);
    this.placeBeacon.update(dt, false, !toPlace && driving);
    // Garage affordable but not the main target: small badge only, when the garage is off-screen.
    const badge = driving && !toGarage && this.garageMode !== 'off' && this.economy.canAffordAny() && !RouteArrow.onScreen(GARAGE_POS, camera, this.scratch);
    this.garageBadge.update(badge, GARAGE_POS, 'wrench', 'garage', camera, w, h);
    const taxiOff = !driving && !RouteArrow.onScreen(this.taxi.position, camera, this.scratch);
    this.taxiBadge.update(taxiOff, this.taxi.position, 'taxi', 'taxi', camera, w, h);
    this.rideRing.update(
      ride.ringVisible, ride.progress, !ride.filling, pickup ? 'hail' : 'flag', pickup ? 'pickup' : 'dropoff',
      ride.ringAnchor(this.ringPos), camera, w, h,
    );

    this.garage.update(dt, this.garageZone.inZone && driving, toGarage);
    this.panel.update(this.garageZone.open);
    this.sparkles.update(dt);
    this.cash.update(dt);
  }

  private buy(id: UpgradeId): void {
    if (!this.economy.buy(id)) return;
    this.applyLevels();
    this.cash.spend();
    this.onEvent?.({ type: 'buy' });
    this.panel.celebrate(id);
    this.sparkles.burst(this.taxi.position);
    this.taxi.bump(0, 2.2);
    sfx.play('buy');
  }

  private applyLevels(): void {
    applyUpgrades(this.taxi, this.economy.levels);
    this.ride.fareMult = fareMultiplier(this.economy.levels);
  }
}
