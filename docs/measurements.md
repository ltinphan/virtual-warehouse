# Measurements — Virtual Warehouse v3 (Photorealistic 4-Tier Fleet + 4-Way Shuttle + SimReady & Fuel)

Measured 2026-12-04 on the Ubuntu 24.04 devbox VM (no GPU) with headless
Chromium 1255 + SwiftShader (`npm run measure`, `npm run verify:v2`,
`npm run verify:v11`).

## v3 Bundle & 3D Asset Payload

| Artifact | Raw | Gzip / Compressed |
|---|---|---|
| App code (`dist/assets/index-*.js`) | 102.75 kB | 29.97 kB gzip |
| `vendor-three-*.js` (Three.js + GLTF/KTX2/Meshopt) | 894.66 kB | 237.52 kB gzip |
| `vendor-r3f-*.js` (R3F + drei + React 19 + Zustand) | 402.18 kB | 126.20 kB gzip |
| CSS + Rolldown runtime | 10.68 kB | 2.89 kB gzip |
| BasisU KTX2 transcoder (`basis_transcoder.{js,wasm}`) | 584.85 kB | ~265 kB gzip (loaded on demand for SimReady `.glb`) |
| 7 Blender `.glb` kit modules (`public/models/kit/*.glb`) | 100,504 B (`98.15 KiB`) | Meshopt + quantized |
| 4 Articulated Robot `.glb` models (`public/models/robots/*.glb`) | 745,284 B (`727.82 KiB`) | Meshopt + quantized |
| 3 OpenRobotics Gazebo Fuel `.glb` models (`public/models/fuel/*.glb`) | 994,680 B (`971.37 KiB`) | Meshopt + quantized (skipped on `Low`) |
| 24 NVIDIA SimReady `.glb` models (`public/models/simready/*.glb`) | 4,190,632 B (`4.00 MiB`) | Meshopt + KTX2 (skipped on `Low`) |

## v3 Headless (SwiftShader) — NOT representative of real GPUs

| Quality | Viewport | First frame | FPS (avg/min/max) | Draw calls | Triangles | Console errors |
|---|---|---|---|---|---|---|
| High | 1280×800 | 676 ms | 1 / 0 / 4 | 976 | ~332.0k | 0 |
| Low | 800×500 | 647 ms | 2 / 1 / 2 | 620 | ~107.2k | 0 |

## v3 End-to-End Verification (`npm run verify:v2` — 26/26 PASS & `npm run verify:v11` — 18/18 PASS)

- Headless sim collision guard wired into `verify:v2` as check 26 (`scripts/collision-check.mjs`, 900 s sim): 0 hard collisions, 12 known AMR divert contacts (max depth 0.062 m, bounded by assertion), fork plate clearance +0.032 m, tray drop 0.000 m, pod-vs-beam clearance +0.027 m.

- Zero forbidden vendor branding (`Next Robotics`, `FindW`, `HaiPort`, `HaiPick`, `HAI Robotics`, `SYNCDOT`) across document title, EN & VI DOM, `src/`, `tools/`, `cad/`, `README.md`, `THIRD_PARTY_NOTICES.md`, and `src/sim/generated-layout.json`.
- All 36 mounted High-tier `.glb` assets (`5` Blender kits + `4` sculpted articulated robots + `3` OpenRobotics Gazebo Fuel + `24` NVIDIA SimReady LOD3) decode with `0` errors.
- 4-tier 14-unit fleet (`6 ACR + 4 Latent AMR + 2 Forklift AGV + 2 4-Way Shuttle`) verified live, including 300 s dual-shuttle Vertical Lifter arbitration (`SHL-01: +12`, `SHL-02: +14` transfers with zero deadlock), direct 3D shuttle selection through the Block C hitbox, and accurate `1,728 bays` storage capacity KPI (`1,536` ACR rack bays + `192` usable Block C pallet slots excluding the X cross-aisle).
- All 18 `v1.1` interaction regression checks (`npm run verify:v11`, updated to 10 pills & 7 tour stops) pass with `0` errors.

---

