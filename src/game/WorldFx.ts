import * as THREE from 'three';
import { sfx } from '../core/Sfx';
import type { Arena } from '../entities/Arena';
import { Burst, type BurstOptions } from '../entities/Burst';
import { LEAF_GREENS, LEAF_WARM, leafGeometry, leafMaterial } from '../entities/LeafGeometry';
import type { Player } from '../entities/Player';
import type { SoftHit, SoftKind } from '../entities/SoftScenery';
import { TAXI_TUNING, type Taxi } from '../entities/Taxi';

type Fx = Omit<BurstOptions, 'color'> & { count: number; colors: number[]; spread: number; up: number };
/** Same leaves as the wind blows about: mostly green, about one in six warm. */
const LEAF = [...LEAF_GREENS, LEAF_WARM[0]];
/** What bursts out of each kind of drive-through scenery. */
const HIT_FX: Record<SoftKind, Fx> = {
  tree: { count: 12, colors: LEAF, spread: 2.6, up: 2.2, size: 0.2, life: 2.4, gravity: 3.5, spin: 7 },
  bush: { count: 8, colors: LEAF, spread: 2.2, up: 2.6, size: 0.17, life: 1.8, gravity: 5, spin: 7 },
  flower: { count: 9, colors: [0xf4a8b8, 0xffe06a, 0xffffff, 0xd94f6b], spread: 2, up: 2.8, size: 0.14, life: 1.1, gravity: 5, spin: 11 },
  wood: { count: 6, colors: [0xfff8ec, 0xc99a66], spread: 2.4, up: 3.5, size: 0.13, life: 0.7, gravity: 14, spin: 14 },
  veg: { count: 7, colors: [0x9cd65c, 0x7a5236, 0xf08a3a], spread: 1.8, up: 3.2, size: 0.15, life: 0.8, gravity: 13, spin: 10 },
  stone: { count: 3, colors: [0xb5ada3, 0x9b9389], spread: 1.2, up: 2, size: 0.1, life: 0.5, gravity: 16 },
};
const DROPS = [0xffffff, 0xcdeef5, 0x8fd3e3];
const SPLASH: BurstOptions = { color: 0xffffff, size: 0.3, life: 0.8, gravity: 15 };
const FOAM: BurstOptions = { color: 0xf4fbfd, size: 0.65, life: 1.4, gravity: 0, grow: 3, flat: true };

/**
 * World reactions: cab / player brushing through soft scenery (leaves, petals, splinters, rustle),
 * splashing through water (entry splash, wake trail, bow spray, sloshing), chickens and ducks
 * scattering, and the occlusion fade targets.
 */
export class WorldFx {
  readonly burst = new Burst();
  /** Leaf-shaped particles shaken out of trees and bushes. */
  readonly leaves = new Burst({ geometry: leafGeometry(), material: leafMaterial() });
  private rustleT = 0;
  private sloshT = 0;
  private wakeAcc = 0;
  private wasWet = false;
  private readonly wl = new THREE.Vector3();
  private readonly wr = new THREE.Vector3();
  /** Points the camera must keep in view (scenery in front of them fades). */
  private readonly targets = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  constructor(private readonly arena: Arena, private readonly taxi: Taxi, private readonly player: Player) {
    arena.soft.onHit = (h) => this.hit(h);
  }

  update(dt: number, camera: THREE.Camera, driving: boolean): void {
    const { taxi, player, arena } = this;
    const T = TAXI_TUNING;
    this.rustleT -= dt;
    for (const sign of [1, -1]) {
      const x = taxi.position.x + taxi.forward.x * T.circleOffset * sign;
      const z = taxi.position.z + taxi.forward.z * T.circleOffset * sign;
      arena.soft.push(x, z, T.radius, taxi.velocity.x, taxi.velocity.z);
    }
    if (!driving) arena.soft.push(player.position.x, player.position.z, 0.35, player.velocity.x, player.velocity.z, 0.6);
    this.water(dt);
    this.burst.update(dt);
    this.leaves.update(dt);

    const [a, b, c] = this.targets;
    if (driving) {
      a?.copy(taxi.position).setY(0.8);
      b?.copy(taxi.position).addScaledVector(taxi.forward, 1.7).setY(0.8);
      c?.copy(taxi.position).addScaledVector(taxi.forward, -1.7).setY(0.8);
    } else {
      a?.copy(player.position).setY(0.9);
      b?.copy(player.position).setY(1.6);
      c?.copy(player.position).setY(0.3);
    }
    // Hens scatter within ~4 m of a moving cab, closer to someone walking.
    const cabR = taxi.speed > 1 ? Math.min(4, 2.4 + taxi.speed * 0.12) : 1.6;
    const threats = [{ x: taxi.position.x, z: taxi.position.z, r: cabR }];
    if (!driving) threats.push({ x: player.position.x, z: player.position.z, r: player.speed > 0.5 ? 2 : 1.1 });
    arena.update(dt, camera, this.targets, threats);
  }

