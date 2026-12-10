import * as THREE from 'three';
import { type IconName, icon as svgIcon } from './Icons';

const RING_R = 26;
const CIRC = 2 * Math.PI * RING_R;
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Generic world-anchored progress ring (reuses the enter-ring styling). */
export class ProgressRing {
  private readonly el = document.createElement('div');
  private readonly arc: SVGCircleElement;
  private readonly icon = document.createElement('span');
  private readonly p = new THREE.Vector3();
  private visible = false;
  private iconName = '';

  constructor(parent: HTMLElement) {
    this.el.className = 'enter-ring';
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    const bg = document.createElementNS(SVG_NS, 'circle');
    this.arc = document.createElementNS(SVG_NS, 'circle');
    for (const c of [bg, this.arc]) {
      c.setAttribute('cx', '32');
      c.setAttribute('cy', '32');
      c.setAttribute('r', String(RING_R));
    }
    bg.setAttribute('class', 'ring-bg');
    this.arc.setAttribute('class', 'ring-fg');
    this.arc.setAttribute('transform', 'rotate(-90 32 32)');
    this.arc.style.strokeDasharray = `${CIRC}`;
    svg.append(bg, this.arc);
    this.icon.className = 'ring-icon';
    this.el.append(svg, this.icon);
    parent.appendChild(this.el);
  }

  update(
    show: boolean, progress: number, paused: boolean, icon: IconName, variant: 'pickup' | 'dropoff',
    world: THREE.Vector3, camera: THREE.Camera, width: number, height: number,
  ): void {
    if (show !== this.visible) {
      this.visible = show;
      this.el.classList.toggle('visible', show);
      if (show) {
        this.el.classList.remove('pop');
        void this.el.offsetWidth;
        this.el.classList.add('pop');
      }
    }
    if (!show) return;
    if (this.iconName !== icon) {
      this.iconName = icon;
      this.icon.innerHTML = svgIcon(icon);
    }
    this.el.classList.toggle('ring-pickup', variant === 'pickup');
    this.el.classList.toggle('ring-dropoff', variant === 'dropoff');
    this.arc.style.strokeDashoffset = `${CIRC * (1 - progress)}`;
    this.el.classList.toggle('paused', paused && progress < 1);
    this.p.copy(world).project(camera);
    const x = (this.p.x * 0.5 + 0.5) * width;
    const y = (-this.p.y * 0.5 + 0.5) * height;
    this.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }
}
