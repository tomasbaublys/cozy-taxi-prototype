import * as THREE from 'three';
import { type IconName, icon as svgIcon } from './Icons';

const MARGIN_X = 0.86;
const MARGIN_TOP = 0.6; // stays below the objective card, cash, pause button and ride banner
const MARGIN_BOTTOM = 0.84;
/** HUD elements a badge (and its name label) must never cover. */
const AVOID = '.action-btn.show, .obj-card.show, .pause-btn, .cash-hud, .sound-hint.show, .speedo.show';
const GAP = 8;

interface Box { l: number; t: number; r: number; b: number }
let avoidCache: Box[] = [];
let avoidAt = -1;
/** Obstacle rects in container space, re-read at most every 120 ms (buttons pop in and out). */
function obstacles(parent: HTMLElement): Box[] {
  const now = performance.now();
  if (now - avoidAt < 120) return avoidCache;
  avoidAt = now;
  const o = parent.getBoundingClientRect();
  avoidCache = [...parent.querySelectorAll<HTMLElement>(AVOID)].map((e) => {
    const r = e.getBoundingClientRect();
    return { l: r.left - o.left - GAP, t: r.top - o.top - GAP, r: r.right - o.left + GAP, b: r.bottom - o.top + GAP };
  }).filter((b) => b.r > b.l + GAP * 2);
  return avoidCache;
}
/** Distance as the label shows it: 5 m steps up close, 10 m steps further out. */
export function roundDistance(m: number): number {
  return m < 100 ? Math.max(5, Math.round(m / 5) * 5) : Math.round(m / 10) * 10;
}
const hits = (a: Box, b: Box): boolean => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/** Small pointer pinned to the screen edge in the direction of an off-screen target. */
export class EdgeIndicator {
  private readonly el = document.createElement('div');
  private readonly arrow = document.createElement('div');
  private readonly icon = document.createElement('span');
  /** Destination name under the badge ("Hospital"). */
  private readonly label = document.createElement('span');
  private readonly p = new THREE.Vector3();
  private visible = false;
  private iconName = '';
  private labelText = '';
  private labelW = 0;

  constructor(private readonly parent: HTMLElement, extraClass = '') {
    this.el.className = `edge-ind ${extraClass}`;
    this.arrow.className = 'edge-arrow';
    this.icon.className = 'edge-icon';
    this.label.className = 'edge-label';
    this.label.hidden = true;
    this.el.append(this.arrow, this.icon, this.label);
    parent.appendChild(this.el);
  }

  update(show: boolean, target: THREE.Vector3, icon: IconName, variant: string, camera: THREE.Camera, w: number, h: number, label = '', from?: THREE.Vector3): void {
    if (show !== this.visible) {
      this.visible = show;
      this.el.classList.toggle('visible', show);
    }
    if (!show) return;
    if (this.iconName !== icon) {
      this.iconName = icon;
      this.icon.innerHTML = svgIcon(icon);
    }
    if (label && from) label = `${label} · ${roundDistance(Math.hypot(target.x - from.x, target.z - from.z))} m`;
    if (this.labelText !== label) {
      this.labelText = label;
      this.label.textContent = label;
      this.label.hidden = label === '';
      this.labelW = label ? this.label.offsetWidth : 0;
    }
    this.el.dataset.variant = variant;

    this.p.copy(target).project(camera);
    let x = this.p.x;
    let y = this.p.y;
    if (this.p.z > 1) {
      // Behind the camera: projection is mirrored.
      x = -x;
      y = -y;
    }
    // Scale the direction from screen centre so it touches the inset frame.
    const kx = Math.abs(x) / MARGIN_X;
    const ky = y > 0 ? y / MARGIN_TOP : -y / MARGIN_BOTTOM;
    const k = Math.max(kx, ky, 1e-4);
    x /= k;
    y /= k;
    const angle = Math.atan2(-y, x); // screen-space, 0 = pointing right
    const [sx, sy] = this.avoid((x * 0.5 + 0.5) * w, (-y * 0.5 + 0.5) * h, w, h);
    this.el.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
    this.arrow.style.transform = `rotate(${angle}rad) translateX(30px)`;
    // Keep the name label on screen near the side edges.
    if (label) this.label.style.transform = `translateX(calc(-50% + ${Math.min(w - 50, Math.max(50, sx)) - sx}px))`;
  }

  /**
   * Slides the badge (icon + label) the shortest way off any HUD element it would cover
   * (EXIT / DRIFT buttons, objective card, cash, pause), staying on screen.
   */
  private avoid(sx: number, sy: number, w: number, h: number): [number, number] {
    const small = this.el.classList.contains('edge-small');
    const half = small ? 19 : 27;
    const halfW = Math.max(half, this.labelW / 2);
    const below = this.labelW > 0 ? 50 : half;
    const box = (x: number, y: number): Box => ({ l: x - halfW, t: y - half, r: x + halfW, b: y + below });
    const obs = obstacles(this.parent);
    const inside = (x: number, y: number): boolean => x - halfW >= 4 && x + halfW <= w - 4 && y - half >= 4 && y + below <= h - 4;
    const free = (x: number, y: number): boolean => inside(x, y) && !obs.some((o) => hits(box(x, y), o));
    if (obs.length === 0 || free(sx, sy)) return [sx, sy];
    const cands: Array<[number, number]> = [];
    for (const o of obs) {
      cands.push([sx, o.t - below], [sx, o.b + half], [o.l - halfW, sy], [o.r + halfW, sy]);
    }
    let best: [number, number] = [sx, sy];
    let bestD = Infinity;
    for (const [x, y] of cands) {
      const d = Math.hypot(x - sx, y - sy);
      if (d < bestD && free(x, y)) { best = [x, y]; bestD = d; }
    }
    return best;
  }
}
