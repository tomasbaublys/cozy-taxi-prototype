import * as THREE from 'three';
import { rng } from '../core/MathUtils';

/**
 * Small seamless tiling textures for road surfaces (UVs are world metres, so `repeat` = tiles per
 * metre). A few KB of GPU memory each instead of one huge painted ground texture.
 */
function tile(px: number, metres: number, paint: (g: CanvasRenderingContext2D, px: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  paint(g, px);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / metres, 1 / metres);
  tex.anisotropy = 8;
  return tex;
}

/** Speckles drawn wrapped (seamless across tile borders). */
function speckle(g: CanvasRenderingContext2D, px: number, n: number, colors: readonly string[], min: number, max: number, seed: number): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * px;
    const y = r() * px;
    const s = min + r() * (max - min);
    g.fillStyle = colors[i % colors.length] ?? '#888';
    for (const [ox, oy] of [[0, 0], [-px, 0], [0, -px], [-px, -px]] as const) g.fillRect(x + ox, y + oy, s, s);
  }
}

/** Warm light-grey asphalt with fine grain (4 m tile). */
export function asphaltTexture(): THREE.CanvasTexture {
  return tile(256, 4, (g, px) => {
    // Slightly cool albedo: under the warm afternoon sun it reads as warm grey, not beige.
    g.fillStyle = '#9ba2ae';
    g.fillRect(0, 0, px, px);
    speckle(g, px, 2600, ['#9199a5', '#a8aeb8', '#959ca8', '#aeb3bc'], 1, 2.5, 5);
  });
}

/** Packed gravel: sandy base with pebbles (3 m tile). */
export function gravelTexture(): THREE.CanvasTexture {
  return tile(256, 3, (g, px) => {
    g.fillStyle = '#d0b98f';
    g.fillRect(0, 0, px, px);
    speckle(g, px, 900, ['#bfa57a', '#e2d0aa', '#b0946a', '#d9c49c'], 2, 5, 9);
  });
}

/** Offset rows of rounded cobbles (8 stones per 3.68 m tile, ~0.46 m each). */
export function cobbleTexture(): THREE.CanvasTexture {
  const n = 8;
  return tile(256, n * 0.46, (g, px) => {
    const s = px / n;
    g.fillStyle = '#a79684';
    g.fillRect(0, 0, px, px);
    const r = rng(77);
    const colors = ['#cdbfa9', '#c2b29b', '#d8cbb6', '#bba890'];
    for (let row = 0; row < n; row++) {
      for (let col = -1; col < n; col++) {
        const x = col * s + (row % 2) * s * 0.5;
        g.fillStyle = colors[Math.floor(r() * colors.length)] ?? '#cdbfa9';
        for (const ox of [0, px]) {
          g.beginPath();
          g.roundRect(x + ox + 1.5, row * s + 1.5, s - 3, s - 3, s * 0.22);
          g.fill();
        }
      }
    }
  });
}