# Measurements — Virtual Warehouse v2 (1:1 CAD + Blender + SimReady Twin)

Measured 2026-12-03/04 on the Ubuntu 24.04 devbox VM (no GPU) with headless
Chromium 1255 + SwiftShader (`npm run measure`, `npm run verify:v2`).

## Bundle & 3D Asset Payload

| Artifact | Raw | Gzip / Compressed |
|---|---|---|
| App code (`dist/assets/index-*.js`) | 81.33 kB | 25.01 kB gzip |
| `vendor-three-*.js` (Three.js + GLTF/KTX2/Meshopt) | 894.66 kB | 237.52 kB gzip |
| `vendor-r3f-*.js` (R3F + drei + React 19 + Zustand) | 402.18 kB | 126.20 kB gzip |
| CSS + Rolldown runtime | 10.62 kB | 2.88 kB gzip |
| BasisU KTX2 transcoder (`basis_transcoder.{js,wasm}`) | 584.85 kB | ~265 kB gzip (loaded on demand for SimReady `.glb`) |
| 7 Blender `.glb` kit modules (`public/models/kit/*.glb`) | 100.50 kB (`98.1 KiB`) | Meshopt + quantized |
| 3 NVIDIA SimReady `.glb` models (`public/models/simready/*.glb`) | 1,242.70 kB (`1.21 MiB`) | Meshopt + KTX2 (skipped on `Low` tier) |

## Headless (SwiftShader) — NOT representative of real GPUs

| Quality | Viewport | First frame | FPS (avg/min/max) | Draw calls | Triangles | Console errors |
|---|---|---|---|---|---|---|
| High | 1280×800 | 1,051 ms | 2 / 1 / 4 | 1,107 | ~201.5k | 0 |
| Low | 800×500 | 705 ms | 2 / 1 / 2 | 588 | ~88.1k | 0 |

**Note on real-hardware FPS:** As in v1 / v1.1 / v1.2, all numbers above were
captured under software rasterization (`SwiftShader`), which is CPU fill-rate
bound on ACES + PMREM IBL shaders; **60 FPS on real laptop/mobile GPU hardware
is NOT claimed from headless runs** and should be read directly from the live
top-right FPS chip on target hardware. Hardware-independent budgets (~201.5k
triangles / ~1,107 calls on High with all 7 beveled Blender kits + 3 SimReady
models + 2048 shadow map; ~88.1k triangles / 588 calls on Low with shadows &
SimReady high-poly meshes disabled) remain well within standard WebGL2 budgets,
and time-to-first-frame (`705–1,051 ms`, set via `window.__vwFirstFrameMs` in
`src/scene/StatsProbe.tsx`) stays comfortably below 2 s.

## End-to-End Verification (`npm run verify:v2` — 21/21 PASS & `npm run verify:v11` — 18/18 PASS)

- Zero forbidden vendor branding (`Next Robotics`, `FindW`, `HaiPort`,
  `HaiPick`, `HAI Robotics`) across document title, EN & VI DOM, and
  `src/sim/generated-layout.json`.
- All 7 Blender `.glb` kits + 3 NVIDIA SimReady `.glb` models decode with 0
  errors.
- Substepped `sim.tick` (`50 ms` max substep) preserves 100% of `2×` scaled
  simulation delta (`0.4200 s` for a `0.42 s` request).
- ACR 2-stage telescopic fork reaches `1.70 m` (`|row.z - aisle.z|`) directly
  into the `1.45 m` deep 8-level ASRS rack row.
- Non-destructive `npm run pipeline:3d` (`tools/blender_export_sync.py`)
  preserves `blender/virtual_warehouse_master.blend` byte-for-byte while
  syncing edited `.glb` kits and live `SIM_MARKERS` to Web.
- All 18 `v1.1` interaction regression checks (`npm run verify:v11`: label
  pills, 3D robot & rack geometry raycasts, 5 camera presets, guided tour
  manual & 6 s auto-advance, deep-links, `Esc` dismiss) pass with `0` errors.

---

# Measurements — Virtual Warehouse v1

