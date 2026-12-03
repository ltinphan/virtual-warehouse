# Third-Party 3D Asset Notices

This repository includes optimized `.glb` conversions of open-source 3D industrial simulation assets from **NVIDIA SimReady**, distributed under the **Creative Commons Attribution 4.0 International License (CC BY 4.0)**.

- **License Text:** https://creativecommons.org/licenses/by/4.0/
- **Upstream OpenUSD Catalogs (NVIDIA Corporation):**
  - https://huggingface.co/datasets/nvidia/simready-assets
  - https://huggingface.co/datasets/nvidia/simready-central-library
  - https://huggingface.co/datasets/nvidia/PhysicalAI-SimReady-Warehouse-01
- **WebGL LOD Conversion Pipeline (`codepawl/simready-glb`):**
  - https://huggingface.co/datasets/codepawl/simready-glb

## Attributed Assets in `public/models/simready/`

1. **`forklift.glb`**
   - Upstream SimReady Asset ID: `vehicle_forklift_blue_a01`
   - Creator / Source: NVIDIA SimReady Assets
   - License: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
   - Modifications: Converted from OpenUSD to glTF 2.0 LOD3 (`EXT_meshopt_compression`, `KHR_mesh_quantization`, `KHR_texture_basisu`).

2. **`robot_arm.glb`**
   - Upstream SimReady Asset ID: `robotic_system_arm_b01`
   - Creator / Source: NVIDIA SimReady Assets
   - License: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
   - Modifications: Converted from OpenUSD to glTF 2.0 LOD3 (`EXT_meshopt_compression`, `KHR_mesh_quantization`, `KHR_texture_basisu`).

3. **`pallet_jack.glb`**
   - Upstream SimReady Asset ID: `palletJack_lowProfile_a01`
   - Creator / Source: NVIDIA SimReady Assets
   - License: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
   - Modifications: Converted from OpenUSD to glTF 2.0 LOD3 (`EXT_meshopt_compression`, `KHR_mesh_quantization`, `KHR_texture_basisu`).

---

All parametric mechanical CAD `.step` files in `cad/exports/`, the master Blender scene in `blender/virtual_warehouse_master.blend`, and the modular `.glb` kits in `public/models/kit/` are original clean-room works authored for this project.
