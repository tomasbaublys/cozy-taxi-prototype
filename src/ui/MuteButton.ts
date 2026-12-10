import { UI_ATTR } from '../core/Input';
import { sfx } from '../core/Sfx';

const KEY = 'cozy-taxi.muted';

/** Small speaker toggle under the cash counter; the choice is remembered between sessions. */
export class MuteButton {
  private readonly el = document.createElement('button');

  constructor(parent: HTMLElement) {
    this.el.className = 'mute-btn';
    this.el.type = 'button';
    this.el.setAttribute(UI_ATTR, '');
    this.el.setAttribute('aria-label', 'Toggle sound');
    sfx.muted = localStorage.getItem(KEY) === '1';
    this.render();
    this.el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      sfx.unlock();
      sfx.muted = !sfx.muted;
      localStorage.setItem(KEY, sfx.muted ? '1' : '0');
      this.render();
    });
    parent.appendChild(this.el);
  }

  private render(): void {
    this.el.textContent = sfx.muted ? '🔇' : '🔊';
    this.el.classList.toggle('off', sfx.muted);
  }
}
