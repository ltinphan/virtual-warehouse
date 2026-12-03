# Virtual Warehouse — Automated 3D ASRS Simulation

Interactive 3D Automated Storage & Retrieval System (ASRS) virtual warehouse built with **Vite 8 + React 19 + TypeScript + React Three Fiber + Three.js + Zustand**.

Clean-room rebuild **inspired by the virtual-warehouse concept** (an interactive 3D warehouse you can orbit, with robots moving inside). All simulation logic, spatial coordinates, UI components, and articulated robot assemblies are authored from scratch, combined with **NVIDIA SimReady CC-BY-4.0** 3D equipment models (`forklift.glb`, `small_amr.glb`, `robot_arm.glb`, `pallet_jack.glb`) — see [3D Asset Attribution](#3d-asset-attribution). No code, 3D model, texture, text or logo was taken from HAI Robotics or any other vendor, and the demo carries no vendor branding.

## Key Features (v2.0)

- **High-Bay ASRS Storage (6 Levels · 8.4 m)**:
  - Two storage blocks (`A1–A4` and `B1–B4`, 8 rows × 6 levels × 24 bays) holding mixed industrial plastic totes and corrugated cartons rendered via `InstancedMesh`.
  - Multi-tote vertical transfer buffer frames at aisle ends.
- **3-Tier Collaborative Fleet (12 Autonomous Units)**:
  - **6 Telescopic Case-Handling Robots (`ACR-01..06`)**: 8.2 m twin-mast ACRs operating in dedicated narrow aisles with discrete state-machine choreography (`toBay` → `lifting` → `extending` telescopic fork → `retracting` → `lowering` into 4-slot onboard buffer trays → `toTransfer` → `unloading`).
  - **4 Shuttle AMRs (`AMR-01..04`)**: Low-profile SimReady AMRs transporting totes on one-way floor loops between loader/buffer ports and picking/outbound stations, with automatic inductive charging.
  - **2 Autonomous Counterbalance Forklifts (`FLT-01..02`)**: SimReady forklifts shuttling palletized cargo between the 5 freight dock bays and pallet staging lanes.
- **4 Specialized Functional Zones**:
  1. **Inbound Station (`WS1`)**: Automated multi-tote vertical loader/unloader tower with perimeter safety fencing.
  2. **U-Shaped Picking Station (`WS3`)**: Ergonomic Goods-to-Person U-conveyor with Pick-to-Light overhead gantry and 12-cubby order put-wall.
  3. **Outbound Station (`WS2`)**: High-volume loop conveyor with barcode/vision scanner gantry and an animated SimReady industrial robotic arm packing cell.
  4. **Pallet Staging & 5-Bay Freight Dock (`WS4`)**: Brandless freight trailers, pallet staging lanes, and SimReady low-profile pallet jacks.
- **WES / ESS Showroom HUD**:
  - Live WES telemetry strip (`Picks/hr`, `Active orders`, `Storage density`, `Active fleet`) + interactive **Peak Wave** order surge dispatch.
  - Simulation speed control (`Pause`, `0.5×`, `1×`, `2×`) and rendering quality tiers (`High`, `Med`, `Low`).
  - **Interactive 2D Live ESS Minimap** (collapsible SVG radar; click any robot, rack, or station to inspect).
  - **Follow Camera** mode inside the robot inspection panel + 5 camera presets + 5 zone quick-jumps + 6-stop **Video Guide** tour.
  - Instant **EN | VI** bilingual toggle.
- **Realism (v1.2)**: warehouse hall with a stained concrete floor, wall panels, steel columns and roof trusses, rows of emissive ceiling light panels, warm key light with soft shadows, and a PMREM room environment for PBR reflections. Instanced totes in muted colours with lids, painted-steel rack frames and safety-yellow base guards. Loading dock with 5 numbered sectional doors, bumpers and levelers, 5 detailed white box trucks (plain trailers, no livery) and shrink-wrapped pallets. Floor markings: lane lines, pedestrian walkway with crosswalks, staging zones and keep-clear hatching in front of the charging pads.
- Orbit + zoom + pan, preset views (Overview / Front / Left / Right / Back) with smooth camera flights, blue pill hotspot labels (toggleable, clickable), a 6-stop guided tour ("Video Guide") with captions and Prev/Next/dots/auto-advance, and a docked side panel — click a robot, rack or station (or its label, or a `?select=` deep link) for live info: robot status/task/battery/speed/route/uptime, rack fill/stored units, station throughput/queue.
- Live FPS / draw-call / triangle readout and High/Medium/Low quality tiers (pixel ratio, shadows, tote count) for integrated GPUs and phones.

## Run & Verify

```sh
npm install
npm run dev         # local dev server
npm run build       # tsc --noEmit + Vite production build
npm run preview     # serve production build on :4173
npm run verify:v2   # headless Playwright verification suite (17 checks)
npm run verify:v11  # headless click checks (panels, labels, tour)
npm run measure     # headless FPS/draw-call measurement + screenshots
```

`measure` uses the Chromium already on disk (rev 1243) — `npx playwright install chromium` fails to download in this VM; override with `CHROMIUM_PATH` if your Chromium lives elsewhere. `MEASURE_QUALITY=low MEASURE_VP=800x500` measures a different tier/viewport.

Measured on this machine (see `docs/measurements.md` when present): the script prints FPS, draw calls, triangles, bundle size and time to first render. Target: 60 FPS on an ordinary laptop, first render under 2 s on localhost.

## 3D Asset Attribution

The following 3D models in `public/models/simready/` are sourced from **NVIDIA SimReady Assets** — the official NVIDIA SimReady catalog on Hugging Face: <https://huggingface.co/datasets/nvidia/simready-assets> (converted via `codepawl/simready-glb` LOD3) under **Creative Commons Attribution 4.0 International (CC-BY-4.0)** — license text: <https://creativecommons.org/licenses/by/4.0/>:

- `forklift.glb` — `vehicle_forklift_blue_a01` (NVIDIA SimReady)
- `robot_arm.glb` — `robotic_system_arm_b01` (NVIDIA SimReady)
- `pallet_jack.glb` — `palletJack_lowProfile_a01` (NVIDIA SimReady)
- `small_amr.glb` — `robotics_small_bot_a01` (NVIDIA SimReady)

Attribution is also recorded in `NOTICE` at the repository root. All other geometry in this project is procedural and original, and all textures are canvas-generated.

## Stack notes

- Same major versions as `ltinphan/env-twin` (React 19, R3F 9, three 0.187, Vite 8, zustand 5) so code and patterns can move between the two repos.
- Simulation is a 100 ms tick in plain TypeScript (`src/sim/engine.ts`); no Rust/WASM in v2 — the scene is light enough that the render loop, not the sim, is the bottleneck.
- Performance comes from instancing (one draw call for all ~1,200 totes and one for all rack frames), procedural low-poly geometry (no downloaded models beyond the four SimReady GLBs), capped pixel ratio, and quality tiers that cut shadows and tote count on weak GPUs.
- Bundle is split with Rolldown `advancedChunks`: app code (~44 kB) separate from `vendor-three` (~763 kB) and `vendor-r3f` (~402 kB), so app-only deploys don't invalidate the vendor chunks.
- Hotspot pills render through drei Html into a fixed portal layer (`src/sim/portal.ts`, rendered by App before the Canvas) — drei Html's default portal target switches mid-mount and randomly drops one portal; the fixed layer mounts every portal exactly once (see `docs/measurements.md`, v1.1 notes).

## Layout

- `src/sim/layout.ts` — hall dimensions, racks, stations, loops, presets, tour stops.
- `src/sim/engine.ts` — ASRS simulation (ACR state machine, AMR loops, forklifts, battery, charging).
- `src/sim/store.ts` — UI state (quality, labels, selection, camera, stats, tour, language).
- `src/sim/portal.ts` — stable DOM target for the hotspot pills.
- `src/sim/i18n.ts` — EN/VI strings.
- `src/scene/` — WarehouseScene, Structure, Racks, Dock, Stations, Amrs, Hotspots, SimReadyModels, CameraRig, StatsProbe, DebugProbe (screen-projection test hooks).
- `src/ui/Hud.tsx` — top bar, view presets, side panel, tour bar, stats chip, WES telemetry.
- `src/ui/Minimap.tsx` — interactive 2D ESS minimap.
- `scripts/measure.mjs` — headless FPS/draw-call measurement with Playwright.
- `scripts/verify-v2.mjs` — headless verification suite (17 checks: SimReady decode, ASRS state machine, HUD, minimap, tour).
- `scripts/verify-v11.mjs` — headless click checks (panels, labels, tour manual nav with `?tourManual=1`, tour auto-advance).
- `scripts/shot-v12.mjs` — v1.2 screenshots (overview, dock close-up, rack close-up via the `__vwFlyTo` test hook).
