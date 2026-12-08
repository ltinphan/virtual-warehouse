# Virtual Warehouse — 1:1 CAD + Blender + Web ASRS Digital Twin

Interactive 3D Automated Storage & Retrieval System (ASRS) virtual warehouse built on a **3-layer engineering pipeline**:

1. **Layer 1 — Parametric Mechanical CAD (`cad/exports/*.step`)**:
   Exact millimeter ISO 10303-21 NURBS B-Rep solid assemblies generated with OpenCASCADE (`cad/generate_cad_step.py`) — ready to open and customize in **Solidcraft / SolidWorks / Fusion 360 / FreeCAD / Onshape** on macOS.
2. **Layer 2 — Blender 4.x Master Studio (`blender/virtual_warehouse_master.blend` + `tools/process_v3_assets.py`)**:
   Beveled CAD look-dev, Principled BSDF PBR materials, named articulated rig hierarchies (`ACR_Lift_Carriage`, `ACR_Fork_Stage1/2`, `K50_Lift_Deck`, `AGV_Forks`, `Shuttle_Lift_Deck`, `MTL_Extractor`, `UPick_Light_Strip`), 5 Blender preset cameras (with `Track-To` target Empties), and `SIM_MARKERS` synced non-destructively via `tools/blender_export_sync.py` to `public/models/kit/*.glb` (`98.15 KiB` across 7 `.glb` files) + `public/models/robots/*.glb` (`727.82 KiB` across 4 sculpted articulated robots) + `src/sim/generated-layout.json`.
3. **Layer 3 — Web Digital Twin Simulator (`Vite 8 + React 19 + TypeScript + React Three Fiber + Three.js + Zustand`)**:
   Combines the Blender `.glb` kits, 4 sculpted robot fleets, **24 NVIDIA SimReady (CC BY 4.0)** industrial `.glb` assets, and **3 OpenRobotics Gazebo Fuel (CC0 / CC BY 4.0)** assets with ACES Filmic tone mapping, PMREM `RoomEnvironment` reflections, instanced 8-level high-bay racks + 4-level high-density 4-way pallet shuttle block, substepped wave-boosted simulation clock, live 2D ESS minimap, Follow Camera, and `EN | VI` localization.

---

## Layout & Equipment (`108 m × 70 m × 10.8 m` · `1,728` Storage Bays)

- **High-Bay ASRS Tote Storage — Blocks A & B (8 Levels · 9.6 m · 1,536 Bays)**:
  - 8 narrow-aisle rows (`A1–A4`, `B1–B4`, `3.40 m` center pitch, `1.45 m` frame depth) × 8 levels (`0.90 m – 8.60 m`) × 24 bays with unobstructed `0.90 m` ground clearance so low-profile Latent AMRs pass directly underneath the racks.
  - Unified `600 × 400 × 300 mm` (`0.60 × 0.30 × 0.40 m`) tote envelope across CAD, Blender, racks, and conveyors.
- **High-Density 4-Way Pallet Shuttle Storage — Block C (4 Levels · 6.4 m · 192 Pallet Slots)**:
  - North high-density Euro pallet block (`12 cols × 5 deep lanes × 4 levels`: 4 storage lanes + 1 center X cross-aisle, `y = 0.25–5.05 m`) with orthogonal galvanized X/Z guide rails connected to an automated **Vertical Pallet Lifter** tower (`x = 5.6 m`) with SimReady outfeed roller conveyor, safety fencing, and HMI kiosk.
