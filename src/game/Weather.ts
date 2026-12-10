import * as THREE from 'three';
import { damp } from '../core/MathUtils';
import { sfx } from '../core/Sfx';
import { WIND } from '../core/Wind';
import type { Burst } from '../entities/Burst';
import { DecalLayer, asDecal, decalOrder } from '../core/Decal';

const LEAVES = 36;
const DROPS = 320;
const RIPPLES = 28;
/** Drop box around the camera focus (portrait: more room ahead / up-screen). */
const BOX = { x: 17, zMin: -14, zMax: 26, top: 14 };
/** First drizzle around 3 minutes in (after the core loop is learnt), then about every 4 minutes. */
const FIRST_RAIN = [180, 195] as const;
const RAIN_GAP = [230, 250] as const;
const RAIN_LEN = 22;
const LEAF_COLORS = [0xe9a23b, 0xd9692f, 0xa6c44a, 0xf2c14e];
const SPLASH_DROPS = [0xffffff, 0xcdeef5, 0x8fd3e3];
/** Puddles on the road (they show while it's wet); the cab splashes through them. */
const PUDDLES: ReadonlyArray<readonly [number, number, number]> = [
  [12, -20, 1.6], [13.5, 24, 1.9], [-20, -5, 1.7], [30, -7, 2], [-0.8, 30, 1.5], [11, -58, 1.8],
  [-48, -6.5, 1.7], [52, -5, 1.6], [-30, 66, 2], [30, 65.5, 1.7], [66, 4, 1.8], [-66, 22, 1.9], [4, -66, 1.8], [0, 46, 1.4],
];

interface Leaf { x: number; y: number; z: number; spin: number; rest: number; k: number }

/**
 * Gentle weather: wind gusts (drives the plant sway shader + drifting leaves) and an occasional
 * light drizzle (rain streaks, ripples, puddles on the roads the cab splashes through, a slightly
 * cooler light). Everything is one instanced draw per effect, positioned around the camera focus.
 */