  private hit(h: SoftHit): void {
    const fx = HIT_FX[h.kind];
    const k = Math.min(1.3, 0.35 + h.speed / 10);
    const count = Math.max(2, Math.round(fx.count * k));
    const pool = h.kind === 'tree' || h.kind === 'bush' ? this.leaves : this.burst;
    pool.spray(h.x, h.y, h.z, count, fx.spread * k, fx.up, h.vx * 0.25, h.vz * 0.25, fx.colors, fx);
    if (h.kind === 'tree') {
      // A few more from the lower canopy so the whole crown seems to shake.
      this.leaves.spray(h.x, h.y * 0.65, h.z, Math.round(count / 2), fx.spread, fx.up * 0.6, h.vx * 0.2, h.vz * 0.2, fx.colors, fx);
    }
    if (this.rustleT <= 0) {
      sfx.play(h.kind === 'wood' || h.kind === 'stone' ? 'knock' : 'rustle');
      this.rustleT = 0.12;
    }
  }

  private water(dt: number): void {
    const taxi = this.taxi;
    const wet = taxi.wet > 0;
    const speed = taxi.speed;
    const vx = taxi.velocity.x;
    const vz = taxi.velocity.z;
    const p = taxi.position;
    if (wet !== this.wasWet && speed > 2) {
      // Entry: big splash + sound. Exit: a short drip.
      const n = wet ? Math.round(22 + speed * 1.6) : 10;
      this.burst.spray(p.x, 0.35, p.z, n, 1.5 + speed * 0.18, wet ? 5.5 : 3, vx * 0.3, vz * 0.3, DROPS, SPLASH);
      if (wet) {
        for (let i = 0; i < 6; i++) this.foam(p.x + (Math.random() - 0.5) * 2, p.z + (Math.random() - 0.5) * 2, 1.3);
        sfx.play('splash');
      }
    }
    this.wasWet = wet;
    if (!wet || speed < 1.2) {
      this.wakeAcc = 0;
      return;
    }
    // Wake trail from the rear wheels, bow spray off the front corners.
    taxi.rearWheelPoints(this.wl, this.wr);
    this.wakeAcc += dt * (8 + speed * 1.4);
    while (this.wakeAcc >= 1) {
      this.wakeAcc -= 1;
      const w = Math.random() < 0.5 ? this.wl : this.wr;
      this.foam(w.x, w.z, 0.7 + Math.min(speed / 12, 1) * 0.6);
      const side = Math.random() < 0.5 ? 1 : -1;
      const fx = p.x + taxi.forward.x * 1.8 + taxi.right.x * 0.8 * side;
      const fz = p.z + taxi.forward.z * 1.8 + taxi.right.z * 0.8 * side;
      const out = 1.5 + speed * 0.15;
      this.burst.emit(fx, 0.25, fz, vx * 0.5 + taxi.right.x * side * out, 2 + Math.random() * 2,
        vz * 0.5 + taxi.right.z * side * out, { ...SPLASH, color: DROPS[Math.floor(Math.random() * 3)] ?? 0xffffff, size: 0.2 });
    }
    this.sloshT -= dt;
    if (this.sloshT <= 0) {
      sfx.play('slosh');
      this.sloshT = Math.max(0.25, 0.7 - speed * 0.04);
    }
  }

  private foam(x: number, z: number, scale: number): void {
    this.burst.emit(x, 0.06, z, 0, 0, 0, { ...FOAM, size: FOAM.size * scale });
  }
}
