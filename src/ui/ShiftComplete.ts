import { UI_ATTR } from '../core/Input';
import type { ShiftStats } from '../game/Objectives';
import { type IconName, icon } from './Icons';

const fmtTime = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** End-of-shift card: rides, tips, best drift, total time; keep driving or replay from the start. */
export class ShiftComplete {
  private readonly el = document.createElement('div');
  private readonly stats = document.createElement('div');
  open = false;
  onKeepDriving: (() => void) | null = null;
  onReplay: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.el.className = 'modal shift-done';
    this.el.setAttribute(UI_ATTR, '');
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    const card = document.createElement('div');
    card.className = 'modal-card';
    card.innerHTML = `<div class="done-badge">${icon('star')}</div><h2>Shift complete!</h2><p>The whole town got home safe.</p>`;
    this.stats.className = 'done-stats';
    const keep = document.createElement('button');
    keep.className = 'm-btn primary';
    keep.textContent = 'Keep driving';
    const replay = document.createElement('button');
    replay.className = 'm-btn';
    replay.innerHTML = `${icon('reset')} Replay from start`;
    card.append(this.stats, keep, replay);
    this.el.appendChild(card);
    parent.appendChild(this.el);
    keep.addEventListener('click', () => {
      this.setOpen(false);
      this.onKeepDriving?.();
    });
    replay.addEventListener('click', () => this.onReplay?.());
  }

  show(s: ShiftStats): void {
    const rows: [IconName, string, string][] = [
      ['hail', 'Rides', String(s.rides)],
      ['chat', 'Tips', `$${Math.round(s.tips)}`],
      ['drift', 'Best drift', `${s.bestDrift.toFixed(1)} s`],
      ['clock', 'Shift time', fmtTime(s.time)],
    ];
    this.stats.innerHTML = rows.map(([ic, k, v]) => `<div><span>${icon(ic)}${k}</span><b>${v}</b></div>`).join('');
    this.setOpen(true);
  }

  private setOpen(v: boolean): void {
    this.open = v;
    this.el.classList.toggle('show', v);
  }
}
