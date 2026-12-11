# AI Workflow

How this prototype is being built with AI tools, and the decisions made along the way.

## Tools

| Tool | Role |
|---|---|
| **Claude Code** (VS Code extension) | Writes all game code, runs type checks and builds, runs headless physics and state-machine simulations, and makes the Git commits. |
| **Claude chat** | Browser playtesting support and design review: turning what felt wrong in a playtest into precise, testable change requests. |
| **Blender MCP** | Drives a live Blender 5.3 from Claude Code: runs the Python generators in `art/scripts/`, renders preview angles (`look`) for visual review, and exports the `.glb` files. |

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

### M4: Low-poly art via Blender MCP
- **Code-first models, not sculpting:** every model is a Python script in `art/scripts/`, run in Blender through Blender MCP's `execute_blender_code`. `lowpoly.py` holds the shared helpers: bevelled boxes, cylinders, icospheres, gable roofs and text-to-mesh. Geometry is written directly in three.js coordinates (Y up, +Z forward, fronts facing the camera at −Z) and converted to Blender's Z-up on creation, so the exported GLB lands in the game at exactly the authored positions. `build_all.py` rebuilds all four GLBs and saves `art/cozy_taxi.blend`, so any change can be reproduced.
- **Review loop:** after each build, Claude used Blender MCP's `look` to render preview angles (three-quarter, top, and the game camera's direction) and fixed problems before exporting. Two bugs were caught this way:
  - The hood and roof rendered dark. BMesh reuses freed face slots after a bevel, so tagging "new faces by index" coloured the wrong faces. The fix tags the faces linked to each primitive's own vertices.
  - Bevel-generated faces fell back to palette cell 0 (yellow coat shoulders). The fix tags the bevel output explicitly.
- **One palette:** a 64×64 PNG with 40 warm colour cells (8×8 grid). Every face's UVs point at the centre of its cell, and every mesh uses one material. In game, `Assets.ts` swaps all GLB materials for a single shared flat-shaded `MeshStandardMaterial` with nearest-filtered sampling, so the whole town uses one shader and one texture. Emissive parts (headlights, roof sign) reuse the same texture as their emissive map.
- **Rig contracts instead of re-authoring the code:** models export named, pre-pivoted nodes that map onto the existing animation code.
  - Taxi: `Taxi_Body`, `_Lights`, `_Sign`, `_Spoiler` (origin at the mount point), `_Scoop`, and `_Wheel_FL/FR/RL/RR` (origin at the wheel centre, axle along X) with child `_Hub_*`.
  - Player: `Player_Body` and `_FootL/_FootR`.
  - Passengers: `Passenger{0,1,2}_Body` and `_Arm` (origin at the shoulder).
  - The taxi model has the same footprint as the greybox (1.84 × 3.7 m, wheels at ±0.92 / 1.2 / −1.15), so the suspension, steering, wheel spin and every upgrade visual (spoiler scale, scoop, tyre width, gold hubs, sign glow) work unchanged.
- **Buildings fit the colliders:** each model stands on a stone lot slab that is exactly its block footprint, so what you hit is what you see. The block list and collider order are unchanged.
  - 3×3 blocks: two cottage variants.
  - 5/6/8 m blocks: a corner shop scaled to the lot, with a bench and planters on its front apron, inside the footprint.
  - Long thin blocks: terraces of 2 m row-house modules (3 colour variants, GPU-instanced), stretched slightly so they fill the length exactly.
  - The 4×12 block south of the shop pad: the garage workshop, with its roll-up door facing the pad and a 3D "SHOP" roof billboard tilted toward the camera. The billboard pulses when an upgrade is affordable, replacing the sprite on a post.
- **Props only where nothing drives:** trees, lamps, benches, planters and hydrants have no colliders, so they sit only inside building lots or outside the perimeter curb (a deterministic park border). One `InstancedMesh` per prop type keeps draw calls low, and props don't cast shadows; only the taxi, characters and buildings do.
- **Budget (measured in headless Chrome):** about 45k triangles in the whole scene and about 51k rendered per frame including the shadow pass, with 53 draw calls, at 60 fps. The outer tree row was halved to make room for this. Models total 0.56 MB.
- **Fallbacks:** `main.ts` waits for `assets.preload()`, which uses `Promise.allSettled` with an 8 s timeout per file. Every consumer asks for its named nodes and falls back to its old greybox mesh if any are missing.
- **Reverted ideas:**
  - Putting the garage on the 8×8 block north of the pad: with the fixed camera, a car parked on the pad sees that building only at the very top edge of the screen, so the garage moved to the block south of the pad.
  - A lamp post on the shop apron: it poked through the awning from the camera angle, so it was removed.
- **Verification:** `tsc --noEmit` and `vite build` both pass. Headless Chrome screenshots checked:
  - spawn framing, entering the cab and the first pickup, with the cab stopping flush against the lot slab;
  - town overviews, plus a measured triangle count;
  - the taxi with all upgrades maxed (via a seeded save);
  - two failure cases, with every GLB blocked and with only `buildings.glb` blocked. Both ran with no errors: the first fell back to full greybox, the second to greybox blocks with model characters and taxi.

### M4.1 — Cosy art pass (after playtest feedback)
- **Brief:** grass instead of paving (roads are the only hard surface), lots of trees and gardens, a pond and stream with a bridge, wandering chickens, occlusion fade, the route arrow drawn on top, a bigger SHOP sign, and zone entry when the cab's body overlaps the ring.
- **Blender MCP:** `build_nature.py` adds Tree_Oval, Bush, Hedge, Fence, VegPatch, FlowerBed, Flowers_A/B, Reeds, Rock, Bridge and Duck, plus a 3-part chicken rig (body, and wings pivoted at the shoulders). That is about 2.4k tris. 12 colours were added to the shared palette.
  - **Bug:** the new palette cells exported black. Blender kept the stale packed image bytes even after the image was repainted in place. The fix creates a fresh image and `user_remap`s the old one to it; I checked the result in every GLB.
- **Layout as data:** `Layout.ts` holds the roads, zones, spawn rect, gardens, hen flocks, pond and stream, hedges and paths. Colliders come only from this data, so gameplay is identical with or without the art.
  - A dev-only validator (`LayoutCheck.ts`) rejects anything that overlaps a road (with a margin), a pickup or garage zone, or the spawn rect, and any gap narrower than 2.6 m where the cab could get stuck.
  - It caught: hedges too close to roads, pond/railing pockets near the bridge, and an extra bush crowding a road. All were moved or removed.
  - Trees are placed on a seeded jittered grid with a noise mask, which gives 118 trees and bushes.
