import { type IconName, icon } from './Icons';

/**
 * Intro dressing over the live town: a cosy title + one-line hook, an animated finger showing
 * the drag, and one short instruction line per step. Never blocks input (pointer-events: none).
 */
export class IntroOverlay {
  private readonly title = document.createElement('div');
  private readonly finger = document.createElement('div');
  private readonly line = document.createElement('div');
  private lineText = '';

  constructor(parent: HTMLElement) {
    this.title.className = 'intro-title';
    this.title.innerHTML = `<div class="title-card"><span class="title-badge">${icon('taxi')}</span>`
      + '<h1><span>Cozy</span> Taxi</h1><p>Your first day as the town’s taxi driver</p></div>';
    this.finger.className = 'intro-finger';
    this.finger.innerHTML = '<span class="finger-dot"></span><span class="finger-hand">' + icon('hand') + '</span>';
    this.line.className = 'intro-line';
    parent.append(this.title, this.finger, this.line);
  }

  showTitle(v: boolean): void {
    this.title.classList.toggle('show', v);
  }

  showFinger(v: boolean): void {
    this.finger.classList.toggle('show', v);
  }

  /** One short line at the bottom; empty hides it. */
  setLine(text: string, ic?: IconName): void {
    if (`${text}|${ic}` === this.lineText) return;
    this.lineText = `${text}|${ic}`;
    this.line.classList.toggle('show', text !== '');
    if (text) {
      this.line.textContent = text;
      if (ic) this.line.insertAdjacentHTML('beforeend', icon(ic));
      this.line.classList.remove('swap');
      void this.line.offsetWidth;
      this.line.classList.add('swap');
    }
  }

  hideAll(): void {
    this.showTitle(false);
    this.showFinger(false);
    this.setLine('');
  }
}
