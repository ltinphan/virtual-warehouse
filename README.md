# Virtual Warehouse

Interactive 3D virtual warehouse with autonomous mobile robots, built with
Vite + React 19 + TypeScript + React Three Fiber + three.js.

Clean-room rebuild **inspired by the virtual-warehouse concept** (an
interactive 3D warehouse you can orbit, with robots moving inside). No code,
3D model, texture, text or logo was taken from HAI Robotics or any other
vendor — all geometry is procedural and original, all textures are
canvas-generated, and the robots are generic AMRs.

## What it shows

- Warehouse hall with a stained concrete floor, wall panels, steel columns
  and roof trusses, rows of emissive ceiling light panels, warm key light
  with soft shadows, and a PMREM room environment for PBR reflections.
- Two rack blocks (6 rows × 4 levels) with instanced totes in muted colours
  with lids, painted-steel frames and safety-yellow end protectors.
- Loading dock with 5 numbered sectional doors, bumpers and levelers, 5
  white box trucks (plain trailers, no livery) and shrink-wrapped pallets.
- Workstation row: Inbound / Outbound / Packing stations, a U-shaped
  conveyor and a loop conveyor with moving parcels, 2 charging pads.
- 8 AMRs driving one-way loop routes (they never pass through each other),
  with battery drain, trips to the charger, and charging.
- Orbit + zoom + pan, preset views (Overview / Front / Left / Right / Back)
  with smooth camera flights, blue pill hotspot labels (toggleable,
  clickable), a 5-stop guided tour ("Video Guide") with captions and
  Prev/Next/dots/auto-advance, and a docked side panel — click a robot,
  rack or station (or its label, or a `?select=` deep link) for live info:
  robot status/task/battery/speed/route/uptime, rack fill/stored units,
  station throughput/queue.
- Live FPS / draw-call / triangle readout and High/Medium/Low quality tiers
  (pixel ratio, shadows, tote count) for integrated GPUs and phones.

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build into dist/
npm run preview  # serve the production build on :4173
npm run verify:v11  # headless Playwright click checks (panels, labels, tour)
```

## Measure performance

```sh
npm run measure                   # builds, serves, loads the page headless,
                                  # samples FPS/draw calls/triangles, screenshots
```

Uses the Chromium already on disk (rev 1243) — `npx playwright install
chromium` fails to download in this VM; override with `CHROMIUM_PATH` if
your Chromium lives elsewhere. `MEASURE_QUALITY=low MEASURE_VP=800x500`
measures a different tier/viewport.

Measured on this machine (see `docs/measurements.md` when present): the
script prints FPS, draw calls, triangles, bundle size and time to first
render. Target: 60 FPS on an ordinary laptop, first render under 2 s on
localhost.

## Stack notes

- Same major versions as `ltinphan/env-twin` (React 19, R3F 9, three 0.187,
  Vite 8, zustand 5) so code and patterns can move between the two repos.
- Simulation is a 100 ms tick in plain TypeScript (`src/sim/engine.ts`);
  no Rust/WASM in v1 — the scene is light enough that the render loop, not
  the sim, is the bottleneck.
- Performance comes from instancing (one draw call for all ~1,200 totes and
  one for all rack frames), procedural low-poly geometry (no downloaded
  models), capped pixel ratio, and quality tiers that cut shadows and tote
  count on weak GPUs.
- Bundle is split with Rolldown `advancedChunks`: app code (~44 kB) separate
  from `vendor-three` (~763 kB) and `vendor-r3f` (~402 kB), so app-only
  deploys don't invalidate the vendor chunks.
- Hotspot pills render through drei Html into a fixed portal layer
  (`src/sim/portal.ts`, rendered by App before the Canvas) — drei Html's
  default portal target switches mid-mount and randomly drops one portal;
  the fixed layer mounts every portal exactly once (see
  `docs/measurements.md`, v1.1 notes).

## Layout

- `src/sim/layout.ts` — hall dimensions, racks, stations, loops, presets,
  tour stops.
- `src/sim/engine.ts` — AMR simulation (loops, battery, charging).
- `src/sim/store.ts` — UI state (quality, labels, selection, camera, stats,
  tour).
- `src/sim/portal.ts` — stable DOM target for the hotspot pills.
- `src/scene/` — WarehouseScene, Racks, Dock, Stations, Amrs, Hotspots,
  CameraRig, StatsProbe, DebugProbe (screen-projection test hooks).
- `src/ui/Hud.tsx` — top bar, view presets, side panel, tour bar, stats chip.
- `scripts/measure.mjs` — headless FPS/draw-call measurement with Playwright.
- `scripts/verify-v11.mjs` — headless click checks (18 checks: panels,
  labels, tour manual nav with `?tourManual=1`, tour auto-advance).
- `scripts/shot-v12.mjs` — v1.2 screenshots (overview, dock close-up,
  rack close-up via the `__vwFlyTo` test hook).
