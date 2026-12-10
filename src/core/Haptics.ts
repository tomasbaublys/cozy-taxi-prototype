/** Short vibration pulses where supported (Android Chrome); silently ignored elsewhere. */
let last = 0;

export function haptic(pattern: number | number[], minGapMs = 60): void {
  const nav = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean };
  if (typeof nav.vibrate !== 'function') return;
  const now = performance.now();
  if (now - last < minGapMs) return;
  last = now;
  try {
    nav.vibrate(pattern);
  } catch {
    // Blocked before the first user gesture: harmless.
  }
}
