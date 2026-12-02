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