- **4-Tier Collaborative Autonomous Fleet (14 Units)**:
  - **6 Twin-Mast 9.6 m Telescopic CTU/ACRs (`ACR-01..06`, `ctu_acr.glb`)**: Sculpted industrial CTU chassis + 9.6 m twin-mast extension, 2-stage cascading telescopic fork (`1.70 m` reach into neighboring rack rows), and 6 onboard tote buffer trays picking across all 8 rack levels.
  - **4 Under-Rack Latent Shuttle AMRs (`AMR-01..04`, `latent_amr.glb`)**: Low-profile (`0.26 m`) safety-orange latent AMRs gliding under the racks carrying totes (`AMR-01..02`) and SimReady multi-tier mobile tote pods (`AMR-03..04`, `mobile_tote_pod.glb`), with automatic inductive charging.
  - **2 Autonomous Forklift AGVs (`FLT-01`, `FLT-02`)**: Unmanned stacker Forklift AGV (`forklift_agv.glb`) + NVIDIA SimReady Counterbalance Forklift (`forklift.glb`) shuttling SimReady loaded pallets between the 5 numbered dock bays and staging lanes.
  - **2 Autonomous 4-Way Pallet Shuttles (`SHL-01..02`, `four_way_shuttle.glb`)**: Orthogonal X/Z rail shuttles with hydraulic lift decks transferring wrapped Euro pallets across Block C levels to the Vertical Pallet Lifter.
- **5 Automated Workstations & Photorealistic Peripherals**:
  - `WS1` — **Simultaneous 4-Tote Vertical Loader** (`multi_tote_loader.glb`) flanked by SimReady roller conveyors (`conveyor_straight.glb`), wire-mesh safety fencing & gate, floor impact guards, and HMI touch kiosk.
  - `WS3` — **Ergonomic U-Shaped Goods-to-Person Station** (`upick_station.glb`) upgraded with SimReady deluxe packing bench, barcode printer & scanner, heavy-duty steel put-wall shelf, 90° curved roller conveyor, ribbed blue totes, and an OpenRobotics **Warehouse Operator** wearing a SimReady hard hat.
  - `WS2` — **Outbound Loop, 5-Sided DWS Vision Conveyor & 6-Axis Robotic Arm Cell** combining SimReady `conveyor_dws_gantry.glb`, `robot_arm.glb` fitted with a 4-cup Vacuum EOAT Gripper, wire-mesh safety fencing, loaded pallets, HMI kiosk, and operator.
  - `WS4` — **5-Bay Freight Dock & Pallet Staging** with SimReady dock safety gates, dock ramps, steel highway guardrails, low-profile pallet jacks, OpenRobotics safety bollards, and a freight delivery truck (`delivery_truck.glb`) docked at Bay 3.
  - `WS5` — **4-Way Shuttle Block C & Vertical Pallet Lifter**.
  - **Smart Charging Zone** — Upgraded with the 3-bay SimReady `robot_charger_bank.glb` + floor impact guards.

---

## Run, Build, Verify & Measure

```bash
npm install
npm run dev                 # Start interactive Vite dev server
npm run build               # TypeScript check (tsc --noEmit) + production Vite build
npm run preview             # Serve production build on :4173
npm run verify:v2           # Run 26-check Playwright end-to-end verification suite (incl. headless collision-check)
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

## Clean-Room & Third-Party 3D Asset Attribution (CC BY 4.0 / CC0)

- **Clean-room implementation:** All TypeScript/Python simulation code, procedural textures, parametric CAD `.step` assemblies (`cad/exports/`), the master Blender scene (`blender/virtual_warehouse_master.blend`), and the 7 modular `.glb` kits (`public/models/kit/`) are original clean-room works authored for this repository. Zero proprietary third-party vendor branding appears in code, UI, assets, or layout manifests.
- **NVIDIA SimReady Assets (24 models in `public/models/simready/`):** Sourced from **NVIDIA SimReady Assets** ([`nvidia/simready-assets`](https://huggingface.co/datasets/nvidia/simready-assets), [`nvidia/simready-central-library`](https://huggingface.co/datasets/nvidia/simready-central-library), [`nvidia/PhysicalAI-SimReady-Warehouse-01`](https://huggingface.co/datasets/nvidia/PhysicalAI-SimReady-Warehouse-01)) via [`codepawl/simready-glb`](https://huggingface.co/datasets/codepawl/simready-glb) under **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**.
- **OpenRobotics Gazebo Fuel Assets (3 models in `public/models/fuel/`):** `delivery_truck.glb` (`OpenRobotics/TruckDelivery`, CC BY 4.0), `safety_bollard.glb` (`OpenRobotics/Bollard`, CC0), and `warehouse_operator.glb` (`OpenRobotics/Casual female`, CC0).
- See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for the complete per-asset attribution table.
