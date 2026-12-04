# Layer 1 & Layer 2 — CAD (`.STEP`) & Blender (`.blend`) Workflow on macOS

## 1. Mechanical CAD Source (`cad/exports/*.step`)

All core mechanical assemblies are provided as **ISO 10303-21 NURBS B-Rep `.step` files** (1 unit = 1 mm) so you can open, inspect, measure, and customize them directly in **Solidcraft / SolidWorks / Fusion 360 / FreeCAD / Onshape** on your MacBook Pro. Bounding-box extents below are measured directly from `part.bounding_box().size` in OpenCASCADE (`cad/generate_cad_step.py`):

| File | Outer Bounding Box (`X × Y × Z`) | Description |
|---|---|---|
| `acr_9m6_assembly.step` | `1120 × 1480 × 9630 mm` | Twin-mast 9.63 m telescopic ACR (`1080 × 1480 mm` base, `1120 mm` 2-stage picker fork blades, 6 cantilevered tote trays at `850 + lvl × 660 mm`) |
| `k50_underrack_amr.step` | `760 × 942 × 256 mm` | Low-profile shuttle AMR (`760 × 920 mm` body + bumpers, screw-jack turntable) designed to pass underneath the `900 mm` first ASRS shelf |
| `asrs_double_deep_rack_bay.step` | `2150 × 1514 × 9600 mm` | 1-bay × 8-level double-deep ASRS rack module (`2085 × 1450 mm` upright frame, `2150 × 1514 mm` across base column guards, `850–900 mm` AMR underpass) |
| `asrs_ribbed_tote_600x400.step` | `600 × 400 × 300 mm` | Hollowed polypropylene tote with stiffening ribs and upper stacking collar |
| `multitote_loader.step` | `3960 × 1520 × 4460 mm` | Simultaneous 4-tote vertical extractor tower + powered steel roller conveyor |
| `upick_gtp_workstation.step` | `3600 × 2405 × 3000 mm` | Anti-fatigue operator platform, Pick-to-Light gantry, angled HMI stand, and 12-cubby Put-Wall |

To regenerate parametric `.step` parts from Python (`build123d` / OpenCASCADE):

```bash
pip install build123d
python3 cad/generate_cad_step.py
```

---

## 2. Blender 4.x Master Studio (`blender/virtual_warehouse_master.blend`)

Open `blender/virtual_warehouse_master.blend` in **Blender 4.x** on macOS (`/Applications/Blender.app`):
- Organized into modular Collections (`04_Robot_ACR_9m6`, `05_Robot_K50_AMR`, `06_Station_MultiTote_Loader`, `07_Station_UPick_GTP`, `08_Station_Loop_DWS`, `09A_Charger_ACR`, `09B_Charger_AMR`, `00_Showroom_1to1_Scene`, and `SIM_MARKERS` with 5 preset Blender cameras + `Track-To` targets).
- Switch Viewport Shading to **Material Preview** or **Rendered** to inspect Principled BSDF metals, plastics, and emissive indicators.

### Rig Node Naming Contract (Preserved in `.glb` → Driven in Three.js)
- `acr_robot_9m6.glb`: `ACR_Lift_Carriage` (`position.y`) → `ACR_Fork_Stage1` (`position.x`) → `ACR_Fork_Stage2` (`position.x`) → `ACR_Carriage_Tote` (`visible`), `ACR_Tray_Tote_0..5` (`visible`), `ACR_Lidar` (`rotation.y`), `ACR_Beacon`.
- `k50_amr.glb`: `K50_Lift_Deck` (`position.y`), `K50_Carried_Tote` (`visible`), `K50_Status_LED`.
- `multi_tote_loader.glb`: `MTL_Extractor` (`position.y`, 4 synchronized tote trays).
- `upick_station.glb`: `UPick_Light_Strip` (`emissiveIntensity`).

---

## 3. Non-Destructive Sync vs. Parametric Rebuild

Whenever you edit meshes, materials, cameras, or `SIM_MARKERS` inside `blender/virtual_warehouse_master.blend` on your MacBook Pro and save:

```bash
npm run pipeline:3d        # Non-destructive: exports edited .blend + live SIM_MARKERS -> .glb + JSON
```

This opens `blender/virtual_warehouse_master.blend` **without overwriting it**, exports all 7 `.glb` kits + `src/sim/generated-layout.json` via `tools/blender_export_sync.py`, and compresses them with `tools/optimize_glb.mjs` (`Meshopt`, `100.5 KB` / `98.1 KiB` total across all 7 `.glb` files).

If you edit the parametric Python generators (`cad/generate_cad_step.py` or `tools/blender_build_twin.py`) and want to regenerate `.step` + `virtual_warehouse_master.blend` from scratch, run:

```bash
npm run pipeline:rebuild
```
