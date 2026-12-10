import type { Input } from '../core/Input';

/** Visual for the floating thumbstick; reads state from Input each frame. */
export class Joystick {
  private readonly base = document.createElement('div');
  private readonly knob = document.createElement('div');

  constructor(parent: HTMLElement, private readonly input: Input) {
    this.base.className = 'stick-base';
    this.knob.className = 'stick-knob';
    parent.append(this.base, this.knob);
  }

  update(): void {
    const { stickActive, origin, knob } = this.input;
    this.base.classList.toggle('stick-visible', stickActive);
    this.knob.classList.toggle('stick-visible', stickActive);
    if (!stickActive) return;
    this.base.style.transform = `translate3d(${origin.x}px, ${origin.y}px, 0)`;
    this.knob.style.transform = `translate3d(${knob.x}px, ${knob.y}px, 0)`;
  }
}
