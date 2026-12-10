import { describe, expect, it } from 'vitest';
import { OBJECTIVES, type ObjectiveEvent, Objectives, type WorldState, rideHint, ridesStep } from '../src/game/Objectives';

const W: WorldState = { upgradesOwned: 0, allMaxed: false };
const boost = (seconds: number): ObjectiveEvent => ({ type: 'driftEnd', seconds, boosted: true });
const deliver = (dest = 'Park', tip = 5, tags: string[] = ['Smooth!']): ObjectiveEvent => ({ type: 'deliver', dest, tip, tags });

/** The event sequence that satisfies each objective, in order. */
const SOLUTIONS: Record<string, ObjectiveEvent[]> = {
  'first-fare': [{ type: 'pickup' }, deliver('Station', 0, []), { type: 'pickup' }, deliver('Park', 0, [])],
  tip: [deliver('Park', 7), deliver('Park', 7)],
  drift: [boost(1.2), { type: 'driftEnd', seconds: 0.6, boosted: false }, boost(1.5), boost(2.4), boost(1.1)],
  'two-rides': [deliver(), deliver()],
  upgrade: [{ type: 'buy' }, deliver(), deliver()],
  stroll: [{ type: 'atPlace', place: 0 }, { type: 'atPlace', place: 1 }, { type: 'enter' }],
  country: [deliver('Farm'), deliver('Market')],
  style: [deliver('Park', 8, ['Stylish!']), deliver('Park', 8, ['Smooth!']), deliver('Mill', 9, ['Stylish!'])],
  'shift-cash': [{ type: 'earn', amount: 90 }, { type: 'earn', amount: 70 }],
  'second-upgrade': [{ type: 'buy' }, deliver(), deliver()],
};

function started(): Objectives {
  const o = new Objectives();
  o.restore(null, W);
  o.startShift(W);
  return o;
}