Measured 2026-12-02 on the Muse VM (4 shared vCPU, 8 GB RAM, no GPU) with
headless Chromium 1243 + SwiftShader (software rendering), `npm run measure`.

## Headless (SwiftShader) — NOT representative of real GPUs

| Quality | Viewport | First frame | FPS (avg/min/max) | Draw calls | Triangles | Console errors |
|---|---|---|---|---|---|---|
| High | 1280×800 | 511–772 ms | 1 / 1 / 2 | 298–382 | ~34–36k | 0 |
| Low | 800×500 | 638 ms | 4 / 4 / 4 | 125 | ~13.2k | 0 |
| Low | 480×300 | 544 ms | 7 / 6 / 7 | 125 | ~13.2k | 0 |

FPS scales with pixel count (1 → 4 → 7 as the viewport shrinks), which
means the bottleneck here is SwiftShader's software rasterizer (fill-rate),
not scene complexity. A real GPU — even an integrated one — renders 34k
triangles and ~300 draw calls at 60 FPS without effort; the numbers above
say nothing about real-hardware frame rate except that the scene is light.

**The 60 FPS target is therefore NOT verified on real hardware.** It needs
one run on a real laptop/phone GPU (open the built site, read the FPS chip
in the top-right corner). The scene budget (draw calls, triangles, bundle)
is the hardware-independent evidence, and it is comfortably inside what
integrated GPUs sustain at 60 FPS.

## Hardware-independent numbers (these are what matter)

- Bundle: `dist/assets/index-*.js` 1,184 kB (324.9 kB gzip); CSS 3.7 kB.
  Single chunk — three.js dominates; code-splitting is a known follow-up.
- Draw calls: ~300 High (incl. shadow pass) / ~125 Low. Triangles: ~34k
  High / ~13k Low. One InstancedMesh for all totes, one for all rack
  frames; everything else is low-poly procedural boxes/cylinders.
- Time to first rendered frame: 511–772 ms on localhost (target < 2 s: met).
- `npm run build` (tsc --noEmit + vite build): green. No console errors.
- Screenshots: `scripts/shot-overview-high.png`, `scripts/shot-front-high.png`,
  `scripts/shot-panel-robot.png`, `scripts/shot-panel-rack.png`.

## What was verified by clicking / deep-link

- Front preset button (Playwright click) → camera flies to the front view.
- `?select=AMR-01` → robot panel: Working, "Picking at Rack B2", 92%,
  1.3 m/s, A loop, battery bar. `?select=rack:A1` → rack panel: 42/96
  totes, 44% fill, 4 levels, 26 m.
- Label toggle and guided tour use the same code paths as the verified
  preset/label rendering but were not separately click-tested headless.

## Known limits

- `npx playwright install chromium` (v1255) fails to download in this VM;
  measurement uses the Chromium 1243 already on disk via `CHROMIUM_PATH`.
- The `measure` script used to leave a stray `vite preview` process behind;
  fixed by killing the spawned process group (verified: ports free after run).

---

# Measurements — Virtual Warehouse v1.2

Measured 2026-12-03 on the same Muse VM, same headless Chromium 1243 +
SwiftShader. `npm run build` green; `npm run verify:v11` green (18/18);
`node scripts/shot-v12.mjs` screenshots in `scripts/shot-v12-*.png`.

## What changed in v1.2

**De-branded (owner feedback 2026-12-03: remove Next Robotics entirely):**
header is now just "Virtual Warehouse", trailer sides are plain white with
ribs (no text), robot panel says "AMR" / "AMR-500", station panel has no
brand suffix, hotspot pill is "AMR Fleet", `index.html` title/meta,
`package.json` description, README and docs neutralised. No replacement
brand was invented. A repo-wide grep for `Next|NEXT|Robotics` now only
matches the generic "Next stop" tour button, `tourNext`, and the HAI
clean-room attribution in the README.

