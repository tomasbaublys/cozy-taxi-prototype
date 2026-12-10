import type { IconName } from '../ui/Icons';
import type { Taxi } from '../entities/Taxi';
import type { TaxiRig } from '../entities/TaxiMesh';

export type UpgradeId = 'engine' | 'tires' | 'meter';
export type Levels = Record<UpgradeId, number>;

export const MAX_LEVEL = 3;

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  icon: IconName;
  /** Price of level 1, 2, 3. */
  prices: readonly [number, number, number];
  /** Short effect line for the next level (shown on the card). */
  blurb: readonly [string, string, string];
}

/**
 * First upgrade ($60) after ~2 rides; one upgrade maxes in ~6 rides; everything ≈ $800,
 * so a 10–15 min session can max one or two upgrades.
 */
export const UPGRADES: readonly UpgradeDef[] = [
  { id: 'engine', name: 'Engine', icon: 'bolt', prices: [60, 80, 120],
    blurb: ['Top speed ~61 km/h, more punch', 'Top speed ~70 km/h', 'Top speed ~80 km/h, max punch'] },
  { id: 'tires', name: 'Tires', icon: 'tyre', prices: [60, 80, 120],
    blurb: ['More grip, livelier slides', 'Drifts keep speed, bigger slides', 'Max grip, pro drifts'] },
  { id: 'meter', name: 'Fare Meter', icon: 'meter', prices: [60, 90, 130],
    blurb: ['+15% fares & tips', '+30% fares & tips', '+50% fares & tips'] },
];

// Base car is calm (~55 km/h cruise); Engine unlocks speed (measured cruise): 54 → 61 → 70 → 80 km/h.
const ENGINE_ACCEL = [1, 1.2, 1.4, 1.65];
const ENGINE_TOP = [1, 1.13, 1.27, 1.46];
const TIRE_GRIP = [1, 1.12, 1.24, 1.36];
const TIRE_HANDBRAKE_GRIP = [1, 1.25, 1.5, 1.75]; // drift stays controllable
const TIRE_SLIDE_FORWARD = [1, 1.5, 2, 2.5]; // drifts keep momentum
const TIRE_NATURAL_SLIDE = [0.3, 0.42, 0.55, 0.68]; // sharp-turn slide without the button
const METER_MULT = [1, 1.15, 1.3, 1.5];
const SIGN_GLOW = [0.6, 1.2, 1.9, 2.8];
const TIRE_WIDTH = [1, 1.15, 1.3, 1.45];

export const emptyLevels = (): Levels => ({ engine: 0, tires: 0, meter: 0 });
const at = (arr: readonly number[], lvl: number): number => arr[Math.max(0, Math.min(MAX_LEVEL, lvl))] ?? 1;

export function fareMultiplier(levels: Levels): number {
  return at(METER_MULT, levels.meter);
}

/** Apply performance + cosmetic effects; called on load and on every purchase (felt immediately). */
export function applyUpgrades(taxi: Taxi, levels: Levels): void {
  const p = taxi.perf;
  p.accel = at(ENGINE_ACCEL, levels.engine);
  p.topSpeed = at(ENGINE_TOP, levels.engine);
  p.grip = at(TIRE_GRIP, levels.tires);
  p.handbrakeGrip = at(TIRE_HANDBRAKE_GRIP, levels.tires);
  p.slideToForward = at(TIRE_SLIDE_FORWARD, levels.tires);
  p.naturalSlide = at(TIRE_NATURAL_SLIDE, levels.tires);
  applyVisuals(taxi.rig, levels);
}

function applyVisuals(rig: TaxiRig, levels: Levels): void {
  // Engine: spoiler grows per level, hood scoop at max.
  const e = levels.engine;
  rig.spoiler.visible = e > 0;
  rig.spoiler.scale.set(0.75 + e * 0.15, 0.6 + e * 0.35, 1);
  rig.scoop.visible = e >= MAX_LEVEL;
  // Tires: wider wheels, gold hubs at max.
  const w = at(TIRE_WIDTH, levels.tires);
  for (const wheel of rig.wheels) wheel.scale.x = w;
  rig.hubMaterial.color.setHex(levels.tires >= MAX_LEVEL ? 0xffc531 : 0xf3e6cc);
  // Fare meter: roof sign glows brighter and warmer, slightly bigger.
  const m = levels.meter;
  rig.signMaterial.emissiveIntensity = at(SIGN_GLOW, m);
  rig.signMaterial.emissive.setHex(m >= 2 ? 0xffb02e : 0xffd27a);
  rig.sign.scale.setScalar(1 + m * 0.12);
}
