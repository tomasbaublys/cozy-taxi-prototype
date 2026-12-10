import * as THREE from 'three';
import { assets } from '../core/Assets';
import type { Placed } from '../core/Instancing';
import { damp, rng } from '../core/MathUtils';
import type { Threat } from './Chickens';
import type { GroundPainter } from './Ground';
import { type Ellipse, POND, ROAD_RECTS } from './Layout';

const WATER_Y = 0.03;

/** Water with a gentle moving shimmer (patched standard material, no extra textures). */
function waterMaterial(time: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x74c2d3, roughness: 0.35, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms['uTime'] = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWXZ = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;\nuniform float uTime;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 w = vWXZ;
        float ripple = sin(w.x * 1.3 + uTime * 1.1) * sin(w.y * 1.7 - uTime * 0.9)
          + 0.5 * sin((w.x + w.y) * 3.1 + uTime * 2.2);
        float glint = pow(max(0.0, sin(w.x * 4.7 + uTime * 1.6) * sin(w.y * 5.3 - uTime * 1.2)), 24.0);
        diffuseColor.rgb += ripple * 0.035 + glint * 0.55;`,
      );
  };
  m.customProgramCacheKey = () => 'water-shimmer';
  return m;
}

function ellipseShape(e: Ellipse, grow: number): THREE.Shape {
  const s = new THREE.Shape();
  // Shape is in X/Y; geometry is rotated so shape +Y becomes world -Z → flip z.
  s.absellipse(e.x, -e.z, e.rx + grow, e.rz + grow, 0, Math.PI * 2, false, 0);
  return s;
}

/** Sandy banks painted into the grass texture under the water. */
export function paintPondBanks(p: GroundPainter): void {
  const g = p.g;
  g.fillStyle = '#d9c68e';
  for (const e of [POND.upper, POND.lower]) {
    g.beginPath();
    g.ellipse(p.px(e.x), p.pz(e.z), p.m(e.rx + 0.9), p.m(e.rz + 0.9), 0, 0, Math.PI * 2);
    g.fill();
  }
  const sx = POND.streamX;
  g.fillRect(p.px(sx - POND.streamW / 2 - 0.6), p.pz(POND.lower.z), p.m(POND.streamW + 1.2), p.m(POND.upper.z - POND.lower.z));
}

/**
 * Upper pond → stream under the wooden road bridge → lower pond. Water is drivable (the cab slows
 * down in it, see Taxi.wet). Ducks paddle lazy loops and paddle away from anything that comes close.
 */
export class Pond {
  readonly root = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly ducks: THREE.Object3D[] = [];
  /** Per-duck flee offset from its loop (paddles away, then drifts back). */
  private readonly offsets: { x: number; z: number }[] = [];

  constructor(decor: Placed[]) {
    const mat = waterMaterial(this.time);
    for (const e of [POND.upper, POND.lower]) {
      const water = new THREE.Mesh(new THREE.ShapeGeometry(ellipseShape(e, 0.15), 28), mat);
      water.rotation.x = -Math.PI / 2;
      water.position.y = WATER_Y;
      water.receiveShadow = true;
      this.root.add(water);
    }
    const road = ROAD_RECTS[1];
    if (road) {
      const len = POND.upper.z - POND.lower.z;
      const stream = new THREE.Mesh(new THREE.PlaneGeometry(POND.streamW, len).rotateX(-Math.PI / 2), mat);
      stream.position.set(POND.streamX, WATER_Y - 0.005, (POND.upper.z + POND.lower.z) / 2);
      this.root.add(stream);
    }
    // Railings along both road edges: drive-through (instanced + soft via the decor list).
    if (road) {
      for (const z of [road.maxZ + 0.05, road.minZ - 0.05]) {
        decor.push({ name: 'Bridge_Rail', x: POND.bridge.x, z, rotY: 0, s: 1 });
      }
    }
    const bridge = assets.clone('Bridge');
    if (bridge) {
      bridge.position.set(POND.bridge.x, 0, POND.bridge.z);
      bridge.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
      this.root.add(bridge);
    }

    // Reeds on the shoreline, rocks just inside it (both within the water collider margin).
    const r = rng(5);
    for (const e of [POND.upper, POND.lower]) {
      const n = Math.round(e.rx * 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.3;
        const k = r() < 0.7 ? 0.97 : 0.86;
        const rock = k < 0.9;
        decor.push({
          name: rock ? 'Rock' : 'Reeds', x: e.x + Math.cos(a) * e.rx * k, z: e.z + Math.sin(a) * e.rz * k,
          rotY: r() * 6.28, s: rock ? 0.7 + r() * 0.6 : 0.8 + r() * 0.5,
        });
      }
    }
    for (let i = 0; i < 3; i++) {
      const duck = assets.clone('Duck');
      if (!duck) break;
      duck.scale.setScalar(1.3);
      duck.castShadow = true;
      this.ducks.push(duck);
      this.offsets.push({ x: 0, z: 0 });
      this.root.add(duck);
    }
  }

  update(dt: number, threats: readonly Threat[] = []): void {
    const t = (this.time.value += dt);
    const e = POND.upper;
    this.ducks.forEach((d, i) => {
      // Lazy loops on small ellipses inside the pond, each duck at its own pace.
      const a = t * (0.18 + i * 0.05) + i * 2.1;
      const rx = e.rx * (0.35 + i * 0.15);
      const rz = e.rz * (0.35 + i * 0.12);
      const o = this.offsets[i] ?? { x: 0, z: 0 };
      let fleeing = false;
      for (const th of threats) {
        const dx = d.position.x - th.x;
        const dz = d.position.z - th.z;
        const dist = Math.hypot(dx, dz);
        if (dist < th.r + 2.5 && dist > 0.01) {
          o.x += (dx / dist) * 3.2 * dt;
          o.z += (dz / dist) * 3.2 * dt;
          fleeing = true;
        }
      }
      if (!fleeing) { o.x = damp(o.x, 0, 0.4, dt); o.z = damp(o.z, 0, 0.4, dt); }
      let x = e.x + Math.cos(a) * rx + o.x;
      let z = e.z + Math.sin(a) * rz + o.z;
      // Stay on the water.
      const k = Math.hypot((x - e.x) / (e.rx * 0.85), (z - e.z) / (e.rz * 0.85));
      if (k > 1) { x = e.x + (x - e.x) / k; z = e.z + (z - e.z) / k; o.x = x - e.x - Math.cos(a) * rx; o.z = z - e.z - Math.sin(a) * rz; }
      const px = d.position.x;
      const pz = d.position.z;
      d.position.set(x, WATER_Y + Math.sin(t * (fleeing ? 9 : 3) + i) * 0.03, z);
      const mx = x - px;
      const mz = z - pz;
      if (mx * mx + mz * mz > 1e-8) d.rotation.y = Math.atan2(mx, mz);
      d.rotation.z = Math.sin(t * 2.2 + i) * 0.06;
    });
  }
}
