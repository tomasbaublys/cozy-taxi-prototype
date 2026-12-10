import * as THREE from 'three';
import type { CameraRig } from '../core/CameraRig';
import { haptic } from '../core/Haptics';
import { clamp, smoothstep } from '../core/MathUtils';
import { type SfxName, sfx } from '../core/Sfx';
import type { Burst } from '../entities/Burst';
import { SpeedLines } from '../entities/SpeedLines';
import type { Taxi } from '../entities/Taxi';
import { popText } from '../ui/Pop';

/** A drift this long (s) earns a boost when it ends; longer = stronger, up to MAX. */
const DRIFT_MIN = 1.0;
const DRIFT_MAX = 3.5;
/** Drift may flicker off this long (s) without ending the streak. */
const DRIFT_GRACE = 0.18;
/** Wall hits above this (m/s into the wall) shake / thud / buzz. */
const BUMP_MIN = 1.5;
const SPARKS = [0xffd84a, 0xff9a3a, 0xfff2b0];
const HAPTIC: Partial<Record<SfxName, number | number[]>> = {
  pickup: 30, coin: 18, pop: 8, buy: [20, 40, 30], door: 12, boost: 25,
};

/**
 * Driving juice: drift → boost reward (sparks, "Drift!", whoosh, camera punch), wind streaks at
 * speed, engine hum whose pitch follows speed, tyre squeal (drift + auto-brake), wall-hit shake /
 * thud / vibration, and haptic pulses for game events.
 */
export class DriveFx {
  readonly lines = new SpeedLines();
  private driftT = 0;
  private graceT = 0;
  private sparkAcc = 0;
  private readonly p = new THREE.Vector3();
  /** Every drift streak that ends: its length and whether it paid out a boost. */
  onDriftEnd: ((seconds: number, boosted: boolean) => void) | null = null;

  constructor(
    private readonly taxi: Taxi,
    private readonly rig: CameraRig,
    private readonly burst: Burst,
    private readonly container: HTMLElement,
  ) {
    sfx.on((name) => {
      const h = HAPTIC[name];
      if (h !== undefined) haptic(h);
    });
  }

  update(dt: number, driving: boolean, w: number, h: number): void {
    const taxi = this.taxi;
    const kmh = taxi.speed * 3.6;
    this.drift(dt, driving, w, h);
    if (taxi.boosting) this.sparks(dt);

    // Wind streaks near the car's current top speed (base car included), stronger while boosting.
    const wind = driving ? Math.max(smoothstep(0.8, 1, taxi.speed / taxi.topSpeed) * smoothstep(40, 50, kmh), taxi.boosting ? 0.8 : 0) : 0;
    this.lines.update(dt, taxi.position, taxi.velocity, wind);

    // Engine hum (quiet): idle ~48 Hz → ~125 Hz at 80 km/h, a little higher on throttle / boost.
    const ratio = clamp(taxi.speed / 22, 0, 1.3);
    const pitch = 48 + ratio * 78 + Math.max(0, taxi.throttle) * 8 + (taxi.boosting ? 14 : 0);
    const engine = driving ? 0.014 + ratio * 0.014 : 0;
    const skid = taxi.isSkidding && taxi.wetness < 0.5 ? clamp(taxi.speed / 12, 0.3, 1) : 0;
    sfx.loops(engine, pitch, skid * (taxi.autoBraking ? 0.05 : 0.07));

    // Wall hits: glance handled in Taxi; here shake + thud + buzz scaled by impact.
    if (driving && taxi.lastImpact > BUMP_MIN) {
      const k = clamp(taxi.lastImpact / 12, 0.1, 1);
      this.rig.shake(k);
      sfx.play('bump', 0.4 + k * 0.8);
      haptic(Math.round(15 + k * 35), 120);
    }
  }

  private drift(dt: number, driving: boolean, w: number, h: number): void {
    const taxi = this.taxi;
    if (driving && taxi.isDrifting) {
      this.driftT += dt;
      this.graceT = 0;
      return;
    }
    if (this.driftT === 0) return;
    this.graceT += dt;
    if (this.graceT < DRIFT_GRACE && driving) return;
    const t = this.driftT;
    this.driftT = 0;
    const boosted = t >= DRIFT_MIN && driving;
    this.onDriftEnd?.(t, boosted);
    if (!boosted) return;
    // Reward: 0.6 s at strength 0.6, up to ~0.9 s at 1.2 for long drifts.
    const k = (Math.min(t, DRIFT_MAX) - DRIFT_MIN) / (DRIFT_MAX - DRIFT_MIN);
    taxi.boost(0.5 + 0.5 * k, 0.5 + 0.3 * k); // ≤ +20% top speed for under a second
    this.rig.punch(0.5 + 0.5 * k);
    sfx.play('boost', 0.7 + 0.5 * k);
    this.p.copy(taxi.position).setY(2.4).project(this.rig.camera);
    const big = k > 0.6;
    popText(this.container, big ? 'Big drift!' : 'Drift!', `fare-pop drift-pop${big ? ' big' : ''}`,
      (this.p.x * 0.5 + 0.5) * w, (-this.p.y * 0.5 + 0.5) * h);
  }

  /** Exhaust sparks + puffs out of the back while boosting. */
  private sparks(dt: number): void {
    const taxi = this.taxi;
    this.sparkAcc += dt * 45;
    const bx = taxi.position.x - taxi.forward.x * 2;
    const bz = taxi.position.z - taxi.forward.z * 2;
    while (this.sparkAcc >= 1) {
      this.sparkAcc -= 1;
      const side = (Math.random() - 0.5) * 0.8;
      const out = 3 + Math.random() * 3;
      this.burst.emit(
        bx + taxi.right.x * side, 0.45, bz + taxi.right.z * side,
        -taxi.forward.x * out + (Math.random() - 0.5) * 2, 1 + Math.random() * 2, -taxi.forward.z * out + (Math.random() - 0.5) * 2,
        { color: SPARKS[Math.floor(Math.random() * 3)] ?? 0xffd84a, size: 0.13, life: 0.35, gravity: 9 },
      );
    }
  }
}
