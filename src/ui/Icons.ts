/**
 * One hand-drawn icon set for the whole UI (replaces emojis): 24-unit grid, 2.2 round strokes,
 * closed shapes get a soft tint of the same colour. Paths prefixed with '*' are tinted.
 * Rendered as inline SVG (currentColor) or onto a canvas via Path2D (garage sign).
 */
const PATHS = {
  taxi: ['*M3.5 16v-4l2.3-4.8h12.4l2.3 4.8v4z', 'M10 7.2V5h4v2.2', 'M3.5 12h17', '*M7.5 16a1.8 1.8 0 1 0 0 .01M16.5 16a1.8 1.8 0 1 0 0 .01'],
  wrench: ['*M15 3.5a5 5 0 0 0-4.6 6.9L3.8 17 7 20.2l6.6-6.6A5 5 0 0 0 20.5 9l-3.1 1.1-2.4-2.4L16 4z'],
  flag: ['M6 21V3.5', '*M6 4h12l-2.5 4.2L18 12.5H6'],
  hail: ['*M12 3a2.6 2.6 0 1 0 .01 0', '*M7 21v-5.5a5 5 0 0 1 10 0V21', 'M16.5 11.5 19.5 5'],
  croissant: ['*M3.5 15.5c1.5-6.5 15.5-6.5 17 0-2.6-1.6-5.4-1.6-8.5 0-3.1-1.6-5.9-1.6-8.5 0z', 'M9 10.6l1 3.2M15 10.6l-1 3.2'],
  duck: ['*M4 13.5h8.2a3.2 3.2 0 1 1 3.3-5.3l3.5 1-3.1 1.6c.9 4.4-1.7 7.2-6.7 7.2H8.3A4.3 4.3 0 0 1 4 13.5z', 'M14.6 8.6h.01'],
  coin: ['*M12 3.5a8.5 8.5 0 1 0 .01 0', 'M12 7v10', 'M14.6 9.6c-.5-1-1.5-1.6-2.6-1.6-1.5 0-2.6.8-2.6 2s1.1 1.7 2.6 2 2.6.8 2.6 2-1.1 2-2.6 2c-1.1 0-2.1-.6-2.6-1.6'],
  chat: ['*M4 5.5h16v10.5h-9.5L6 20v-4H4z', 'M8.5 10.8h.01M12 10.8h.01M15.5 10.8h.01'],
  drift: ['M3 17c4.5 0 6.5-9 11.5-9H21', 'M3 11.5h5', 'M6 21h8', 'M18 5l3 3-3 3'],
  repeat: ['M4 11.5v-2A3.5 3.5 0 0 1 7.5 6H19', 'M16 3l3 3-3 3', 'M20 12.5v2a3.5 3.5 0 0 1-3.5 3.5H5', 'M8 21l-3-3 3-3'],
  wheat: ['M12 21V7.5', '*M12 13c-3.2 0-4.4-2.2-4.4-4.4 3.2 0 4.4 2.2 4.4 4.4zM12 13c3.2 0 4.4-2.2 4.4-4.4-3.2 0-4.4 2.2-4.4 4.4z', '*M12 7.5c-2 0-3-1.8-3-3.8 2 0 3 1.8 3 3.8zM12 7.5c2 0 3-1.8 3-3.8-2 0-3 1.8-3 3.8z'],
  sparkle: ['*M11 3l2 5.6 5.5 2-5.5 2L11 18.2l-2-5.6-5.5-2 5.5-2z', '*M18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z'],
  star: ['*M12 3.3l2.7 5.4 6 .9-4.3 4.2 1 5.9L12 16.9l-5.4 2.8 1-5.9-4.3-4.2 6-.9z'],
  bolt: ['*M13.5 2.8 5 14h6.3l-1 7.2L19 10h-6.3z'],
  tyre: ['*M12 3.5a8.5 8.5 0 1 0 .01 0', 'M12 9a3 3 0 1 0 .01 0', 'M12 3.5V9M12 15v5.5M3.5 12H9M15 12h5.5'],
  meter: ['*M3.5 16.5a8.5 8.5 0 1 1 17 0z', 'M12 16.5l4-5', 'M7 13h.01M12 10.5h.01'],
  pause: ['M9 5.5v13M15 5.5v13'],
  gear: ['*M19.3 12.5 L21.7 13.7 L20.0 17.6 L17.5 16.8 L16.8 17.5 L17.6 20.0 L13.7 21.7 L12.5 19.3 L11.5 19.3 L10.3 21.7 L6.4 20.0 L7.2 17.5 L6.5 16.8 L4.0 17.6 L2.3 13.7 L4.7 12.5 L4.7 11.5 L2.3 10.3 L4.0 6.4 L6.5 7.2 L7.2 6.5 L6.4 4.0 L10.3 2.3 L11.5 4.7 L12.5 4.7 L13.7 2.3 L17.6 4.0 L16.8 6.5 L17.5 7.2 L20.0 6.4 L21.7 10.3 L19.3 11.5z', 'M12 9a3 3 0 1 0 .01 0'],
  music: ['M9 18V5.5l11-2V16', '*M6 15a3 3 0 1 0 .01 0', '*M17 13a3 3 0 1 0 .01 0'],
  musicOff: ['M9 18V5.5l11-2V16', '*M6 15a3 3 0 1 0 .01 0', '*M17 13a3 3 0 1 0 .01 0', 'M3.5 3.5l17 17'],
  play: ['*M8 4.8l11 7.2-11 7.2z'],
  sound: ['*M4 9.5v5h3.8L13 19V5L7.8 9.5z', 'M16.5 9a4.2 4.2 0 0 1 0 6', 'M19 6.5a7.6 7.6 0 0 1 0 11'],
  mute: ['*M4 9.5v5h3.8L13 19V5L7.8 9.5z', 'M16.5 9.5l5 5M21.5 9.5l-5 5'],
  reset: ['M4.5 12a7.5 7.5 0 1 0 2.4-5.5', 'M4.5 3.8v4.4h4.4'],
  check: ['M5 12.5l4.6 4.6L19 7.5'],
  close: ['M6.5 6.5l11 11M17.5 6.5l-11 11'],
  hand: ['*M9.6 14.5V4.8a1.6 1.6 0 0 1 3.2 0v6.5l.3-.6a1.6 1.6 0 0 1 3 .6l.2-.3a1.6 1.6 0 0 1 3 .9V15a6 6 0 0 1-6 6h-1.2a6 6 0 0 1-4.7-2.3L4.4 16a1.6 1.6 0 0 1 2.5-2z'],
  hospital: ['*M9 3.8h6V9h5.2v6H15v5.2H9V15H3.8V9H9z'],
  parcel: ['*M3.8 7.5 12 3.5l8.2 4v9L12 20.5l-8.2-4z', 'M3.8 7.5 12 11.5l8.2-4M12 11.5v9'],
  pin: ['*M12 21s-6.5-5.7-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.3 12 21 12 21z', 'M12 8a2.4 2.4 0 1 0 .01 0'],
  clock: ['*M12 3.5a8.5 8.5 0 1 0 .01 0', 'M12 7.5V12l3 2'],
  home: ['*M4 11 12 4l8 7v9H4z', 'M10 20v-5h4v5'],
  leaf: ['*M5 19C5 9 10 4.5 20 4c0 10-5 15-15 15z', 'M5 19l8-8'],
} as const;

export type IconName = keyof typeof PATHS;

/** Inline SVG markup for an icon (inherits `color`; size via CSS `.ic`). */
export function icon(name: IconName, cls = ''): string {
  const paths = PATHS[name].map((d) => d.startsWith('*')
    ? `<path d="${d.slice(1)}" fill="currentColor" fill-opacity=".2"/>`
    : `<path d="${d}"/>`).join('');
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

/** Draw an icon onto a 2D canvas (centred at cx, cy, `size` px). */
export function drawIcon(g: CanvasRenderingContext2D, name: IconName, cx: number, cy: number, size: number, color: string): void {
  g.save();
  g.translate(cx - size / 2, cy - size / 2);
  g.scale(size / 24, size / 24);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const d of PATHS[name]) {
    const p = new Path2D(d.replace('*', ''));
    if (d.startsWith('*')) {
      g.globalAlpha = 0.25;
      g.fill(p);
      g.globalAlpha = 1;
    }
    g.stroke(p);
  }
  g.restore();
}
