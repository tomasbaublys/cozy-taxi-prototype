import type { Taxi } from '../entities/Taxi';

/** Heading within ±50° of the target, with the path passing within 3 m of it... */
const ENGAGE_COS = Math.cos((50 * Math.PI) / 180);
const ENGAGE_MISS = 3;
/** ...or crawling (<15 km/h), or right there (<2.5 m). */
const ENGAGE_SLOW = 15 / 3.6;
const ENGAGE_NEAR = 2.5;

/**
 * Is the cab coming for (x, z)? Shared by waiting passengers and the garage pad, so their
 * slow-down assist + auto-brake engage only when the player drives at them, never in passing.
 */
export function approaching(taxi: Taxi, x: number, z: number): boolean {
  const dx = x - taxi.position.x;
  const dz = z - taxi.position.z;
  const d = Math.hypot(dx, dz);
  if (d < ENGAGE_NEAR || taxi.speed < ENGAGE_SLOW) return true;
  const v = taxi.velocity;
  const along = (v.x * dx + v.z * dz) / taxi.speed;
  const miss = Math.abs(v.x * dz - v.z * dx) / taxi.speed; // how far the path passes the target
  return along / d > ENGAGE_COS && miss < ENGAGE_MISS;
}
