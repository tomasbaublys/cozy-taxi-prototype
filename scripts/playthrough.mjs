// Scripted first-shift playthrough: intro + all 10 objectives, printed as a timing table.
//
//   npm run dev                      (in another terminal)
//   npm run playthrough              efficient player (straight lines, full stick: lower bound)
//   PROFILE=casual npm run playthrough   new phone player (slower first touch, reads cards,
//                                        lagging + wobbly thumb, hesitates at menus / EXIT)
//   URL=http://localhost:5174/ ...   if Vite picked another port
//
// The autopilot only touches what a player touches: the stick vector, DRIFT, EXIT and the upgrade
// buttons. The real game loop is stepped at exactly 1/60 s per frame (fast-forward); objective and
// intro timers run on that fixed-step clock, so the numbers equal real-time 60 fps play.
import { chromium } from 'playwright';

const URL = process.env.URL ?? 'http://localhost:5173/';
const CASUAL = process.env.PROFILE === 'casual';
const P = CASUAL
  ? { react: 3, read: 2.5, mag: 0.85, lag: 0.35, think: 2.5, exitDelay: 1.2, driftTurn: 0.7, wobble: 0.3, notice: 1 }
  : { react: 1.5, read: 1.2, mag: 1, lag: 0, think: 1, exitDelay: 0, driftTurn: 0.55, wobble: 0, notice: 0 };

const browser = await chromium.launch({ channel: 'chrome' });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
const logs = [];
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (/^\[(intro|obj|bot)\]/.test(m.text()) || m.type() === 'error') logs.push(m.text()); });
await page.goto(URL, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear()); // fresh save: full intro
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(300);