**Realism overhaul (owner feedback: the demo "nhìn không thật gì cả"):**
- Lighting: ACES tone mapping (exposure 1.05), PMREM `RoomEnvironment`
  image-based lighting (`scene.environmentIntensity` 0.55), warm key
  directional (2.1, PCFSoft shadows, tuned bias/normalBias), hemisphere
  0.5, two warm spotlights over dock/racks (High/Medium only — skipped on
  Low for weak GPUs), subtle fog (85–230). The flat ambient wash is gone.
- Procedural canvas textures (`src/scene/textures.ts`, no external assets):
  concrete floor (speckle, stains, tyre scuffs, expansion joints),
  wall panels with seams + floor grime, numbered sectional dock doors
  (number high on the door so it shows above a backed-in trailer),
  ribbed trailer sides, trailer rear doors with hinges/handles and a
  red/white conspicuity strip, cardboard with tape.
- Geometry: steel columns + open roof trusses + rows of emissive ceiling
  light panels (`src/scene/Structure.tsx`, all instanced); totes in a muted
  palette with darker lids (merged body+lid geometry, one InstancedMesh)
  and safety-yellow rack end protectors; numbered dock doors with rubber
  bumpers and leveler plates; trucks with cab + hood, tilted glossy
  windshield, side windows, grille, bumper, emissive headlights, mirrors,
  chassis rail, landing gear, hubcapped wheels; shrink-wrapped pallet
  stacks; floor markings extended (walkway edge lines, zebra crossings,
  dashed staging zones, keep-clear hatch at the chargers); AMRs with
  front bumper, safety-yellow stripe, lidar mast + spinning turret with
  emissive ring, pulsing amber beacon.
- Composition: lower, more eye-level default camera (Overview [40,30,48],
  was [46,42,54]) and lower tour stops / Front preset.
- Tour timer: no change needed — the App effect already restarts the 6 s
  interval on every stop change, so a manual Next already gets a full 6 s.

## Bundle — v1.1 vs v1.2

| Chunk | v1.1 | v1.2 |
|---|---|---|
| App code (`index-*.js`) | 30.1 kB, 9.6 kB gzip | 43.6 kB, 13.0 kB gzip |
| `vendor-three-*.js` | 756.7 kB, 191.3 kB gzip | 762.9 kB, 193.0 kB gzip |
| `vendor-r3f-*.js` | 402.2 kB, 126.2 kB gzip | 402.2 kB, 126.2 kB gzip |
| Runtime + CSS | runtime 0.8 kB, CSS 4.9 kB | runtime 0.8 kB, CSS 5.0 kB |
| **Total JS** | **~1,190 kB / ~327.6 kB gzip** | **~1,209 kB / ~332.2 kB gzip** |

+~19 kB total (+13.5 kB app code: textures/structure/dock detail;
+6 kB three: RoomEnvironment + BufferGeometryUtils).

## Headless (SwiftShader) — NOT representative of real GPUs

| Quality | Viewport | First frame | FPS (avg/min/max) | Draw calls | Triangles | Console errors |
|---|---|---|---|---|---|---|
| High | 1280×800 | 606 ms | 1 / 1 / 3 | 528 | ~52.9k | 0 |
| Low | 800×500 | 526 ms | 4 / 3 / 4 | 258 | ~21.9k | 0 |

v1.1 for comparison: High 2 FPS / 393 calls / ~36.1k tris; Low 10 FPS /
219 calls / ~15.5k tris. Headless FPS dropped (2→1 High, 10→3–4 Low):
SwiftShader is fill-rate bound and the new per-fragment work (IBL env-map
sampling on every material, canvas textures, 2 spotlights on High/Medium)
costs software rasterizer time — the same scene got heavier per pixel, not
per draw call. Draw calls (+135 High, +39 Low) and triangles (+17k High,
+6k Low) are the hardware-independent numbers, and 53k triangles / ~530
calls is still comfortably inside what integrated GPUs sustain at 60 FPS —
**but 60 FPS on real hardware is still NOT verified**; the in-app FPS chip
shows the live number on real hardware.

## Click verification — 18/18

