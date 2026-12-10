import { describe, expect, it } from 'vitest';
import type { AABB } from '../src/core/Collision';
import type { DriveCommand } from '../src/core/DriveController';
import { clamp, wrapAngle } from '../src/core/MathUtils';
import { Beacon } from '../src/entities/Beacon';
import { Passenger } from '../src/entities/Passenger';
import { Taxi } from '../src/entities/Taxi';
import { driverIntent } from '../src/game/Approach';
import { GARAGE_POS, GarageZone } from '../src/game/GarageZone';
import type { PlayerState } from '../src/game/PlayerState';
import { RideManager, ZONE_RADIUS } from '../src/game/RideManager';
import type { Spot } from '../src/game/RideSpots';

const DT = 1 / 60;
const PARKED: DriveCommand = { throttle: 0, steer: 0, handbrake: false };

interface Run { mode: string; garageOpen: boolean; seconds: number }

/**
 * Headless sim of the real Taxi + RideManager + GarageZone at 60 Hz, stepped in the same order as
 * CoreLoop, with the garage as the arrow target (affordable upgrade after a drop-off). A simple
 * "thumb" driver steers at `aim` and holds `cruiseKmh`.
 */
function simulate(
  passenger: Spot, start: { x: number; z: number; yaw?: number }, aim: { x: number; z: number }, cruiseKmh: number, seconds = 30,
): Run {
  const taxi = new Taxi();
  const player = { acceptsDriveInput: true, isDriving: true } as unknown as PlayerState;
  const colliders: AABB[] = [];
  const ride = new RideManager(new Passenger(), taxi, player, colliders, new Beacon(0xffffff, ZONE_RADIUS, false),
    new Beacon(0xffffff, ZONE_RADIUS, true));
  const garage = new GarageZone(taxi, player);
  (ride as unknown as { spawnPassenger(s: Spot): void }).spawnPassenger(passenger);

  taxi.position.set(start.x, 0, start.z);
  taxi.yaw = start.yaw ?? Math.atan2(aim.x - start.x, aim.z - start.z);
  taxi.velocity.set(Math.sin(taxi.yaw), 0, Math.cos(taxi.yaw)).multiplyScalar(cruiseKmh / 3.6);
  const cmd: DriveCommand = { throttle: 0, steer: 0, handbrake: false };
  for (let i = 0; i < 60 * seconds; i++) {
    // The thumb holds the stick at `aim` (world direction, full deflection), as Game feeds it.
    const ad = Math.hypot(aim.x - taxi.position.x, aim.z - taxi.position.z) || 1;
    driverIntent.x = (aim.x - taxi.position.x) / ad;
    driverIntent.z = (aim.z - taxi.position.z) / ad;
    ride.isGuidanceTarget = false; // arrow points at the garage
    ride.update(DT);
    garage.update(DT, true, 1, true);
    if (ride.mode !== 'Waiting' || garage.open) return { mode: ride.mode, garageOpen: garage.open, seconds: i * DT };
    const dx = aim.x - taxi.position.x;
    const dz = aim.z - taxi.position.z;
    cmd.steer = clamp(wrapAngle(Math.atan2(dx, dz) - taxi.yaw) / 0.8, -1, 1);
    cmd.throttle = taxi.speed * 3.6 < cruiseKmh ? 1 : 0;
    taxi.update(DT, ride.holdsCab || garage.holdsCab ? PARKED : cmd, colliders);
  }
  return { mode: ride.mode, garageOpen: garage.open, seconds };
}

describe('waiting passenger while the garage is the guidance target', () => {
  // Along the main road toward the garage pad; the passenger stands 4.5 m beside the route,
  // so the cab's body sweeps through their ring on the way.
  const roadside: Spot = { name: 'Roadside', id: 'Roadside', x: GARAGE_POS.x - 25, z: GARAGE_POS.z + 4.5, lot: { x: 0, z: 0, w: 1, d: 1, rotY: 0 } };
  const start = { x: GARAGE_POS.x - 50, z: GARAGE_POS.z };

  for (const kmh of [40, 54]) {
    it(`driving past at ${kmh} km/h toward the garage: no pickup, garage opens`, () => {
      const r = simulate(roadside, start, GARAGE_POS, kmh);
      expect(r.mode).toBe('Waiting');
      expect(r.garageOpen).toBe(true);
    });
  }

  for (const kmh of [50, 54]) {
    it(`orbiting the passenger at ${kmh} km/h with the stick held at them: picked up (no endless circling)`, () => {
      // 8 m east of the passenger, driving north (tangent): steering at them alone just circles.
      const r = simulate(roadside, { x: roadside.x + 8, z: roadside.z, yaw: 0 }, roadside, kmh, 20);
      expect(r.mode).toBe('PickingUp');
      expect(r.seconds).toBeLessThan(10);
    });
  }

  for (const kmh of [30, 40, 54]) {
    it(`heading at the passenger at ${kmh} km/h: picked up (no soft-lock)`, () => {
      const r = simulate(roadside, { x: roadside.x, z: roadside.z - 35 }, roadside, kmh);
      expect(r.mode).toBe('PickingUp');
      expect(r.seconds).toBeLessThan(8);
    });
  }
});
