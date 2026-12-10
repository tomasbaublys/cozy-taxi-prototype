import { describe, expect, it } from 'vitest';
import type { DriveCommand } from '../src/core/DriveController';
import { clamp, wrapAngle } from '../src/core/MathUtils';
import { Taxi } from '../src/entities/Taxi';
import { driverIntent } from '../src/game/Approach';
import { GARAGE_POS, GarageZone } from '../src/game/GarageZone';
import type { PlayerState } from '../src/game/PlayerState';
import { applyUpgrades, emptyLevels } from '../src/game/Upgrades';

const DT = 1 / 60;
const PARKED: DriveCommand = { throttle: 0, steer: 0, handbrake: false };

interface Run { open: boolean; seconds: number; endKmh: number }

/**
 * Headless Taxi + GarageZone at 60 Hz. The garage is NOT the arrow target (guided = false) but an
 * upgrade is affordable and no fare is aboard (shopping = true). The "thumb" holds the stick
 * toward `aim` the whole time: full throttle, never releasing to brake.
 */
function simulate(start: { x: number; z: number; yaw: number }, aim: { x: number; z: number }, kmh: number, engine = 0): Run {
  const taxi = new Taxi();
  const levels = emptyLevels();
  levels.engine = engine;
  applyUpgrades(taxi, levels);
  const player = { acceptsDriveInput: true, isDriving: true } as unknown as PlayerState;
  const garage = new GarageZone(taxi, player);
  taxi.position.set(start.x, 0, start.z);
  taxi.yaw = start.yaw;
  taxi.velocity.set(Math.sin(taxi.yaw), 0, Math.cos(taxi.yaw)).multiplyScalar(kmh / 3.6);
  const cmd: DriveCommand = { throttle: 1, steer: 0, handbrake: false };
  for (let i = 0; i < 60 * 20; i++) {
    taxi.assist = 0; // RideManager clears it each step when no passenger target is being sought
    const ad = Math.hypot(aim.x - taxi.position.x, aim.z - taxi.position.z) || 1;
    driverIntent.x = (aim.x - taxi.position.x) / ad; // thumb held toward `aim`
    driverIntent.z = (aim.z - taxi.position.z) / ad;
    garage.update(DT, false, 1, true);
    if (garage.open) return { open: true, seconds: i * DT, endKmh: taxi.speed * 3.6 };
    const dx = aim.x - taxi.position.x;
    const dz = aim.z - taxi.position.z;
    cmd.steer = clamp(wrapAngle(Math.atan2(dx, dz) - taxi.yaw) / 0.8, -1, 1);
    taxi.update(DT, garage.holdsCab ? PARKED : cmd, []);
  }
  return { open: false, seconds: 20, endKmh: taxi.speed * 3.6 };
}

describe('garage pad assist when heading to it with an affordable upgrade (not the arrow target)', () => {
  for (const [engine, kmh] of [[0, 54], [3, 80]] as const) {
    it(`stick held at the pad from 45 m at ${kmh} km/h (engine ${engine}): shop opens`, () => {
      const r = simulate({ x: GARAGE_POS.x - 45, z: GARAGE_POS.z, yaw: Math.PI / 2 }, GARAGE_POS, kmh, engine);
      expect(r.open).toBe(true);
      expect(r.seconds).toBeLessThan(8);
    });
  }

  it('stick held at the pad from an angled approach: opens instead of circling', () => {
    // 25 m south-west, driving north (≈45° off the pad), so the cab has to turn in at speed.
    const r = simulate({ x: GARAGE_POS.x - 18, z: GARAGE_POS.z - 18, yaw: 0 }, GARAGE_POS, 54);
    expect(r.open).toBe(true);
    expect(r.seconds).toBeLessThan(8);
  });

  it('driving past the pad toward somewhere else: no brake, shop stays shut', () => {
    const beyond = { x: GARAGE_POS.x + 60, z: GARAGE_POS.z + 4.5 };
    const r = simulate({ x: GARAGE_POS.x - 45, z: GARAGE_POS.z + 4.5, yaw: Math.PI / 2 }, beyond, 54);
    expect(r.open).toBe(false);
    expect(r.endKmh).toBeGreaterThan(40);
  });
});