`npm run verify:v11` green after the v1.2 changes. Two test updates were
needed (product behaviour was correct in both cases):
- Rack geometry click now targets the TOP of rack A1
  (`__vwProject(-38, 6.5, -19.5)`): from the lower v1.2 Overview camera a
  ray to A1's mid-height passes through A2's hit box first, so the old
  point opened A2's panel. The raycast itself is correct (nearest rack
  wins).
- Tour checks split into two phases: manual nav (Next/Previous/dots/stop)
  runs with the auto-advance disabled via a new `?tourManual=1` URL param
  (test hook in `src/sim/store.ts` / `src/App.tsx` — the 6 s interval is
  simply not created), because a single Playwright click on this 1–4 FPS
  headless page can take longer than the 6 s timer, so the timer fired
  between the click and the read (first run: 13/17, then 15/17, then
  14/17 — all failures were the timer, never the nav). Auto-advance is
  verified separately on a plain load (starts 1/5, +6.5 s → 2/5). The
  check count went 17 → 18 (the auto-advance start is now its own check).
  The product tour itself was never broken: the interval already
  restarted on every stop change, so a manual Next already gets a full
  6 s — confirmed by a timing diagnostic (`scripts/tour-diag.mjs`, deleted
  after use).

## Known limits

- The v1.2 overview still shows the open truss grid from above (no solid
  ceiling, by design — the Overview camera sits above the hall). From eye
  level the trusses read as a real ceiling; from above they are thin
  members and mostly see-through.
- A backed-in truck hides the lower half of its dock door; the door number
  is therefore stencilled high on the door so it shows above the trailer.
- `npx playwright install chromium` still fails in this VM; all headless
  work uses the Chromium 1243 already on disk.

---

# Measurements — Virtual Warehouse v1.1

Measured 2026-12-02/03 on the same Muse VM, same headless Chromium 1243 +
SwiftShader. `npm run build` green; `node scripts/verify-v11.mjs` green.

## What changed in v1.1

- Docked side panel (right): robot (status/task/battery/speed/route/uptime,
  model), rack (capacity/fill/stored units/levels/length), station
  (throughput/queue/processed, simulated live values). Opens by clicking
  the object, its hotspot label, or a `?select=` deep link
  (`AMR-01`, `rack:A1`, `station:WS1`); closable via × or Esc.
- "Video Guide" is now a scripted 5-stop tour (Overview → Rack blocks →
  Loading dock → Workstations → AMR fleet): camera flight + one-line
  caption per stop, auto-advance every 6 s, Prev/Next, progress dots, exit.
- Hotspot labels are clickable; robot hit target enlarged to an invisible
  2.2 × 1.8 × 2.6 m box around each AMR (was: the small body meshes).
- Bundle split with Rolldown `advancedChunks` (see below).
- Test hooks: `window.__vwProject(x,y,z)` and `window.__vwRobots`
  (screen positions) for deterministic click tests
  (`src/scene/DebugProbe.tsx`).

## Bundle — split (old vs new)

| Chunk | v1 (single chunk) | v1.1 |
|---|---|---|
| App code (`index-*.js`) | 1,184 kB total, 324.9 kB gzip | 30.1 kB, 9.6 kB gzip |
| `vendor-three-*.js` (three + three-stdlib) | — (inside the single chunk) | 756.7 kB, 191.3 kB gzip |
| `vendor-r3f-*.js` (fiber + drei + react) | — | 402.2 kB, 126.2 kB gzip |
| Runtime + CSS | CSS 3.7 kB | runtime 0.8 kB, CSS 4.9 kB |
| **Total JS** | **1,184 kB / 324.9 kB gzip** | **~1,190 kB / ~327.6 kB gzip** |

Total size is unchanged (same code, +~6 kB chunk overhead); the win is
caching: app-only deploys no longer invalidate the 1.16 MB vendor chunks.
Note: plain `manualChunks` did NOT split under Vite 8/Rolldown (everything
collapsed into one `vendor-r3f` chunk); the Rolldown-native
`advancedChunks` groups in `vite.config.ts` are what actually split it.

## Headless (SwiftShader) — NOT representative of real GPUs

