import * as THREE from 'three';
import type { RoadDef } from './Layout';

const TEX_PX = 1024;

/** World → ground-texture painter (canvas px; 1 world metre = TEX_PX / extent px). */
export interface GroundPainter {
  g: CanvasRenderingContext2D;
  px: (x: number) => number;
  pz: (z: number) => number;
  /** Metres → px. */
  m: (metres: number) => number;
}

/**
 * Soft grass for the whole ground in ONE texture (no tiles): low-frequency colour patches,
 * tiny tufts, then whatever the layout paints on top (dirt paths, flower meadows, pond banks).
 */
function makeGrassTexture(extent: number, paint: (p: GroundPainter) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = TEX_PX;
  const g = c.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  const k = TEX_PX / extent;
  const p: GroundPainter = { g, px: (x) => (x + extent / 2) * k, pz: (z) => (z + extent / 2) * k, m: (v) => v * k };
  g.fillStyle = '#9bd466';
  g.fillRect(0, 0, TEX_PX, TEX_PX);
  // Deterministic pseudo-random so the meadow looks the same each run.
  let seed = 7;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const blobs = ['#aadd74', '#8dca5a', '#b6e07c', '#84c056', '#a2d86c'];
  for (let i = 0; i < 260; i++) {
    const x = rnd() * TEX_PX;
    const y = rnd() * TEX_PX;
    const r = (6 + rnd() * 22) * k;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `${blobs[i % blobs.length] ?? '#aadd74'}cc`);
    grad.addColorStop(1, `${blobs[i % blobs.length] ?? '#aadd74'}00`);
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = rnd() < 0.55 ? '#7fb852' : '#b5e286';
    g.fillRect(rnd() * TEX_PX, rnd() * TEX_PX, 1.4, 1.4);
  }
  paint(p);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Grass ground plus asphalt roads with dashed center lines and edge lines (roads are the only
 * hard surface). High-frequency markings passing under the car are the main speed cue.
 */
export function buildGround(halfSize: number, roads: readonly RoadDef[], decals: (p: GroundPainter) => void): THREE.Group {
  const group = new THREE.Group();
  const extent = halfSize * 2 + 60; // map + 30 m of meadow beyond the wall (same texel density)

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(extent, extent),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: makeGrassTexture(extent, decals), roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x6f6470, roughness: 0.95 });
  const paintMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, roughness: 0.8 });

  const dashLen = 2.2;
  const dashGap = 2.2;
  const paint: THREE.Matrix4[] = [];
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const addPaint = (x: number, z: number, w: number, l: number, yaw: number, y: number): void => {
    q.setFromAxisAngle(up, yaw);
    paint.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, 1, l)));
  };

  roads.forEach((r, i) => {
    const dx = r.x1 - r.x0;
    const dz = r.z1 - r.z0;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const y = 0.012 + i * 0.002; // stagger crossing roads to avoid z-fighting

    const road = new THREE.Mesh(flat, asphaltMat);
    road.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2);
    road.rotation.y = yaw;
    road.scale.set(r.width, 1, len);
    road.receiveShadow = true;
    group.add(road);

    // Edge lines (side offset is perpendicular to the road).
    const edge = r.width / 2 - 0.35;
    for (const s of [1, -1]) {
      addPaint((r.x0 + r.x1) / 2 + uz * edge * s, (r.z0 + r.z1) / 2 - ux * edge * s, 0.18, len, yaw, y + 0.004);
    }
    // Dashed center line.
    for (let d = dashLen; d < len - dashLen; d += dashLen + dashGap) {
      const t = d + dashLen / 2;
      addPaint(r.x0 + ux * t, r.z0 + uz * t, 0.22, dashLen, yaw, y + 0.004);
    }
  });

  const dashes = new THREE.InstancedMesh(flat, paintMat, paint.length);
  paint.forEach((m, i) => dashes.setMatrixAt(i, m));
  dashes.receiveShadow = true;
  group.add(dashes);

  return group;
}
