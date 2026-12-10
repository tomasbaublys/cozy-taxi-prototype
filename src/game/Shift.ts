import * as THREE from 'three';
import { haptic } from '../core/Haptics';
import { sfx } from '../core/Sfx';
import type { Taxi } from '../entities/Taxi';
import { IntroOverlay } from '../ui/IntroOverlay';
import { ObjectiveCard } from '../ui/ObjectiveCard';
import { ShiftComplete } from '../ui/ShiftComplete';
import type { CoreLoop } from './CoreLoop';
import { COUNTRY_STOPS, OBJECTIVES, type ObjectiveEvent, Objectives, type WorldState } from './Objectives';
import type { PlayerState } from './PlayerState';
import { SPOTS, type Spot } from './RideSpots';

/**
 * Stroll objective: the roadside by the Bakery stop, then the pond's dry south-east bank ~25 m west
 * (east of the stream at x = -41). Open ground all the way: the west row ends short of the road.
 */
export const STROLL_PLACES = [new THREE.Vector3(-12, 0, -3.5), new THREE.Vector3(-36.5, 0, -1)] as const;
const PLACE_ICONS = ['🥐', '🦆'] as const;
/** On foot within this of each stroll place: hopping out by the Bakery is enough (walking 2 m more
 * toward it would cross the cab's door ring and re-enter); the ducks need the actual walk. */
const PLACE_RADIUS = [8, 2.6] as const;
/** Intro ends this long after getting in even if no passenger is on screen (never hangs). */
const INTRO_DRIVE_MAX = 6;
const SAVE_EVERY = 1;

/**
 * The first shift: intro (title, finger hint, one line per step) → ten objectives → shift
 * complete. Turns game state into objective events, steers guidance (garage / Bakery /
 * countryside fares) to the active objective, logs measured durations, persists progress.
 */
export class Shift {
  readonly objectives = new Objectives();
  private readonly intro: IntroOverlay;
  private readonly card: ObjectiveCard;
  private readonly finale: ShiftComplete;
  /** Game-time clock (fixed steps), so measured times match play at any frame rate. */
  private clock = 0;
  private firstInputAt = -1;
  private introDriveT = 0;
  private afterIntroT = -1;
  private lastMode = '';
  private saveT = 0;
  /** Measured seconds per completed objective (this session). */
  readonly times: number[] = [];

  constructor(
    container: HTMLElement,
    private readonly loop: CoreLoop,
    private readonly player: PlayerState,
    private readonly walker: { readonly position: THREE.Vector3 },
    private readonly taxi: Taxi,
  ) {
    this.intro = new IntroOverlay(container);
    this.card = new ObjectiveCard(container);
    this.finale = new ShiftComplete(container);
    const eco = loop.economy;
    const obj = this.objectives;
    obj.onComplete = (i, s) => this.completed(i, s);
    obj.onChange = () => this.saveT = SAVE_EVERY;
    obj.restore(eco.objectives, this.world);
    // Returning players (intro seen, or an older save with progress) go straight to gameplay.
    if (!obj.introDone && !eco.isFresh) obj.startShift(this.world);
    if (!obj.introDone) {
      this.intro.showTitle(true);
      this.intro.showFinger(true);
      console.log('[intro] start');
    }
    loop.onEvent = (e) => this.event(e);
    this.finale.onReplay = () => Shift.restart(loop);
  }

  static restart(loop: CoreLoop): void {
    loop.economy.reset();
    location.reload();
  }

  get paused(): boolean {
    return this.finale.open;
  }

  /** Debug overlay lines: active objective timer + measured times so far. */
  get debugText(): string {
    const o = this.objectives;
    const head = o.done ? 'shift done' : o.introDone ? `obj ${o.index + 1}/10 ${o.elapsed.toFixed(1)}s` : 'intro';
    return `${head}\n${this.times.map((t, i) => `${i + 1}:${t.toFixed(0)}`).join(' ')}`;
  }

  private get world(): WorldState {
    return { upgradesOwned: this.loop.economy.owned, allMaxed: this.loop.economy.allMaxed };
  }

  firstInput(): void {
    if (this.firstInputAt >= 0) return;
    this.firstInputAt = this.clock;
    console.log(`[intro] first input at ${this.firstInputAt.toFixed(1)}s`);
  }

  private event(e: ObjectiveEvent): void {
    this.objectives.handle(e, this.world);
  }

