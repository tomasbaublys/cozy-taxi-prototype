# Cozy Taxi: core-loop prototype

A cosy low-poly taxi game for mobile portrait (also playable on desktop). Vite, TypeScript and Three.js, with custom arcade physics.

```bash
npm install
npm run dev          # http://localhost:5173 (on a phone: use the --host URL)
npm test             # headless tests (objectives, pickup / garage assist)
npm run build
```

**Controls**
- **Touch:** drag anywhere to walk or drive (the cab heads where you drag). Hold DRIFT in turns. Tap EXIT to get out.
- **Desktop:** WASD or arrow keys; Space to drift; E to exit or enter.

**Menus and debug**
- ⏸ opens the pause menu: sound, reset progress, resume.
- Add `?debug` to the URL, or tap the cash counter 3 times quickly, to show the fps and objective-timing overlay.

## First shift: intro + 10 objectives

The intro is a title and an animated drag hint over the live town. You walk to the cab and hop in, and the intro ends when the first passenger is on screen. Returning players skip it.

Then come ten objectives, one at a time, that teach the loop:
1. First fares
2. Tips
3. Drift boosts
4. Tipped streak
5. First upgrade
6. Walk to the Bakery and the ducks
7. Countryside and back
8. Stylish tips
9. Earn $160
10. Second upgrade, then "Shift complete!"

Progress is saved and restored.

### Measured timings

`npm run playthrough` runs (with `npm run dev` in another terminal) play a fresh save end to end. A touch-style autopilot uses only the stick, DRIFT, EXIT and the upgrade buttons, and the game is stepped at a fixed 1/60 s. Use `PROFILE=casual` for a slower, wobblier new-player thumb, and `URL=…` for another port.

Medians of 3 runs per profile:

| | Efficient | Casual |
|---|---|---|
| First input | 2.2 s | 3.7 s |
| Intro | 5.3 s | 8.1 s |
| Objectives 1–10 | 38–68 s each | 38–68 s each |
| Total shift | 8:30 | 10:04 |

Per-objective ranges, tuning history and caveats are in [AI_WORKFLOW.md](AI_WORKFLOW.md#m5-intro-hook-10-measured-objectives-final-ui).
