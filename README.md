# Virtual Warehouse — 1:1 CAD + Blender + Web ASRS Digital Twin

Interactive 3D Automated Storage & Retrieval System (ASRS) virtual warehouse built on a **3-layer engineering pipeline**:

1. **Layer 1 — Parametric Mechanical CAD (`cad/exports/*.step`)**:
   Exact millimeter ISO 10303-21 NURBS B-Rep solid assemblies generated with OpenCASCADE (`cad/generate_cad_step.py`) — ready to open and customize in **Solidcraft / SolidWorks / Fusion 360 / FreeCAD / Onshape** on macOS.
2. **Layer 2 — Blender 4.x Master Studio (`blender/virtual_warehouse_master.blend`)**:
   Beveled CAD look-dev, Principled BSDF PBR materials, named articulated rig hierarchies (`ACR_Lift_Carriage`, `ACR_Fork_Stage1/2`, `K50_Lift_Deck`, `MTL_Extractor`, `UPick_Light_Strip`), 5 Blender preset cameras (with `Track-To` target Empties), and `SIM_MARKERS` synced non-destructively via `tools/blender_export_sync.py` to `public/models/kit/*.glb` (Meshopt-compressed, `100.5 KB` / `98.1 KiB` total across 7 `.glb` files) + `src/sim/generated-layout.json`.
3. **Layer 3 — Web Digital Twin Simulator (`Vite 8 + React 19 + TypeScript + React Three Fiber + Three.js + Zustand`)**:
   Loads the Blender `.glb` kit + NVIDIA SimReady industrial assets + `generated-layout.json` with ACES Filmic tone mapping, PMREM `RoomEnvironment` reflections, instanced 8-level high-bay racks, substepped shared-clock simulation, live 2D ESS minimap, Follow Camera, and `EN | VI` localization.

---

## Layout & Equipment (`108 m × 70 m × 10.8 m`)

- **High-Bay ASRS Storage (8 Levels · 9.6 m · 1,536 Bays)**:
  - 8 narrow-aisle rows (`A1–A4`, `B1–B4`, `3.40 m` center pitch, `1.45 m` frame depth) × 8 levels (`0.90 m – 8.60 m`) × 24 bays with unobstructed `0.90 m` ground clearance so low-profile K50 AMRs pass directly underneath the racks.
  - Unified `600 × 400 × 300 mm` (`0.60 × 0.30 × 0.40 m`) tote envelope across CAD, Blender, racks, and conveyors.
- **3-Tier Collaborative Robot Fleet (12 Units)**:
  - **6 Twin-Mast 9.6 m Telescopic ACRs (`ACR-01..06`, `acr_robot_9m6.glb`)**: 2-stage cascading telescopic fork (`1.70 m` reach into neighboring rack rows) + 6 onboard tote buffer trays picking across all 8 rack levels.
  - **4 Under-Rack K50 Shuttle AMRs (`AMR-01..04`, `k50_amr.glb`)**: Low-profile (`0.26 m`) shuttle AMRs traveling under the racks to feed totes to workstations, with automatic inductive charging.
  - **2 Autonomous Counterbalance Forklifts (`FLT-01..02`, SimReady `forklift.glb`)**: Shuttling palletized cargo between the 5 numbered dock bays and staging lanes.
- **4 Automated Workstations**:
  - `WS1` — **Simultaneous 4-Tote Vertical Loader** (`multi_tote_loader.glb`) with safety fencing and steel induction rollers.
  - `WS3` — **Ergonomic U-Shaped Goods-to-Person Station** (`upick_station.glb`) with Pick-to-Light gantry, HMI console, and 12-cubby Order Put-Wall.
  - `WS2` — **Outbound Loop Conveyor, 5-Sided DWS Vision Tunnel & SimReady 6-Axis Robotic Arm** (`outbound_dws_cell.glb` + `robot_arm.glb`).
  - `WS4` — **5-Bay Freight Dock & Pallet Staging** with levelers, bumpers, plain ribbed aluminum trailers, shrink-wrapped pallets, and SimReady pallet jacks (`pallet_jack.glb`).

---

## Run, Build, Verify & Measure

```bash
npm install
npm run dev                 # Start interactive Vite dev server
npm run build               # TypeScript check (tsc --noEmit) + production Vite build
npm run preview             # Serve production build on :4173
npm run verify:v2           # Run 21-check Playwright end-to-end verification suite
npm run verify:v11          # Run 18-check Playwright click/tour/deep-link regression suite
npm run measure             # Headless performance & triangle/draw-call benchmark (see docs/measurements.md)
```

### Edit 3D Models in Solidcraft / CAD or Blender on macOS

- **CAD (`.step`)**: Open any mechanical assembly in `cad/exports/*.step` (`acr_9m6_assembly.step`, `k50_underrack_amr.step`, `asrs_double_deep_rack_bay.step`, `multitote_loader.step`, `upick_gtp_workstation.step`, `asrs_ribbed_tote_600x400.step`).
- **Blender (`.blend`)**: Open `blender/virtual_warehouse_master.blend` in Blender 4.x (`/Applications/Blender.app`), edit meshes, materials, cameras, or `SIM_MARKERS`, and save.
- **Sync vs. Rebuild**:
  ```bash
  npm run pipeline:3d       # Non-destructive sync: exports your edited .blend + SIM_MARKERS -> .glb + JSON
  npm run pipeline:rebuild  # Parametric rebuild: regenerates .STEP + master .blend from Python (--force-overwrite)
  ```
  See [cad/README.md](./cad/README.md) and [docs/measurements.md](./docs/measurements.md) for full details.

---

## Clean-Room & Third-Party 3D Asset Attribution (CC BY 4.0)

- **Clean-room implementation:** All TypeScript/Python simulation code, procedural textures, parametric CAD `.step` assemblies (`cad/exports/`), the master Blender scene (`blender/virtual_warehouse_master.blend`), and the 7 modular `.glb` kits (`public/models/kit/`) are original clean-room works authored from scratch for this repository. No code, 3D model, texture, text, product name, or logo was taken from any proprietary vendor showcase.
- **NVIDIA SimReady Assets:** Models in `public/models/simready/` (`forklift.glb` / `vehicle_forklift_blue_a01`, `robot_arm.glb` / `robotic_system_arm_b01`, `pallet_jack.glb` / `palletJack_lowProfile_a01`) are sourced from **NVIDIA SimReady Assets** ([`nvidia/simready-assets`](https://huggingface.co/datasets/nvidia/simready-assets), [`nvidia/simready-central-library`](https://huggingface.co/datasets/nvidia/simready-central-library), [`nvidia/PhysicalAI-SimReady-Warehouse-01`](https://huggingface.co/datasets/nvidia/PhysicalAI-SimReady-Warehouse-01)) via [`codepawl/simready-glb`](https://huggingface.co/datasets/codepawl/simready-glb) under the **[Creative Commons Attribution 4.0 International License (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)**. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for full details.
