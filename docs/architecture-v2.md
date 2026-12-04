# Architecture — 1:1 CAD + Blender + Web ASRS Digital Twin

## 1. Three-Layer Digital Twin Pipeline

```
cad/generate_cad_step.py  ──►  cad/exports/*.step (ISO 10303-21 NURBS B-Rep for Solidcraft/CAD)
                                      │
tools/blender_build_twin.py ──► blender/virtual_warehouse_master.blend (1:1 Metric Master Scene)
                                      │
tools/blender_export_sync.py ◄────────┘ (Non-destructive sync via `npm run pipeline:3d`)
      ├──► public/models/kit/*.glb ──► tools/optimize_glb.mjs (Meshopt + Quantized)
      └──► src/sim/generated-layout.json (Extracted live from Blender `SIM_MARKERS` + 5 Cameras)
                                      │
                                      ▼
                      React Three Fiber + Three.js Web Simulator
```

## 2. Asset Provenance & Licensing

1. **Original Clean-Room CAD & Blender Kit (`cad/exports/*.step`, `blender/*.blend`, `public/models/kit/*.glb`)**:
   - Authored from scratch at 1:1 metric scale (`1 unit = 1.0 m` in Blender/WebGL, `1 unit = 1.0 mm` in `.STEP`). No code, 3D model, texture, product name, or logo was taken from any proprietary vendor showcase.
   - Total compressed size of all 7 `.glb` modules (`acr_robot_9m6.glb`, `k50_amr.glb`, `multi_tote_loader.glb`, `upick_station.glb`, `outbound_dws_cell.glb`, `charger_acr.glb`, `charger_amr.glb`): **`100.5 KB` (`98.1 KiB` / `100,504` bytes)**.
2. **NVIDIA SimReady Industrial Assets (`public/models/simready/*.glb`)**:
   - Licensed under **[Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)**.
   - Upstream OpenUSD catalogs: [`nvidia/simready-assets`](https://huggingface.co/datasets/nvidia/simready-assets), [`nvidia/simready-central-library`](https://huggingface.co/datasets/nvidia/simready-central-library), and [`nvidia/PhysicalAI-SimReady-Warehouse-01`](https://huggingface.co/datasets/nvidia/PhysicalAI-SimReady-Warehouse-01), converted to WebGL LOD3 via [`codepawl/simready-glb`](https://huggingface.co/datasets/codepawl/simready-glb).
   - Full notices in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
