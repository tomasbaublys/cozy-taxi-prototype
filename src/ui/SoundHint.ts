import { UI_ATTR } from '../core/Input';
import { sfx } from '../core/Sfx';
import { icon } from './Icons';

/** Small "Tap for sound" pill beside the pause button, shown only while audio is wanted but still blocked. */
export class SoundHint {
  private readonly el = document.createElement('button');
  private shown = false;
  private checkT = 0;

  constructor(parent: HTMLElement) {
    this.el.className = 'sound-hint';
    this.el.type = 'button';
    this.el.innerHTML = `${icon('sound')} Tap for sound`;
    this.el.setAttribute(UI_ATTR, '');
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.addEventListener('click', () => sfx.unlock(true));
    parent.append(this.el);
  }

  update(dt: number): void {
    this.checkT -= dt;
    if (this.checkT > 0) return;
    this.checkT = 0.25;
    const show = sfx.needsTap;
    if (show === this.shown) return;
    this.shown = show;
    this.el.classList.toggle('show', show);
  }
}
