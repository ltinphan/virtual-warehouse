# Third-Party 3D Asset Notices

This repository includes optimized `.glb` conversions of open-source 3D industrial simulation assets from **NVIDIA SimReady** and **OpenRobotics Gazebo Fuel**, distributed under permissive open licenses (**CC BY 4.0** and **CC0 1.0 Universal**).

---

## 1. NVIDIA SimReady Assets (`public/models/simready/` — CC BY 4.0)

- **License:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/)
- **Upstream OpenUSD Catalogs (NVIDIA Corporation):**
  - https://huggingface.co/datasets/nvidia/simready-assets
  - https://huggingface.co/datasets/nvidia/simready-central-library
  - https://huggingface.co/datasets/nvidia/PhysicalAI-SimReady-Warehouse-01
- **WebGL LOD3 Conversion Pipeline (`codepawl/simready-glb`):**
  - https://huggingface.co/datasets/codepawl/simready-glb
- **Modifications:** Converted from OpenUSD to glTF 2.0 LOD3 (`EXT_meshopt_compression`, `KHR_mesh_quantization`, `KHR_texture_basisu`).

| Local File (`public/models/simready/`) | Upstream SimReady Asset ID | Role in Digital Twin |
|---|---|---|
| `forklift.glb` | `vehicle_forklift_blue_a01` | Autonomous Counterbalance Forklift (`FLT-02`) |
| `robot_arm.glb` | `robotic_system_arm_b01` | 6-Axis Outbound Palletizing Robotic Arm (`WS2`) |
| `pallet_jack.glb` | `palletJack_lowProfile_a01` | Dock Staging Low-Profile Pallet Jacks |
| `conveyor_straight.glb` | `conveyor_belt_a05` | Powered Roller Conveyor (`WS1`, Block C Lifter Outfeed) |
| `conveyor_curve_90.glb` | `conveyor_belt_a02` | 90° Curved Roller Conveyor (`WS3` U-Pick) |
| `conveyor_dws_gantry.glb` | `conveyor_belt_a61` | 5-Sided DWS Vision Scanner over Roller Conveyor (`WS2`) |
| `packing_workstation_deluxe.glb` | `table_deluxe_packing_a01` | Ergonomic GTP Packing Bench (`WS3`) |
| `hmi_touch_kiosk.glb` | `digitalSystem_touchTerminal_standing_a01` | Standing HMI Touch Terminals (`WS1–WS4`, Block C) |
| `barcode_printer.glb` | `computer_printer_barcode_a01` | Industrial Thermal Label Printer (`WS2`, `WS3`) |
| `barcode_scanner.glb` | `computer_scanner_barcode_a01` | Barcode Scanner Stand (`WS3`) |
| `robot_charger_bank.glb` | `equipment_robot_charger_a01` | 3-Bay Industrial Autonomous Robot Charging Bank |
| `mobile_tote_pod.glb` | `equipment_storage_bin_cart_b01` | Mobile Multi-Tier Tote Rack Pod (`AMR-03`, `AMR-04`) |
| `safety_fence_panel.glb` | `wire_machineGuard_a03` | Yellow-Post Wire-Mesh Safety Fencing (`WS1`, `WS2`, Block C) |
| `safety_fence_door.glb` | `wire_machineGuard_a01` | Interlocked Maintenance Safety Fence Gate (`WS1`) |
| `floor_impact_guard.glb` | `machineGuard_a01` | Yellow/Black Floor Impact Guards (`WS1`, Charging Zone) |
| `steel_guardrail.glb` | `rail_guard_a09` | Heavy-Duty Highway & Staging Steel Guardrails |
| `dock_safety_gate.glb` | `barrier_gate_safetyDock_a02` | Dock Bay Safety Swing Gates (Bays 1–5) |
| `dock_ramp.glb` | `ramp_long_a01` | Freight Dock Loading Ramps |
| `tote_crate_blue.glb` | `crate_blue_a01` | Industrial Ribbed Blue ASRS Tote (`WS3`) |
| `tote_lidded_blue.glb` | `box_blue_a01` | Lidded Blue Euro Container (`WS1`) |
| `pallet_boxes_loaded.glb` | `pallet_assembly_a02` | Loaded Cardboard Pallet Assemblies (`WS2`, `WS4`, Forklifts, Block C) |
| `pallet_wrapped.glb` | `pallet_assembly_b01` | Wrapped Euro Pallets (`WS4`, 4-Way Shuttles, Vertical Lifter) |
| `picking_shelf_unit.glb` | `shelve_steel_heavyDuty_a06` | Heavy-Duty Steel Put-Wall / Picking Rack (`WS3`) |
| `hardhat_ppe.glb` | `ppe_helmet_hardHat_a01` | Industrial Safety Hard Hat worn by Warehouse Operators |

