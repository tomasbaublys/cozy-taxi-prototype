/**
 * Cosy background tune, synthesised with Web Audio (no files): plucked melody, soft bass, light
 * strums and a shaker over C – Am – F – G at 96 BPM (8 bars ≈ 20 s, looped). Notes are scheduled a
 * little ahead from the frame loop, so nothing runs while the tab is hidden. Full level during the
 * intro, then it settles to a quiet bed under the game sounds. Follows the global sound mute.
 */
const STEP = 60 / 96 / 2; // one eighth note (s)
const LOOKAHEAD = 0.4;
const INTRO_LEVEL = 1.3;
const PLAY_LEVEL = 0.45;

const CHORDS = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]]; // C, Am, F, G
const ROOTS = [48, 45, 41, 43];
const PROGRESSION = [0, 1, 2, 3, 0, 1, 2, 3];
/** Melody per bar, 8 eighth notes each (MIDI note, 0 = rest). */
const MELODY = [
  [76, 0, 79, 0, 81, 79, 76, 0],
  [72, 0, 76, 0, 74, 72, 69, 0],
  [69, 0, 72, 0, 77, 0, 76, 74],
  [74, 0, 0, 71, 0, 67, 0, 0],
  [76, 0, 79, 0, 84, 0, 83, 81],
  [79, 0, 76, 0, 72, 0, 76, 0],
  [77, 0, 81, 0, 79, 0, 77, 74],
  [76, 0, 74, 0, 72, 0, 0, 0],
];

const hz = (m: number): number => 440 * 2 ** ((m - 69) / 12);

export class Music {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** Voices connect here: a soft low-pass in front of the master gain. */
  private bus: AudioNode | null = null;
  private noise: AudioBuffer | null = null;
  private nextAt = 0;
  private step = 0;
  private level = -1;

  /** Call every frame with the running context (or null while audio is locked). */
  update(ctx: AudioContext | null, muted: boolean, intro: boolean): void {
    if (!ctx || ctx.state !== 'running') return;
    if (this.ctx !== ctx) this.init(ctx);
    const target = muted ? 0 : intro ? INTRO_LEVEL : PLAY_LEVEL;
    if (target !== this.level) {
      this.level = target;
      this.master?.gain.setTargetAtTime(target, ctx.currentTime, target === 0 ? 0.08 : 0.8);
    }
    const now = ctx.currentTime;
    if (this.nextAt < now) this.nextAt = now + 0.05; // after a stall: skip ahead, never burst
    while (this.nextAt < now + LOOKAHEAD) {
      if (this.level > 0) this.playStep(this.nextAt);
      this.nextAt += STEP;
      this.step = (this.step + 1) % (MELODY.length * 8);
    }
  }

  private init(ctx: AudioContext): void {
    this.ctx = ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    lp.connect(this.master).connect(ctx.destination);
    this.bus = lp;
    this.noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    this.nextAt = ctx.currentTime + 0.1;
    this.step = 0;
    this.level = -1;
  }

  private playStep(t: number): void {
    const bar = Math.floor(this.step / 8);
    const s = this.step % 8;
    const chord = PROGRESSION[bar] ?? 0;
    const note = MELODY[bar]?.[s] ?? 0;
    if (note) {
      this.pluck(hz(note), t, 0.55, 0.085, 'triangle');
      this.pluck(hz(note + 12), t, 0.3, 0.02, 'sine');
    }
    const root = ROOTS[chord] ?? 48;
    if (s === 0) this.pluck(hz(root), t, 0.9, 0.13, 'triangle');
    if (s === 4) this.pluck(hz(root + 7), t, 0.7, 0.1, 'triangle');
    if (s === 2 || s === 6) {
      (CHORDS[chord] ?? []).forEach((m, i) => this.pluck(hz(m), t + i * 0.014, 0.35, 0.03, 'triangle'));
    }
    if (s % 2 === 1) this.shaker(t, s === 3 || s === 7 ? 0.03 : 0.018);
  }

  private pluck(f: number, t: number, dur: number, vol: number, type: OscillatorType): void {
    const ctx = this.ctx;
    const out = this.bus;
    if (!ctx || !out) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private shaker(t: number, vol: number): void {
    const ctx = this.ctx;
    const out = this.bus;
    if (!ctx || !out || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6500;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(hp).connect(g).connect(out);
    src.start(t);
  }
}