| Quality | Viewport | First frame | FPS (avg/min/max) | Draw calls | Triangles | Console errors |
|---|---|---|---|---|---|---|
| High | 1280×800 | 396 ms, 290 ms (2 runs) | 2 / 2 / 3 | 393 | ~36.1k | 0 |
| Low | 800×500 | 371 ms, 247 ms (2 runs) | 10 / 9 / 11 | 219 | ~15.5k | 0 |

First frame improved vs v1 (511–772 ms → 247–396 ms). FPS is still
SwiftShader-bound (2 high / 10 low) and says nothing about real hardware —
**60 FPS on a real laptop/phone GPU is still NOT verified**; the in-app
FPS chip shows the live number on real hardware.

Draw-call note: High went 298–382 (v1) → 393 — exactly the +11 new
invisible hit-box meshes (8 robots + 3 stations). Low went 125 (v1 table)
→ 219, reproducible across runs. A mesh count of the scene by construction
gives ~216 (floor 1 + markings 4 + walls 2 + racks 8 + dock ~64 +
stations ~65 + robots 72), so 219 is the honest full-scene number; the v1
low figure of 125 was most likely frustum-culling variance at sample time
(a close-up tour stop measured just 53 calls — culling swings the number
a lot). The v1 result files were overwritten by the v1.1 runs, so the v1
low figure cannot be re-checked retroactively.

## Click verification — 17/17, three consecutive runs

`node scripts/verify-v11.mjs` (also `npm run verify:v11`), each run
17/17 PASS, 0 page/console errors, run 3 times in a row:

- Label click "Rack Block A" → Rack A1 panel; × closes it.
- Robot geometry click (hit box) → robot panel (AMR-01 at 507–508,324).
- Rack geometry click (projected coords) → Rack A1 panel.
- Label click "Inbound Station" → station panel.
- Label toggle: 7 pills → 0 → 7.
- All 5 preset buttons click without error.
- Tour: starts 1/5, Next → 2/5, Previous → 1/5, auto-advances after 6 s,
  dot jumps to 5/5, Stop tour closes it.
- Deep links `?select=station:WS2` / `AMR-03` / `rack:B2` open the right panel.
- Esc closes the panel.
- Screenshots: `scripts/shot-v11-panel-label.png`,
  `scripts/shot-v11-panel-robot-click.png`, `scripts/shot-v11-tour.png`,
  `scripts/shot-v11-front.png`.

## Two bugs found and fixed in v1.1

**1. Label click did nothing (live-demo finding, 2026-12-03).**
Root cause: v1's `.vw-pill` CSS had `pointer-events: none`, so clicks fell
through to the canvas and missed. Fixed by making mapped pills
`pointer-events: auto` + clickable (`src/scene/Hotspots.tsx`,
`src/index.css`). Verified by a real Playwright DOM click on the pill.

**2. One hotspot pill randomly missing from the DOM (pre-existing v1 bug,
found while fixing #1).** At load, only 6 of 7 pills were in the DOM, a
different one each run; the missing portal's `el` was present but empty.
Root cause (traced by instrumenting drei Html 10.7.9): drei Html's default
portal target switches from the canvas parent to `events.connected`
shortly after mount, and during that switch one portal's React root
randomly never renders (empty `el`). Also, unmounting all Html portals at
once on label toggle threw `NotFoundError: removeChild` from drei's
portal cleanup. Fixes:
- All pills render into a fixed portal layer (`src/sim/portal.ts`,
  `<div class="vw-pill-layer">` rendered by App before the Canvas, passed
  as drei Html's `portal` prop) — the target never switches, every portal
  mounts exactly once. Verified: 7/7 pills in all three verify runs.
- Labels hide via CSS (`display: none`) instead of unmounting the Html
  portals — the `removeChild` error is gone (0 console errors in all runs).
- The "AMR Fleet" pill moved out of the Amr component into
  `Hotspots.tsx` as `FleetPill` (scene-level anchor group following
  AMR-01 via `useFrame`): nested that deep, its portal never mounted at
  all in v1 — the pill was absent from the DOM in every headless run
  (and is not visible in the v1 overview screenshot either).
