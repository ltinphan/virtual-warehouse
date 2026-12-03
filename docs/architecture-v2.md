# Virtual Warehouse v2.0 — Clean-Room ASRS Architecture

## 1. Overview & Clean-Room Design Principles

`Virtual Warehouse v2.0` is an interactive 3D Automated Storage & Retrieval System (ASRS) web simulation built with **Vite 8 + React 19 + TypeScript + React Three Fiber + Three.js + Zustand**.

All simulation logic, spatial coordinates, UI components, and articulated robot assemblies are authored from scratch using clean-room engineering principles, paired with open-licensed **NVIDIA SimReady (CC-BY-4.0)** industrial 3D assets. No proprietary code, textures, 3D meshes, or vendor branding are used.

---

## 2. Functional Architecture Mapping

| Warehouse Subsystem | Functional Role | Implementation in v2.0 |
|---|---|---|
| **High-Bay ASRS Storage** | Dense multi-level tote & carton storage (`0.75 m – 8.4 m`) | 2 blocks (`A1–A4`, `B1–B4`), 8 rows × 6 levels × 24 slots (`1,152` bays) rendered via two `InstancedMesh` batches (`src/scene/Racks.tsx`) |
| **Telescopic Case-Handling Fleet (ACR)** | Narrow-aisle multi-tote picking & vertical buffering | 6 articulated 8.2 m twin-mast ACRs (`ACR-01..06`) with discrete state machine: `toBay` → `lifting` → `extending` → `retracting` → `lowering` → `toTransfer` → `unloading` (`src/sim/engine.ts`, `src/scene/Amrs.tsx`) |
| **Automated Multi-Tote Loader (`WS1`)** | Decoupled human/robot inbound & transfer buffer | Vertical 4-slot loader tower with perimeter safety fencing and feeder roller line (`src/scene/Stations.tsx`) |
| **U-Shaped Goods-to-Person (`WS3`)** | Ergonomic B2B & B2C order picking | U-shaped conveyor (`CV-U`), Pick-to-Light gantry arch, operator terminal, and 12-cubby order put-wall (`src/scene/Stations.tsx`) |
| **Loop-Conveyor Outbound (`WS2`)** | Peak-volume sorting & automated palletizing | Continuous rectangular loop (`CV-L`), overhead barcode/vision scanner gantry, and animated **NVIDIA SimReady** robotic arm packing cell (`src/scene/Stations.tsx`) |
| **5-Bay Freight Dock & Pallet Zone (`WS4`)** | Trailer loading/unloading & pallet staging | 5 dock doors with brandless trailers, staging lanes, **SimReady** pallet jacks, and 2 autonomous **SimReady** counterbalance forklifts (`FLT-01..02`) (`src/scene/Dock.tsx`, `src/scene/Amrs.tsx`) |
| **WES / ESS Control Plane** | Fleet monitoring, wave dispatch & camera control | Live KPI strip (`Picks/hr`, `Active orders`, `Storage density`, `Active fleet`), `Peak Wave` surge trigger, interactive 2D SVG radar minimap, `Follow Camera`, speed selector (`0×–2×`), and `EN | VI` localization (`src/ui/Hud.tsx`, `src/ui/Minimap.tsx`) |

---

## 3. Hybrid 3D Asset Pipeline (NVIDIA SimReady + Articulated Procedural)

1. **NVIDIA SimReady CC-BY-4.0 Assets (`public/models/simready/`)**:
   - Sourced from NVIDIA's open SimReady catalog — <https://huggingface.co/datasets/nvidia/simready-assets> (`codepawl/simready-glb` LOD3 WebGL builds) with `EXT_meshopt_compression`, `KHR_mesh_quantization`, and `KHR_texture_basisu` — under **Creative Commons Attribution 4.0 International (CC-BY-4.0)**, license text: <https://creativecommons.org/licenses/by/4.0/> (see also `NOTICE` at the repository root):
     - `forklift.glb` (`vehicle_forklift_blue_a01`, 368 KB) — Autonomous Dock Forklifts (`FLT-01`, `FLT-02`)
     - `small_amr.glb` (`robotics_small_bot_a01`, 475 KB) — Shuttle Floor AMRs (`AMR-01..04`)
     - `robot_arm.glb` (`robotic_system_arm_b01`, 662 KB) — Outbound Loop Packing Cell (`WS2`)
     - `pallet_jack.glb` (`palletJack_lowProfile_a01`, 183 KB) — Dock Staging Pallet Jacks
   - Decoded locally offline via `three/examples/jsm/loaders/GLTFLoader.js`, `KTX2Loader` (`public/basis/basis_transcoder.wasm`), and `MeshoptDecoder`, then normalized to exact real-world metric heights (`min.y = 0` floor alignment) inside a singleton template cache (`src/scene/SimReadyModels.tsx`).
2. **Articulated CAD-Grade Procedural ACRs (`src/scene/Amrs.tsx`)**:
   - Because telescopic case-handling ACRs require independent per-frame actuation of vertical mast carriage (`liftY ∈ [0.75, 7.25] m`), bidirectional sideways telescopic fork (`forkExtend ∈ [-1, +1]`), carriage tote lock, and 4-level onboard buffer rack occupancy (`0..4` totes), `AcrUnit` is built as a multi-joint procedural Three.js hierarchy updated directly in `useFrame` with zero React re-renders.
