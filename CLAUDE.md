# Project: Taxi Driver — Core-Loop Prototype

## Reference & Context
- Read `TaskAssignment_GamePrototyper_AI-2.pdf` in the project root for exact requirements, scoring weights, and gameplay constraints (note: `TaskAssignment_GamePrototyper_AI-2.pdf` is gitignored and must never be referenced as a public link).
- **Stack:** Vite + TypeScript + Three.js (mobile portrait 9:16 first, also playable on desktop).
- **3D Assets:** Blender MCP will be used in later milestones to generate lightweight low-poly `.glb` models.
- **Architecture:** Strict TypeScript, modular structure (`src/core/`, `src/entities/`, `src/game/`, `src/ui/`). Keep files concise (<250 lines). Use deterministic, custom arcade math (no heavy physics engine) to ensure 60 FPS and zero stuck states.

## Evaluation Priorities (Optimize Every Decision For)
1. **Feel (35%):** Snappy arcade driving (drift, weight transfer, camera spring, particles), responsive on-foot movement, juicy visual/audio feedback.
2. **Intro & Objectives (25%):** First input <15s, intro <60s, 10 sequenced measurable objectives (30–90s each, ~10–15 min total).
3. **Core Loop (20%):** Enter/exit cab with visual progress cue, passenger pickup, 3D route arrow, drop-off, fares + tips, spending cash on upgrades.
4. **Stability (10%):** Locked 60 FPS on mobile, clean state machine (no soft-locks), responsive resize.
5. **AI Workflow (10%):** Clean incremental Git milestones and documented AI pipeline (`AI_WORKFLOW.md`).

## Strict Execution Protocol (CRITICAL)
1. **ONE MILESTONE AT A TIME:** Never implement future milestones early.
2. **PLAN FIRST, THEN BUILD:** Briefly outline the file tree for the current milestone before writing code.
3. **STOP, VERIFY & SUGGEST COMMIT:** After completing a milestone, STOP immediately. Provide:
   - Exact command to run and test.
   - A concise `git commit` message following Conventional Commits (e.g., `feat(m1): ...`).
   - 2–3 targeted questions to tune the gameplay feel before moving on.
4. **UPDATE `AI_WORKFLOW.md`:** At the end of every milestone, add its key decisions, reverted ideas and verification notes to `AI_WORKFLOW.md`.

## Milestone Plan
- **M1** ✅ Portrait canvas, input, arcade driving
- **M2** ✅ On-foot player, enter/exit cab with progress ring
- **M3a** ✅ Passengers, pickup/drop-off, 3D route arrow, fares
- **M3b** ✅ Tips, spending cash, 2–3 upgrades
- **M4** ✅ Blender MCP low-poly `.glb` models (taxi, buildings, trees, passengers)
- **M5** ✅ Intro hook (<15 s first input, ≤60 s intro), 10 measured objectives (30–90 s each, ~10–15 min total) that teach the core loop, final UI
- **M6** Real-phone testing: stable fps, no stuck states, objective timings measured
