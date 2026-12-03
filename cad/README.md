# Layer 1 & Layer 2 — CAD (`.STEP`) & Blender (`.blend`) Workflow on macOS

## 1. Mechanical CAD Source (`cad/exports/*.step`)

All core mechanical assemblies are provided as **ISO 10303-21 NURBS B-Rep `.step` files** (1 unit = 1 mm) so you can open, inspect, measure, and customize them directly in **Solidcraft / SolidWorks / Fusion 360 / FreeCAD / Onshape** on your MacBook Pro:

| File | Scale & Dimensions | Description |
|---|---|---|
| `acr_10m_assembly.step` | `1080 × 1480 × 9630 mm` | Twin-mast telescopic ACR with chamfered chassis, recessed LiDAR bays, 6 cantilevered tote trays, and 2-stage picker fork |
| `k50_underrack_amr.step` | `760 × 920 × 256 mm` | Low-profile shuttle AMR with screw-jack turntable designed to pass underneath the `900 mm` first ASRS shelf |
| `asrs_double_deep_rack_bay.step` | `2000 × 1450 × 9600 mm` | 1-bay × 8-level double-deep ASRS rack module with column protectors and `850–900 mm` AMR underpass |
| `asrs_ribbed_tote_600x400.step` | `600 × 400 × 300 mm` | Hollowed polypropylene tote with stiffening ribs and upper stacking collar |
| `haiport_multitote_loader.step` | `4200 × 1600 × 4460 mm` | Simultaneous 4-tote vertical extractor tower + powered steel roller conveyor |
| `upick_gtp_workstation.step` | `3600 × 2900 × 3000 mm` | Anti-fatigue operator platform, Pick-to-Light gantry, angled HMI stand, and 12-cubby Put-Wall |

To regenerate parametric `.step` parts from Python (`build123d` / OpenCASCADE):

```bash
pip install build123d
python3 cad/generate_cad_step.py
```

---

## 2. Blender 4.x Master Studio (`blender/virtual_warehouse_master.blend`)

Open `blender/virtual_warehouse_master.blend` in **Blender 4.x** on macOS (`/Applications/Blender.app`):
- Organized into modular Collections (`04_Robot_ACR_10m`, `05_Robot_K50_AMR`, `06_Station_HaiPort_Loader`, `07_Station_UPick_GTP`, `08_Station_Loop_DWS`, `09A_Charger_ACR`, `09B_Charger_AMR`, `00_Showroom_1to1_Scene`, and `SIM_MARKERS`).
- Switch Viewport Shading to **Material Preview** or **Rendered** to inspect Principled BSDF metals, plastics, and emissive indicators.

### Rig Node Naming Contract (Preserved in `.glb` → Driven in Three.js)
- `acr_robot_10m.glb`: `ACR_Lift_Carriage` (`position.y`) → `ACR_Fork_Stage1` (`position.x`) → `ACR_Fork_Stage2` (`position.x`) → `ACR_Carriage_Tote` (`visible`), `ACR_Tray_Tote_0..5` (`visible`), `ACR_Lidar` (`rotation.y`), `ACR_Beacon`.
- `k50_amr.glb`: `K50_Lift_Deck` (`position.y`), `K50_Carried_Tote` (`visible`), `K50_Status_LED`.
- `haiport_loader.glb`: `HaiPort_Extractor` (`position.y`).
- `upick_station.glb`: `UPick_Light_Strip` (`emissiveIntensity`).

---

## 3. One-Command Sync to Web Simulator (`npm run pipeline:3d`)

Whenever you update `tools/blender_build_twin.py` or re-export from Blender on your MacBook Pro:

```bash
npm run pipeline:3d
```

This runs Blender headlessly to update `public/models/kit/*.glb` + `src/sim/generated-layout.json`, then runs `tools/optimize_glb.mjs` (`@gltf-transform` + `Meshopt`) to compress all 7 `.glb` modules to ~`100 KB` total.