describe('objective progression', () => {
  it('has ten objectives', () => expect(OBJECTIVES).toHaveLength(10));

  for (const [i, def] of OBJECTIVES.entries()) {
    it(`${i + 1}. ${def.id} completes when its condition is met (and not before)`, () => {
      const o = started();
      o.index = i;
      const done: number[] = [];
      o.onComplete = (idx) => done.push(idx);
      const events = SOLUTIONS[def.id] ?? [];
      events.forEach((e, k) => {
        expect(o.index).toBe(i); // still active until the last event
        o.handle(e, W);
        if (k < events.length - 1) expect(done).toEqual([]);
      });
      expect(done).toEqual([i]);
      expect(o.index).toBe(i + 1);
    });
  }

  it('plays all ten in order and finishes', () => {
    const o = started();
    for (const def of OBJECTIVES) for (const e of SOLUTIONS[def.id] ?? []) o.handle(e, W);
    expect(o.done).toBe(true);
    expect(o.stats.rides).toBe(15);
  });

  it('ignores events that do not match the active objective', () => {
    const o = started();
    o.index = OBJECTIVES.findIndex((d) => d.id === 'country');
    o.handle(deliver('Park'), W);
    o.handle({ type: 'buy' }, W);
    o.handle({ type: 'atPlace', place: 0 }, W);
    expect(o.active?.id).toBe('country');
    expect(o.progress).toBe(0);
  });

  it('style also completes on a chain of 3 boosts (each within 4 s), not when the chain breaks', () => {
    const o = started();
    o.index = OBJECTIVES.findIndex((d) => d.id === 'style');
    o.handle(boost(1.4), W);
    o.tick(3);
    o.handle(boost(1.2), W);
    o.tick(8); // chain broken
    o.handle(boost(1.2), W);
    o.tick(3.5);
    o.handle(boost(1.1), W);
    expect(o.active?.id).toBe('style');
    o.tick(3.5);
    o.handle(boost(1.3), W);
    expect(o.active?.id).toBe('shift-cash');
  });

  it('country needs a country stop first, then a town stop', () => {
    const o = started();
    o.index = OBJECTIVES.findIndex((d) => d.id === 'country');
    o.handle(deliver('Market'), W);
    expect(o.progress).toBe(0);
    o.handle(deliver('Mill'), W);
    o.handle(deliver('Farm'), W);
    expect(o.progress).toBe(1);
    o.handle(deliver('Station'), W);
    expect(o.active?.id).toBe('style');
  });

  it('two tipped rides must be in a row: a tipless ride resets the streak', () => {
    const o = started();
    o.index = OBJECTIVES.findIndex((d) => d.id === 'two-rides');
    o.handle(deliver(), W);
    o.handle(deliver('Park', 0, ['Slow…']), W);
    expect(o.progress).toBe(0);
    o.handle(deliver(), W);
    o.handle(deliver(), W);
    expect(o.active?.id).toBe('upgrade');
  });

  it('stroll places must be visited in order (pond first does nothing)', () => {
    const o = started();
    o.index = OBJECTIVES.findIndex((d) => d.id === 'stroll');
    o.handle({ type: 'atPlace', place: 1 }, W);
    o.handle({ type: 'enter' }, W);
    expect(o.progress).toBe(0);
    o.handle({ type: 'atPlace', place: 0 }, W);
    o.handle({ type: 'atPlace', place: 1 }, W);
    o.handle({ type: 'enter' }, W);
    expect(o.active?.id).toBe('country');
  });

  it('nothing counts during the intro', () => {
    const o = new Objectives();
    o.restore(null, W);
    o.handle({ type: 'pickup' }, W);
    o.tick(5);
    expect(o.progress).toBe(0);
    expect(o.elapsed).toBe(0);
  });

  it('an upgrade bought earlier skips the buy step on activation (no soft-lock)', () => {
    const o = started();
    o.index = OBJECTIVES.findIndex((d) => d.id === 'two-rides');
    o.handle(deliver(), W);
    o.handle(deliver(), { upgradesOwned: 1, allMaxed: false });
    expect(o.active?.id).toBe('upgrade');
    expect(o.progress).toBe(1);
    o.handle(deliver(), W);
    o.handle(deliver(), W);
    expect(o.active?.id).toBe('stroll');
  });

  it('the ride hint follows the ride state for every multi-fare objective', () => {
    const empty = { aboard: false, waiting: false, pickup: '', dest: '' };
    const waiting = { aboard: false, waiting: true, pickup: 'Market', dest: '' };
    const aboard = { aboard: true, waiting: false, pickup: 'Market', dest: 'Hospital' };
    for (const def of OBJECTIVES) {
      const p = def.unit === 'step' ? 1 : 0;
      if (!ridesStep(def.id, p)) continue;
      expect(rideHint(def, p, empty)).toBe('Pick up the next passenger');
      expect(rideHint(def, p, waiting)).toBe('Pick up the passenger at the Market');
      expect(rideHint(def, p, aboard)).toBe('Drop them at the Hospital');
    }
    const drift = OBJECTIVES.find((d) => d.id === 'drift') ?? null;
    expect(rideHint(drift, 0, aboard)).toBe('');
    const upgrade = OBJECTIVES.find((d) => d.id === 'upgrade') ?? null;
    expect(rideHint(upgrade, 0, aboard)).toBe(''); // buying step: no ride hint
    const o = started();
    expect(o.line).toMatch(/first fares/);
  });

  it('save restores the current objective, progress, intro flag and stats', () => {
    const a = started();
    for (const e of SOLUTIONS['first-fare'] ?? []) a.handle(e, W);
    a.handle({ type: 'pickup' }, W); // no effect on 'tip'
    a.index = 3;
    a.handle(deliver(), W); // two-rides 1/2
    const json = JSON.parse(JSON.stringify(a.snapshot()));
    const b = new Objectives();
    b.restore(json, W);
    expect(b.introDone).toBe(true);
    expect(b.active?.id).toBe('two-rides');
    expect(b.progress).toBe(1);
    expect(b.stats.rides).toBe(3);
    b.handle(deliver(), W);
    expect(b.active?.id).toBe('upgrade');
  });

  it('a corrupt save is clamped, not trusted', () => {
    const o = new Objectives();
    o.restore({ index: 99, progress: -5, introDone: true, stats: { rides: 1, tips: 2, bestDrift: 0, time: 0 } }, W);
    expect(o.done).toBe(true);
    expect(o.progress).toBe(0);
  });
});