- **Water:** the ponds and stream are AABB colliders. The bridge has none, apart from its railings. The water uses an `onBeforeCompile` shimmer; reeds, rocks and 3 bobbing ducks sit around it.
- **Chickens:** 3 instanced parts with tints, cycling through idle, peck and walk states. Within a radius of the cab (which grows with speed) or the player, they flee with flapping wings and a cluck (with a cooldown).
- **Instancing:** repeated models are drawn as `InstancedMesh`es chunked into 30 m cells, so frustum and shadow culling still work.
- **Fade:** buildings, trees and roofs between the camera and the cab or player dither out to 28% using a Bayer 4×4 discard driven by a per-instance `aFade` attribute. The material stays opaque, so there are no transparency-sorting issues. Occluders are found with ray-vs-Box3 tests from the camera to three target points.
- **Kept rules:** the route arrow has `depthTest:false` and renderOrder 20. The SHOP billboard is 1.5× bigger and pulses harder when guided. `cabOverlapsCircle` (the cab's OBB against the ring) decides pickup, drop-off and garage entry; the auto-assist still steers to the zone centre.
- **Start frame:** the portrait on-foot view is narrow (about 8 m wide), so the start garden (veg patches, flower bed, tree, 4 hens) was packed into x 3.2–5.7 right beside the cab, with two more flocks just in front.
- **Reverted ideas:** a garden spread across the whole cottage lot (mostly off-screen at spawn), and a bush in the start garden (too close to the road).
- **Verification:** `tsc --noEmit` and `vite build` pass; the layout validator reports OK with 154 colliders. In headless Chrome:
  - 60 fps, with about 38k tris rendered per frame at spawn and 70 draw calls (the whole scene is about 99k tris, mostly chunk-culled);
  - hens scatter when the cab drives through them;
  - the first pickup still works;
  - the tree canopy dithers out when it covers the cab;
  - with all GLBs blocked, or only `nature.glb` blocked, there are no page errors and the colliders are identical (greybox trees).

### M4.2: Drive-through nature and the retro cab (second playtest)
- **Brief:** there were too many obstacles. The cab should drive *through* plants and water. Only buildings, the garage and the boundary stay solid. The cab gets a cosier retro look. The palette moves to more saturated greens with warmer light. The chickens should be calmer.
- **Colliders:**
  - Before: 154 (buildings, gardens, hedges, water, every tree). Now: 17 (13 blocks plus 4 perimeter curbs).
  - Plants, gardens and ponds still use the layout data for *placement*, so they stay off roads, zones, spawn and the garage approach. The validator still runs on them.
- **Soft scenery (`SoftScenery.ts`):**
  - **Registration:** `buildInstances` gained an `onInstance` hook. Every soft instance is registered in a 4 m spatial grid, as a point, or as a segment for fences and hedges.
  - **Contact:** the cab's two collision circles and the player push through the items. A fresh contact kicks the item's tilt, which then runs on a damped spring about its ground pivot and leans along the push direction. Fences and hedges tip across their own length.
  - **Per-kind tuning:** each kind has its own spring settings: trees sway, flowers flop, and fences nearly fall flat and slowly pop back.
  - **Cost:** only the touched items rewrite their instance matrix.
  - **Speed and tips:** nothing feeds back into the physics, so the cab loses no speed. `lastImpact` stays 0, so the "Smooth!" tip is unaffected.
- **FX (`Burst.ts` + `WorldFx.ts`):**
  - **Particles:** one pooled instanced mesh of 280 particles, with per-instance colour, gravity, spin (fluttering leaves and petals) and grow (foam).
  - **Bursts per kind:** leaves for trees and bushes, petals for flowers, splinters for fences, soil and veg bits.
  - **Sounds:** a procedural noise "rustle" or a wooden "knock", throttled.
  - **Game.ts:** the view-target and threat logic moved into `WorldFx` (Game.ts is now 187 lines).
- **Water:**
  - `inWater()` (two ellipses plus the stream; the bridge deck is dry) sets `taxi.wet` every physics step. `wetness` eases toward it and blends top speed to 50% with extra drag; the body sinks 12 cm.
  - Entering the water gives a splash (drops, foam ring, splash sound). Driving through it leaves a wake of growing flat foam from the rear wheels, plus bow spray and sloshing.
  - Ducks get a flee offset that pushes them away from the cab or player, clamped to the pond, then drift back.
- **Cab (Blender MCP):**
  - `build_taxi.py` was rewritten as an original rounded retro cab: tall upright cabin with a belt line, domed bonnet, four rounded mudguards, round headlamps in chrome bezels, chrome slatted grille and bumpers, running boards, and a roof TAXI lamp. No brands or logos.
  - Footprint, wheel centres, node names and pivots are the same, so suspension, steering, spoiler, scoop, tyre-width, hub and sign-glow upgrades all work unchanged.
  - About 2.9k tris. I reviewed it with `look` from 4 angles and iterated twice: v1 read as a jeep, so I added rounder bevels, bigger mudguards, a butter roof, and widened the side glass that had been buried in the rounded cabin.
  - The palette gained butter, trim and chrome, and the greens are more saturated. **All** GLBs were rebuilt, because the shared palette comes from whichever GLB loads first.
- **Look:**
  - Grass canvas and decal greens are more saturated.
  - The sun is warmer (0xffc583) and lower, for longer late-afternoon shadows, with a peach sky and fog.
  - Chickens scatter within about 4 m (was 7), with one cluck per 1.6–2.8 s.
- **Reverted / not done:**
  - Bridge railings are no longer colliders (only buildings, the garage and the boundary are solid), so the cab can drive off the bridge sideways into the stream.
  - There are no crates in the world, so none were made soft.
- **Verification:**
  - `tsc --noEmit` and `vite build` pass. The dev-only `window.__game` handle is stripped from the build.
  - Scripted Chrome runs, which teleport the cab through `__game`:
    - The cab drove through a tree: it swayed, burst leaves and faded, with `lastImpact` 0.
    - It drove through a garden fence and veg patch: the fence tipped.
    - It drove into the pond at about 51 km/h: wetness reached 0.95 and speed dropped to about 39 km/h (top speed is about 75 km/h), with a visible splash, foam wake and ducks moving off.
  - The first pickup still works.
  - 60 fps, about 44.5k tris per frame at spawn, 74 draw calls.
  - The fallback with all GLBs blocked, or only `nature.glb` blocked, ran with no page errors.

### M4.3: Zoom, steering, boundary and two-tone cab (third playtest)
- **Camera:**
  - The driving offset went from (0, 23, −14) to (0, 38, −23), about 1.65× further back. The cab is now about 12% of portrait width facing up and about 20% sideways.
  - Look-ahead is 0.5 s of velocity, clamped to ±4.5 m sideways and −8/+9 m along the screen's long axis, damped at 2.2/s.
  - The yaw stays fixed. The on-foot framing is unchanged, so the spawn frame is identical.
  - Follow-ups:
    - Fog moved to 75–150 m, because the camera is now about 44 m away.
    - The shadow frustum grew from ±22 to ±28 and is now centred on the camera focus, not the cab.
    - Zone rings are 0.55 m thick with a stronger fill, so they read at the new zoom.
    - The edge indicator is kept above the EXIT/DRIFT buttons in the bottom-right.
- **Steering (DriveController):**
  - Full lock now needs 0.8 rad of heading error (was 0.55), with a response curve exponent of 1.35, so small thumb moves steer gently. The steering command is low-passed at 9/s.
  - The stick must stay more than about 146° behind the nose for 0.3 s before the cab commits to a U-turn or a back-up. Until then it coasts straight, so a thumb slip never flips it.
  - The wall-escape three-point turn is untouched.
- **Bridge:**
  - Blender MCP shrank the deck to 4.2 × 7 m (stream crossing × road width).
  - The railings are now a separate `Bridge_Rail` model, placed twice through the decor list, so they are instanced and soft, like fences.
- **Fences and rails:** a fresh hit above 2.5 m/s holds the segment at its max tilt (about 83°) for 3 s, then the spring brings it back. Soft specs gained `len` (segment length) and `hold`.
- **Boundary:**
  - The perimeter hedge (which looked like the drive-through hedges) was replaced by a low stone wall (`StoneWall`, Blender MCP). It has grey and mauve coping stones, because the top is what the camera sees; a first version with a sandy cap read like a path. It runs in straight runs plus 7-segment arcs.
  - Corners are rounded with a 9 m radius. A new collider kind (an AABB with `corner: {x, z, r}`) keeps a circle inside the quarter-disc, so the cab, player and hens slide round the corner instead of wedging in. `pushCircleOutOfAABB` handles it, so no caller changed.
- **Cab (Blender MCP):**
  - Two-tone: maroon roof, wings and lower skirt over a butter body.
  - The headlamps are glowing round pods sitting on the front wings, with the lens bulging up and forward so they read from above.
  - The roof lamp is bigger, with "TAXI" letters (Blender font → mesh) lying on its top face, oriented to read from the fixed camera. I checked it with `look` from the game camera's direction.
  - About 3.3k tris.
- **Budget:** 49k tris on foot at spawn and 52–61k while driving (6 sampled views), 91–112 draw calls, 60 fps. The wall casts no shadows; turning them off brought the first measurement down from about 67k.
- **Verification:**
  - `tsc --noEmit` and `vite build` pass.
  - Scripted Chrome runs:
    - A 0.15 s flick back left the heading unchanged; holding back starts the U-turn.
    - Diagonal and wall-hugging drives into a corner slide round the arc (20–37 km/h, no stop).
    - A fence hit holds at 83° for about 3 s, then returns to 0°.
    - The bridge crossing, pickup ring and edge indicator were checked in screenshots.
  - The fallback with all GLBs or `nature.glb` blocked ran with no errors.

### M4.4: Driving-feel pass
- **Natural drift:** above 45 km/h, a steer command over 0.75 targets `driftAmount` 0.6 without the button. That lowers grip, so a hard turn at 68 km/h builds slip and slides (peaked at 0.98 in the test). Small corrections stay planted. The DRIFT button is unchanged and gives the full handbrake drift.
- **Drift reward (`DriveFx`):**
  - A drift streak ends when the drift has been off for more than 0.18 s. If the streak lasted 1 s or more, the cab gets a boost: strength 0.6–1.2 and 0.6–0.9 s, scaled by streak length up to 3.5 s. Boost means +18 m/s² forward and +20% top-speed headroom.
  - It comes with exhaust sparks (from the shared `Burst` pool), a "Drift!" or "Big drift!" pop, a whoosh, a camera punch and a haptic pulse.
  - Measured: a 2.5 s drift took the cab from 64 → 90 km/h, easing back to 72 km/h.
- **Speed sensation:**
  - `SpeedLines`: 40 instanced streaks fixed in the world, spawned ahead and beside the cab and aligned to its velocity. They fade in from 50 km/h and show on every boost.
  - Camera pull-back at speed went from 16% to 20%, plus the punch.
  - `Sfx.loops()`: a continuous engine (sawtooth plus a square sub an octave down, through a 520 Hz low-pass) at about 48 Hz idle to 140 Hz at top speed, with a throttle and boost lift. A looped band-passed noise squeal follows `isSkidding` (drift or auto-brake). Both glide with `setTargetAtTime`, so nothing clicks.
- **Wall hits:**
  - Restitution went from 0.25 to 0.35. A new `glance()` turns the nose away from the wall (yaw kick ∝ impact) and redirects 30% of the lost normal speed along the wall.
  - The old "halve yawRate on impact" line was removed, because it cancelled the glance.
  - `DriveFx` adds screen shake (an offset on top of the damped camera), a thud scaled by impact, and a vibration of 15–50 ms.
  - Measured: a 30° hit at 66 km/h slid on at 52 km/h; a head-on hit at 64 km/h drops to about 10 km/h and turns away.
- **Auto-brake:** the pickup/drop-off/garage hold is now a soft brake (4 + 0.6·v m/s², plus coast drag) instead of the 30 m/s² park brake. It takes 0.86 s from 42 km/h (was 0.57 s), and the cab still stops well short of the passenger. It counts as skidding, so you get the squeal, skid marks and dust.
- **Haptics:** `Haptics.ts` wraps `navigator.vibrate` (feature-checked, at most one pulse per 60 ms). `DriveFx` maps sound events to pulses: pickup, coins, buy, door and boost. Bumps are scaled by impact.
- **Refactor:** `TAXI_TUNING` moved to `TaxiTuning.ts` (re-exported from `Taxi.ts`) to keep `Taxi.ts` under 250 lines.
- **Verification:**
  - `tsc --noEmit` and `vite build` pass.
  - The scripted Chrome runs above.
  - 60 fps; 49–61k tris per frame with the new effects.
  - The fallback with GLBs blocked ran with no page errors.

### M4.5: Calm base car + speed progression (new-player playtest)
- **Feedback:** too fast and complicated on mobile; rides were only 5–9 s of driving, with no time to read the arrow.
- **Speed progression:**
  - Base cap 53 km/h with acceleration 30 → 19. Drag holds the cruise at about 48 km/h.
  - The Engine upgrade unlocks speed. Measured cruise speeds by level: 48 → 56 → 64 → 76 km/h. Acceleration scales ×1.2/1.4/1.65. Upgrade cards show the real numbers.
- **Boost:** strength 0.5–1, so at most +20% top speed, with +9 m/s² of push, for 0.5–0.8 s.
- **Natural slide:**
  - Only when the steer command is over 0.9 and speed is above 85% of the current top speed. The amount comes from Tires: 0.30 / 0.42 / 0.55 / 0.68.
  - The base car's slide stays below the "drifting" threshold (0.5). Measured: 8° slip.
  - Slip-triggered and self-sustaining drifts now need `driftAmount` above 0.65. That only happens with the DRIFT button, or with max Tires (measured 34° slip).
- **Steering:** the steer-follow rate drops from 12/s to 6/s at top speed, and the high-speed steer limit is reached at the (lower) base top speed, so small thumb errors don't snap the cab into walls.
- **Audio:** the engine is about 60% quieter. A 🔊/🔇 HUD button under the cash counter mutes everything (engine and squeal loops included) and is remembered in localStorage. The edge indicator's top margin moved down to clear it.
- **Ride length:**
  - A slower car alone wasn't enough. On the 110 m map, a near-optimal scripted driver needed only 7.6–10.6 s per ride even to far spots.
  - So the map grew from ±55 m to ±80 m: the town core is unchanged, with countryside around it.
  - Four corner stops were added (Mill, Farm, Orchard, Chapel), each with a cottage landmark, and two hen flocks.
  - Destinations are at least 90 m away (was 40).
  - Fare per metre went 0.5 → 0.35, so cash per minute stays similar.
  - The tip target speed went 12 → 8.5 m/s, otherwise "Speedy!" is unreachable at 48 km/h.
  - Ground texel density is kept: the plane is the map plus 30 m, instead of 4×HALF.
- **Budget:**
  - The bigger map tripled the groves (367 trees and bushes). Outer groves are thinned by 30% (now 278), and the shadow frustum went ±28 → ±24 m (it still covers the frame).
  - Measured 51–62k tris per frame over 13 town and countryside views, 79–98 draw calls, 60 fps.
- **Verification:**
  - Scripted driver (Playwright overriding `Input.update` to point the stick at the target, with a crude wall detour): 4–7 rides per run, 10.2–19.2 s of driving each (median about 15 s).
  - The scripted driver heads straight at the target without slowing for turns, so human rides should land at about 15–25 s.
  - Pickup and drop-off assist and auto-brake completed every ride. Every pickup was reached (6–19 s).
  - `tsc --noEmit` and `vite build` pass. The fallback with GLBs blocked ran with no page errors.

### M4.6: Pickup soft-lock fix + 55 km/h tuning
- **Bug (found by the user's touch-emulation test):**
  - After a drop-off with an affordable upgrade, the arrow guides to the garage, so the waiting passenger was not the "guidance target". Their zone then only reacted below 15 km/h, with no assist.
  - Driving to them at 30–40 km/h circled inside the ring for over 70 s without a pickup.
  - **Fix:** a waiting passenger (and the destination) always gets the full assist and the 45 km/h auto-brake trigger. `isGuidanceTarget` now only dims their beacon. The `SIDE_ZONE_SPEED` special case is gone.
- **Regression test:** first automated test in the repo. `tests/pickup-while-garage-guided.test.ts` uses Vitest (`npm test`), and `tsconfig` now includes `tests/`.
  - It runs the real `Taxi` + `RideManager` + `Passenger` headlessly at 60 Hz with a steer-at-target driver: garage guided, arriving from 35 m at 30, 40 and 55 km/h, plus a control case where the passenger is the guidance target.
  - It failed 3 of 4 before the fix (stuck in `Waiting` for the full 30 s) and passes 4 of 4 after (pickup within 8 s).
- **Tuning:**
  - Base cap 61 km/h; drag holds the cruise at about 54 km/h.
  - The Engine top-speed multipliers are 1 / 1.13 / 1.27 / 1.46. Measured cruise: 54 → 61 → 70 → 80 km/h, and the upgrade cards show these.
  - Base grip 12.5 → 14.5 (+16%). A sharp turn at top speed on the base car is now 7° of slip.
  - DRIFT and Tires still give big slides.
- **Verification:**
  - The Playwright scripted driver (straight-line, so optimistic) completed 8 rides of 9.6–13.5 s driving each, and every pickup, including ones made while the garage was guided.
  - Scaled from the user's 14–24 s at 48 km/h, human rides should be about 12–21 s.
  - `tsc` and `vite build` pass. The fallback with GLBs blocked ran with no errors.

### M4.7: Heading-based pickup engagement + audio unlock
- **Regression from M4.6, found by the user's touch-emulation test:**
  - Every waiting passenger grabbed the cab, so driving to the garage picked up a roadside passenger on the way, twice. The shop never opened, and the playtest ended at $474 with nothing bought.
  - **Fix:** a waiting passenger's assist and auto-brake engage only if the cab is crawling (under 15 km/h), right beside them (under 2.5 m), or heading at them.
  - "Heading at them" means the velocity is within 50° of their direction and the cab's path passes within 3 m of them.
  - The 3 m miss check was added after reasoning through the test: with the angle check alone, a passenger 4.5 m beside the road is inside the 50° cone from 15 m out, so they would still grab the cab.
  - Once the brake latches it holds, so a pickup that has started can't be cancelled by the assist's own steering. Destinations always engage.
- **Tests (`npm test`, 5 cases):**
  - (a) Garage-guided, driving along the road past a passenger standing 4.5 m beside it, at 40 and 54 km/h: the passenger stays `Waiting` and `GarageZone.open` becomes true.
  - (b) Garage-guided, heading at the passenger at 30, 40 and 54 km/h: `PickingUp` within 8 s, so the M4.6 soft-lock stays fixed.
  - Checked that (a) fails on the M4.6 code (2 failures) and passes with the fix.
- **Audio unlock:**
  - A finger's `pointerdown` is not a user-activation event, so the AudioContext was created suspended (autoplay warning) and never resumed on mobile.
  - `Sfx.unlock()` now only creates or resumes the context while `navigator.userActivation.isActive`, and plays a 1-sample silent buffer (iOS).
  - `installAutoUnlock()` listens in the capture phase for `pointerup`, `touchend`, `click`, `keydown` and `mousedown`, until the context is `running`.
  - Verified in Playwright Pixel 7 emulation: no context before input, `running` after the first tap, no console warnings.
- **Verification:**
  - `tsc` and `vite build` pass; 5/5 tests pass.
  - The scripted ride test still completes every pickup (5 rides, 9–15 s of driving each).
  - The fallback with GLBs blocked ran with no errors.

### M4.8: Taxi edge indicator on foot + fresh-save first fare
- **Taxi badge:** on foot, a 🚕 edge indicator (same component as the others, with a butter `taxi` variant) points to the cab whenever it is off-screen (`RouteArrow.onScreen`). Ride and garage indicators stay driving-only.
- **First passenger:**
  - The hand-placed first fare next to the cab now only appears on a fresh save: `Economy.isFresh` means $0 and no upgrades.
  - Any existing save sets `RideManager.firstRide = false`. The first fare then spawns at a normal stop (`pickSpot`, at least `MIN_PICKUP_DIST` from the cab), so the player can go to the garage first.
- **Verification:**
  - Build OK; tests 5/5 pass.
  - Pixel 7 Playwright, fresh save: `firstRide` is true, and with the cab nearby no badge shows. After moving the cab 40 m away, the `taxi:🚕` badge is visible.
  - With a saved $120, `firstRide` is false.
  - No console errors.

### M4.9: Garage assist when heading to it with an affordable upgrade
- **Problem:** the garage pad only got assist and auto-brake while it was the arrow target. Otherwise, a player holding the stick at the pad shot across it or circled it, and the shop never opened.
- **Fix:**
  - The heading rule from M4.7 (±50° and a path within 3 m, or under 15 km/h, or within 2.5 m) moved into `src/game/Approach.ts`. Waiting passengers and the garage pad now share it.
  - `GarageZone.update(..., shopping)` is engaged when either:
    - the garage is the arrow target; or
    - an upgrade is affordable, no passenger is in the cab, and the cab is heading at the pad (or its brake has already latched).
  - When engaged, it gives the same slow-down assist and auto-brake as ride targets. Driving past the pad toward something else still does nothing.
- **Test `tests/garage-heading-assist.test.ts` (4 cases):**
  - The garage is not the arrow target; the stick is held at the pad at full throttle the whole time.
  - Stick held at the pad from 45 m, at 54 km/h (base) and at 80 km/h (Engine 3): the shop opens in under 8 s.
  - From a 45° angled approach, the shop opens instead of the cab circling.
  - Driving past the pad 4.5 m off-centre at 54 km/h: no brake, and the shop stays shut.
  - Checked against the old GarageZone: the 3 "toward the pad" cases fail there.
- **Verification:**
  - Build OK, and `npm test` passes 9/9.
  - The scripted ride test still reaches every pickup; rides took 10–14 s of driving.

## M5: Intro hook, 10 measured objectives, final UI

### Plan / file tree
- `src/game/Objectives.ts`
  - Pure objective logic: 10 definitions, an event-driven `handle()`, a fixed-step `tick()`, and `snapshot()` / `restore()`.
  - No DOM, so it runs headless in tests.
- `src/game/Shift.ts`: runs the first shift.
  - Intro state, then objectives, then the shift-complete screen.
  - Turns game state into objective events.
  - Steers guidance to the active objective: the garage only during "buy" steps, the Bakery and ducks stops, and countryside/town fares.
  - Logs measured durations and saves progress.
- `src/game/Approach.ts`: the shared "is the cab coming for it?" rule, now including stick intent (see the bugs below).
- `src/ui/ObjectiveCard.ts`, `IntroOverlay.ts`, `PauseMenu.ts`, `ShiftComplete.ts`, `src/hud.css`.
- `DebugHud` is now hidden by default; the old `MuteButton` was folded into the pause menu.
- `tests/objectives.test.ts` (15 cases) and `scripts/playthrough.mjs` (`npm run playthrough`).
- Hooks into existing code:
  - CoreLoop: `onEvent`, `garageMode`, `place`, `destPicker`, `bonus()`.
  - RideManager: `pickDest`, `destName`.
  - DriveFx: `onDriftEnd`.
  - Economy: objectives are stored in the same save; new `owned` and `allMaxed` getters.
  - Sfx: new `chime`.

### Intro
- **Title:** "Cozy Taxi" plus the hook "Your first day as the town's taxi driver", over the live town with no loading wait.
- **Finger hint:** an animated drag hint shows from the first frame.
- **One line per step:**
  - "Drag to walk to your taxi 🚕"
  - "Wait by the door to hop in"
  - "Hopping in…"
- **End:** the intro ends when the first passenger (beside the cab on a fresh save) is on screen, with a 6 s safety fallback. It then shows "A passenger! Go pick them up 🙋".
- **Returning players** skip the intro: either `introDone` is saved, or a pre-M5 save already has cash or upgrades.

### Objectives as shipped (vs the brief's list) and why
Each objective rewards a small cash bonus and shows a chime, confetti and a "+$" pop. The card then slides to the next objective.

1. **First fares, 2 rides.** The brief's #1 and #2 are merged: the first passenger stands beside the cab, so one pickup plus drop-off measured ~14 s.
2. **Earn $14 in tips** (Speedy!/Smooth!).
3. **4 drift boosts.** A drift of 1 s+ through a turn ends in a boost. "Drift 2 s" measured 13–20 s.
4. **2 tipped rides in a row.** A ride with no tip resets the streak.
5. **Buy the first upgrade, then deliver 2 fares with it.** The garage trip alone took ~15 s.
6. **Park by the 🥐 Bakery and hop out → walk ~25 m to feed the ducks 🦆 → walk back and hop in.** Teaches exit and enter. On foot, the place keeps an edge badge.
7. **Countryside and back.** The next fare is forced to the farthest country stop, then a fare back into town.
8. **2 Stylish! tips** (drift during rides). A chain of 3 boosts, each within 4 s of the last, also completes it.
9. **Earn $160 more this shift.** Counted from activation; objective rewards don't count.
10. **Buy a second upgrade, then deliver 2 last fares → "Shift complete!"** Shows rides, tips, best drift and shift time, with Keep driving / Replay from start.
- **No soft-locks:**
  - Progress counts however the player gets there: driving to the pond and hopping out also works.
  - An upgrade already owned (or everything maxed) skips the buy step.
  - Corrupt saves are clamped.
  - Before the upgrade objective, the garage is never the arrow target, so the M4 "nudge" no longer pulls new players off the lesson. The pad still works if visited.

### Measurement
- **Method:** `scripts/playthrough.mjs` runs on a fresh save.
  - The playthrough script only uses the stick vector, DRIFT, EXIT and the upgrade buttons.
  - The real game loop is stepped at exactly 1/60 s per frame (fast-forward). Intro and objective timers use the same fixed-step clock, so the numbers equal real-time 60 fps play.
  - Every objective also logs `[obj] n id: Xs` to the console and the debug overlay.
- **Two profiles:**
  - *Efficient*: full stick, straight lines (a lower bound).
  - *Casual*: first touch at 3 s, 2.5 s to read each card, a 0.35 s lagging and ±17° wobbly thumb, 1 s to notice a new target, hesitation at menus and EXIT.
- **Results:** final tuning, 3 runs per profile. Spawns and destinations are random, hence the ranges.

| # | Objective | Efficient median (range) s | Casual median (range) s |
|---|---|---|---|
| – | First input | 2.2 | 3.7 |
| – | Intro (load → first passenger in view) | 5.3 | 8.1 |
| 1 | First fares (2) | 46 (44–47) | 50 (46–67) |
| 2 | Earn $14 in tips | 38 (24–114) | 66 (54–98) |
| 3 | 4 drift boosts | 44 (33–50) | 38 (29–61) |
| 4 | 2 tipped rides in a row | 47 (44–57) | 56 (48–79) |
| 5 | First upgrade + 2 fares | 68 (64–74) | 61 (59–64) |
| 6 | Bakery → ducks on foot → back | 41 (21–55) | 45 (38–71) |
| 7 | Countryside & back | 49 (47–56) | 59 (53–65) |
| 8 | 2 Stylish! tips | 54 (46–68) | 60 (49–116) |
| 9 | Earn $160 | 59 (49–64) | 62 (59–64) |
| 10 | Second upgrade + 2 fares | 50 (48–73) | 68 (59–68) |
| | **Total shift** | **8:30** (7:51–9:50) | **10:04** (9:08–10:59) |

- **Outcome:** every median is 30–90 s.
  - The intro (5–8 s) is well under 60 s, and first input (2–4 s) is well under 15 s.
  - A later single run of the in-repo script (efficient) measured 10:00, with every objective 44–82 s.
- **Known outliers** come from random spawns and tip amounts:
  - "Tips" was once 114 s, after a run of rides earning no tip.
  - "Stylish" was once 116 s (casual).
  - "Stroll" was once 21 s, when the previous fare happened to end near the Bakery.
- **Caveat:** the casual profile is still a tidy driver. Real first-time players will be slower, which is why medians are placed in the lower-middle of the window. M6 measures real phones.

### Tuning history (reverted / changed ideas)
- The brief's list as written gave a 6:00 shift with six objectives under 30 s and "style" at 130 s. Changes, in order:
  - Merged #1 and #2 into first fares ×2.
  - "Drift 2 s" → 3 s → 4 s in total → **4 boosts**. Seconds of drift varied 10–60 s; boosts are one per turn, so the time is steadier.
  - Tip goal: 1 tip ride → $20 (casual hit 92–129 s) → $12 (several runs under 30 s) → **$14**.
  - Style: Stylish once, or any 2 boosts (11–20 s) → or a 2-boost chain within 5 s (still 11–36 s) → **2 Stylish tips or a 3-boost chain within 4 s**.
  - Upgrades and the countryside each gained a follow-up fare. "Earn $150" → **$160**.
- The stroll's places moved three times:
  - The Bakery spot (−10.5, −12.5) had the solid west row between it and the pond.
  - The pond's south shore (−41, −0.8) was in the stream.
  - Final: roadside (−12, −3.5) and the dry south-east bank (−36.5, −1).
  - Hopping out within 8 m of the Bakery now completes that step. Walking the last 2 m crossed the cab's door ring and re-entered the cab: a casual run looped there.

### Bugs found by the playthrough
- **Orbiting a passenger (real game issue, fixed):**
  - A wobbly thumb at full speed could circle a waiting passenger at 6–9 m and 45–53 km/h forever. The velocity is tangent to the circle, so the M4.7 heading rule never engaged.
  - The M4.7 spec said "stick/velocity within ~50°", but only velocity had been implemented.
  - Fix: `Approach.ts` also accepts the **stick direction**, with the same 3 m path-miss check. Game writes it to `driverIntent` each step.
  - New tests: orbiting at 50 and 54 km/h with the stick held at the passenger is picked up in under 10 s. Both fail without the stick clause.
  - The drive-past and garage tests now set the stick toward their aim, and all still pass.

### Final UI
- **Objective card:** top-left, with width `min(250px, 100% − 150px)`.
- **Top-right:** cash plus a ⏸ button.
- **Pause menu:** Resume, Sound on/off (remembered), and Reset progress, which needs a second tap within 3 s.
- **Paused** freezes the simulation and objective timers, and silences the engine.
- **Debug overlay:** hidden; shown with `?debug` or by tapping the cash counter 3 times quickly. It shows fps, mode, speed, drift, input, the active objective timer and completed times. The old long-press reset is gone; use the pause menu.
- **Spacing:** ride banner moved to 104 px, and the edge-indicator top margin went from 0.66 to 0.6 NDC, so badges stay below the card, cash, pause button and banner.
- **Checked at 390×844:** intro, driving HUD with the debug overlay, pause menu and shift-complete screen. No overlaps.
- **Real-time run:** 60 fps on the dev machine.

### Verification
- `npm run build` passes.
- `npm test`: 33/33 across 3 files.
  - Each objective completes exactly on its condition and not before.
  - Mismatched events are ignored.
  - The tipped streak resets; stroll places go in order; country, then town.
  - The 3-boost chain works within 4 s and fails when broken.
  - Nothing counts during the intro.
  - An owned upgrade skips the buy step.
  - A save restores objective, progress, intro flag and stats; corrupt saves are clamped.
  - Plus the M4 pickup and garage sims, including the new orbit cases.
- `npm run playthrough`: 6 full runs (3 efficient, 3 casual) on the final tuning, plus one in-repo run. All completed the shift with no page errors.

## Cosy polish pass

Playtest feedback on M5 (casual run 9:14, every objective 36–79 s): keep the pacing, fix one card bug, then a cosy polish pass.

### Fix: the card follows the ride state
- **Bug:** after the first drop-off the card still said "Drop them at the 🏁 stop" with nobody aboard. The line was picked from `aboard` only for objective 1.
- **Fix:** objective text is now the goal only, and a separate hint line comes from `rideHint()` in `Objectives.ts` (pure, tested).
  - Aboard: "Drop them at the Hospital".
  - Passenger waiting: "Pick up the passenger at the Market".
  - Neither: "Pick up the next passenger".
  - It shows on every ride-based step (all but drift, the stroll and the two buying steps).
- **Test:** every multi-fare objective × the three ride states.

### Named town (Blender MCP)
- **New generator:** `art/scripts/build_landmarks.py` → `public/models/landmarks.glb` (6.6k tris).
  - 12 buildings authored at their exact lot size, front facing −Z: Café, Bakery, Hospital, Library, School, Station, Post Office, Market, Farm, Orchard, Mill (with separate spinning `Mill_Sails`) and Chapel.
  - Signs are separate nodes with flat text meshes. They are placed unrotated in game, so they always lean toward the fixed camera even when a building faces away.
  - Also built: a taxi stand, backdrop `Hill_A` / `Hill_B` / `Mountain`, and a `Pig`.
  - 9 colours were appended to the shared 8×8 palette (now exactly 64). Every GLB was rebuilt, because the AssetStore uses the first palette texture it finds.
- **Review:** signs were checked with `look` from the game camera's side.
  - The first preview angle looked from behind and showed only edge-on bars: Blender +Y is three.js −Z.
- **Data:** `RideSpots.ts` now holds each stop as name + model id + roadside stop + lot (centre, size, yaw), and the Arena turns them into colliders.
- **Every stop is on a road shoulder in front of its building:**
  - New Cottage Lane (x = −0.5).
  - A countryside ring road at ±66 (the four country stops sit on it).
  - Road indices 0 and 1 are unchanged, because the pond and stream logic depends on them.
- **Removed / moved:** the old blank rows, the hedge and the four countryside cottages were removed. The lane house and two gardens moved off the lane.
- **Names in the UI:** the edge badge shows a name label (pickup, destination, "Garage", "Bakery" / "Ducks"). The drop-off banner leads with a pin and the stop name.
- **Ride length:** the named town is more compact than the old spread of stops, so `MIN_RIDE_DIST` went from 90 to 75 m (average straight-line ride 122 → ~108 m).

### Place-based objectives
- Upgrade step 2: "Try it out: take a patient to the Hospital". A `destPicker` forces the Hospital, or a random stop when picked up at the Hospital.
- Stroll: "Park by the Bakery and hop out" → "Feed the ducks near the Bakery" (stand by the pond 2.5 s, with a "Feeding the ducks…" hint) → "Walk back and hop in your cab".
- Country: the hint names the stop ("Drop them at the Mill").
- Second upgrade: "Pick up a parcel customer at the Post Office". A new `RideManager.pickPickup` hook spawns the next passenger there, and `relocateWaiting()` moves a waiting one (never while the cab is braking for them).
- Card, ring and badge icons are now SVG (see UI below).

### Start, intro and scenery
- **Start:** the cab starts in a painted yellow bay on Cottage Lane, beside the player's cottage. The taxi stand (bench and TAXI board) is on the near shoulder, in the opening frame.
  - The first placement, on the far shoulder, was just off-screen to the right.
- **Intro:** the title card lingers while `CameraRig.introSwoop()` glides from a high view over the town down to the on-foot framing (2.2 s, smootherstep, same yaw, so drag directions never flip).
  - The drag hint and line appear only after the glide.
  - A first touch skips the rest of the glide in 0.45 s.
  - The title stays up to 4.4 s unless the player is already moving.
- **Backdrop:** instanced hills just past the meadow and snow-capped mountains behind, softened by the fog. Not drivable.
- **Wind:** `Wind.ts` patches the palette shader with a GPU vertex sway that grows with height above the base, with per-instance phase.
  - Trees get it on a second Fader material (fade + sway).
  - Bushes, hedges, reeds and flowers get it on a plain clone.
  - Fences, veg patches, lamps and buildings stay still.
  - No per-frame CPU cost. `Weather` drives the gusts.
- **Weather (`Weather.ts`):** 36 drifting autumn leaves that settle and blow away, plus an occasional light drizzle.
  - Timing: the first at 75–95 s (so a first shift sees one), then every 150–210 s, lasting 20 s.
  - Rain streaks, ripples, road puddles that fade in and dry slowly, and a slightly cooler and dimmer light.
  - Driving through a wet puddle throws a splash.
  - One instanced draw per effect, positioned around the camera focus.
- **Animals:** `Pigs.ts` puts 4 pigs beside the Farm. They root around, potter, trot off from the cab or player, and snort (new `snort` sfx).
  - The hens' world clamp (±53.5 m) was widened so the Farm flock isn't pulled into town.

### UI style
- **Font:** Fredoka (variable, OFL-1.1), self-hosted through `@fontsource-variable/fredoka`: woff2 files bundled by Vite, no CDN. It is used everywhere via `--font`.
- **Icons:** one custom SVG set in `src/ui/Icons.ts`: 24-unit grid, 2.2 round strokes, closed shapes tinted with the same colour.
  - It replaces every emoji: objective card, edge badges, door / pickup rings, pause button and menu, garage panel and upgrade cards, shift-complete screen, intro hand and line.
  - The garage's canvas SHOP sign draws the wrench through `Path2D`, from the same paths.
- **Title card:** a cream ticket with a taxi-checker band, a bobbing taxi badge and a two-tone "Cozy Taxi" wordmark, which pops in. Moved to 56% height so it clears the player.

### Bugs found by the playthrough
- **Stroll soft-lock (real game issue, fixed):**
  - When the cab parks with its driver door on the far side from the pond, walking to the ducks means walking into the cab. The "deliberate push toward the cab" rule then unlocked re-entry, and blocked slow walking filled the ring.
  - Result: back in the cab mid-stroll; the scripted driver then circled the duck spot. 3 of 6 runs stalled.
  - First fix (lock until leaving the zone) still failed: step 0 → 1 completes one fixed step after the exit, so the first on-foot step was unprotected, and brushing the zone edge re-armed entry.
  - Final: `PlayerState.stayLocked`, set by Shift on the stroll walk (and when hopping out at the Bakery). It keeps the re-entry lock until the player is 2.5 m past the door zone.
  - Re-check: 0 re-entries in 12 runs.
- **Bakery placement:** at x = −27 its lot stood between the stop and the pond. The walker slid along its corner and sometimes reached the cab's door ring. It moved to x = −21, so the walk to the pond's south-east bank (−35.2, 1.6) is open grass (~15 m).
- **Playthrough script only:**
  - It now drags into the cab after an exit lock, as a player does.
  - It eases off when driving to an on-foot place, which has no auto-brake.

### Tuning
- **Tips:** $14 → **$10**. Shorter fares pay smaller tips; at $14 the casual median was 109 s.
- **Earn:** $160 → **$150**. Casual was 97 s once.
- **Stroll duck spot:** the pond's north bank (19 m) completed but was the stall-prone route. The final spot is the south-east bank plus the 2.5 s feeding beat.

### Measurement
6 runs per profile, final tuning.

| # | Objective | Efficient median (range) s | Casual median (range) s |
|---|---|---|---|
| – | First input | 2.5 | 3.9 |
| – | Intro (load → first passenger in view) | 5.6 | 8.3 |
| 1 | First fares (2) | 43 (42–46) | 53 (40–59) |
| 2 | Earn $10 in tips | 54 (28–86) | 51 (30–170) |
| 3 | 4 drift boosts | 60 (21–95) | 46 (22–80) |
| 4 | 2 tipped rides in a row | 55 (51–71) | 50 (35–58) |
| 5 | First upgrade + Hospital + 1 fare | 56 (53–64) | 69 (60–86) |
| 6 | Bakery → feed the ducks → back | 33 (23–43) | 30 (23–39) |
| 7 | Countryside & back | 49 (44–57) | 52 (44–64) |
| 8 | 2 Stylish! tips | 60 (46–95) | 84 (56–106) |
| 9 | Earn $150 | 67 (49–75) | 73 (55–103) |
| 10 | Second upgrade + Post Office parcel + 1 fare | 54 (49–76) | 70 (58–93) |
| | **Total shift** | **9:01** (7:21–10:47) | **10:10** (8:56–11:27) |

- **Outcome:** every median is 30–84 s. Casual total 10:10, against 10:04 before the pass, so the pacing is kept. The intro is ~2 s longer (the glide); first input is still under 4 s.
- **Outliers:**
  - Tips once took 170 s (casual), after a run of untipped rides.
  - Stroll at 23 s happens when the previous fare ends near the Bakery.
  - Style 106 s (casual).

### Verification
- `npm run build` passes. `npm test`: 33/33. The old "first-fare line" test is replaced by the ride-hint test.
- **Frame triangles** (driving camera, shadows included) at 8 spots (start, junction, lane, Bakery, Station, Post Office, Farm, School): 48.9k–55.5k (budget ~60k), 84–114 draw calls.
- **fps:** 60 in a real-time run with the drizzle forced on (dev machine).
- **Screenshots at 390×844:** intro glide, title card, drag hint, taxi stand, ride hint and named badge ("Farm"), drop-off, Farm with pigs, Mill sails, drizzle, backdrop. Clean console (`[layout] OK`).
- **Files:** all under 250 lines (RideManager was compacted to 249).

## Look fixes

Playtest feedback on the polish pass: the start area was too loud, hens wandered onto roads, roads looked hard and busy, and a destination badge covered the DRIFT button.

### Start area
- **Removed** the yellow painted taxi bay.
- **Enter cue:** the big yellow ground ring (shown whenever on foot) is replaced by a soft warm radial glow at the driver door. It fades in only within 6 m of the door (new `PlayerState.doorDist`), breathes gently, and brightens in the enter zone.
- **Progress ring:** the hold-to-enter ring is smaller (46 px instead of 64), cream with an amber arc, scoped to the door via `.door-ring`. Pickup and drop-off rings are unchanged.
- **TAXI stand:** scaled to 0.8, its board to 0.55 and lowered to sit on the post, so the cab stays the hero of the opening frame.

### Animals stay off roads
- New `keepOffRoad()` in `Layout.ts` pushes a point out of every road strip, plus a margin, through its nearest edge.
- Hens and pigs use it for wander targets, spawn points and every step. A scattering animal that reaches a verge bounces back (velocity × −0.4), so it never crosses the road.
- The two free-range flocks that stood on Cottage Lane by the cab moved onto the grass beside it (−5, 3.6); the first drive past still startles them. The lane flock at z 20 moved off the shoulder too.

### Cosy roads (`Roads.ts`, new)
- **Painted, not meshed:** roads are painted into the ground texture (raised to 2048 px, ≈9 px/m) instead of being flat asphalt quads with edge lines.
- **Round edges:** round caps plus filleted junction corners (radius 3 m on asphalt, 2 m on gravel), computed for every T, L and + crossing.
- **Asphalt:** warm light grey with fine grain and a thin pale curb.
- **Centre lines:** dashed, on asphalt only, broken at every junction and on the square. There are no edge lines.
- **Town square:** a round cobbled square (r 6.2 m) over the main crossroads, kept clear of the start garden.
- **Countryside ring road:** gravel/dirt with a grassy verge, pebbles and two soft wheel ruts that stop short of crossings, and no centre line.
- **Reverted idea:** a 7 m square-cornered square overlapped the start garden's fence, so I switched to a round square.

### HUD: edge badges stay clear
- The old fixed "pin above the buttons" rule is replaced by obstacle avoidance. Each frame the badge's footprint (icon plus name label) is tested against the visible EXIT/DRIFT buttons, the objective card, the cash pill and the pause button. The rects are re-read every 120 ms because the buttons pop in and out.
- On a hit, the badge slides the shortest way to a free spot that is still on screen. The arrow keeps pointing at the target.
- A staged check aimed the badge at 5 edge directions (bottom-right corner, right edge, top-left) with both buttons shown. The icon and label overlapped nothing in all 5.

### Drizzle
- **Timing:** first at 180–195 s (after the loop is learnt), then every 230–250 s; each lasts 22 s.
- **More visible:**
  - Drops: 320 (was 220), thicker, opacity 0.62 (was 0.42).
  - Ripples: opacity 0.65 (was 0.5).
  - Background/fog grey mix: 0.65 (was 0.55).
  - Puddles: opacity 0.8 (was 0.7).

### Measurement (casual, 6 runs)

| # | Objective | Casual median (range) s |
|---|---|---|
| – | First input | 3.8 |
| – | Intro | 8.2 |
| 1 | First fares (2) | 52 (39–59) |
| 2 | Earn $10 in tips | 71 (32–138) |
| 3 | 4 drift boosts | 52 (41–79) |
| 4 | 2 tipped rides in a row | 62 (32–74) |
| 5 | First upgrade + Hospital + 1 fare | 62 (57–75) |
| 6 | Bakery → feed the ducks → back | 31 (15–37) |
| 7 | Countryside & back | 54 (48–61) |
| 8 | 2 Stylish! tips | 64 (33–80) |
| 9 | Earn $150 | 72 (55–107) |
| 10 | Second upgrade + Post Office parcel + 1 fare | 67 (54–80) |
| | **Total shift** | **10:05** (8:47–10:49) |

- **Pacing:** unchanged (10:10 before). All 6 runs finished the shift, with no page errors and no stalls.
- **Outliers:**
  - Tips once took 138 s, after untipped rides.
  - Stroll once took 15 s, when the previous fare ended at the Bakery.

### Verification
- `npm run build` passes; `npm test`: 33/33.
- **Screenshots at 390×844:** the start frame (no bay, small stand), the door glow and small ring, the cobbled square, a gravel ring corner, the Farm with pigs on grass.
- Files are under 250 lines (`Roads.ts` 199).
- **Not yet measured on a phone:** the 2048 px ground texture adds ~21 MB of GPU memory, to check in M6. The road meshes it replaces were only 7 quads, so triangles and draw calls are flat. *(Superseded by the next section: roads are meshes again, and the ground is back to 1024 px.)*

## Sharpness and colour grade

Feedback: the phone looked fine, but on a Mac (a large 9:16 window) the scene was blurry and washed out. Road edges and curbs were soft, and the "grey" road looked beige.

**Cause:** the roads were painted into one 2048 px ground texture (≈9 px/m). On a large canvas with the close on-foot camera, one texel covers several screen pixels.

### Roads as crisp meshes (`Roads.ts`, `RoadTextures.ts`)
- **One merged flat mesh per layer**, each with its own `polygonOffset` step so nothing z-fights. The layers, bottom to top:
  1. gravel verge
  2. asphalt curb
  3. gravel
  4. wheel ruts
  5. asphalt
  6. square curb
  7. cobbles
  8. dashes
- Each layer is built from strips, round end-caps (`CircleGeometry`) and junction corner fillets (`ShapeGeometry`, 8-segment arcs).
- **Edges:** sharp at any resolution because they are geometry.
- **Textures:** small seamless tiling ones, 256 px each: asphalt grain (4 m tile), gravel pebbles (3 m tile) and offset rounded cobbles (0.46 m stones). UVs come from world XZ, so the tiling lines up across pieces.
- **Filtering:** anisotropy 8 on every ground and road texture.
- **Ground:** back to 1024 px and only carries grass variation, garden paths and pond banks. GPU memory for the ground drops from ~21 MB (2048²) to ~5.6 MB, plus ~1 MB for the three tiles.
- **Bug fixed on the way:** the gravel ruts (transparent, drawn late) showed through the asphalt where the main road crosses the ring road. They now sit in depth between gravel and asphalt, so crossings hide them.

### Grade
- **Exposure:** `toneMappingExposure` 1.05 → 0.93.
- **Tone mapping:** a `CustomToneMapping` replaces plain ACES. It is ACES filmic, then +12 % saturation and a gentle contrast curve around linear mid-grey (power 1.06). It runs inside each material's shader, with no extra render pass.
- **Less orange:**
  - Sun 0xffc583 → 0xffdcb4.
  - Hemisphere sky 0xffe6c2 → 0xfff0dc.
  - Background/fog 0xf7cfa0 → 0xf3d2a8, fog pushed back 5–10 m.
- **Asphalt albedo** is slightly cool (#9ba2ae), so under the warm sun it reads as warm grey rather than beige.
- **Reverted:** a neutral asphalt (#a9a5a6) with only the exposure change still rendered taupe. The fix needed both the cooler albedo and the less orange sun.

### Before / after
Phone 390×844 (DPR 3) and desktop 1440×900 (DPR 2), fresh save, on foot. Scenes: the opening frame, the cobbled town square, and where the main road crosses the countryside ring road.

| | Before | After |
|---|---|---|
| Desktop, start | ![](look/before-desktop-start.jpg) | ![](look/after-desktop-start.jpg) |
| Desktop, square | ![](look/before-desktop-square.jpg) | ![](look/after-desktop-square.jpg) |
| Desktop, country | ![](look/before-desktop-country.jpg) | ![](look/after-desktop-country.jpg) |
| Phone, start | ![](look/before-phone-start.jpg) | ![](look/after-phone-start.jpg) |
| Phone, square | ![](look/before-phone-square.jpg) | ![](look/after-phone-square.jpg) |
| Phone, country | ![](look/before-phone-country.jpg) | ![](look/after-phone-country.jpg) |

### Verification
- `npm run build` passes; `npm test`: 33/33.
- **Cost on the on-foot camera at 4 spots** (start, square, Cottage Lane, Farm corner), shadows included: 65–80 draw calls, 40–45k triangles, 60 fps in Chrome. Roads add 8 draw calls and replace the old road quads and dash instances.
- **Files:** all under 250 lines (`Roads.ts` 155, `RoadTextures.ts` 74).

## Ground decals above roads

**Regression from the mesh roads:** road layers use polygon offset up to step 8. That offset scales with the depth slope, so at this camera's oblique angle the roads beat decals that sat only a few millimetres higher. The coral pickup ring around the Café passenger showed only on the grass half.

### Fix: one layering scheme (`src/core/Decal.ts`, new)
- **Roads** keep polygon-offset steps 1..`ROAD_LAYERS` (8) through `offsetStep()`.
- **Gameplay decals** go through `asDecal(material, layer)`: offset `ROAD_LAYERS + 2 + layer`, `depthWrite` off, transparent, and a matching `decalOrder(layer)` render order. Bottom to top:
  1. puddles
  2. rain ripples
  3. skid marks
  4. zone fills
  5. garage pad stripes
  6. pickup/drop-off/garage rings
  7. door glow
- **Why polygon offset:** it is slope-relative, so the order holds at every camera distance and angle, where height alone z-fights far away. Dust is airborne and marker shadows are shadow-map shading on whatever is below, so neither needed a layer.

### Vibration before the first gesture
- `haptic()` now returns early until the page has had a user gesture. Where `navigator.userActivation` exists it trusts only `hasBeenActive` (a synthetic or early `touchstart` could otherwise fire it too soon); older browsers fall back to a one-shot capture-phase `pointerdown`/`keydown`/`touchstart` flag.
- This removes Chrome's "Blocked call to navigator.vibrate" warning during the intro.

### Before / after: Café pickup ring, half on Cottage Lane
Fresh save, boarded cab parked just south of the Café stop.

| | Before | After |
|---|---|---|
| Phone 390×844 | ![](look/before-phone-ring.jpg) | ![](look/after-phone-ring.jpg) |
| Desktop 1440×900 | ![](look/before-desktop-ring.jpg) | ![](look/after-desktop-ring.jpg) |

### Verification
- `npm run build` passes; `npm test`: 33/33.
- **Skid marks:** staged S-shaped trails on asphalt (Cottage Lane), cobbles (town square) and gravel running onto grass (ring road). All render whole and above the surface, with no z-fighting.
- **Garage pad:** its ring and stripes over the main road also render whole.
- **Console:** no vibrate warning in the staged runs.

## Real leaves

**Problem:** the wind leaves were flat orange/brown rectangles (36, spawned evenly across the view), so they read as scraps of paper.

### Changes
- **Leaf shape** (`src/entities/LeafGeometry.ts`): one shared low-poly leaf, 22 triangles. It is a pointed oval folded slightly along the midrib, with a thin stem. Vertex colours make the midrib lighter and the stem darker.
- **Colours:** mostly greens, a shade deeper than the grass so a fallen leaf still reads, plus some warm yellow/orange ones (about 30% of wind leaves, 1 in 6 kicked-up leaves). Sizes vary between leaves.
- **Wind leaves** (`src/game/WindLeaves.ts`, replacing the leaf code in `Weather.ts`):
  - At most 22. They come only from trees roughly in view or just upwind (`Arena.trees`), and leave from the downwind rim of the crown.
  - Spawn rate: a trickle in calm air (about 1–3 leaves alive) and a flurry in gusts (about 10). With no trees nearby, there are none.
  - Motion: they drift with the wind and lag behind gusts. Each swings side to side like a pendulum, tilting at the ends of the swing and falling fastest through the middle. About 1 in 4 tumbles end over end.
  - On the ground: they lie flat for 1.6–3 s, gusts nudge them along, then they shrink away.
- **Cab through trees and bushes:** these now use a second `Burst` pool in leaf mode, with the same geometry and colours. The leaves rock as they fall, then lie flat when they land.

### Reverted / tuned
- **Search area:** the first version picked trees from a 40×44 m area around the focus. Most leaves then fell off-screen, so it is now narrowed to the view plus 10 m upwind.
- **Drift:** gust drift was lowered from about 3 m/s to about 2 m/s, so leaves stay in view while falling.
- **Spawn point:** leaves first spawned under the crowns, where the top-down camera cannot see them. They now start at the crown rim.

| Wind gust beside a grove (phone) | Cab brushing a tree (phone, zoomed) |
|---|---|
| ![](look/leaves-wind-gust.jpg) | ![](look/leaves-cab-kick.jpg) |

### Verification
- `npm run build` passes; `npm test`: 33/33.
- Phone and desktop in a gust: 60 fps. Leaves add 1 instanced draw (wind) + 1 (kicked leaves).

## Delivery: GitHub Pages
- **Base path:** `vite.config.ts` uses `/cozy-taxi-prototype/` for `build` and `preview`, `/` for dev. Models load via `import.meta.env.BASE_URL`, fonts are bundled by Vite, and audio is synthesised, so no asset paths needed changing.
- **Reverted idea:** a base keyed only on `command === 'build'`. `vite preview` runs as `serve`, so the preview 404'd the JS bundle. Fixed with `isPreview`.
- **Production build:** the debug overlay (`?debug`, triple-tap on cash) and the `__game`/`__sfx` window handles are dev-only. The assignment PDF is gitignored and was never committed.
- **CI:** `.github/workflows/deploy.yml` runs `npm ci` → `npm test` → `npm run build` → configure-pages / upload-pages-artifact / deploy-pages on every push to `main`.
- **Verification:** `npm test` 33/33. `npm run build` passes. `npm run preview` checked headless at 390×844: all 6 `.glb` files and the font returned 200 under `/cozy-taxi-prototype/`, the town rendered, and `?debug` showed no overlay.

## Final cleanup: audio unlock, badge distance, speedometer
- **Mobile audio:** the unlock listeners (`pointerup`, `touchend`, `click`, `keydown`, `mousedown`) now stay installed and retry `resume()` on every tap while the context isn't running. This also covers iOS suspending or interrupting it later, e.g. after an app switch. A silent buffer is played on the first unlock and on every retry. If audio is still blocked 1 s after the first gesture, a "Tap for sound" pill shows beside the pause button (`SoundHint.ts`). Checked headless by forcing the blocked state: the pill shows, and one tap → `running` → pill hides.
- **Edge badge:** the label adds the distance from the cab, or from the player on foot ("Café · 85 m"), in 5 m steps under 100 m and 10 m steps beyond. Text and width are only recomputed when the rounded value changes. Size and colours are unchanged.
- **Speedometer (`Speedometer.ts`):** a 78 px round gauge, bottom left, shown only while driving. It has a 240° arc, km/h in Fredoka, and a tick at the Engine top speed. The dial runs to 1.2× that, and the arc turns orange in the boost zone. It glows while `taxi.boosting`. It's added to the edge-badge avoid list.
- **Reverted idea:** showing the gauge as soon as you're driving. The intro's bottom hint line covered it, so it's now hidden with CSS while `.intro-line` is showing (~3 s).
- **CI:** checkout@v7, setup-node@v7, configure-pages@v6, upload-pages-artifact@v5 and deploy-pages@v5 all run on Node 24, so there are no Node 20 deprecation warnings.
- **Timings:** 6 + 6 fresh playthroughs on the final build.
- **Verification:** `npm test` 33/33. `npm run build` passes. 390×844 screenshots: gauge, badge "Mill · 85 m", boost glow, sound pill.

## iPhone sound fix
- **Report:** no sound at all on iPhone.
- **Causes addressed:**
  - The iOS ringer (silent) switch mutes Web Audio. `navigator.audioSession.type = 'playback'` is set in the first tap (iOS 17+).
  - Some iOS browsers (Chrome's WKWebView) may not expose `audioSession`, so on iOS a looping silent `<audio>` element is also started from the tap (`IosAudio.ts`). It is paused while the page is hidden and restarted on the next tap.
  - Unlock calls made from tap or click events no longer require `navigator.userActivation.isActive`, which iOS may report as false after a drag.
- **Check:** turning Sound back on in the pause menu plays a chime.
- **Verification:** WebKit with iPhone emulation: after one tap the context is `running`, the session type is `playback` and the silent loop is playing; mute/unmute ran with no errors. `npm test` passes 33/33 and the build passes. Still to confirm on a real iPhone.
- **Confirmed on the iPhone:** sound works.

## Intro music
- **`Music.ts`:** a cosy loop synthesised with Web Audio, with no files. A plucked triangle melody, a soft bass on beats 1 and 3, chord strums on 2 and 4 and an off-beat shaker play over C – Am – F – G. It runs at 96 BPM, 8 bars ≈ 20 s.
- **Scheduling:** notes are scheduled 0.4 s ahead from the frame loop, so nothing runs while the tab is hidden. After a stall it skips ahead rather than playing a burst of notes.
- **Levels:** 1.3 during the intro, then it eases (time constant 0.8 s) to 0.45 under the game sounds. It follows the pause-menu Sound toggle.
- **Verification:**
  - An offline render of one loop peaks at 0.22, so there's no clipping.
  - Live in Chrome: level 1.3 during the intro and 0.45 after it.
  - A full playthrough finished (8:48) with no errors.
  - `npm test` passes 33/33.

## Settings gear and music toggle
- **Settings button:** the ⏸ button is now a gear, and its panel is called "Settings". It still pauses the game and has Resume, Sound and Reset progress.
- **Music: on/off:** a new toggle, saved as `cozy-taxi.music`. "Sound: off" still silences everything; the Music button is greyed out then.
- **Fresh start:** Reset progress and Replay switch Sound and Music back on (`sfx.resetSettings()`). A first visit already defaults to both on. Music begins on the first tap, because browsers block audio before a gesture.
- **Bug found while testing:** the game loop skipped the music update while paused, so the music stopped in the menu and the toggle only applied after Resume. Music now updates while paused too.
- **Verification:**
  - Chrome at 390×844: an old session with both muted → Reset → tap gives sound on, music on, level 1.3.
  - Music off in Settings sets the level to 0 at once.
  - Screenshots of the gear and the panel. No errors.

## README screenshots
- **Three new shots** of the current build, taken in Chrome at 390×844 @3× and saved at 780×1688 in `docs/screenshots/`:
  - the intro title over the town;
  - finding a passenger at the Market, with the pickup ring filling (second ride, so no intro text);
  - driving through the town square, with the route arrow, the "Mill · 75 m" badge, the 44 km/h gauge and the settings gear.
- They replace the two older `docs/look` images in the README, which predate the gauge and the gear.
