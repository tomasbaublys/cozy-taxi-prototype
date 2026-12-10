import type { Taxi } from '../entities/Taxi';

/** Impacts harder than this (m/s into a wall) count as crashes. */
const HARD_IMPACT = 5;
/** Expected average speed for the "on time" baseline (≈31 km/h for the 50 km/h base car) + slack. */
const TARGET_SPEED = 8.5;
const TARGET_SLACK = 4;

export interface Payout {
  fare: number;
  tip: number;
  tags: string[];
  happy: boolean;
}

/** Measures one ride (time, crashes, drift) while the player is driving it. */
export class RideTracker {
  private time = 0;
  private crashes = 0;
  private driftTime = 0;
  private targetTime = 1;
  private impactCooldown = 0;

  start(distance: number): void {
    this.time = 0;
    this.crashes = 0;
    this.driftTime = 0;
    this.impactCooldown = 0;
    this.targetTime = TARGET_SLACK + distance / TARGET_SPEED;
  }

  /** Call every step while riding; time only counts while someone is driving. */
  update(dt: number, taxi: Taxi, driving: boolean): void {
    if (!driving) return;
    this.time += dt;
    this.impactCooldown = Math.max(0, this.impactCooldown - dt);
    if (taxi.lastImpact > HARD_IMPACT && this.impactCooldown === 0) {
      this.crashes++;
      this.impactCooldown = 0.5; // one scrape = one crash
    }
    if (taxi.isDrifting) this.driftTime += dt;
  }

  /** Fare (already multiplied) + quality-based tip. */
  payout(fare: number, mult: number): Payout {
    const tags: string[] = [];
    let tip = 0;
    const ratio = this.time / this.targetTime;
    // Max tip = 25% speed + 10% smooth + 15% style = 50% of the fare.
    if (ratio <= 0.7) {
      tip += fare * 0.25;
      tags.push('Speedy!!');
    } else if (ratio <= 0.85) {
      tip += fare * 0.15;
      tags.push('Speedy!');
    } else if (ratio <= 1.15) {
      tip += fare * 0.05;
    } else {
      tags.push('Slow…');
    }
    if (this.crashes === 0) {
      tip += fare * 0.1;
      tags.push('Smooth!');
    } else if (this.crashes === 1) {
      tip += fare * 0.03;
    } else {
      tags.push('Bumpy…');
    }
    if (this.driftTime >= 1.2) {
      tip += fare * 0.15 * Math.min(1, this.driftTime / 4); // full style bonus at 4 s of drifting
      tags.push('Stylish!');
    }
    const finalTip = Math.round(tip * mult);
    return { fare, tip: finalTip, tags, happy: finalTip >= fare * 0.12 };
  }
}
