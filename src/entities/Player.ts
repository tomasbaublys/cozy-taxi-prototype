import * as THREE from 'three';
import { type AABB, pushCircleOutOfAABB, pushCircleOutOfOBB } from '../core/Collision';
import { clamp, damp, wrapAngle } from '../core/MathUtils';
import { buildPlayerParts } from './CharacterMesh';

export const PLAYER_TUNING = {
  walkSpeed: 4.6,
  accel: 11,
  turnRate: 14,
  radius: 0.4,
  bobHeight: 0.09,
  stepFreq: 2.3,
} as const;

/** Oriented obstacle the player can't walk through (the parked taxi). */
export interface OrientedBlocker {
  x: number;
  z: number;
  yaw: number;
  halfSide: number;
  halfLength: number;
}

/** Low-poly on-foot driver. Forward is local +Z (cap brim + nose point that way). */
export class Player {
  readonly root = new THREE.Group();
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;

  private readonly body = new THREE.Group();
  private readonly footL: THREE.Object3D;
  private readonly footR: THREE.Object3D;
  private stepPhase = 0;
  private readonly target = new THREE.Vector3();

  constructor() {
    this.root.name = 'Player';
    this.root.add(this.body);
    const parts = buildPlayerParts(); // Blender model, or greybox if it failed to load
    this.body.add(parts.body);
    this.footL = parts.footL;
    this.footR = parts.footR;
    this.root.add(this.footL, this.footR);
  }

  get speed(): number {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  /** Teleport, e.g. when exiting the cab. */
  place(x: number, z: number, yaw: number): void {
    this.position.set(x, 0, z);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.syncMesh(0);
  }

  setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  /** Uniform scale used by enter / exit animations. */
  setScale(s: number): void {
    this.root.scale.setScalar(Math.max(s, 0.001));
  }

  /**
   * @param dirX,dirZ world-space desired direction scaled by stick magnitude (0..1).
   */
  update(dt: number, dirX: number, dirZ: number, colliders: readonly AABB[], blocker: OrientedBlocker | null): void {
    const T = PLAYER_TUNING;
    const mag = clamp(Math.hypot(dirX, dirZ), 0, 1);
    this.target.set(dirX * T.walkSpeed, 0, dirZ * T.walkSpeed);
    this.velocity.x = damp(this.velocity.x, this.target.x, T.accel, dt);
    this.velocity.z = damp(this.velocity.z, this.target.z, T.accel, dt);

    if (mag > 0.05) {
      const desired = Math.atan2(dirX, dirZ);
      this.yaw += wrapAngle(desired - this.yaw) * (1 - Math.exp(-T.turnRate * dt));
    }

    this.position.addScaledVector(this.velocity, dt);
    this.collide(colliders, blocker);
    this.syncMesh(dt);
  }

  /** Face a world point smoothly (used while entering the cab). */
  faceToward(x: number, z: number, dt: number): void {
    const desired = Math.atan2(x - this.position.x, z - this.position.z);
    this.yaw += wrapAngle(desired - this.yaw) * (1 - Math.exp(-PLAYER_TUNING.turnRate * dt));
  }

  syncMesh(dt: number): void {
    const T = PLAYER_TUNING;
    const speedRatio = clamp(this.speed / T.walkSpeed, 0, 1);
    this.stepPhase += dt * T.stepFreq * Math.PI * 2 * (0.35 + 0.65 * speedRatio) * (speedRatio > 0.05 ? 1 : 0);

    const swing = Math.sin(this.stepPhase) * 0.22 * speedRatio;
    this.body.position.y = Math.abs(Math.sin(this.stepPhase)) * T.bobHeight * speedRatio;
    this.body.rotation.x = 0.12 * speedRatio; // lean into the walk
    this.body.rotation.z = Math.sin(this.stepPhase) * 0.05 * speedRatio; // gentle waddle
    this.footL.position.z = 0.02 + swing;
    this.footR.position.z = 0.02 - swing;
    this.footL.position.y = 0.06 + Math.max(0, Math.sin(this.stepPhase)) * 0.08 * speedRatio;
    this.footR.position.y = 0.06 + Math.max(0, -Math.sin(this.stepPhase)) * 0.08 * speedRatio;

    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
  }

  private collide(colliders: readonly AABB[], blocker: OrientedBlocker | null): void {
    const r = PLAYER_TUNING.radius;
    for (let pass = 0; pass < 2; pass++) {
      for (const box of colliders) {
        this.applyPush(pushCircleOutOfAABB(this.position.x, this.position.z, r, box));
      }
      if (blocker) {
        const b = blocker;
        this.applyPush(pushCircleOutOfOBB(this.position.x, this.position.z, r, b.x, b.z, b.yaw, b.halfSide, b.halfLength));
      }
    }
  }

  private applyPush(push: { nx: number; nz: number; depth: number } | null): void {
    if (!push) return;
    this.position.x += push.nx * push.depth;
    this.position.z += push.nz * push.depth;
    // Slide along the surface instead of sticking.
    const vn = this.velocity.x * push.nx + this.velocity.z * push.nz;
    if (vn < 0) {
      this.velocity.x -= vn * push.nx;
      this.velocity.z -= vn * push.nz;
    }
  }
}
