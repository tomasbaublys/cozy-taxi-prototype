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
4. **Playtest:** I play it in a desktop browser at phone size (real-phone testing comes in M6) and answer the feel questions with concrete numbers or rules.
5. **Fix commit:** the feedback lands as a separate `fix(mN): …` commit, so every tuning pass stays visible in the history.

Headless simulations were the main verification tool. For example, they confirmed that walking past the cab does not trigger entry and that the exit spot is never inside a block, before any playtest.

Browser playtests reviewed in Claude chat caught issues the headless simulations missed: the cab was half off-screen at spawn in portrait, and holding Up from the spawn walked through the door ring without entering. The simulations only tested paths I had thought of; the playtests tested what a player naturally does first.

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

### M3a: Rides and fares
- **One ride state machine:** NoPassenger → Waiting → PickingUp → Riding → DroppingOff. Each animated state ends when its walk animation finishes, so it can't hang. Leaving the cab mid-ride pauses the ride: zone rings only fill while someone is driving.
- **Stop-to-act rule, reused:** pickup and drop-off use the same pattern as entering the cab. You stop (under 5 km/h) inside a 4 m zone, and a 0.6 s ring fills. One rule teaches all three interactions.
- **Cab held only while needed:** the cab is held during pickup and for 0.5 s of drop-off, until the passenger clears the door. After that the player can drive off while the passenger walks away.
- **The waiting passenger is solid,** so the cab can't park on top of them.
- **Route arrow hides itself** when the target is on screen and within 16 m, so it guides you without covering the final approach.
- **Fare:** a $6 base plus $0.35 per metre of straight-line distance between pickup and destination (about $15–35). It's easy to tune and predictable for the upgrade costs in M3b.
- **Verification:** a headless run of the full ride loop checked that driving fast through the zone doesn't pick up, stopping does, the ride pauses while you're on foot, and the fare is paid on drop-off. It also checked that every pickup spot is clear of blocks within 3 m.

### M3a playtest fixes
The first browser playtest couldn't complete a ride in about 3 minutes. Fixes:
- **Auto-brake in zones:** rolling into a pickup or drop-off zone below 12 km/h now brakes the cab to a stop and starts the ring automatically, matching how Exit works. Driving through faster still doesn't trigger anything.
- **Readable route arrow:** the flat arrow on the roof was hard to read. It's now bigger, orbits about 3 m out from the cab on the target's side, sits slightly raised, and tilts its face toward the camera. A screen-edge indicator (target icon plus pointer) appears whenever the target is off-screen. The arrow hides only when the target is on screen and within 10 m.
- **Pacing:** rides are now at least 40 m, and fares were raised to $8 + $0.50 per metre (about $30–50). The first passenger spawns at a fixed spot about 11 m ahead the moment you first get in, so the first goal is always visible.
- **Stuck fix:** with the nose against a block and the stick pointing elsewhere, the cab used to grind at about 1 km/h. Now, if the cab is touching a collider, pushing forward and barely moving for 0.25 s, it reverses for 0.7 s while swinging its nose toward the stick, like a three-point turn. A headless run confirmed the cab escapes for Up+Right, Left and Right inputs. (The reverse angle was also widened here; that was reverted in the second playtest, below.)
- **HUD overlap:** the camera looks ahead less (0.28 × velocity, at most 4.5 m), and the on-screen tests for the arrow and edge indicator treat the area under the cash counter as off-screen.

### M3a second playtest: reaching the zones
Rides completed, but the cab tended to circle the target instead of driving in. The headless approach simulation (holding the stick toward the target) reproduced this exactly and confirmed the fix.
- **Zone radius 4 m → 6 m,** matching the visual ring.
- **Target assist:** within 15 m of the active target, the top speed eases down to 35 km/h and the steering at speed tightens, so the turning circle (about 3.8 m) is smaller than the zone. The assist fades in smoothly and slows the cab gently rather than braking hard.
- **Auto-brake threshold 12 → 45 km/h:** this one was found by the simulation, not the playtest. With the assist holding the cab at 35 km/h, a player holding the stick at the target never dropped below 12 km/h, so the cab never stopped. Entering the active zone below 45 km/h now always brakes to a stop. Head-on, tangential and overshooting approaches all pick up in about 2.3 s.
- **Reverse is reserved:** widening the reverse angle (previous fix) made the cab drive about 30 m backwards at 28 km/h. The reverse angle is back to 146°. The cab only reverses if it was nearly stopped when the stick swung straight back, and then for at most 1 s at half throttle (about 4 m). Otherwise, stick-back means a forward U-turn, braking first above 29 km/h. The wall-escape three-point turn is kept.
- **Destination pillar** is thinner and more transparent, so it no longer covers the cab or the zone.

