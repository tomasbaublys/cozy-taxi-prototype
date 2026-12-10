import * as THREE from 'three';

const MARGIN_X = 0.86;
const MARGIN_TOP = 0.6; // stays below the objective card, cash, pause button and ride banner
const MARGIN_BOTTOM = 0.84;
/** Bottom-right holds the EXIT / DRIFT buttons: pinned above them there (NDC). */
const BUTTONS_X = 0.5;
const BUTTONS_TOP = -0.4;

/** Small pointer pinned to the screen edge in the direction of an off-screen target. */
export class EdgeIndicator {
  private readonly el = document.createElement('div');
  private readonly arrow = document.createElement('div');
  private readonly icon = document.createElement('span');
  private readonly p = new THREE.Vector3();
  private visible = false;

  constructor(parent: HTMLElement, extraClass = '') {
    this.el.className = `edge-ind ${extraClass}`;
    this.arrow.className = 'edge-arrow';
    this.icon.className = 'edge-icon';
    this.el.append(this.arrow, this.icon);
    parent.appendChild(this.el);
  }

  update(show: boolean, target: THREE.Vector3, icon: string, variant: string, camera: THREE.Camera, w: number, h: number): void {
    if (show !== this.visible) {
      this.visible = show;
      this.el.classList.toggle('visible', show);
    }
    if (!show) return;
    if (this.icon.textContent !== icon) this.icon.textContent = icon;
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
    if (x > BUTTONS_X && y < BUTTONS_TOP) y = BUTTONS_TOP;
    const sx = (x * 0.5 + 0.5) * w;
    const sy = (-y * 0.5 + 0.5) * h;
    const angle = Math.atan2(-y, x); // screen-space, 0 = pointing right
    this.el.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
    this.arrow.style.transform = `rotate(${angle}rad) translateX(30px)`;
  }
}
