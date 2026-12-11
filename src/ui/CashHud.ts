import * as THREE from 'three';
import { UI_ATTR } from '../core/Input';
import { sfx } from '../core/Sfx';
import type { Economy } from '../game/Economy';
import type { Payout } from '../game/Tips';
import { icon } from './Icons';

/**
 * Cash counter that ticks toward Economy.cash (up on earnings, down on spending) with
 * floating fare / tip pops, coins flying into the counter and a ride breakdown banner.
 * Hidden debug toggle (dev builds only): tap the counter three times quickly.
 */
export class CashHud {
  private readonly pill = document.createElement('div');
  private readonly amount = document.createElement('span');
  private readonly banner = document.createElement('div');
  private shown: number;
  /** Counter waits for the first coin to land before ticking up. */
  private tickDelay = 0;
  private taps: number[] = [];
  private readonly p = new THREE.Vector3();
  onTripleTap: (() => void) | null = null;

  constructor(private readonly parent: HTMLElement, private readonly economy: Economy) {
    this.pill.className = 'cash-hud';
    this.pill.setAttribute(UI_ATTR, '');
    this.pill.innerHTML = '<span class="cash-icon">$</span>';
    this.shown = economy.cash;
    this.amount.textContent = String(this.shown);
    this.pill.appendChild(this.amount);
    this.banner.className = 'ride-banner';
    parent.append(this.pill, this.banner);

    this.pill.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const now = performance.now();
      this.taps = [...this.taps.filter((t) => now - t < 900), now];
      if (this.taps.length >= 3) {
        this.taps = [];
        this.onTripleTap?.();
      }
    });
  }

  /** Short message banner under the counter. */
  flash(text: string, place = ''): void {
    this.banner.textContent = text;
    // Drop-off banner leads with where you are ("Hospital"), pin icon from the UI set.
    if (place) this.banner.insertAdjacentHTML('afterbegin', `<b class="rb-place">${icon('pin')}${place}</b>`);
    this.replay(this.banner, 'show');
  }

  payout(pay: Payout, at: THREE.Vector3, camera: THREE.Camera, width: number, height: number, place = ''): void {
    this.tickDelay = 0.7;
    this.p.copy(at).setY(2.5).project(camera);
    const x = (this.p.x * 0.5 + 0.5) * width;
    const y = (-this.p.y * 0.5 + 0.5) * height;
    this.pop(`+$${pay.fare}`, 'fare-pop', x, y);
    this.coins(x, y, 6, '');
    if (pay.tip > 0) {
      window.setTimeout(() => {
        this.pop(`+$${pay.tip} TIP`, 'fare-pop tip-pop', x + 26, y + 36);
        this.coins(x + 26, y + 36, 4, 'tip');
        sfx.play('coin');
      }, 380);
    }
    const tags = pay.tags.length ? ` — ${pay.tags.join(' ')}` : '';
    this.flash(`Fare $${pay.fare}${pay.tip > 0 ? ` + Tip $${pay.tip}` : ''}${tags}`, place);
  }

  /** Purchase feedback: counter ticks down immediately with a flash. */
  spend(): void {
    this.tickDelay = 0;
    this.replay(this.pill, 'spend');
  }

  update(dt: number): void {
    const target = this.economy.cash;
    if (this.shown === target) return;
    if (target > this.shown && this.tickDelay > 0) {
      this.tickDelay -= dt;
      return;
    }
    const diff = target - this.shown;
    const step = Math.max(1, Math.ceil(Math.abs(diff) * Math.min(1, dt * 6)));
    this.shown += Math.sign(diff) * Math.min(step, Math.abs(diff));
    this.amount.textContent = String(this.shown);
  }

  private pop(text: string, cls: string, x: number, y: number): void {
    const el = document.createElement('div');
    el.className = cls;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.parent.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
  }

  /** Coins burst out from (x, y) then fly into the counter. */
  private coins(x: number, y: number, count: number, variant: string): void {
    const target = this.pill.getBoundingClientRect();
    const host = this.parent.getBoundingClientRect();
    const tx = target.left - host.left + 18;
    const ty = target.top - host.top + target.height / 2;
    for (let i = 0; i < count; i++) {
      const c = document.createElement('div');
      c.className = `coin ${variant}`;
      const a = (i / count) * Math.PI * 2;
      c.style.transform = `translate(${x}px, ${y}px) scale(0.4)`;
      this.parent.appendChild(c);
      const bx = x + Math.cos(a) * 40;
      const by = y + Math.sin(a) * 40 - 20;
      requestAnimationFrame(() => {
        c.style.transform = `translate(${bx}px, ${by}px) scale(1)`;
        window.setTimeout(() => {
          c.classList.add('fly');
          c.style.transform = `translate(${tx}px, ${ty}px) scale(0.6)`;
        }, 180 + i * 40);
      });
      window.setTimeout(() => {
        c.remove();
        this.replay(this.pill, 'bounce');
        sfx.play('pop');
      }, 180 + i * 40 + 520);
    }
  }

  private replay(el: HTMLElement, cls: string): void {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }
}
