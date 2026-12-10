/**
 * Sound hook placeholder. Game code calls `sfx.play('door')`; for now a tiny
 * synthesized WebAudio blip stands in so timing can be judged by ear. Real
 * audio files can be swapped in later behind the same API.
 */
export type SfxName = 'door' | 'pop' | 'pickup' | 'coin' | 'buy';

type Listener = (name: SfxName) => void;

class Sfx {
  private ctx: AudioContext | null = null;
  private readonly listeners: Listener[] = [];
  muted = false;

  /** Must be called from a user gesture (browser autoplay policy). */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext;
    if (Ctor) this.ctx = new Ctor();
  }

  on(listener: Listener): void {
    this.listeners.push(listener);
  }

  play(name: SfxName): void {
    for (const l of this.listeners) l(name);
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    switch (name) {
      case 'door': this.tone(95, 45, 0.16, 0.35, 'triangle'); break;
      case 'pickup': this.tone(440, 660, 0.12, 0.12, 'sine'); break;
      case 'coin': this.tone(880, 1320, 0.14, 0.12, 'square'); break;
      case 'buy': this.tone(523, 1046, 0.3, 0.16, 'triangle'); break;
      default: this.tone(520, 760, 0.07, 0.08, 'sine');
    }
  }

  private tone(f0: number, f1: number, dur: number, vol: number, type: OscillatorType): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}

export const sfx = new Sfx();
