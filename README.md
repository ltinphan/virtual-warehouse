# Virtual Warehouse — Next Robotics

Interactive 3D virtual warehouse with autonomous mobile robots, built with
Vite + React 19 + TypeScript + React Three Fiber + three.js.

Clean-room rebuild **inspired by the virtual-warehouse concept** (an
interactive 3D warehouse you can orbit, with robots moving inside). No code,
3D model, texture, text or logo was taken from HAI Robotics or any other
vendor — all geometry is procedural, all branding is Next Robotics / FindW,
and the robots are Next Robotics AMRs.

## What it shows

- Bright warehouse hall: light-grey floor, white walls, soft shadows.
- Two rack blocks (6 rows × 4 levels) with instanced tote boxes.
- Loading dock with 5 white box trucks (Next Robotics livery) and pallets.
- Workstation row: Inbound / Outbound / Packing stations, a U-shaped
  conveyor and a loop conveyor with moving parcels, 2 charging pads.
- 8 AMRs driving one-way loop routes (they never pass through each other),
  with battery drain, trips to the charger, and charging.
- Orbit + zoom + pan, preset views (Overview / Front / Left / Right / Back)
  with smooth camera flights, blue pill hotspot labels (toggleable),
  a guided-tour mode, click a robot or rack for its live info panel.
- Live FPS / draw-call / triangle readout and High/Medium/Low quality tiers
  (pixel ratio, shadows, tote count) for integrated GPUs and phones.

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build into dist/
npm run preview  # serve the production build on :4173
```

## Measure performance

```sh
npx playwright install chromium   # once
npm run measure                   # builds, serves, loads the page headless,
                                  # samples FPS/draw calls/triangles, screenshots
```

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

## Layout

- `src/sim/layout.ts` — hall dimensions, racks, stations, loops, presets.
- `src/sim/engine.ts` — AMR simulation (loops, battery, charging).
- `src/sim/store.ts` — UI state (quality, labels, selection, camera, stats).
- `src/scene/` — WarehouseScene, Racks, Dock, Stations, Amrs, Hotspots,
  CameraRig, StatsProbe.
- `src/ui/Hud.tsx` — top bar, view presets, info panel, stats chip.
- `scripts/measure.mjs` — headless FPS/draw-call measurement with Playwright.