---

## 2. OpenRobotics Gazebo Fuel Assets (`public/models/fuel/` — CC0 / CC BY 4.0)

- **Upstream Repository:** https://app.gazebosim.org/fuel/models
- **Modifications:** Converted to glTF 2.0 `.glb` in Blender 4.0.2 (`tools/process_v3_assets.py`), decimated for real-time WebGL, textures resized to ≤512 px, compressed with `EXT_meshopt_compression` + `KHR_mesh_quantization`.

| Local File (`public/models/fuel/`) | Upstream Model | License |
|---|---|---|
| `delivery_truck.glb` | `OpenRobotics/TruckDelivery` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `safety_bollard.glb` | `OpenRobotics/Bollard` | [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) |
| `warehouse_operator.glb` | `OpenRobotics/Casual female` (re-tinted torso as hi-vis safety vest) | [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) |

---

## 3. Custom-Articulated Robot Fleet & Clean-Room Assets

- **`public/models/robots/`** (`ctu_acr.glb`, `latent_amr.glb`, `forklift_agv.glb`, `four_way_shuttle.glb`): Built from user-supplied industrial robot `.obj` shells processed in Blender 4.0.2 (`tools/process_v3_assets.py`) with custom clean-room PBR materials, metric 1:1 scaling, articulated moving joints (`ACR_Lift_Carriage`, `ACR_Fork_Stage1/2`, `K50_Lift_Deck`, `AGV_Forks`, `Shuttle_Lift_Deck`), and Meshopt compression.

Per-shell record (source paths are relative to the `process_v3_assets.py` source root; import settings from `tools/process_v3_assets.py`):

| Source shell (`.obj`) | Output (`.glb`) | Import (scale / rotation) | Articulated joints | Base-shell source / license |
|---|---|---|---|---|
| `uploaded_models/ctu/CTU.obj` | `ctu_acr.glb` | 3.45× / +90° | `ACR_Lift_Carriage`, `ACR_Fork_Stage1/2` | **To be confirmed by author** |
| `uploaded_models/latent_agv/57561acfdc58441081e73afa8dd0b7dd.obj` | `latent_amr.glb` | 0.92× / 0° | `K50_Lift_Deck` | **To be confirmed by author** |
| `uploaded_models/forklift_agv/Forklift AGV.obj` | `forklift_agv.glb` | 2.30× / +90° | `AGV_Forks` | **To be confirmed by author** |
| `uploaded_models/four_way_shuttle/4-way Shuttle.obj` | `four_way_shuttle.glb` | 1.22× / 0° | `Shuttle_Lift_Deck` | **To be confirmed by author** |

All four shells are decimated to 0.14 and re-shaded with custom clean-room PBR materials; the repo describes the finished robots as "sculpted". That wording covers the author's Blender rework (PBR, scaling, joints) — it does **not** by itself establish the origin or license of the base `.obj` shells, and no origin or license is recorded anywhere in the repo or in `tools/process_v3_assets.py`. Until the author confirms each shell's source and license, treat the base shells as unlicensed third-party material: do not redistribute the source `.obj` files, and do not present the finished `.glb` files as original works beyond the author's own rework. (Requested by PR #3 review 6210236902, M1.)

- **Parametric CAD & Blender Studio (`cad/exports/*.step`, `blender/virtual_warehouse_master.blend`, `public/models/kit/*.glb`):** Original clean-room mechanical works authored for this project.
