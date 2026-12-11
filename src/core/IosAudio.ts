/**
 * iOS keeps Web Audio silent while the ringer (silent) switch is on, and in some iOS browsers
 * (e.g. Chrome's WKWebView) `navigator.audioSession` is not available to change that. Playing a
 * looping, silent <audio> element from inside a tap moves the page into the "playback" audio
 * category, so Web Audio is heard too. Only used on iOS; paused while the page is hidden.
 */
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** 0.25 s of 8-bit mono silence as a WAV blob URL. */
function silentWavUrl(): string {
  const rate = 8000;
  const n = rate / 4;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const str = (o: number, s: string): void => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

let tag: HTMLAudioElement | null = null;

/** Call from inside a user gesture: (re)starts the silent loop on iOS. Cheap when already playing. */
export function kickIosAudio(): void {
  if (!IS_IOS || document.hidden) return;
  if (!tag) {
    tag = document.createElement('audio');
    tag.src = silentWavUrl();
    tag.loop = true;
    tag.preload = 'auto';
    tag.setAttribute('playsinline', '');
    tag.setAttribute('x-webkit-airplay', 'deny');
    document.addEventListener('visibilitychange', () => { if (document.hidden) tag?.pause(); });
  }
  if (tag.paused) void tag.play().catch(() => undefined);
}
