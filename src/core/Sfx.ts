import { kickIosAudio } from './IosAudio';

/**
 * Sound hook placeholder. Game code calls `sfx.play('door')`; for now a tiny
 * synthesized WebAudio blip stands in so timing can be judged by ear. Real
 * audio files can be swapped in later behind the same API.
 */
export type SfxName = 'door' | 'pop' | 'pickup' | 'coin' | 'buy' | 'cluck' | 'rustle' | 'knock' | 'splash' | 'slosh' | 'bump' | 'boost' | 'chime' | 'snort' | 'drizzle';

type Listener = (name: SfxName, volume: number) => void;

const audioCtor = (): typeof AudioContext | undefined =>
  window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

const MUTE_KEY = 'cozy-taxi.muted';
const MUSIC_KEY = 'cozy-taxi.music';

class Sfx {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  /** Per-call volume multiplier (play(name, volume)). */
  private vol = 1;
  private engine: { osc: OscillatorNode; sub: OscillatorNode; gain: GainNode } | null = null;
  private squeal: GainNode | null = null;
  private readonly listeners: Listener[] = [];
  muted = false;
  /** Background music on/off (separate from `muted`, which silences everything). */
  musicOn = true;

  /** Sound and music settings from the last session; both default to on. */
  loadSettings(): void {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
      this.musicOn = localStorage.getItem(MUSIC_KEY) !== '0';
    } catch { /* storage blocked: keep the defaults */ }
  }

  saveSettings(): void {
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
      localStorage.setItem(MUSIC_KEY, this.musicOn ? '1' : '0');
    } catch { /* non-fatal */ }
  }

  /** Starting from scratch: sound and music back on. */
  resetSettings(): void {
    this.muted = false;
    this.musicOn = true;
    this.saveSettings();
  }

  /** The audio context once it is running (music schedules on it), else null. */
  get context(): AudioContext | null { return this.ctx?.state === 'running' ? this.ctx : null; }

  /** A user gesture has happened (so audio is allowed to start). */
  private gestured = false;
  private gestureAt = 0;
  private primed = false;

  /**
   * Creates / resumes the AudioContext. From arbitrary code it waits for a real user activation
   * (otherwise browsers log the autoplay warning); `fromGesture` callers are themselves an
   * activation-granting event (tap end, click, key) and skip that check: after a drag, iOS WebKit
   * may report `isActive` false even though the touchend still unlocks audio.
   */
  unlock(fromGesture = false): void {
    if (this.ctx?.state === 'running') return;
    if (!this.gestured) { this.gestured = true; this.gestureAt = performance.now(); }
    const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
    if (!fromGesture && activation && !activation.isActive) return;
    // iOS 17+: 'playback' keeps game sound on even when the ringer (silent) switch is on.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== 'playback') {
      try { session.type = 'playback'; } catch { /* older WebKit: keep the default */ }
    }
    if (fromGesture) kickIosAudio();
    if (!this.ctx) {
      const Ctor = audioCtor();
      if (!Ctor) return;
      this.ctx = new Ctor();
    }
    void this.ctx.resume().catch(() => undefined);
    // iOS Safari: a 1-sample silent buffer inside the first gesture fully unlocks output.
    if (!this.primed || this.ctx.state !== 'running') {
      this.primed = true;
      const src = this.ctx.createBufferSource();
      src.buffer = this.ctx.createBuffer(1, 1, 22050);
      src.connect(this.ctx.destination);
      src.start(0);
    }
  }

  /**
   * Retry the unlock on every activation-granting event (a touch's pointerup / touchend, a click, a
   * key) until the context runs. pointerdown from a finger does NOT grant activation. Listeners stay
   * installed (a cheap state check once running) so a context iOS suspends or interrupts later, e.g.
   * after a call or app switch, is resumed by the next tap.
   */
  installAutoUnlock(): void {
    const handler = (): void => {
      if (this.ctx?.state !== 'running') this.unlock(true);
      else if (!this.muted) kickIosAudio(); // restart the iOS loop after the page was hidden
    };
    for (const e of ['pointerup', 'touchend', 'click', 'keydown', 'mousedown']) {
      window.addEventListener(e, handler, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    });
  }

  /** Sound is wanted but still blocked ~1 s after the first gesture (show a "tap for sound" hint). */
  get needsTap(): boolean {
    if (this.muted || !this.gestured || !audioCtor()) return false;
    return this.ctx?.state !== 'running' && performance.now() - this.gestureAt > 1000;
  }

  on(listener: Listener): void {
    this.listeners.push(listener);
  }

  play(name: SfxName, volume = 1): void {
    for (const l of this.listeners) l(name, volume);
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    this.vol = Math.min(1.5, volume);
    switch (name) {
      case 'door': this.tone(95, 45, 0.16, 0.35, 'triangle'); break;
      case 'pickup': this.tone(440, 660, 0.12, 0.12, 'sine'); break;
      case 'coin': this.tone(880, 1320, 0.14, 0.12, 'square'); break;
      case 'buy': this.tone(523, 1046, 0.3, 0.16, 'triangle'); break;
      case 'cluck': // quick two-note "b-bawk"
        this.tone(700, 1100, 0.05, 0.05, 'square');
        this.tone(1250, 820, 0.09, 0.045, 'square', 0.07);
        break;
      case 'rustle': this.noise(0.22, 0.09, 2600, 2400, 0.8); break; // soft leafy shhk
      case 'knock': this.tone(260, 150, 0.08, 0.1, 'triangle'); this.noise(0.06, 0.05, 1800, 1200, 1.2); break;
      case 'splash': this.noise(0.45, 0.16, 1600, 350, 0.7); this.tone(320, 120, 0.18, 0.05, 'sine', 0.03); break;
      case 'slosh': this.noise(0.2, 0.05, 900, 500, 0.9); break;
      case 'bump': this.tone(140, 55, 0.18, 0.2, 'triangle'); this.noise(0.12, 0.12, 500, 200, 1); break;
      case 'boost': this.noise(0.5, 0.12, 500, 3200, 1.5); this.tone(180, 520, 0.4, 0.05, 'sawtooth'); break;
      case 'snort': // two short nasal grunts
        this.tone(170, 110, 0.09, 0.09, 'sawtooth');
        this.noise(0.08, 0.06, 700, 400, 2);
        this.tone(190, 120, 0.11, 0.08, 'sawtooth', 0.14);
        break;
      case 'drizzle': this.noise(1.6, 0.025, 5200, 4200, 0.6); break; // soft hiss as a shower starts
      case 'chime': // objective done: bright three-note arpeggio
        this.tone(659, 659, 0.18, 0.09, 'triangle');
        this.tone(830, 830, 0.18, 0.09, 'triangle', 0.09);
        this.tone(988, 1318, 0.35, 0.1, 'triangle', 0.18);
        break;
      default: this.tone(520, 760, 0.07, 0.08, 'sine');
    }
  }

  /**
   * Continuous engine hum (two detuned saws through a low-pass) and tyre squeal (looped narrow
   * band noise). Call every frame; levels glide so nothing clicks.
   */
  loops(engineLevel: number, enginePitch: number, squealLevel: number): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.engine) {
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      osc.type = 'sawtooth';
      sub.type = 'square';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(lp);
      sub.connect(lp);
      lp.connect(gain).connect(ctx.destination);
      osc.start();
      sub.start();
      this.engine = { osc, sub, gain };
      const src = ctx.createBufferSource();
      src.buffer = this.noise(0, 0, 1, 1, 1) ?? null;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2900;
      bp.Q.value = 9;
      this.squeal = ctx.createGain();
      this.squeal.gain.value = 0;
      src.connect(bp).connect(this.squeal).connect(ctx.destination);
      src.start();
    }
    const t = ctx.currentTime;
    const on = this.muted ? 0 : 1;
    this.engine.osc.frequency.setTargetAtTime(enginePitch, t, 0.06);
    this.engine.sub.frequency.setTargetAtTime(enginePitch * 0.5 + 1.5, t, 0.06);
    this.engine.gain.gain.setTargetAtTime(engineLevel * on, t, 0.08);
    this.squeal?.gain.setTargetAtTime(squealLevel * on, t, 0.05);
  }

  /** Band-passed white noise sweeping f0 → f1 (rustles, splashes). */
  private noise(dur: number, vol: number, f0: number, f1: number, q: number): AudioBuffer | undefined {
    const ctx = this.ctx;
    if (!ctx) return undefined;
    if (!this.noiseBuf) {
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (dur <= 0) return this.noiseBuf;
    vol *= this.vol;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(f0, t);
    filter.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
    return undefined;
  }

  private tone(f0: number, f1: number, dur: number, vol: number, type: OscillatorType, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    vol *= this.vol;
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
