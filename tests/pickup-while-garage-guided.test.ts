import { describe, expect, it } from 'vitest';
import type { DriveCommand } from '../src/core/DriveController';
import { clamp, wrapAngle } from '../src/core/MathUtils';
import { Beacon } from '../src/entities/Beacon';
import { Passenger } from '../src/entities/Passenger';
import { Taxi } from '../src/entities/Taxi';
import type { PlayerState } from '../src/game/PlayerState';
import { RideManager, ZONE_RADIUS } from '../src/game/RideManager';
import { SPOTS, type Spot } from '../src/game/RideSpots';

const DT = 1 / 60;
const PARKED: DriveCommand = { throttle: 0, steer: 0, handbrake: false };

/**
 * Regression: after a drop-off with an affordable upgrade the arrow guides to the garage, so the
 * waiting passenger is not the "current guidance target". Driving to them anyway at 30–40 km/h used
 * to circle inside their ring forever (zone only reacted below 15 km/h, no assist).
 */
function driveToWaitingPassenger(garageGuided: boolean, cruiseKmh: number): { mode: string; seconds: number } {
  const taxi = new Taxi();
  const player = { acceptsDriveInput: true, isDriving: true } as unknown as PlayerState;
  const ride = new RideManager(new Passenger(), taxi, player, [], new Beacon(0xffffff, ZONE_RADIUS, false),
    new Beacon(0xffffff, ZONE_RADIUS, true));
  const spot = SPOTS[0] as Spot;
  (ride as unknown as { spawnPassenger(s: Spot): void }).spawnPassenger(spot);

  // Arrive from 35 m out, already cruising (no colliders: this tests the zone logic only).
  taxi.position.set(spot.x, 0, spot.z - 35);
  taxi.yaw = 0;
  taxi.velocity.set(0, 0, cruiseKmh / 3.6);
  const cmd: DriveCommand = { throttle: 0, steer: 0, handbrake: false };
  for (let i = 0; i < 60 * 30; i++) {
    ride.isGuidanceTarget = !garageGuided;
    ride.update(DT);
    if (ride.mode !== 'Waiting') return { mode: ride.mode, seconds: i * DT };
    // Simple "steer at the passenger, hold cruise speed" driver (like a thumb on the stick).
    const dx = spot.x - taxi.position.x;
    const dz = spot.z - taxi.position.z;
    cmd.steer = clamp(wrapAngle(Math.atan2(dx, dz) - taxi.yaw) / 0.8, -1, 1);
    cmd.throttle = taxi.speed * 3.6 < cruiseKmh ? 1 : 0;
    taxi.update(DT, ride.holdsCab ? PARKED : cmd, []);
  }
  return { mode: ride.mode, seconds: 30 };
}

describe('waiting passenger while the garage is the guidance target', () => {
  for (const kmh of [30, 40, 55]) {
    it(`picks up when driven to at ${kmh} km/h`, () => {
      const r = driveToWaitingPassenger(true, kmh);
      expect(r.mode).toBe('PickingUp');
      expect(r.seconds).toBeLessThan(8);
    });
  }

  it('still picks up normally when the passenger is the guidance target', () => {
    const r = driveToWaitingPassenger(false, 40);
    expect(r.mode).toBe('PickingUp');
    expect(r.seconds).toBeLessThan(8);
  });
});