### M3b: Tips, garage and upgrades
- **Tips reward how you drove:**
  - Delivering faster than a target time (4 s + distance at 43 km/h) earns "Speedy!".
  - Zero hard impacts (over 5 m/s, counted at most once per 0.5 s scrape) earns "Smooth!".
  - At least 1.2 s of drifting earns "Stylish!".
  - The ride clock only runs while someone is driving, so getting out mid-ride isn't punished.
  - On a typical $31 ride, tips range from $0 (slow and bumpy) to about $10 (fast, clean and drifting). The passenger does a happy hop or a grumpy shrug, and a banner shows the breakdown.
- **Economy pacing:** the first upgrade costs $60. Two rides earn about $80, so the first purchase lands after two rides. Later levels cost $140/$260 (Engine, Tires) and $170/$300 (Meter).
- **Upgrades you can feel and see:**
  - Engine: 0–50 km/h drops from 0.72 s to 0.42 s and top speed rises from 69 to 88 km/h. A spoiler grows with each level, plus a hood scoop at max.
  - Tires: more grip, a steadier handbrake drift, and drifts that keep more of their speed. The wheels get wider, with gold hubs at max.
  - Fare Meter: up to ×1.5 fares and tips, and the roof sign glows brighter.
- **The garage can't trap you:**
  - The route arrow points to the garage only when you can afford an upgrade and nobody is aboard.
  - On a guided approach, the cab auto-brakes on the pad, like a pickup.
  - When the panel opens, the cab is held for at most 1.2 s, or until you release the stick. Driving away or tapping ✕ closes it.
  - It reopens only after you leave the pad. Only the panel itself takes touches; the rest of the screen still controls the stick.
  - A headless run checked: a guided approach with the stick held opens in about 1 s, and keeping the stick held drives away and closes the panel in about 1.3 s.
- **Saving:** cash and upgrade levels go to localStorage, wrapped in try/catch. Corrupt or blocked storage starts a fresh game. Long-pressing the cash counter for 1.5 s resets progress for testing.
- **Refactor:** the ride, garage and economy wiring moved into `CoreLoop`, keeping `Game.ts` under the 250-line limit.

### M3b playtest fixes
- **Cheaper levels 2–3:** prices are now $60/80/120 (Engine, Tires) and $60/90/130 (Meter), $800 in total. One upgrade maxes in about 6 rides, so a 10–15 minute session can max one or two.
- **Tips matter more:** speed is worth up to 25% of the fare ("Speedy!!" for finishing within 70% of the target time), smooth driving 10%, and drifting up to 15% (full bonus at 4 s). The maximum is 50% of the fare. In the headless check: very fast with 4 s of drifting tipped 48%, fast with some drifting 32%, average and clean 16%.
- **Passengers come first:** the garage is the main arrow target only right after a drop-off, while an upgrade is affordable, until the next pickup or a garage visit. Otherwise an affordable garage shows only as a small 🔧 badge at the screen edge.
- **Accidental pickup fixed:** driving toward the garage through a waiting passenger's zone picked them up. Now only the current target's zone gets the generous auto-brake (below 45 km/h) and the target assist. Any other zone reacts only below 15 km/h. Headless check: driving through that zone at 35 km/h doesn't pick up, arriving at 12 km/h does, and the current target still picks up at 35 km/h.
- **Waiting passenger's ring is always visible,** dimmed to about 45% when it isn't the current target.
- **Garage pad was hard to hit** (the cab clipped the edge and drove past, 3 tries). It now shares the passenger targets' 6 m zone, assist and auto-brake through shared constants, so all targets behave the same. The SHOP sign is 1.5× bigger and sits on a taller post (6.8 m), so it's visible from the road.
