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
- The "Next AMR Fleet" pill moved out of the Amr component into
  `Hotspots.tsx` as `FleetPill` (scene-level anchor group following
  AMR-01 via `useFrame`): nested that deep, its portal never mounted at
  all in v1 — the pill was absent from the DOM in every headless run
  (and is not visible in the v1 overview screenshot either).
