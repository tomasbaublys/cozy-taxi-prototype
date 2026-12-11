# Cozy Taxi: core-loop prototype

A cosy low-poly taxi game for the phone: walk to your cab, pick up passengers around a small town, and spend fares and tips on upgrades.

**▶ Play: https://tomasbaublys.github.io/cozy-taxi-prototype/ — best on a phone, portrait**

<p>
  <img src="docs/screenshots/01-intro.jpg" width="250" alt="Intro: title card over the town, player beside the parked cab" />
  <img src="docs/screenshots/02-pickup.jpg" width="250" alt="Picking up a passenger at the Market: the pickup ring fills while the cab waits" />
  <img src="docs/screenshots/03-driving.jpg" width="250" alt="Driving through the town square: route arrow, destination badge with distance and the speed gauge" />
</p>
<p><sub>Intro · finding a passenger · driving to the drop-off</sub></p>

## Brief → implementation

| Requirement | How it's done | |
|---|---|---|
| Enter / exit the cab with a progress cue; exit only when stopped | Stand by the driver door: a ring fills in 0.7 s. EXIT appears below ~10 km/h and brakes the cab to a stop before you step out. | ✅ |
| Earn money from rides | A passenger waits at a named stop → stop beside them and a ring fills → a 3D arrow and an edge badge with distance guide you → stop at the destination → fare + tip, with coins flying to the cash counter. | ✅ |
| Arcade feel: easy to pick up, fun to master | Point-to-steer driving with assisted stops; drifts that end in a speed boost; Engine and Tires upgrades that raise top speed and grip. | ✅ |
| 5–10 objectives of 30–90 s that teach the loop | 10 sequenced objectives, one card at a time, saved between sessions. Casual medians 32–75 s each ([table below](#intro--objectives)). | ✅ |
| Intro: first input ≤ 15 s, intro ≤ 60 s | First input at 2–4 s; intro (load → first passenger on screen) 5–8 s. | ✅ |
| Casual, cosy design | Warm palette, rounded Fredoka UI, a gentle music loop, gardens, ponds, hens and ducks, drizzle and drifting leaves; no fail states. | ✅ |
| Intuitive, touch-first controls | Drag anywhere to walk or drive; two buttons (DRIFT, EXIT); stopping at pickups, drop-offs and the garage is assisted. | ✅ |
| Mobile portrait, web | 9:16 layout first, also plays on desktop; static Vite build on GitHub Pages. | ✅ |
| Tools: Claude Code + Blender MCP | All code, tests and commits by Claude Code; all models built from Python scripts through Blender MCP. See [AI_WORKFLOW.md](AI_WORKFLOW.md). | ✅ |
| Git repository | https://github.com/tomasbaublys/cozy-taxi-prototype (one commit per milestone or fix pass) | ✅ |

## Feel

- **Point-to-steer:** the cab turns toward where you drag, and the camera never rotates, so controls never flip.
- **Drift + boost:** hold DRIFT through a turn for a slide with skid marks and dust. A drift of 1 s or more ends in a short speed boost with a camera punch.
- **Calm base car:** about 54 km/h cruise; the Engine upgrade unlocks 61 → 70 → 80 km/h.
- **Juice:** trees, bushes and hens are drive-through, and leaves kick up behind the cab. You get dust, confetti and coin pops, synthesised engine, tyre and pickup sounds, and short haptic taps on supported phones. A cosy music loop plays over the intro, then drops to a quiet background level.

## Intro & objectives

The intro is a title card while the camera glides down over the town, then a drag hint. You walk to the cab and hop in, and the intro ends when the first passenger is on screen.

Measured with `npm run playthrough`: a scripted touch-style driver that only uses the stick, DRIFT, EXIT and the upgrade buttons. Medians of 6 runs per profile from one batch on the final build. *Casual* is a slower, wobblier thumb.

| | Casual | Efficient |
|---|---|---|
| First input | 3.8 s | 2.3 s |
| Intro (load → first passenger on screen) | 8.2 s | 5.4 s |
| 1. First fares (2 rides) | 48 s | 46 s |
| 2. Earn $10 in tips | 65 s | 66 s |
| 3. 4 drift boosts | 75 s | 63 s |
| 4. 2 tipped rides in a row | 52 s | 54 s |
| 5. First upgrade + Hospital patient + 1 fare | 69 s | 58 s |
| 6. Park by the Bakery → feed the ducks on foot → back | 32 s | 24 s |
| 7. Countryside & back | 62 s | 52 s |
| 8. 2 "Stylish!" tips (drift during rides) | 67 s | 64 s |
| 9. Earn $150 | 66 s | 55 s |
| 10. Second upgrade + Post Office parcel + 1 fare → "Shift complete!" | 65 s | 61 s |
| **Total shift** | **10:21** | **9:14** |

## Core loop

Walk to the cab → wait by the door to get in → find the waiting passenger (edge badge with name and distance) → stop beside them to pick up → follow the 3D arrow → stop at the destination → fare + tip (Speedy / Smooth / Stylish) → drive onto the garage pad and spend cash on Engine, Tires or Fare Meter.

## Stability

- **Performance:** 60 fps target. Low-poly instanced models (one shared material and texture), about 50–60k triangles per frame and under 100 draw calls, measured in headless Chrome.
- **Automated checks:** 33 Vitest cases (objectives, pickup and garage approach rules), run in CI on every push, plus the full-shift playthrough script.
- **No stuck states:** every player and ride state has a timed or player-driven way out. Each soft-lock the playthrough found was fixed and got a regression test.
- **Real phone:** tested on an iPhone 17 Pro (Chrome and Safari). Everything runs smoothly, the controls respond quickly, and the full shift is playable with no stuck states.

## AI workflow

Claude Code wrote the code one milestone at a time, under the rules in [CLAUDE.md](CLAUDE.md), and stopped after each one for a browser playtest. Blender MCP built every model from Python scripts. Headless tests and a scripted playthrough measured the result. The one-page summary is [AI_WORKFLOW.md](AI_WORKFLOW.md), and the full log is [docs/workflow-log.md](docs/workflow-log.md).

## Controls

| | Phone | Desktop |
|---|---|---|
| Walk / drive | Drag anywhere | WASD / arrow keys |
| Drift | Hold **DRIFT** | Space |
| Get in / out | Wait by the door / tap **EXIT** | E |
| Settings | ⚙ gear under the cash: sound, music, reset, resume (pauses the game) | same |

Sound and music start on the first tap and also play with the iPhone silent switch on, in Safari and Chrome. Music can be turned off on its own in Settings, and a fresh start turns sound and music back on. If the browser blocks sound, a "Tap for sound" pill appears by the settings button.

## Run locally

Node LTS (20.19+ or 22.12+):

```bash
npm install
npm run dev     # http://localhost:5173 (the network URL also works on a phone)
npm test
```

## Tech

Vite + strict TypeScript + Three.js, with custom arcade physics (no physics engine). Low-poly `.glb` models are generated by the Blender MCP scripts in `art/scripts/`. Sound and music are synthesised with WebAudio (no audio files). Progress is saved in `localStorage`. GitHub Actions tests, builds and deploys to Pages.

## Known limitations

- Objective times come from a scripted playthrough. Real first-time players will be somewhat slower, and the efficient profile finishes objective 6 in 24 s, under the 30 s mark.
- Sounds and music are simple synthesised placeholders, not recorded audio.

## Credits

UI font [Fredoka](https://github.com/hafontia/Fredoka-One) (SIL OFL 1.1), self-hosted via `@fontsource-variable/fredoka`. Icons: custom SVG set. Models: generated by the scripts in `art/scripts/`.
