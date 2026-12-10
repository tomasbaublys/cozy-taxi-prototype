import * as THREE from 'three';
import type { RoadDef } from './Layout';
import { buildRoads } from './Roads';

/** Grass variation only (roads are their own meshes), so 1024 px is plenty. */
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
  tex.anisotropy = 8; // three clamps to the GPU max: keeps the oblique ground sharp
  return tex;
}

/**
 * Grass ground (one soft texture for colour variation, paths and pond banks) plus the road network
 * as crisp flat meshes: dashes passing under the car are the main speed cue.
 */
export function buildGround(halfSize: number, roads: readonly RoadDef[], decals: (p: GroundPainter) => void): THREE.Group {
  const group = new THREE.Group();
  const extent = halfSize * 2 + 60; // map + 30 m of meadow beyond the wall (same texel density)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(extent, extent),
    new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 1,
      map: makeGrassTexture(extent, decals),
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);
  group.add(buildRoads(roads));
  return group;
}
