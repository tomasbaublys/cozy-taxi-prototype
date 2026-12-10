import * as THREE from 'three';
import type { PlayerState } from '../game/PlayerState';

const RING_R = 26;
const CIRC = 2 * Math.PI * RING_R;
const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Progress ring floating above the driver door (DOM, projected from 3D) plus a
 * pulsing ground marker that shows where to stand.
 */
export class EnterRing {
  private readonly el = document.createElement('div');
  private readonly arc: SVGCircleElement;
  readonly marker: THREE.Mesh;
  private readonly anchor = new THREE.Vector3();
  private visible = false;
  private pulse = 0;

  constructor(parent: HTMLElement, private readonly state: PlayerState) {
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
    this.arc.setAttribute('transform', 'rotate(-90 32 32)'); // start filling from 12 o'clock
    this.arc.style.strokeDasharray = `${CIRC}`;
    svg.append(bg, this.arc);
    const icon = document.createElement('span');
    icon.className = 'ring-icon';
    icon.textContent = '🚕';
    this.el.append(svg, icon);
    parent.appendChild(this.el);

    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.05, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffc531, transparent: true, opacity: 0.8, depthWrite: false }),
    );
    this.marker.renderOrder = 2;
  }

  update(dt: number, camera: THREE.Camera, width: number, height: number): void {
    const s = this.state;
    const onFoot = s.mode === 'OnFoot';

    // Ground marker: visible whenever the player is on foot, gently pulsing.
    this.marker.visible = onFoot;
    if (onFoot) {
      this.pulse += dt;
      s.doorAnchor(this.anchor);
      this.marker.position.set(this.anchor.x, 0.03, this.anchor.z);
      const k = s.inZone ? 1.15 : 1 + Math.sin(this.pulse * 4) * 0.08;
      this.marker.scale.setScalar(k);
    }

    const show = (onFoot && s.inZone) || s.mode === 'Entering';
    if (show !== this.visible) {
      this.visible = show;
      this.el.classList.toggle('visible', show);
      if (show) this.restartAnim('pop');
    }
    if (!show) return;

    const progress = s.mode === 'Entering' ? 1 : s.enterProgress;
    this.arc.style.strokeDashoffset = `${CIRC * (1 - progress)}`;
    this.el.classList.toggle('paused', onFoot && !s.filling && progress < 1);
    if (s.mode === 'Entering' && !this.el.classList.contains('done')) this.restartAnim('done');
    if (s.mode !== 'Entering') this.el.classList.remove('done');

    s.doorAnchor(this.anchor);
    this.anchor.y = 2.4;
    this.anchor.project(camera);
    const x = (this.anchor.x * 0.5 + 0.5) * width;
    const y = (-this.anchor.y * 0.5 + 0.5) * height;
    this.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }

  private restartAnim(cls: 'pop' | 'done'): void {
    this.el.classList.remove('pop', 'done');
    void this.el.offsetWidth; // reflow so the CSS animation replays
    this.el.classList.add(cls);
  }
}
