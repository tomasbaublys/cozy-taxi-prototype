import { UI_ATTR } from '../core/Input';
import { sfx } from '../core/Sfx';
import { icon } from './Icons';

/** Settings (gear) button under the cash counter → panel (game paused) with sound and music on/off, reset progress (confirm), resume. */
export class PauseMenu {
  private readonly btn = document.createElement('button');
  private readonly panel = document.createElement('div');
  private readonly soundBtn = document.createElement('button');
  private readonly musicBtn = document.createElement('button');
  private readonly resetBtn = document.createElement('button');
  private confirmTimer = 0;
  open = false;
  onReset: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    sfx.loadSettings();
    this.btn.className = 'pause-btn';
    this.btn.type = 'button';
    this.btn.innerHTML = icon('gear');
    this.btn.setAttribute('aria-label', 'Settings');
    this.panel.className = 'modal pause-panel';
    this.panel.innerHTML = '<div class="modal-card"><h2>Settings</h2></div>';
    const card = this.panel.firstElementChild as HTMLElement;
    const resume = document.createElement('button');
    resume.className = 'm-btn primary';
    resume.innerHTML = `${icon('play')} Resume`;
    this.soundBtn.className = 'm-btn';
    this.musicBtn.className = 'm-btn';
    this.resetBtn.className = 'm-btn danger';
    card.append(resume, this.soundBtn, this.musicBtn, this.resetBtn);
    for (const el of [this.btn, this.panel]) {
      el.setAttribute(UI_ATTR, '');
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
    }
    parent.append(this.btn, this.panel);

    this.btn.addEventListener('click', () => this.setOpen(true));
    resume.addEventListener('click', () => this.setOpen(false));
    this.soundBtn.addEventListener('click', () => {
      sfx.unlock(true);
      sfx.muted = !sfx.muted;
      sfx.saveSettings();
      if (!sfx.muted) sfx.play('chime'); // instant check that sound works
      this.render();
    });
    this.musicBtn.addEventListener('click', () => {
      sfx.unlock(true);
      sfx.musicOn = !sfx.musicOn;
      sfx.saveSettings();
      this.render();
    });
    this.resetBtn.addEventListener('click', () => {
      if (this.confirmTimer) {
        window.clearTimeout(this.confirmTimer);
        this.onReset?.();
        return;
      }
      this.resetBtn.textContent = 'Tap again to erase all progress';
      this.resetBtn.classList.add('confirm');
      this.confirmTimer = window.setTimeout(() => this.render(), 3000);
    });
    this.render();
  }

  setOpen(v: boolean): void {
    this.open = v;
    this.panel.classList.toggle('show', v);
    this.render();
  }

  private render(): void {
    window.clearTimeout(this.confirmTimer);
    this.confirmTimer = 0;
    this.soundBtn.innerHTML = sfx.muted ? `${icon('mute')} Sound: off` : `${icon('sound')} Sound: on`;
    this.musicBtn.innerHTML = sfx.musicOn ? `${icon('music')} Music: on` : `${icon('musicOff')} Music: off`;
    this.musicBtn.disabled = sfx.muted; // all sound off already silences the music
    this.resetBtn.innerHTML = `${icon('reset')} Reset progress`;
    this.resetBtn.classList.remove('confirm');
  }
}
