import type { ObjectiveSave } from './Objectives';
import { type Levels, MAX_LEVEL, UPGRADES, type UpgradeId, emptyLevels } from './Upgrades';

const SAVE_KEY = 'cozy-taxi-save-v1';

interface SaveData {
  cash: number;
  levels: Levels;
  objectives?: ObjectiveSave | undefined;
}

/** Cash + upgrade levels with localStorage persistence (failures are non-fatal). */
export class Economy {
  cash = 0;
  levels: Levels = emptyLevels();
  /** First-shift progress, stored in the same save (validated by Objectives.restore). */
  objectives: ObjectiveSave | null = null;
  /** Bumped on every change so UI can re-render cheaply. */
  version = 0;

  /** No cash and no upgrades yet: a brand-new player. */
  get isFresh(): boolean {
    return this.cash === 0 && UPGRADES.every((u) => this.levels[u.id] === 0);
  }

  load(): void {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as Partial<SaveData>;
      if (typeof data.cash === 'number' && Number.isFinite(data.cash)) this.cash = Math.max(0, Math.floor(data.cash));
      const lv = data.levels;
      if (lv) {
        for (const u of UPGRADES) {
          const v = lv[u.id];
          if (typeof v === 'number') this.levels[u.id] = Math.max(0, Math.min(MAX_LEVEL, Math.floor(v)));
        }
      }
      if (data.objectives && typeof data.objectives === 'object') this.objectives = data.objectives;
      this.version++;
    } catch {
      // Corrupt / blocked storage: start fresh.
    }
  }

  earn(amount: number): void {
    this.cash += Math.max(0, Math.round(amount));
    this.changed();
  }

  /** Price of the next level, or null when maxed. */
  nextPrice(id: UpgradeId): number | null {
    const def = UPGRADES.find((u) => u.id === id);
    const lvl = this.levels[id];
    return def && lvl < MAX_LEVEL ? (def.prices[lvl] ?? null) : null;
  }

  /** Cheapest next-level price across all upgrades (null = all maxed). */
  cheapestNext(): number | null {
    let best: number | null = null;
    for (const u of UPGRADES) {
      const p = this.nextPrice(u.id);
      if (p !== null && (best === null || p < best)) best = p;
    }
    return best;
  }

  canAffordAny(): boolean {
    const p = this.cheapestNext();
    return p !== null && this.cash >= p;
  }

  buy(id: UpgradeId): boolean {
    const price = this.nextPrice(id);
    if (price === null || this.cash < price) return false;
    this.cash -= price;
    this.levels[id]++;
    this.changed();
    return true;
  }

  /** Upgrade levels bought so far (all upgrades together). */
  get owned(): number {
    return UPGRADES.reduce((n, u) => n + this.levels[u.id], 0);
  }

  get allMaxed(): boolean {
    return this.cheapestNext() === null;
  }

  saveObjectives(s: ObjectiveSave): void {
    this.objectives = s;
    this.changed();
  }

  reset(): void {
    this.cash = 0;
    this.levels = emptyLevels();
    this.objectives = null;
    this.changed();
  }

  private changed(): void {
    this.version++;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ cash: this.cash, levels: this.levels, objectives: this.objectives ?? undefined } satisfies SaveData));
    } catch {
      // Private mode / quota: keep playing without persistence.
    }
  }
}
