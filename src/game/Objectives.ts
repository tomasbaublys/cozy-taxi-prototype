import type { IconName } from '../ui/Icons';

/**
 * The ten-step first shift: one active objective at a time, fed by plain game events.
 * Pure logic (no DOM / three.js) so it runs headless in tests. Progress counts however the
 * player gets there, and every goal can be met from any game state (no soft-locks).
 */
export type ObjectiveId =
  | 'first-fare' | 'tip' | 'drift' | 'two-rides' | 'upgrade'
  | 'stroll' | 'country' | 'style' | 'shift-cash' | 'second-upgrade';

export interface ObjectiveDef {
  id: ObjectiveId;
  icon: IconName;
  /** One short line per step (most objectives have a single step). */
  text: readonly string[];
  goal: number;
  unit: 'count' | 'sec' | 'money' | 'step';
  /** Cash bonus on completion. */
  reward: number;
}

export const OBJECTIVES: readonly ObjectiveDef[] = [
  // Two fares: the first passenger waits beside the cab, so one ride alone is over in ~15 s.
  { id: 'first-fare', icon: 'hail', text: ['Your first fares: give 2 rides'], goal: 2, unit: 'count', reward: 10 },
  { id: 'tip', icon: 'chat', text: ['Earn $10 in tips: drive Speedy! and Smooth!'], goal: 10, unit: 'money', reward: 10 },
  { id: 'drift', icon: 'drift', text: ['Hold DRIFT through 4 turns for drift boosts'], goal: 4, unit: 'count', reward: 10 },
  { id: 'two-rides', icon: 'repeat', text: ['Deliver 2 tipped rides in a row'], goal: 2, unit: 'count', reward: 15 },
  { id: 'upgrade', icon: 'wrench', text: ['Buy your first upgrade at the garage', 'Try it out: take a patient to the Hospital', 'One more fare with your upgrade'], goal: 3, unit: 'step', reward: 10 },
  { id: 'stroll', icon: 'croissant', text: ['Park by the Bakery and hop out', 'Feed the ducks near the Bakery', 'Walk back and hop in your cab'], goal: 3, unit: 'step', reward: 15 },
  { id: 'country', icon: 'wheat', text: ['Take a fare out to the countryside', 'Bring a fare back into town'], goal: 2, unit: 'step', reward: 15 },
  { id: 'style', icon: 'sparkle', text: ['Earn 2 Stylish! tips: drift during rides'], goal: 2, unit: 'count', reward: 15 },
  { id: 'shift-cash', icon: 'coin', text: ['Earn $150 more this shift'], goal: 150, unit: 'money', reward: 20 },
  { id: 'second-upgrade', icon: 'star', text: ['Buy a second upgrade', 'Pick up a parcel customer at the Post Office', 'Last fare of the day!'], goal: 3, unit: 'step', reward: 0 },
];

/** Objective steps that are about giving rides: the card adds a ride-state hint under them. */
export function ridesStep(id: ObjectiveId, progress: number): boolean {
  if (id === 'drift' || id === 'stroll') return false;
  if (id === 'upgrade' || id === 'second-upgrade') return progress >= 1;
  return true;
}

/** What the cab is doing right now, for the card's hint line. */
export interface RideState { aboard: boolean; waiting: boolean; pickup: string; dest: string }

/** Ride-state hint: always matches the cab (never "drop them off" with nobody aboard). */
export function rideHint(def: ObjectiveDef | null, progress: number, r: RideState): string {
  if (!def || !ridesStep(def.id, progress)) return '';
  if (r.aboard) return r.dest ? `Drop them at the ${r.dest}` : 'Drop them at the stop';
  if (r.waiting && r.pickup) return `Pick up the passenger at the ${r.pickup}`;
  return 'Pick up the next passenger';
}

export const COUNTRY_STOPS: readonly string[] = ['Mill', 'Farm', 'Orchard', 'Chapel'];
/** Three drift boosts, each within this many seconds of the last (a slalom chain), also earn style. */
const CHAIN_WINDOW = 4;
const CHAIN_LENGTH = 3;

export type ObjectiveEvent =
  | { type: 'pickup' }
  | { type: 'deliver'; dest: string; tip: number; tags: readonly string[] }
  | { type: 'drift'; dt: number }
  | { type: 'driftEnd'; seconds: number; boosted: boolean }
  | { type: 'buy' }
  | { type: 'earn'; amount: number }
  /** On foot at objective place #place (stroll: 0 = Bakery, 1 = duck pond). */
  | { type: 'atPlace'; place: number }
  | { type: 'enter' };

export interface ShiftStats { rides: number; tips: number; bestDrift: number; time: number }

export interface ObjectiveSave {
  index: number;
  progress: number;
  introDone: boolean;
  stats: ShiftStats;
}

/** What the world looks like right now (state-based goals check it on activation). */
export interface WorldState { upgradesOwned: number; allMaxed: boolean }