  /** Fixed-step: objective timers, on-foot / enter / drift events, guidance directives. */
  step(dt: number): void {
    const o = this.objectives;
    this.clock += dt;
    o.tick(dt);
    const mode = this.player.mode;
    if (mode !== this.lastMode) {
      if (mode === 'Driving' && this.lastMode === 'Entering') this.event({ type: 'enter' });
      this.lastMode = mode;
    }
    if (o.is('drift') && this.player.acceptsDriveInput && this.taxi.isDrifting) this.event({ type: 'drift', dt });
    const place = o.is('stroll') ? STROLL_PLACES[o.progress] ?? null : null;
    if (place && mode === 'OnFoot' && this.walker.position.distanceTo(place) < (PLACE_RADIUS[o.progress] ?? 2.6)) {
      this.event({ type: 'atPlace', place: o.progress });
    }

    const loop = this.loop;
    const buying = (o.is('upgrade') || o.is('second-upgrade')) && o.progress < 1;
    loop.garageMode = o.done ? 'nudge' : buying ? 'goal' : 'off';
    loop.place = o.introDone ? place : null;
    loop.placeIcon = PLACE_ICONS[o.progress] ?? '🥐';
    loop.destPicker = o.is('country') ? (o.progress === 0 ? countryPick : townPick) : null;

    if (this.saveT > 0 && (this.saveT -= dt) <= 0) this.save();
  }

  driftEnded(seconds: number, boosted: boolean): void {
    this.event({ type: 'driftEnd', seconds, boosted });
  }

  render(dt: number, camera: THREE.Camera): void {
    const o = this.objectives;
    if (!o.introDone) this.updateIntro(dt, camera);
    else if (this.afterIntroT >= 0 && (this.afterIntroT += dt) > 3) {
      this.afterIntroT = -1;
      this.intro.setLine('');
    }
    const def = o.active;
    const eco = this.loop.economy;
    let label = o.progressLabel;
    let ratio = def ? o.progress / def.goal : 1;
    const shopping = (o.is('upgrade') || o.is('second-upgrade')) && o.progress < 1;
    const price = eco.cheapestNext();
    if (shopping && price !== null && eco.cash < price) {
      label = `$${eco.cash}/$${price}`;
      ratio = eco.cash / price;
    }
    this.card.set(o.introDone && !o.done, def?.icon ?? '🏁', o.line(this.loop.aboard), `${o.index + 1}/${OBJECTIVES.length}`, label, ratio);
    this.card.update();
  }

  private updateIntro(dt: number, camera: THREE.Camera): void {
    const t = this.clock;
    const mode = this.player.mode;
    const moved = this.firstInputAt >= 0;
    this.intro.showTitle(t < 4.5 && !(moved && t > this.firstInputAt + 1.2) && mode === 'OnFoot');
    this.intro.showFinger(mode === 'OnFoot' && !this.player.inZone);
    this.intro.setLine(
      mode === 'OnFoot' ? (this.player.inZone ? 'Wait by the door to hop in' : 'Drag to walk to your taxi 🚕')
        : mode === 'Entering' ? 'Hopping in…' : 'Drag where you want to drive',
    );
    if (mode !== 'Driving') return;
    this.introDriveT += dt;
    if (!this.loop.passengerInView(camera) && this.introDriveT < INTRO_DRIVE_MAX) return;
    this.objectives.startShift(this.world);
    this.intro.hideAll();
    this.intro.setLine('A passenger! Go pick them up 🙋');
    this.afterIntroT = 0;
    console.log(`[intro] done at ${t.toFixed(1)}s (first input ${this.firstInputAt.toFixed(1)}s)`);
    this.save();
  }

  private completed(i: number, seconds: number): void {
    const def = OBJECTIVES[i];
    if (!def) return;
    this.times[i] = seconds;
    console.log(`[obj] ${i + 1} ${def.id}: ${seconds.toFixed(1)}s`);
    sfx.play('chime');
    haptic([20, 40, 20]);
    this.card.complete(def.reward);
    this.loop.bonus(def.reward);
    this.save();
    if (this.objectives.done) {
      console.log(`[obj] shift complete, total ${this.objectives.stats.time.toFixed(1)}s`);
      window.setTimeout(() => this.finale.show(this.objectives.stats), 1600);
    }
  }

  private save(): void {
    this.saveT = 0;
    this.loop.economy.saveObjectives(this.objectives.snapshot());
  }
}

/** "Back into town": a random town stop at least 40 m from the pickup. */
function townPick(from: Spot): number | null {
  const options = SPOTS.map((s, i) => ({ s, i }))
    .filter(({ s }) => !COUNTRY_STOPS.includes(s.name) && Math.hypot(s.x - from.x, s.z - from.z) > 40);
  return options[Math.floor(Math.random() * options.length)]?.i ?? null;
}

/** Next fare goes to the countryside stop farthest from the pickup: a proper trip out of town. */
function countryPick(from: Spot): number | null {
  let best: number | null = null;
  let bestD = -1;
  SPOTS.forEach((s, i) => {
    const d = Math.hypot(s.x - from.x, s.z - from.z);
    if (COUNTRY_STOPS.includes(s.name) && d > bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}
