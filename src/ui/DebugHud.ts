/** Tiny dev overlay (speed / drift / fps) + first-run control hint. */
export class DebugHud {
  private readonly hud = document.createElement('div');
  private readonly hint = document.createElement('div');
  private frames = 0;
  private acc = 0;
  private fps = 60;

  constructor(parent: HTMLElement) {
    this.hud.className = 'hud';
    this.hint.className = 'hint';
    this.hint.textContent = 'Drag anywhere to move · WASD / Arrows · walk to your taxi';
    parent.append(this.hud, this.hint);
  }

  hideHint(): void {
    this.hint.classList.add('hidden');
  }

  update(dt: number, speed: number, drift: number, source: string, mode: string): void {
    this.frames++;
    this.acc += dt;
    if (this.acc < 0.25) return;
    this.fps = Math.round(this.frames / this.acc);
    this.frames = 0;
    this.acc = 0;
    const kmh = Math.round(speed * 3.6);
    const bar = '■'.repeat(Math.round(drift * 8)).padEnd(8, '·');
    this.hud.textContent = `${this.fps} fps · ${mode}\n${kmh} km/h\ndrift ${bar}\ninput ${source}`;
  }
}