await page.evaluate((P) => {
  const g = window.__game;
  if (!g) throw new Error('window.__game missing: run against the Vite dev server');
  const { loop, playerState: ps, input: inp, taxi } = g;
  const ride = loop.ride;
  const obj = g.shift.objectives;
  const orig = inp.update.bind(inp);
  g.renderer.setAnimationLoop(null);
  const render = g.renderer.render.bind(g.renderer);
  let rf = 0;
  g.renderer.render = (scene, cam) => { cam.updateMatrixWorld(); if (++rf % 120 === 0) render(scene, cam); };

  const door = g.player.position.clone();
  const B = (window.__bot = { time: 0 });
  let t = 0, idle = 0, lastIdx = -1, panelT = 0, stuck = 0, detour = 0, side = 1, exitT = 0, footStuck = 0;
  let ax = 0, az = 1, lx = 1e9, lz = 1e9, noticeT = 0;

  inp.update = (h) => {
    orig(h);
    t += h;
    const s = inp.state;
    s.x = 0; s.y = 0; s.magnitude = 0; s.handbrake = false;
    if (t < P.react) return;
    if (!B.touched) { B.touched = true; inp.onFirstInput?.(); }
    if (obj.index !== lastIdx) { lastIdx = obj.index; idle = P.read; } // reads the new card
    if (idle > 0) { idle -= h; return; }

    const mode = ps.mode;
    let tx = null, tz = null, stop = false;
    if (mode === 'OnFoot') {
      if (loop.place) { tx = loop.place.x; tz = loop.place.z; }
      // Back to the cab: stand in the door ring (a player who just hopped out drags into the cab).
      else if (ps.entryLock && ps.inZone) { tx = taxi.position.x; tz = taxi.position.z; }
      else { ps.doorAnchor(door); tx = door.x; tz = door.z; stop = ps.inZone; }
    } else if (mode === 'Driving') {
      const buying = (obj.is('upgrade') || obj.is('second-upgrade')) && obj.progress < 1;
      if (loop.garageZone.open) {
        panelT += h;
        const btn = document.querySelector('.up-buy:not(:disabled)');
        if (buying && btn && panelT > P.think) { btn.click(); panelT = 0; }
        if (buying) return;
      } else panelT = 0;
      const tgt = loop.garageGuided ? { x: 24, z: -6 } : loop.placeGuided ? loop.place : ride.hasTarget ? ride.target : null;
      if (!tgt) return;
      tx = tgt.x; tz = tgt.z;
      if (loop.placeGuided && Math.hypot(tx - taxi.position.x, tz - taxi.position.z) < 5) {
        stop = true;
        if (ps.canExit && (exitT += h) > P.exitDelay) { inp.actionQueued = true; exitT = 0; } // taps EXIT
      }
    } else return;
    if (stop) return;

    const pos = mode === 'Driving' ? taxi.position : g.player.position;
    // Driving to an on-foot place (no auto-brake there): ease off on the way in, like a player would.
    const easeIn = mode === 'Driving' && loop.placeGuided && Math.hypot(tx - pos.x, tz - pos.z) < 18;
    if (Math.hypot(tx - lx, tz - lz) > 3) { lx = tx; lz = tz; noticeT = P.notice; } // new target: spot it first
    if (noticeT > 0) { noticeT -= h; s.x = -ax; s.y = az; s.magnitude = P.mag * 0.6; return; }
    let dx = tx - pos.x, dz = tz - pos.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    const sidestep = () => { const k = dx; dx = -dz * side; dz = k * side; };
    if (mode === 'Driving') {
      // Wedged against a building: swing out sideways (alternating sides), then aim again.
      stuck = taxi.inContact || taxi.speed < 1 ? stuck + h : Math.max(0, stuck - h * 0.5);
      if (stuck > 0.6) { detour = 1.8; stuck = 0; side = -side; }
      if (detour > 0) { detour -= h; sidestep(); }
      // Holds DRIFT through sharp turns once drifting is taught (eagerly when the card asks for it).
      const turn = Math.acos(Math.max(-1, Math.min(1, Math.sin(taxi.yaw) * dx + Math.cos(taxi.yaw) * dz)));
      const keen = obj.is('drift') || obj.is('style') ? 0.5 : P.driftTurn;
      s.handbrake = obj.index >= 2 && turn > keen && turn < 2.2 && taxi.speed > 7 && d > 12;
    } else {
      footStuck = g.player.velocity.length() < 1 ? footStuck + h : 0;
      if (footStuck > 0.5) { detour = 0.8; footStuck = 0; side = Math.random() < 0.5 ? 1 : -1; }
      if (detour > 0) { detour -= h; sidestep(); }
    }
    if (P.wobble > 0) {
      const w = P.wobble * (Math.sin(t * 0.7) * 0.65 + Math.sin(t * 1.9 + 1) * 0.35);
      const nx = dx * Math.cos(w) - dz * Math.sin(w);
      dz = dx * Math.sin(w) + dz * Math.cos(w);
      dx = nx;
    }
    const k = P.lag > 0 ? 1 - Math.exp(-h / P.lag) : 1; // thumb trails the true direction
    ax += (dx - ax) * k; az += (dz - az) * k;
    const al = Math.hypot(ax, az) || 1;
    s.x = -ax / al; s.y = az / al; s.magnitude = easeIn ? 0.35 : P.mag; s.source = 'stick'; // screen right = world -X
  };
  window.__run = (n) => {
    for (let i = 0; i < n; i++) { B.time += 1000 / 60; g.frame(B.time); }
    return { done: obj.done, t };
  };
}, P);

let r = { done: false, t: 0 };
for (let i = 0; i < 300 && !r.done; i++) r = await page.evaluate(() => window.__run(600)); // ≤ 50 game-min
await page.evaluate(() => window.__run(60));
await browser.close();

const text = logs.join('\n');
const intro = text.match(/\[intro\] done at ([\d.]+)s \(first input ([\d.]+)s\)/);
const rows = [...text.matchAll(/\[obj\] (\d+) ([\w-]+): ([\d.]+)s/g)];
const total = text.match(/total ([\d.]+)s/);
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
console.log(`\nProfile: ${CASUAL ? 'casual' : 'efficient'}\n`);
console.log('| Step | Measured |\n|---|---|');
if (intro) console.log(`| First input | ${intro[2]} s |\n| Intro (load → first passenger in view) | ${intro[1]} s |`);
for (const [, n, id, s] of rows) console.log(`| ${n}. ${id} | ${Number(s).toFixed(1)} s |`);
console.log(`| **Total (10 objectives)** | **${total ? mmss(Number(total[1])) : 'did not finish'}** |`);
const errors = logs.filter((l) => l.startsWith('pageerror') || /error/i.test(l));
if (errors.length) console.log(`\nErrors:\n${errors.join('\n')}`);
if (!r.done) process.exitCode = 1;
