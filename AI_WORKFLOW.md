# AI Workflow

How this prototype is being built with AI tools, and the decisions made along the way.

## Tools

| Tool | Role |
|---|---|
| **Claude Code** (VS Code extension) | Writes all game code, runs type checks and builds, runs headless physics and state-machine simulations, and makes the Git commits. |
| **Claude chat** | Browser playtesting support and design review: turning what felt wrong in a playtest into precise, testable change requests. |
| **Blender MCP** (planned, M4) | Generating lightweight low-poly `.glb` models. |

`CLAUDE.md` holds the standing rules Claude Code follows every session: the stack, file-size limits, the evaluation priorities and the milestone protocol.

## Milestone loop

1. **Plan:** Claude Code outlines the file tree for one milestone only.
2. **Build:** it implements the milestone, then verifies it with `tsc --noEmit`, `vite build` and headless simulations of the physics or game logic (no browser needed).
3. **Stop:** it hands over the run command, a Conventional Commit message and 2–3 targeted questions about the game feel.
4. **Playtest:** I play it in the browser (desktop and phone) and answer the feel questions with concrete numbers or rules.
5. **Fix commit:** the feedback lands as a separate `fix(mN): …` commit, so every tuning pass stays visible in the history.

Headless simulations were the main verification tool. For example, they confirmed that walking past the cab does not trigger entry and that the exit spot is never inside a block, before any playtest.

## Key decisions

### M1: Driving
- **Steering model:** touch uses "point where you want to go" steering, which is the most intuitive option for mobile.
- **Classic keyboard steering, tried and reverted:** car-relative W/A/S/D steering was added for desktop. With a fixed top-down camera, driving down the screen made left and right feel inverted, so the keyboard went back to screen-relative directions, matching touch. The camera stays fixed (it doesn't rotate with the car), so controls never flip.
- **Tighter grip:** the first traction curve felt too slippery for casual players. Lateral grip was raised and the slip needed to start a drift was increased, so normal turns stay planted. Drifting is now a deliberate action (handbrake).
- **Speed readability:** paving tiles and road markings were added so speed can be felt, while top speed stays at about 70 km/h.
- **First-input stall:** shaders are compiled at startup and the page takes keyboard focus on load, so the first keypress responds immediately.

### M2: On foot and enter/exit
- **Touch drift button:** the handbrake was keyboard-only, so mobile players couldn't drift. An on-screen DRIFT button tracks its own finger, so it works together with the thumbstick (multi-touch).
- **State machine:** OnFoot → Entering → Driving → Exiting. Every state has a timed or player-driven way out, held input carries through transitions, and one-shot presses are cleared every frame so they can't fire late.
- **Enter-ring rules:**
  - The ring fills in 0.7 s inside a 2.5 m zone around the driver door.
  - It fills when the player is inside the ground ring (1.25 m), walking slowly (under 2 m/s), or heading toward the ring centre. Fast walkers passing wide of the door pause the ring instead of entering.
  - The heading check first aimed at the cab's centre, which made "hold Up from spawn" walk straight past the door. It was changed to aim at the ring centre, and the in-ring rule was added.
  - Entry is locked right after exiting, until the player walks away or pushes toward the cab, so standing still never re-enters by accident.
- **Exit:** offered below about 10 km/h. Pressing it brakes the cab to a stop automatically, then the player steps out on the driver side, or the passenger side or nearest free spot if that's blocked. Nobody ever appears inside a block.
- **Spawn framing:** the player starts just below the driver door, so the whole cab and the ring are in frame on a portrait screen.