export class Weather {
  readonly root = new THREE.Group();
  /** 0..1 drizzle intensity. */
  rain = 0;
  private wet = 0;
  private t = 0;
  private nextRain = FIRST_RAIN[0] + Math.random() * (FIRST_RAIN[1] - FIRST_RAIN[0]);
  private rainLeft = 0;
  private splashT = 0;
  private readonly leaves: Leaf[] = [];
  private readonly drops = new Float32Array(DROPS * 3);
  private readonly ripples = new Float32Array(RIPPLES * 3); // x, z, age
  private rippleN = 0;
  private readonly leafMesh: THREE.InstancedMesh;
  private readonly dropMesh: THREE.InstancedMesh;
  private readonly rippleMesh: THREE.InstancedMesh;
  private readonly puddleMat: THREE.MeshStandardMaterial;
  private readonly dropMat: THREE.MeshBasicMaterial;
  private readonly rippleMat: THREE.MeshBasicMaterial;
  private readonly bg: THREE.Color;
  private readonly baseBg: THREE.Color;
  private readonly baseSun: number;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene, private readonly sun: THREE.DirectionalLight, private readonly burst: Burst) {
    this.bg = scene.background instanceof THREE.Color ? scene.background : new THREE.Color(0xf7cfa0);
    this.baseBg = this.bg.clone();
    this.baseSun = sun.intensity;
    const leafGeo = new THREE.PlaneGeometry(0.3, 0.2);
    this.leafMesh = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), LEAVES);
    for (let i = 0; i < LEAVES; i++) {
      this.leafMesh.setColorAt(i, new THREE.Color(LEAF_COLORS[i % LEAF_COLORS.length] ?? 0xe9a23b));
      this.leaves.push({ x: 0, y: -1, z: 0, spin: Math.random() * 6, rest: Math.random() * 3, k: Math.random() });
    }
    this.dropMat = new THREE.MeshBasicMaterial({ color: 0xf2f7fb, transparent: true, opacity: 0, depthWrite: false, fog: true });
    this.dropMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.95, 0.05), this.dropMat, DROPS);
    for (let i = 0; i < DROPS; i++) this.drops[i * 3 + 1] = Math.random() * BOX.top;
    this.rippleMat = asDecal(new THREE.MeshBasicMaterial({ color: 0xffffff, opacity: 0.55 }), DecalLayer.Ripple);
    this.rippleMesh = new THREE.InstancedMesh(new THREE.RingGeometry(0.75, 1, 18).rotateX(-Math.PI / 2), this.rippleMat, RIPPLES);
    this.puddleMat = asDecal(new THREE.MeshStandardMaterial({ color: 0x8fa9bd, roughness: 0.12, metalness: 0.15, opacity: 0 }), DecalLayer.Puddle);
    const puddles = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), this.puddleMat, PUDDLES.length);
    PUDDLES.forEach(([x, z, r], i) => puddles.setMatrixAt(i, this.m.makeScale(r * 1.3, 1, r).setPosition(x, 0.035, z)));
    puddles.renderOrder = decalOrder(DecalLayer.Puddle);
    this.rippleMesh.renderOrder = decalOrder(DecalLayer.Ripple);
    for (const mesh of [this.leafMesh, this.dropMesh, this.rippleMesh, puddles]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.root.add(mesh);
    }
    this.dropMesh.count = 0;
    this.rippleMesh.count = 0;
  }

  update(dt: number, focus: THREE.Vector3, cab: { position: THREE.Vector3; velocity: THREE.Vector3; speed: number }): void {
    const t = (this.t += dt);
    // Drizzle schedule with soft fade in / out.
    if (this.rainLeft <= 0 && t >= this.nextRain) {
      this.rainLeft = RAIN_LEN;
      sfx.play('drizzle');
    }
    if (this.rainLeft > 0 && (this.rainLeft -= dt) <= 0) this.nextRain = t + RAIN_GAP[0] + Math.random() * (RAIN_GAP[1] - RAIN_GAP[0]);
    this.rain = damp(this.rain, this.rainLeft > 0 ? 1 : 0, 0.7, dt);
    this.wet = this.rain > this.wet ? damp(this.wet, this.rain, 1.2, dt) : Math.max(this.rain, this.wet - dt * 0.06);
    WIND.time.value = t;
    WIND.strength.value = 0.75 + 0.3 * Math.sin(t * 0.21) + 0.2 * Math.sin(t * 0.57 + 1) + this.rain * 0.5;

    const mood = this.rain * 0.65;
    this.bg.copy(this.baseBg).lerp(GREY, mood);
    if (this.scene.fog) this.scene.fog.color.copy(this.bg);
    this.sun.intensity = this.baseSun * (1 - mood * 0.45);
    this.puddleMat.opacity = this.wet * 0.8;

    this.updateLeaves(dt, focus);
    this.updateRain(dt, focus);
    this.updateRipples(dt);
    this.splashes(dt, cab);
  }

  private updateLeaves(dt: number, f: THREE.Vector3): void {
    const w = WIND.strength.value;
    this.leaves.forEach((l, i) => {
      if (l.y < 0) {
        // (Re)spawn somewhere up in the box, upwind.
        l.x = f.x - BOX.x + Math.random() * BOX.x * 0.8;
        l.z = f.z + BOX.zMin + Math.random() * (BOX.zMax - BOX.zMin);
        l.y = 3 + Math.random() * 7;
      }
      if (l.rest > 0) l.rest -= dt;
      else if (l.y > 0.02) {
        l.x += (1.6 * w + Math.sin(l.spin * 1.3) * 0.6) * dt;
        l.z += (0.5 * w + Math.cos(l.spin) * 0.4) * dt;
        l.y -= (0.55 + l.k * 0.4) * dt;
        l.spin += dt * (2 + l.k * 3);
        if (l.y <= 0.02) { l.y = 0.02; l.rest = 1.5 + Math.random() * 2.5; }
      } else l.y = -1; // rested on the ground: blow away (respawn)
      if (Math.abs(l.x - f.x) > BOX.x + 4 || l.z - f.z < BOX.zMin - 4 || l.z - f.z > BOX.zMax + 4) l.y = -1;
      const flat = l.y <= 0.02;
      this.q.setFromEuler(this.e.set(flat ? -Math.PI / 2 : Math.sin(l.spin) * 1.2, l.spin * 0.7, flat ? 0 : Math.cos(l.spin * 1.4)));
      this.m.compose(this.v.set(l.x, Math.max(l.y, 0.03), l.z), this.q, this.s.set(1, 1, 1));
      this.leafMesh.setMatrixAt(i, this.m);
    });
    this.leafMesh.instanceMatrix.needsUpdate = true;
  }

  private updateRain(dt: number, f: THREE.Vector3): void {
    const n = Math.round(DROPS * this.rain);
    this.dropMesh.count = n;
    this.dropMat.opacity = 0.62 * Math.min(1, this.rain * 2);
    if (n === 0) return;
    const slant = WIND.strength.value * 1.2;
    this.q.setFromEuler(this.e.set(0, 0, -slant * 0.06));
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      let x = this.drops[o] ?? 0;
      let y = (this.drops[o + 1] ?? 0) - 17 * dt;
      let z = this.drops[o + 2] ?? 0;
      x += slant * dt;
      // Drops live in focus-relative space so they follow the camera without popping.
      if (y < 0 || Math.abs(x) > BOX.x) {
        if (y < 0 && Math.random() < 0.12) this.addRipple(f.x + x, f.z + z);
        x = (Math.random() * 2 - 1) * BOX.x;
        z = BOX.zMin + Math.random() * (BOX.zMax - BOX.zMin);
        y = BOX.top * (0.6 + Math.random() * 0.4);
      }
      this.drops[o] = x;
      this.drops[o + 1] = y;
      this.drops[o + 2] = z;
      this.m.compose(this.v.set(f.x + x, y, f.z + z), this.q, this.s.set(1, 1, 1));
      this.dropMesh.setMatrixAt(i, this.m);
    }
    this.dropMesh.instanceMatrix.needsUpdate = true;
  }

  private addRipple(x: number, z: number): void {
    const i = this.rippleN++ % RIPPLES;
    this.ripples[i * 3] = x;
    this.ripples[i * 3 + 1] = z;
    this.ripples[i * 3 + 2] = 0;
  }

  private updateRipples(dt: number): void {
    const n = Math.min(this.rippleN, RIPPLES);
    this.rippleMesh.count = this.rain > 0.02 ? n : 0;
    this.rippleMat.opacity = 0.65 * this.rain;
    for (let i = 0; i < n; i++) {
      const age = (this.ripples[i * 3 + 2] ?? 1) + dt;
      this.ripples[i * 3 + 2] = age;
      const r = age < 0.7 ? 0.1 + age * 0.7 : 0.0001;
      this.m.makeScale(r, 1, r).setPosition(this.ripples[i * 3] ?? 0, 0.045, this.ripples[i * 3 + 1] ?? 0);
      this.rippleMesh.setMatrixAt(i, this.m);
    }
    this.rippleMesh.instanceMatrix.needsUpdate = true;
  }

  /** Driving through a wet puddle throws a splash (with a little cooldown). */
  private splashes(dt: number, cab: { position: THREE.Vector3; velocity: THREE.Vector3; speed: number }): void {
    this.splashT -= dt;
    if (this.wet < 0.25 || cab.speed < 3 || this.splashT > 0) return;
    const p = cab.position;
    for (const [x, z, r] of PUDDLES) {
      if (Math.hypot((p.x - x) / 1.3, p.z - z) > r + 0.6) continue;
      const n = Math.round(10 + cab.speed * 0.9);
      this.burst.spray(p.x, 0.25, p.z, n, 1.2 + cab.speed * 0.12, 3.6, cab.velocity.x * 0.3, cab.velocity.z * 0.3, SPLASH_DROPS,
        { size: 0.24, life: 0.7, gravity: 15 });
      sfx.play('splash', 0.55);
      this.splashT = 0.6;
      return;
    }
  }
}

const GREY = new THREE.Color(0xc9c3c4);
