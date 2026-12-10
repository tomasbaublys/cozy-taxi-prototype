/** Short vibration pulses where supported (Android Chrome); silently ignored elsewhere. */
let last = 0;
/** Chrome logs "Blocked call to navigator.vibrate" before the first user gesture: wait for one. */
let gestured = false;
if (typeof window !== 'undefined') {
  const mark = (): void => { gestured = true; };
  for (const ev of ['pointerdown', 'keydown', 'touchstart'] as const) window.addEventListener(ev, mark, { once: true, capture: true, passive: true });
}
/** Where userActivation exists it is the browser's own truth: a synthetic or early touchstart can set `gestured` first. */
const activated = (): boolean => {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return ua ? ua.hasBeenActive : gestured;
};

export function haptic(pattern: number | number[], minGapMs = 60): void {
  const nav = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean };
  if (typeof nav.vibrate !== 'function' || !activated()) return;
  const now = performance.now();
  if (now - last < minGapMs) return;
  last = now;
  try {
    nav.vibrate(pattern);
  } catch {
    // Unsupported / blocked: harmless.
  }
}
