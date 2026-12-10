import * as THREE from 'three';
import { sfx } from '../core/Sfx';

const COINS = 6;

/** Cash counter (ticks up + bounces) with floating "+$X" and coins flying into it. */
export class CashHud {
  private readonly pill = document.createElement('div');
  private readonly amount = document.createElement('span');
  private value = 0;
  private shown = 0;
  /** Counter starts ticking when the first coin lands. */
  private tickDelay = 0;
  private readonly p = new THREE.Vector3();

  constructor(private readonly parent: HTMLElement) {
    this.pill.className = 'cash-hud';
    this.pill.innerHTML = '<span class="cash-icon">$</span>';
    this.amount.textContent = '0';
    this.pill.appendChild(this.amount);
    parent.appendChild(this.pill);
  }

  get cash(): number {
    return this.value;
  }

  add(amount: number, at: THREE.Vector3, camera: THREE.Camera, width: number, height: number): void {
    this.value += amount;
    this.tickDelay = 0.7;
    this.p.copy(at).setY(2.5).project(camera);
    const x = (this.p.x * 0.5 + 0.5) * width;
    const y = (-this.p.y * 0.5 + 0.5) * height;

    const pop = document.createElement('div');
    pop.className = 'fare-pop';
    pop.textContent = `+$${amount}`;
    pop.style.left = `${x}px`;
    pop.style.top = `${y}px`;
    this.parent.appendChild(pop);
    pop.addEventListener('animationend', () => pop.remove());

    // Coins burst out, then fly into the counter.
    const target = this.pill.getBoundingClientRect();
    const host = this.parent.getBoundingClientRect();
    const tx = target.left - host.left + 18;
    const ty = target.top - host.top + target.height / 2;
    for (let i = 0; i < COINS; i++) {
      const c = document.createElement('div');
      c.className = 'coin';
      const a = (i / COINS) * Math.PI * 2;
      c.style.transform = `translate(${x}px, ${y}px) scale(0.4)`;
      this.parent.appendChild(c);
      const burstX = x + Math.cos(a) * 40;
      const burstY = y + Math.sin(a) * 40 - 20;
      requestAnimationFrame(() => {
        c.style.transform = `translate(${burstX}px, ${burstY}px) scale(1)`;
        window.setTimeout(() => {
          c.classList.add('fly');
          c.style.transform = `translate(${tx}px, ${ty}px) scale(0.6)`;
        }, 180 + i * 40);
      });
      window.setTimeout(() => {
        c.remove();
        this.bounce();
        sfx.play('pop');
      }, 180 + i * 40 + 520);
    }
  }

  update(dt: number): void {
    if (this.shown === this.value) return;
    if (this.tickDelay > 0) {
      this.tickDelay -= dt;
      return;
    }
    // Tick toward the real value; always at least $1 per frame so it never stalls.
    const step = Math.max(1, Math.ceil((this.value - this.shown) * Math.min(1, dt * 6)));
    this.shown = Math.min(this.value, this.shown + step);
    this.amount.textContent = String(this.shown);
  }

  private bounce(): void {
    this.pill.classList.remove('bounce');
    void this.pill.offsetWidth;
    this.pill.classList.add('bounce');
  }
}
