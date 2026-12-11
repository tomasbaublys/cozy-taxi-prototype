import * as THREE from 'three';
import { haptic } from '../core/Haptics';
import { sfx } from '../core/Sfx';
import type { Taxi } from '../entities/Taxi';
import { IntroOverlay } from '../ui/IntroOverlay';
import { ObjectiveCard } from '../ui/ObjectiveCard';
import { ShiftComplete } from '../ui/ShiftComplete';
import type { CoreLoop } from './CoreLoop';
import { COUNTRY_STOPS, OBJECTIVES, type ObjectiveEvent, Objectives, type WorldState, rideHint } from './Objectives';
import type { PlayerState } from './PlayerState';
import { SPOTS, type Spot, spotIndex } from './RideSpots';

/**
 * Stroll objective: park at the Bakery stop, then walk ~15 m west over open grass (south of the
 * bakery's lot, east of the stream) to the duck pond's south-east bank, feed them, walk back.
 */
export const STROLL_PLACES = [new THREE.Vector3(-21, 0, -1.2), new THREE.Vector3(-35.2, 0, 1.6)] as const;
/** Standing by the pond this long feeds the ducks (a small cosy beat, not a wait). */
const FEED_TIME = 2.5;
const PLACE_ICONS = ['croissant', 'duck'] as const;
const PLACE_NAMES = ['Bakery', 'Ducks'] as const;
/** Intro camera glide over the town; the drag hint waits for it (first touch skips it). */
export const INTRO_SWOOP = 2.2;
/** Title stays up this long (it lingers ~2 s past the swoop unless the player is already moving). */
const TITLE_TIME = 4.4;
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
  private pickupFor = '';
  private feedT = 0;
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
    sfx.resetSettings(); // a fresh start has sound and music on
    location.reload();
  }

  /** Fresh shift: the intro (title, swoop, hints) is still to play. */
  get introActive(): boolean {
    return !this.objectives.introDone;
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
    // Hopping out at the Bakery (step 0 → 1 happens one step later) and walking to the ducks.
    const atBakery = o.progress === 0 && this.taxi.position.distanceTo(STROLL_PLACES[0]) < 12;
    this.player.stayLocked = o.is('stroll') && (o.progress === 1 || atBakery);
    const there = place !== null && mode === 'OnFoot' && this.walker.position.distanceTo(place) < (PLACE_RADIUS[o.progress] ?? 2.6);
    this.feedT = there && o.progress === 1 ? this.feedT + dt : 0;
    if (there && (o.progress !== 1 || this.feedT >= FEED_TIME)) this.event({ type: 'atPlace', place: o.progress });

    const loop = this.loop;
    const buying = (o.is('upgrade') || o.is('second-upgrade')) && o.progress < 1;
    loop.garageMode = o.done ? 'nudge' : buying ? 'goal' : 'off';
    loop.place = o.introDone ? place : null;
    loop.placeIcon = PLACE_ICONS[o.progress] ?? 'croissant';
    loop.placeName = PLACE_NAMES[o.progress] ?? '';
    // Place-named steps steer the ride: a patient to the Hospital, a parcel customer at the Post Office.
    loop.destPicker = o.is('country') ? (o.progress === 0 ? countryPick : townPick)
      : o.is('upgrade') && o.progress === 1 ? hospitalPick : null;
    const parcel = o.is('second-upgrade') && o.progress === 1 && !loop.aboard;
    const pickupFor = parcel ? 'Post Office' : '';
    if (pickupFor !== this.pickupFor) {
      this.pickupFor = pickupFor;
      const i = spotIndex(pickupFor);
      loop.pickupPicker = i >= 0 ? () => i : null;
    }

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
    const hint = this.feedT > 0 ? 'Feeding the ducks…' : rideHint(def, o.progress, this.loop.rideState);
    this.card.set(o.introDone && !o.done, def?.icon ?? 'flag', o.line, hint, `${o.index + 1}/${OBJECTIVES.length}`, label, ratio);
    this.card.update();
  }

  private updateIntro(dt: number, camera: THREE.Camera): void {
    const t = this.clock;
    const mode = this.player.mode;
    const moved = this.firstInputAt >= 0;
    const hints = moved || t >= INTRO_SWOOP; // the drag hint waits for the opening glide
    this.intro.showTitle(t < TITLE_TIME && !(moved && t > this.firstInputAt + 1.2) && mode === 'OnFoot');
    this.intro.showFinger(hints && mode === 'OnFoot' && !this.player.inZone);
    if (!hints) this.intro.setLine('');
    else if (mode === 'OnFoot') this.intro.setLine(this.player.inZone ? 'Wait by the door to hop in' : 'Drag to walk to your taxi', this.player.inZone ? undefined : 'taxi');
    else this.intro.setLine(mode === 'Entering' ? 'Hopping in…' : 'Drag where you want to drive');
    if (mode !== 'Driving') return;
    this.introDriveT += dt;
    if (!this.loop.passengerInView(camera) && this.introDriveT < INTRO_DRIVE_MAX) return;
    this.objectives.startShift(this.world);
    this.intro.hideAll();
    this.intro.setLine('A passenger at the Café! Go pick them up', 'hail');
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

/** "Take a patient to the Hospital" (any other pickup; from the Hospital itself, a random fare). */
function hospitalPick(from: Spot): number | null {
  return from.name === 'Hospital' ? null : spotIndex('Hospital');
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
