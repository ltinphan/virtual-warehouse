# Virtual Warehouse — 1:1 CAD + Blender + Web ASRS Digital Twin

Interactive 3D Automated Storage & Retrieval System (ASRS) virtual warehouse built on a **3-layer engineering pipeline**:

1. **Layer 1 — Parametric Mechanical CAD (`cad/exports/*.step`)**:
   Exact millimeter ISO 10303-21 NURBS B-Rep solid assemblies generated with OpenCASCADE (`cad/generate_cad_step.py`) — ready to open and customize in **Solidcraft / SolidWorks / Fusion 360 / FreeCAD / Onshape** on macOS.
2. **Layer 2 — Blender 4.x Master Studio (`blender/virtual_warehouse_master.blend` + `tools/blender_build_twin.py`)**:
   Beveled CAD look-dev, Principled BSDF PBR materials, named articulated rig hierarchies (`ACR_Lift_Carriage`, `ACR_Fork_Stage1/2`, `K50_Lift_Deck`, `HaiPort_Extractor`, `UPick_Light_Strip`), 6 Blender director cameras, and `SIM_MARKERS` exported automatically to `public/models/kit/*.glb` (Meshopt-compressed, `~100 KB` total) + `src/sim/generated-layout.json`.
3. **Layer 3 — Web Digital Twin Simulator (`Vite 8 + React 19 + TypeScript + React Three Fiber + Three.js + Zustand`)**:
   Loads the Blender `.glb` kit + NVIDIA SimReady industrial assets + `generated-layout.json` with ACES Filmic tone mapping, PMREM room reflections, instanced 8-level high-bay racks, shared-clock discrete simulation, live 2D ESS minimap, Follow Camera, and `EN | VI` localization.

---

## What It Models (1:1 Showroom Scale — `108 m × 70 m × 10.8 m`)

- **High-Bay Double-Deep ASRS Storage (8 Levels · 9.6 m · 1,536 Bays)**:
  - 8 rows (`A1–A4`, `B1–B4`) × 8 levels (`0.90 m – 8.60 m`) with unobstructed `0.90 m` ground clearance so low-profile K50 AMRs pass directly underneath the racks.
- **3-Tier Collaborative Robot Fleet (12 Units)**:
  - **6 Twin-Mast 10 m Telescopic ACRs (`ACR-01..06`, `acr_robot_10m.glb`)**: 2-stage cascading telescopic fork + 6 onboard tote buffer trays picking across all 8 rack levels.
  - **4 Under-Rack K50 Shuttle AMRs (`AMR-01..04`, `k50_amr.glb`)**: Low-profile (`0.25 m`) shuttle AMRs traveling under the racks to feed totes to workstations, with automatic inductive charging.
  - **2 Autonomous Counterbalance Forklifts (`FLT-01..02`, SimReady `forklift.glb`)**: Shuttling palletized cargo between the 5 numbered dock bays and staging lanes.
- **4 Specialized Automated Workstations**:
  - `WS1` — **Simultaneous Multi-Tote HaiPort Loader** (`haiport_loader.glb`) with safety fencing and steel induction rollers.
  - `WS3` — **Ergonomic U-Shaped Goods-to-Person Station** (`upick_station.glb`) with Pick-to-Light gantry, HMI console, and 12-cubby Order Put-Wall.
  - `WS2` — **Outbound Loop Conveyor, 5-Sided DWS Vision Tunnel & SimReady 6-Axis Robotic Arm** (`outbound_dws_cell.glb` + `robot_arm.glb`).
  - `WS4` — **5-Bay Freight Dock & Pallet Staging** with levelers, bumpers, plain ribbed aluminum trailers, shrink-wrapped pallets, and SimReady pallet jacks (`pallet_jack.glb`).

---

## Run on MacBook Pro (macOS)

```bash
npm install
npm run dev           # Launch interactive 3D Web Simulator (60–120 FPS on Apple Silicon)
```

### Edit 3D Models in Solidcraft / CAD or Blender on macOS

- **CAD (`.step`)**: Open any mechanical assembly in `cad/exports/*.step` (`acr_10m_assembly.step`, `k50_underrack_amr.step`, `asrs_double_deep_rack_bay.step`, `haiport_multitote_loader.step`, `upick_gtp_workstation.step`, `asrs_ribbed_tote_600x400.step`).
- **Blender (`.blend`)**: Open `blender/virtual_warehouse_master.blend` in Blender 4.x (`/Applications/Blender.app`).
- **Re-sync 3D Pipeline to Web Simulator**:
  ```bash
  npm run pipeline:3d   # Runs CAD (.step) -> Blender (.blend -> .glb + generated-layout.json) -> Meshopt
  npm run build         # TypeScript check + production Vite build
  npm run verify:v2     # End-to-end Playwright verification suite
  ```

---

## Third-Party 3D Asset Attribution (CC BY 4.0)

Models in `public/models/simready/` (`forklift.glb` / `vehicle_forklift_blue_a01`, `robot_arm.glb` / `robotic_system_arm_b01`, `pallet_jack.glb` / `palletJack_lowProfile_a01`) are sourced from **NVIDIA SimReady Assets** ([`nvidia/simready-assets`](https://huggingface.co/datasets/nvidia/simready-assets), [`nvidia/simready-central-library`](https://huggingface.co/datasets/nvidia/simready-central-library)) via [`codepawl/simready-glb`](https://huggingface.co/datasets/codepawl/simready-glb) under the **[Creative Commons Attribution 4.0 International License (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)**. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for full details.
