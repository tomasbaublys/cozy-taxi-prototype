/** Dev overlay (fps / mode / speed / drift / input + objective timings). Dev builds only: hidden unless ?debug or toggled. */
export class DebugHud {
  private readonly hud = document.createElement('div');
  private frames = 0;
  private acc = 0;
  private fps = 60;
  private visible = import.meta.env.DEV && new URLSearchParams(location.search).has('debug');

  constructor(parent: HTMLElement) {
    this.hud.className = 'hud';
    this.hud.hidden = !this.visible;
    parent.append(this.hud);
  }

  toggle(): void {
    if (!import.meta.env.DEV) return;
    this.visible = !this.visible;
    this.hud.hidden = !this.visible;
  }

  update(dt: number, speed: number, drift: number, source: string, mode: string, extra: string): void {
    this.frames++;
    this.acc += dt;
    if (this.acc < 0.25 || !this.visible) return;
    this.fps = Math.round(this.frames / this.acc);
    this.frames = 0;
    this.acc = 0;
    const kmh = Math.round(speed * 3.6);
    const bar = '■'.repeat(Math.round(drift * 8)).padEnd(8, '·');
    this.hud.textContent = `${this.fps} fps · ${mode}\n${kmh} km/h\ndrift ${bar}\ninput ${source}\n${extra}`;
  }
}
