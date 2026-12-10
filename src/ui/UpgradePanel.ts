import { UI_ATTR } from '../core/Input';
import type { Economy } from '../game/Economy';
import { MAX_LEVEL, UPGRADES, type UpgradeId } from '../game/Upgrades';
import { icon } from './Icons';

interface Card {
  id: UpgradeId;
  pips: HTMLElement;
  blurb: HTMLElement;
  buy: HTMLButtonElement;
}

/**
 * Bottom-sheet garage panel: one big thumb-friendly card per upgrade. Only the sheet
 * captures touches; the rest of the screen still drives (stick never blocked).
 */
export class UpgradePanel {
  private readonly el = document.createElement('div');
  private readonly cards: Card[] = [];
  private shown = false;
  private renderedVersion = -1;
  onBuy: ((id: UpgradeId) => void) | null = null;
  onClose: (() => void) | null = null;

  constructor(parent: HTMLElement, private readonly economy: Economy) {
    this.el.className = 'upgrade-panel';
    this.el.setAttribute(UI_ATTR, '');
    const head = document.createElement('div');
    head.className = 'panel-head';
    head.innerHTML = `<span>${icon('wrench')} Garage</span><small>drive away to leave</small>`;
    const close = document.createElement('button');
    close.className = 'panel-close';
    close.type = 'button';
    close.innerHTML = icon('close');
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', () => this.onClose?.());
    head.appendChild(close);
    this.el.appendChild(head);

    for (const def of UPGRADES) {
      const card = document.createElement('div');
      card.className = 'up-card';
      card.innerHTML = `<div class="up-icon">${icon(def.icon)}</div><div class="up-info"><b>${def.name}</b><div class="up-pips"></div><small></small></div>`;
      const buy = document.createElement('button');
      buy.type = 'button';
      buy.className = 'up-buy';
      // 'click' fires for both touch and mouse; pointerdown is stopped so the stick never starts here.
      buy.addEventListener('click', () => this.onBuy?.(def.id));
      card.appendChild(buy);
      const pips = card.querySelector<HTMLElement>('.up-pips');
      const blurb = card.querySelector<HTMLElement>('small');
      if (!pips || !blurb) continue;
      this.cards.push({ id: def.id, pips, blurb, buy });
      this.el.appendChild(card);
    }
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    parent.appendChild(this.el);
  }

  update(show: boolean): void {
    if (show !== this.shown) {
      this.shown = show;
      this.el.classList.toggle('open', show);
    }
    if (show && this.renderedVersion !== this.economy.version) this.render();
  }

  /** Purchase juice on a card. */
  celebrate(id: UpgradeId): void {
    const card = this.cards.find((c) => c.id === id);
    const el = card?.buy.closest<HTMLElement>('.up-card');
    if (!el) return;
    el.classList.remove('bought');
    void el.offsetWidth;
    el.classList.add('bought');
  }

  private render(): void {
    this.renderedVersion = this.economy.version;
    for (const c of this.cards) {
      const def = UPGRADES.find((u) => u.id === c.id);
      if (!def) continue;
      const lvl = this.economy.levels[c.id];
      c.pips.innerHTML = Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
      const price = this.economy.nextPrice(c.id);
      if (price === null) {
        c.blurb.textContent = 'Maxed out!';
        c.buy.textContent = 'MAX';
        c.buy.disabled = true;
      } else {
        c.blurb.textContent = def.blurb[lvl] ?? '';
        c.buy.textContent = `$${price}`;
        c.buy.disabled = this.economy.cash < price;
      }
    }
  }
}
