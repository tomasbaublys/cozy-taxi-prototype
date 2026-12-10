import { damp } from './MathUtils';

/**
 * Unified input: a floating virtual thumbstick (touch / mouse drag anywhere)
 * plus WASD / Arrow keys. Both resolve into one screen-space direction vector
 * (x = right, y = up, length 0..1), so keys and stick steer identically:
 * the car heads toward that direction on screen.
 */
export interface InputState {
  /** Screen-space direction, x right / y up, magnitude 0..1 (smoothed). */
  x: number;
  y: number;
  magnitude: number;
  handbrake: boolean;
  source: 'none' | 'stick' | 'keys';
}

const KEY_UP = ['KeyW', 'ArrowUp'];
const KEY_DOWN = ['KeyS', 'ArrowDown'];
const KEY_LEFT = ['KeyA', 'ArrowLeft'];
const KEY_RIGHT = ['KeyD', 'ArrowRight'];
const KEY_HANDBRAKE = ['Space', 'ShiftLeft', 'ShiftRight'];
const KEY_ACTION = ['KeyE'];
const HANDLED = new Set([...KEY_UP, ...KEY_DOWN, ...KEY_LEFT, ...KEY_RIGHT, ...KEY_HANDBRAKE, ...KEY_ACTION]);

/** Elements marked with this attribute (on-screen buttons) never start the thumbstick. */
export const UI_ATTR = 'data-ui';

export class Input {
  /** Max knob travel in CSS px. */
  readonly stickRadius = 56;
  private readonly deadZone = 0.12;

  /** Stick visuals (CSS px, relative to the container). */
  stickActive = false;
  readonly origin = { x: 0, y: 0 };
  readonly knob = { x: 0, y: 0 };

  /** Fires once on the very first player input (for intro hints / timers). */
  onFirstInput: (() => void) | null = null;

  private pointerId: number | null = null;
  private readonly rawStick = { x: 0, y: 0 };
  private readonly keys = new Set<string>();
  private hadInput = false;
  private touchHandbrake = false;
  private actionQueued = false;
  readonly state: InputState = {
    x: 0,
    y: 0,
    magnitude: 0,
    handbrake: false,
    source: 'none',
  };

  constructor(private readonly el: HTMLElement) {
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerUp);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.reset);
    // Make sure the page owns keyboard focus from the first frame.
    el.tabIndex = -1;
    el.style.outline = 'none';
    el.addEventListener('pointerdown', () => el.focus({ preventScroll: true }));
    window.focus();
    el.focus({ preventScroll: true });
  }

  update(dt: number): void {
    let tx = 0;
    let ty = 0;
    let source: InputState['source'] = 'none';

    const kx = this.axis(KEY_RIGHT) - this.axis(KEY_LEFT);
    const ky = this.axis(KEY_UP) - this.axis(KEY_DOWN);
    if (this.stickActive) {
      const len = Math.hypot(this.rawStick.x, this.rawStick.y);
      if (len > this.deadZone) {
        // Rescale so output starts at 0 just past the dead zone.
        const scaled = (Math.min(len, 1) - this.deadZone) / (1 - this.deadZone);
        tx = (this.rawStick.x / len) * scaled;
        ty = (this.rawStick.y / len) * scaled;
      }
      source = 'stick';
    } else if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      tx = kx / len;
      ty = ky / len;
      source = 'keys';
    }

    // Light smoothing removes stick jitter and blends key diagonals; keys use a faster
    // rate so the first press responds immediately.
    const s = this.state;
    const rate = source === 'keys' ? 45 : 22;
    s.x = damp(s.x, tx, rate, dt);
    s.y = damp(s.y, ty, rate, dt);
    s.magnitude = Math.min(1, Math.hypot(s.x, s.y));
    s.handbrake = this.touchHandbrake || this.axis(KEY_HANDBRAKE) > 0;
    s.source = source;
  }

  /** Held state of the on-screen drift button (independent pointer → multi-touch safe). */
  setTouchHandbrake(down: boolean): void {
    this.touchHandbrake = down;
    if (down) this.markInput();
  }

  /** Queue a one-shot action (E key / Exit button). */
  requestAction(): void {
    this.actionQueued = true;
    this.markInput();
  }

  /** Returns and clears the queued action. Call once per frame so presses never go stale. */
  consumeAction(): boolean {
    const a = this.actionQueued;
    this.actionQueued = false;
    return a;
  }

  private axis(codes: string[]): number {
    return codes.some((c) => this.keys.has(c)) ? 1 : 0;
  }

  private localPoint(e: PointerEvent): { x: number; y: number } {
    const rect = this.el.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private markInput(): void {
    if (this.hadInput) return;
    this.hadInput = true;
    this.onFirstInput?.();
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.pointerId !== null) return;
    if (e.target instanceof Element && e.target.closest(`[${UI_ATTR}]`)) return;
    e.preventDefault();
    this.pointerId = e.pointerId;
    this.el.setPointerCapture(e.pointerId);
    const p = this.localPoint(e);
    this.origin.x = this.knob.x = p.x;
    this.origin.y = this.knob.y = p.y;
    this.rawStick.x = this.rawStick.y = 0;
    this.stickActive = true;
    this.markInput();
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    const p = this.localPoint(e);
    let dx = p.x - this.origin.x;
    let dy = p.y - this.origin.y;
    const len = Math.hypot(dx, dy);
    const r = this.stickRadius;
    if (len > r) {
      // Floating stick: the base trails the finger so direction changes stay instant.
      this.origin.x += (dx / len) * (len - r);
      this.origin.y += (dy / len) * (len - r);
      dx = (dx / len) * r;
      dy = (dy / len) * r;
    }
    this.knob.x = this.origin.x + dx;
    this.knob.y = this.origin.y + dy;
    this.rawStick.x = dx / r;
    this.rawStick.y = -dy / r; // screen-up is positive
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.stickActive = false;
    this.rawStick.x = this.rawStick.y = 0;
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!HANDLED.has(e.code)) return;
    e.preventDefault();
    if (KEY_ACTION.includes(e.code) && !e.repeat) this.actionQueued = true;
    this.keys.add(e.code);
    this.markInput();
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly reset = (): void => {
    this.keys.clear();
    this.touchHandbrake = false;
    this.actionQueued = false;
    this.pointerId = null;
    this.stickActive = false;
    this.rawStick.x = this.rawStick.y = 0;
  };
}
