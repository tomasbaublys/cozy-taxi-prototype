/**
 * Cosy round speed gauge (bottom-left, driving only): a 240° arc fills with speed, the number reads
 * km/h. The tick marks the current Engine-upgrade top speed; the arc past it is the drift-boost zone.
 * The whole gauge glows while a drift boost runs.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';
const R = 38;
const C = 2 * Math.PI * R;
const SWEEP = 240;
const ARC = (C * SWEEP) / 360;
const START = 150; // degrees, SVG (clockwise from +x): the arc's gap sits at the bottom
/** Dial range = top speed × this, so boosts can push the arc past the tick. */
const HEADROOM = 1.2;

function arc(cls: string): SVGCircleElement {
  const c = document.createElementNS(SVG_NS, 'circle');
  c.setAttribute('class', cls);
  c.setAttribute('cx', '50');
  c.setAttribute('cy', '50');
  c.setAttribute('r', String(R));
  c.setAttribute('transform', `rotate(${START} 50 50)`);
  return c;
}

export class Speedometer {
  private readonly el = document.createElement('div');
  private readonly fill = arc('sp-fill');
  private readonly zone = arc('sp-zone');
  private readonly tick = document.createElementNS(SVG_NS, 'line');
  private readonly num = document.createElement('b');
  private shown = false;
  private boosting = false;
  private over = false;
  private shownKmh = -1;
  private topKmh = -1;
  private smooth = 0;

  constructor(parent: HTMLElement) {
    this.el.className = 'speedo';
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    const track = arc('sp-track');
    track.setAttribute('stroke-dasharray', `${ARC} ${C}`);
    this.tick.setAttribute('class', 'sp-tick');
    svg.append(track, this.zone, this.fill, this.tick);
    const label = document.createElement('div');
    label.className = 'sp-label';
    const unit = document.createElement('small');
    unit.textContent = 'km/h';
    label.append(this.num, unit);
    this.el.append(svg, label);
    parent.append(this.el);
  }

  /** speed and topSpeed in m/s. */
  update(dt: number, show: boolean, speed: number, topSpeed: number, boosting: boolean): void {
    if (show !== this.shown) {
      this.shown = show;
      this.el.classList.toggle('show', show);
    }
    if (!show) { this.smooth = 0; return; }
    const top = Math.round(topSpeed * 3.6);
    if (top !== this.topKmh) this.setTop(top);
    this.smooth += (speed * 3.6 - this.smooth) * Math.min(1, dt * 12);
    const kmh = Math.round(this.smooth);
    if (kmh !== this.shownKmh) {
      this.shownKmh = kmh;
      this.num.textContent = String(kmh);
      const f = Math.min(1, kmh / (this.topKmh * HEADROOM));
      this.fill.setAttribute('stroke-dasharray', `${f * ARC} ${C}`);
      const over = kmh > this.topKmh;
      if (over !== this.over) { this.over = over; this.el.classList.toggle('over', over); }
    }
    if (boosting !== this.boosting) {
      this.boosting = boosting;
      this.el.classList.toggle('boost', boosting);
    }
  }

  private setTop(top: number): void {
    this.topKmh = top;
    const t = 1 / HEADROOM;
    this.zone.setAttribute('stroke-dasharray', `0 ${t * ARC} ${(1 - t) * ARC} ${C}`);
    const a = ((START + SWEEP * t) * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    this.tick.setAttribute('x1', String(50 + c * (R - 9)));
    this.tick.setAttribute('y1', String(50 + s * (R - 9)));
    this.tick.setAttribute('x2', String(50 + c * (R + 5)));
    this.tick.setAttribute('y2', String(50 + s * (R + 5)));
    this.shownKmh = -1;
  }
}
