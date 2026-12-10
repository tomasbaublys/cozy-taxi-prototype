import { type Input, UI_ATTR } from '../core/Input';
import { sfx } from '../core/Sfx';
import type { PlayerState } from '../game/PlayerState';

/**
 * Thumb-reachable buttons (bottom-right): hold-to-drift while driving, and Exit
 * when the cab is nearly stopped. Each button tracks its own pointer, so it
 * works alongside the thumbstick finger (multi-touch).
 */
export class ActionButtons {
  private readonly drift = document.createElement('button');
  private readonly exit = document.createElement('button');
  private driftPointer: number | null = null;
  private driftShown = false;
  private exitShown = false;

  constructor(parent: HTMLElement, private readonly input: Input, private readonly state: PlayerState) {
    const touch = window.matchMedia('(pointer: coarse)').matches;
    this.drift.className = 'action-btn drift-btn';
    this.drift.innerHTML = '<span>DRIFT</span>';
    this.exit.className = 'action-btn exit-btn';
    this.exit.innerHTML = touch ? '<span>EXIT</span>' : '<span>EXIT</span><small>E</small>';
    for (const b of [this.drift, this.exit]) {
      b.setAttribute(UI_ATTR, '');
      b.type = 'button';
      b.tabIndex = -1;
      parent.appendChild(b);
    }

    this.drift.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      sfx.unlock();
      this.driftPointer = e.pointerId;
      this.drift.setPointerCapture(e.pointerId);
      this.setDrift(true);
    });
    const release = (e: PointerEvent): void => {
      if (e.pointerId === this.driftPointer) this.setDrift(false);
    };
    this.drift.addEventListener('pointerup', release);
    this.drift.addEventListener('pointercancel', release);
    this.drift.addEventListener('lostpointercapture', release);

    this.exit.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      sfx.unlock();
      this.input.requestAction();
      this.exit.classList.add('pressed');
    });
    this.exit.addEventListener('pointerup', () => this.exit.classList.remove('pressed'));
    this.exit.addEventListener('pointercancel', () => this.exit.classList.remove('pressed'));
  }

  update(): void {
    const driving = this.state.acceptsDriveInput;
    if (driving !== this.driftShown) {
      this.driftShown = driving;
      this.toggle(this.drift, driving);
      if (!driving) this.setDrift(false); // never leave the handbrake stuck on
    }
    const canExit = driving && this.state.canExit;
    if (canExit !== this.exitShown) {
      this.exitShown = canExit;
      this.toggle(this.exit, canExit);
    }
  }

  private toggle(b: HTMLElement, show: boolean): void {
    b.classList.remove('show', 'pressed');
    if (show) {
      void b.offsetWidth; // replay pop animation
      b.classList.add('show');
    }
  }

  private setDrift(down: boolean): void {
    if (!down) this.driftPointer = null;
    this.input.setTouchHandbrake(down);
    this.drift.classList.toggle('pressed', down);
  }
}
