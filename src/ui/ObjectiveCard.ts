import { UI_ATTR } from '../core/Input';
import { type IconName, icon as svgIcon } from './Icons';

const CONFETTI = ['#ffc531', '#ff6b5a', '#4fd1b5', '#ff9a4a', '#7cc7ff', '#fff4e2'];

/**
 * Compact top-left objective card: icon, one short line, progress ("1/2", "$40/$150") and the
 * step number. On completion: tick, confetti, "+$reward", then it slides out and the next slides in.
 */
export class ObjectiveCard {
  private readonly el = document.createElement('div');
  private readonly icon = document.createElement('div');
  private readonly text = document.createElement('div');
  /** Ride-state hint under the goal ("Drop them at the Hospital"). */
  private readonly hint = document.createElement('div');
  private readonly meta = document.createElement('div');
  private readonly bar = document.createElement('i');
  private key = '';
  private busyUntil = 0;
  private pending: (() => void) | null = null;

  constructor(private readonly parent: HTMLElement) {
    this.el.className = 'obj-card';
    this.el.setAttribute(UI_ATTR, '');
    this.icon.className = 'obj-icon';
    const body = document.createElement('div');
    body.className = 'obj-body';
    this.text.className = 'obj-text';
    this.hint.className = 'obj-hint';
    this.meta.className = 'obj-meta';
    const track = document.createElement('b');
    track.className = 'obj-bar';
    track.appendChild(this.bar);
    body.append(this.text, this.hint, this.meta, track);
    this.el.append(this.icon, body);
    parent.appendChild(this.el);
  }

  /** Cheap to call every frame: only touches the DOM when something changed. */
  set(visible: boolean, icon: IconName, text: string, hint: string, step: string, progress: string, ratio: number): void {
    const key = `${visible}|${icon}|${text}|${hint}|${step}|${progress}`;
    if (key === this.key) return;
    const apply = (): void => {
      this.key = key;
      this.el.classList.toggle('show', visible);
      this.icon.innerHTML = svgIcon(icon);
      this.text.textContent = text;
      this.hint.textContent = hint;
      this.hint.hidden = hint === '';
      this.meta.textContent = progress ? `${step} · ${progress}` : step;
      this.bar.style.width = `${Math.round(Math.min(1, ratio) * 100)}%`;
    };
    // While the completion animation plays, the next objective waits its turn.
    if (performance.now() < this.busyUntil) this.pending = apply;
    else apply();
  }

  update(): void {
    if (this.pending && performance.now() >= this.busyUntil) {
      const p = this.pending;
      this.pending = null;
      p();
      this.replay('enter');
    }
  }

  complete(reward: number): void {
    this.busyUntil = performance.now() + 1500;
    this.bar.style.width = '100%';
    this.icon.innerHTML = svgIcon('check');
    this.replay('done');
    const r = this.el.getBoundingClientRect();
    const host = this.parent.getBoundingClientRect();
    const x = r.left - host.left + 28;
    const y = r.top - host.top + r.height / 2;
    for (let i = 0; i < 26; i++) {
      const c = document.createElement('i');
      c.className = 'confetti';
      c.style.left = `${x + Math.random() * r.width * 0.8}px`;
      c.style.top = `${y}px`;
      c.style.background = CONFETTI[i % CONFETTI.length] ?? '#ffc531';
      c.style.setProperty('--dx', `${(Math.random() - 0.5) * 220}px`);
      c.style.setProperty('--dy', `${80 + Math.random() * 160}px`);
      c.style.setProperty('--r', `${(Math.random() - 0.5) * 900}deg`);
      c.style.animationDelay = `${Math.random() * 0.12}s`;
      this.parent.appendChild(c);
      c.addEventListener('animationend', () => c.remove());
    }
    if (reward > 0) {
      const pop = document.createElement('div');
      pop.className = 'fare-pop obj-reward';
      pop.textContent = `+$${reward}`;
      pop.style.left = `${x + r.width * 0.6}px`;
      pop.style.top = `${y + 30}px`;
      this.parent.appendChild(pop);
      pop.addEventListener('animationend', () => pop.remove());
    }
  }

  private replay(cls: string): void {
    this.el.classList.remove('done', 'enter');
    void this.el.offsetWidth;
    this.el.classList.add(cls);
  }
}
