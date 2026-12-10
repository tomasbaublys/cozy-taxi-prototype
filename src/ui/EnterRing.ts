import { icon as svgIcon } from './Icons';
import * as THREE from 'three';
import type { PlayerState } from '../game/PlayerState';
import { DecalLayer, asDecal, decalOrder } from '../core/Decal';

const RING_R = 26;
const CIRC = 2 * Math.PI * RING_R;
const SVG_NS = 'http://www.w3.org/2000/svg';
/** The door glow only appears once the player is this close to the cab (m). */
const GLOW_RANGE = 6;

/** Soft warm radial glow (canvas texture) for the door spot. */
function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
    grad.addColorStop(0.45, 'rgba(255, 214, 120, 0.5)');
    grad.addColorStop(1, 'rgba(255, 200, 100, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

/**
 * Small progress ring floating above the driver door (DOM, projected from 3D) plus a gentle
 * glow on the ground at the door, shown only when the player is near the cab.
 */
export class EnterRing {
  private readonly el = document.createElement('div');
  private readonly arc: SVGCircleElement;
  readonly marker: THREE.Mesh;
  private readonly anchor = new THREE.Vector3();
  private visible = false;
  private pulse = 0;
  private glow = 0;
  private readonly glowMat: THREE.MeshBasicMaterial;

  constructor(parent: HTMLElement, private readonly state: PlayerState) {
    this.el.className = 'enter-ring door-ring';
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
    icon.innerHTML = svgIcon('taxi');
    this.el.append(svg, icon);
    parent.appendChild(this.el);

    this.glowMat = asDecal(new THREE.MeshBasicMaterial({ map: glowTexture(), opacity: 0 }), DecalLayer.DoorGlow);
    this.marker = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2), this.glowMat);
    this.marker.renderOrder = decalOrder(DecalLayer.DoorGlow);
  }

  update(dt: number, camera: THREE.Camera, width: number, height: number): void {
    const s = this.state;
    const onFoot = s.mode === 'OnFoot';

    // Door glow: fades in within GLOW_RANGE of the door, breathing gently; brighter in the zone.
    const want = onFoot ? Math.min(1, Math.max(0, (GLOW_RANGE - s.doorDist) / 1.5)) : 0;
    this.glow += (want - this.glow) * (1 - Math.exp(-8 * dt));
    this.marker.visible = this.glow > 0.01;
    if (this.marker.visible) {
      this.pulse += dt;
      s.doorAnchor(this.anchor);
      this.marker.position.set(this.anchor.x, 0.03, this.anchor.z);
      this.marker.scale.setScalar(1 + Math.sin(this.pulse * 2.5) * 0.07);
      this.glowMat.opacity = this.glow * (s.inZone ? 0.95 : 0.55 + Math.sin(this.pulse * 2.5) * 0.12);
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
    this.anchor.y = 2.2;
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
