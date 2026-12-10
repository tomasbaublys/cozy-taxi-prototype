import type * as THREE from 'three';

/**
 * One depth-layering scheme for everything flat on the ground. Roads take polygon-offset steps
 * 1..ROAD_LAYERS (see Roads.ts); gameplay decals sit above all of them, in this order. Polygon
 * offset scales with the surface's depth slope, so the order holds at every camera distance and
 * angle, where a few mm of height alone would z-fight far away.
 */
export const ROAD_LAYERS = 8;
export const DecalLayer = {
  Puddle: 1,
  Ripple: 2,
  Skid: 3,
  ZoneFill: 4,
  PadStripe: 5,
  ZoneRing: 6,
  DoorGlow: 7,
} as const;
export type DecalLayerId = (typeof DecalLayer)[keyof typeof DecalLayer];

/** Polygon-offset step for a road layer (1 = lowest verge … ROAD_LAYERS = dashes). */
export function offsetStep(material: THREE.Material, step: number): void {
  material.polygonOffset = true;
  material.polygonOffsetFactor = -step;
  material.polygonOffsetUnits = -step * 4;
}

/** Makes a material a ground decal drawn above every road layer (no depth writes). */
export function asDecal<M extends THREE.Material>(material: M, layer: DecalLayerId): M {
  offsetStep(material, ROAD_LAYERS + 2 + layer);
  material.depthWrite = false;
  material.transparent = true;
  return material;
}

/** Render order for a decal mesh: after opaque roads, stacked by layer among transparents. */
export const decalOrder = (layer: DecalLayerId): number => 2 + layer;
