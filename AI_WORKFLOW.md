# AI Workflow

How Cozy Taxi was built with AI tools: one milestone at a time, each one measured and playtested before it was committed.

## Tools

| Tool | Used for |
|---|---|
| **Claude Code** (VS Code) | All game code, Vitest tests, the playthrough script, builds, CI and every Git commit. |
| **Blender MCP** | Every low-poly model: Python generators in `art/scripts/` run in a live Blender, reviewed with rendered previews, exported as `.glb`. |
| **Claude chat** | Reviewer and QA: Playwright touch-emulation playtests on a 390×844 viewport, turning what felt wrong into precise, testable change requests. |
| **Desktop Commander** | Session logs and Git housekeeping outside the editor. |

## Workflow loop

`CLAUDE.md` rules → one milestone at a time → plan (file tree) → build → **STOP** (run command, commit message, 2–3 feel questions) → browser playtest → feel answers with concrete numbers → fix → commit.

- **M1:** portrait canvas, touch + keyboard input, arcade driving with drift and a chase camera.
- **M2:** on-foot player and the enter/exit state machine with a progress ring.
- **M3a / M3b:** passengers, pickup and drop-off, route arrow, fares; then tips, garage and three upgrades.
- **M4:** Blender MCP models, a cosy drive-through town, then nine feel and fix passes (M4.1–M4.9).
- **M5:** intro hook, 10 measured objectives with save, pause menu, shift-complete screen.
- **M6:** real-phone test, GitHub Pages deploy, iPhone audio fix, intro music, settings gear with music toggle, speedometer, final docs.

## Key decisions

- **Point-to-steer touch with a fixed camera:** the cab heads where you drag; keyboard steering relative to the car was tried and reverted because left and right felt inverted when driving down the screen.
- **One stop-to-act rule:** entering the cab, pickup, drop-off and the garage all work the same way (stop in a zone, a ring fills), so one lesson covers all four.
- **Custom arcade physics, no engine:** deterministic, small enough to run headless at 60 Hz in tests and in the fast-forward playthrough.
- **Code-first models:** each model is a Python script with named, pre-pivoted nodes. One 64×64 palette texture and one shared material keep the scene to under 100 draw calls, and missing files fall back to greybox.
- **Calm base car, speed as progression:** new players found the first car too fast on a phone. The base car now cruises at about 54 km/h, the Engine upgrade adds speed, and the map grew so rides last long enough to read the arrow.
- **Layout as data:** roads, zones and colliders come from one file, checked by a dev-only validator for overlaps and gaps the cab could get stuck in.
- **Objectives tuned by measurement:** the brief's list as written gave a 6-minute shift. Goals were changed until each casual median landed in 30–90 s (e.g. "drift 2 s" became "4 drift boosts").
- **Shared approach assist:** passengers and the garage engage auto-brake only when the cab (or the stick) is heading at them, so nothing grabs a cab that is just passing.

## What caught bugs

**Headless tests and the playthrough script**
- A waiting passenger could not be picked up while the arrow pointed to the garage. The cab circled for over 70 s; the new test failed 3 of 4 before the fix.
- After that fix, roadside passengers grabbed the cab on its way to the garage, so the shop never opened. The heading rule fixed it, with tests for driving past and heading at.
- A wobbly thumb could circle a passenger forever, because velocity is tangent to the circle. The approach rule now also accepts the stick direction.
- The duck stroll re-entered the cab mid-walk and stalled 3 of 6 runs. A re-entry lock fixed it: 0 re-entries in 12 runs.

**Browser playtests (manual and Playwright screenshots)**
- The cab was half off-screen at spawn, and holding Up walked straight past the door ring.
- The first playtest could not finish a ride in 3 minutes. This led to auto-brake in zones, a bigger orbiting arrow and edge badges.
- Road meshes hid half of the Café pickup ring. One decal layering scheme fixed it.
- Blender MCP previews caught dark faces on the hood after a bevel, and palette cells exporting black.

**Real-phone test (iPhone 17 Pro)**
- There was no sound at all. iOS mutes Web Audio on silent, and Chrome on iOS has no `audioSession`. Fix: the `playback` audio session, plus a silent looping `<audio>` element started from the first tap. Confirmed on the phone.
- A tap that ended a drag was not trusted to unlock audio. Now any finished tap or drag unlocks it.

## Results

- **Live:** https://tomasbaublys.github.io/cozy-taxi-prototype/ (deployed by GitHub Actions after tests pass).
- **Real phone:** iPhone 17 Pro in Chrome and Safari. Smooth, responsive, full shift played with no stuck states; sound and music confirmed after the audio fix.
- **Timings** (scripted playthrough, medians of 6 runs; per-objective table in the [README](README.md#intro--objectives)):

| | Casual | Efficient |
|---|---|---|
| First input | 3.8 s | 2.3 s |
| Intro | 8.2 s | 5.4 s |
| Objective medians | 32–75 s | 24–66 s |
| Full shift | 10:21 | 9:14 |

## Known limitations

- The scripted playthrough drives in straight lines, so its times are a lower bound for real players.
- The real-phone check covered one device, by hand; frame rate on the phone was judged by eye, not logged.

---

Full milestone log (every decision, reverted idea and measurement): [docs/workflow-log.md](docs/workflow-log.md)
