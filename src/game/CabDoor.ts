import * as THREE from 'three';
import { type AABB, pushCircleOutOfAABB, pushCircleOutOfOBB } from '../core/Collision';
import type { OrientedBlocker } from '../entities/Player';
import type { Taxi } from '../entities/Taxi';

/** Driver sits on the car's local +X side (left-hand drive). */
export const DRIVER_SIDE = 1;
export const ENTER_ZONE_RADIUS = 2.5;
const HALF_SIDE = 0.95;
const HALF_LENGTH = 1.95;
const DOOR_Z = -0.15; // along forward axis, roughly the front-seat position

/** Point beside a door: `outward` metres out from the body side. */
export function doorPoint(taxi: Taxi, side: number, outward: number, out: THREE.Vector3): THREE.Vector3 {
  return out
    .copy(taxi.position)
    .addScaledVector(taxi.right, side * (HALF_SIDE + outward))
    .addScaledVector(taxi.forward, DOOR_Z);
}

/** Does the cab's body rectangle overlap a ground circle (zone ring)? */
export function cabOverlapsCircle(taxi: Taxi, cx: number, cz: number, r: number): boolean {
  const dx = cx - taxi.position.x;
  const dz = cz - taxi.position.z;
  const side = dx * taxi.right.x + dz * taxi.right.z;
  const along = dx * taxi.forward.x + dz * taxi.forward.z;
  const ex = side - Math.max(-HALF_SIDE, Math.min(HALF_SIDE, side));
  const ez = along - Math.max(-HALF_LENGTH, Math.min(HALF_LENGTH, along));
  return ex * ex + ez * ez <= r * r;
}

export function taxiBlocker(taxi: Taxi): OrientedBlocker {
  return { x: taxi.position.x, z: taxi.position.z, yaw: taxi.yaw, halfSide: HALF_SIDE, halfLength: HALF_LENGTH };
}

function isFree(x: number, z: number, r: number, colliders: readonly AABB[], taxi: Taxi): boolean {
  for (const box of colliders) if (pushCircleOutOfAABB(x, z, r, box)) return false;
  const b = taxiBlocker(taxi);
  return !pushCircleOutOfOBB(x, z, r, b.x, b.z, b.yaw, b.halfSide, b.halfLength);
}

export interface ExitSpot {
  x: number;
  z: number;
  /** Which side of the car the player emerges from (+1 driver, -1 passenger). */
  side: number;
}

/**
 * Driver door first, then passenger door, then rings of candidates around the car.
 * Returns null only if nothing is free within 8 m (caller keeps the player driving).
 */
export function findExitSpot(taxi: Taxi, colliders: readonly AABB[], radius: number): ExitSpot | null {
  const r = radius + 0.08; // small safety margin
  const p = new THREE.Vector3();
  for (const side of [DRIVER_SIDE, -DRIVER_SIDE]) {
    doorPoint(taxi, side, 0.75, p);
    if (isFree(p.x, p.z, r, colliders, taxi)) return { x: p.x, z: p.z, side };
  }
  for (let ring = 2.4; ring <= 8; ring += 0.6) {
    for (let i = 0; i < 16; i++) {
      // Start the sweep from the driver side so the result stays as close to the door as possible.
      const a = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * (Math.PI / 8);
      const side = Math.cos(a) * DRIVER_SIDE;
      const along = Math.sin(a);
      p.copy(taxi.position)
        .addScaledVector(taxi.right, side * ring)
        .addScaledVector(taxi.forward, along * ring);
      if (isFree(p.x, p.z, r, colliders, taxi)) return { x: p.x, z: p.z, side: side >= 0 ? 1 : -1 };
    }
  }
  return null;
}