export class Objectives {
  index = 0;
  progress = 0;
  /** Seconds spent on the active objective (paused when the game is). */
  elapsed = 0;
  introDone = false;
  stats: ShiftStats = { rides: 0, tips: 0, bestDrift: 0, time: 0 };
  /** (completed index, measured seconds). */
  onComplete: ((index: number, seconds: number) => void) | null = null;
  onChange: (() => void) | null = null;
  private clock = 0;
  private lastBoost = -1e9;
  private chain = 0;

  get active(): ObjectiveDef | null {
    return OBJECTIVES[this.index] ?? null;
  }

  get done(): boolean {
    return this.index >= OBJECTIVES.length;
  }

  /** Current line for the card: multi-step objectives show their step (ride state is the hint's job). */
  get line(): string {
    const def = this.active;
    if (!def) return 'Shift complete!';
    const i = def.unit === 'step' ? this.progress : 0;
    return def.text[Math.min(def.text.length - 1, i)] ?? '';
  }

  get progressLabel(): string {
    const def = this.active;
    if (!def) return '';
    switch (def.unit) {
      case 'money': return `$${Math.min(def.goal, Math.floor(this.progress))}/$${def.goal}`;
      case 'sec': return `${Math.min(def.goal, this.progress).toFixed(1)}/${def.goal} s`;
      default: return `${Math.min(def.goal, this.progress)}/${def.goal}`;
    }
  }

  is(id: ObjectiveId): boolean {
    return this.active?.id === id;
  }

  restore(save: ObjectiveSave | null, world: WorldState): void {
    if (save) {
      this.index = Math.max(0, Math.min(OBJECTIVES.length, Math.floor(save.index)));
      this.progress = Math.max(0, save.progress || 0);
      this.introDone = !!save.introDone;
      this.stats = { ...this.stats, ...save.stats };
    }
    this.checkState(world);
  }

  snapshot(): ObjectiveSave {
    return { index: this.index, progress: this.progress, introDone: this.introDone, stats: { ...this.stats } };
  }

  /** Fixed-step timer (only runs once the intro is over). */
  tick(dt: number): void {
    this.clock += dt;
    if (!this.introDone || this.done) return;
    this.elapsed += dt;
    this.stats.time += dt;
  }

  /** Shift-wide stats + the active objective's progress. */
  handle(e: ObjectiveEvent, world: WorldState): void {
    if (e.type === 'deliver') {
      this.stats.rides++;
      this.stats.tips += e.tip;
    }
    if (e.type === 'driftEnd') this.stats.bestDrift = Math.max(this.stats.bestDrift, e.seconds);
    const def = this.active;
    if (!def || !this.introDone) return;
    const before = this.progress;
    const deliver = e.type === 'deliver';
    switch (def.id) {
      case 'first-fare':
        if (deliver) this.progress++;
        break;
      case 'tip':
        if (deliver) this.progress += e.tip;
        break;
      case 'drift': // a drift of 1 s+ ends in a boost: one per turn
        if (e.type === 'driftEnd' && e.boosted) this.progress++;
        break;
      case 'two-rides': // a ride without a tip breaks the streak
        if (deliver) this.progress = e.tip > 0 ? this.progress + 1 : 0;
        break;
      case 'upgrade':
      case 'second-upgrade': // buy, then two fares with it
        if (e.type === 'buy') this.progress = Math.max(this.progress, 1);
        else if (deliver && this.progress >= 1) this.progress++;
        break;
      case 'stroll':
        if (e.type === 'atPlace' && e.place === this.progress) this.progress++;
        if (e.type === 'enter' && this.progress >= 2) this.progress = 3;
        break;
      case 'country': // out to a country stop, then a fare back into town
        if (deliver && COUNTRY_STOPS.includes(e.dest) === (this.progress === 0)) this.progress++;
        break;
      case 'style':
        if (deliver && e.tags.includes('Stylish!')) this.progress++;
        if (e.type === 'driftEnd' && e.boosted) {
          this.chain = this.clock - this.lastBoost <= CHAIN_WINDOW ? this.chain + 1 : 1;
          this.lastBoost = this.clock;
          if (this.chain >= CHAIN_LENGTH) this.progress = def.goal;
        }
        break;
      case 'shift-cash':
        if (e.type === 'earn') this.progress += e.amount;
        break;
    }
    if (this.progress !== before) this.onChange?.();
    if (this.progress >= def.goal) this.complete(world);
  }

  /** Intro over: start timing objective 1. */
  startShift(world: WorldState): void {
    if (this.introDone) return;
    this.introDone = true;
    this.elapsed = 0;
    this.checkState(world);
    this.onChange?.();
  }

  private complete(world: WorldState): void {
    const i = this.index;
    const seconds = this.elapsed;
    this.index++;
    this.progress = 0;
    this.elapsed = 0;
    this.onComplete?.(i, seconds);
    this.checkState(world);
    this.onChange?.();
  }

  /** State goals already met (an upgrade bought earlier, everything maxed) skip their buy step. */
  private checkState(world: WorldState): void {
    const id = this.active?.id;
    if (!this.introDone || !id || this.progress >= 1) return;
    if ((id === 'upgrade' && world.upgradesOwned >= 1) || (id === 'second-upgrade' && world.allMaxed)) {
      this.progress = 1;
      this.onChange?.();
    }
  }
}
