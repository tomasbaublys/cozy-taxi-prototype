import type { Taxi } from '../entities/Taxi';

/** Heading within ±50° of the target, with the path passing within 3 m of it... */
const ENGAGE_COS = Math.cos((50 * Math.PI) / 180);
const ENGAGE_MISS = 3;
/** ...or crawling (<15 km/h), or right there (<2.5 m). */
const ENGAGE_SLOW = 15 / 3.6;
const ENGAGE_NEAR = 2.5;
/** Stick must be held at least this far to count as intent. */
const INTENT_MIN = 0.3;

/**
 * The driver's stick as a world direction (x, z; length = stick magnitude), written by Game each
 * fixed step while driving (zero otherwise). Lets a cab that orbits a target at speed, stick
 * held at it, still engage: its velocity is tangent to the circle but the thumb says "there".
 */
export const driverIntent = { x: 0, z: 0 };

/** Does a ray along (ux, uz) from the cab pass within ENGAGE_MISS of the target, ahead (±50°)? */
function aimsAt(ux: number, uz: number, dx: number, dz: number, d: number): boolean {
  const len = Math.hypot(ux, uz);
  const along = (ux * dx + uz * dz) / len;
  const miss = Math.abs(ux * dz - uz * dx) / len;
  return along / d > ENGAGE_COS && miss < ENGAGE_MISS;
}

/**
 * Is the cab coming for (x, z)? Shared by waiting passengers and the garage pad, so their
 * slow-down assist + auto-brake engage only when the player goes for them (velocity or stick
 * aimed at them, crawling, or right there), never when driving past toward something else.
 */
export function approaching(taxi: Taxi, x: number, z: number): boolean {
  const dx = x - taxi.position.x;
  const dz = z - taxi.position.z;
  const d = Math.hypot(dx, dz);
  if (d < ENGAGE_NEAR || taxi.speed < ENGAGE_SLOW) return true;
  if (aimsAt(taxi.velocity.x, taxi.velocity.z, dx, dz, d)) return true;
  return Math.hypot(driverIntent.x, driverIntent.z) > INTENT_MIN && aimsAt(driverIntent.x, driverIntent.z, dx, dz, d);
}
