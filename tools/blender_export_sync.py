#!/usr/bin/env python3
"""
Non-Destructive Blender -> Web Synchronizer (`tools/blender_export_sync.py`)
============================================================================
Usage (called by `npm run pipeline:3d` / `tools/mac_pipeline.sh`):
    blender --background blender/virtual_warehouse_master.blend \
        --python-exit-code 1 --python tools/blender_export_sync.py

Loads the EXISTING `blender/virtual_warehouse_master.blend` WITHOUT resetting or
overwriting it, preserving any mesh, material, rig, camera, or marker edits made
by the user in Blender, and exports:
  1. All 7 modular `.glb` kits in `public/models/kit/` directly from the master
     scene's collections (`04_Robot_ACR_9m6`, `05_Robot_K50_AMR`, etc.).
  2. `src/sim/generated-layout.json` extracted live from the `SIM_MARKERS`
     objects, transforms, cameras, and custom properties in the `.blend` file.
"""
import json
from pathlib import Path
import bpy
from mathutils import Vector

ROOT_DIR = Path(__file__).resolve().parent.parent
KIT_DIR = ROOT_DIR / "public" / "models" / "kit"
LAYOUT_JSON = ROOT_DIR / "src" / "sim" / "generated-layout.json"

KIT_COLLECTION_MAP: list[tuple[str, str]] = [
    ("04_Robot_ACR_9m6", "acr_robot_9m6.glb"),
    ("05_Robot_K50_AMR", "k50_amr.glb"),
    ("06_Station_MultiTote_Loader", "multi_tote_loader.glb"),
    ("07_Station_UPick_GTP", "upick_station.glb"),
    ("08_Station_Loop_DWS", "outbound_dws_cell.glb"),
    ("09A_Charger_ACR", "charger_acr.glb"),
    ("09B_Charger_AMR", "charger_amr.glb"),
]


def three_from_blender(vec: Vector) -> tuple[float, float, float]:
    """Convert Blender world coordinates (x_b, y_b, z_b) to Three.js (x, y_up, z_fwd)."""
    return (round(float(vec.x), 3), round(float(vec.z), 3), round(float(-vec.y), 3))


def ensure_layer_collections_selectable(layer_col: bpy.types.LayerCollection) -> None:
    layer_col.exclude = False
    layer_col.hide_viewport = False
    for child in layer_col.children:
        ensure_layer_collections_selectable(child)


def export_collection_glb(col_name: str, filename: str) -> None:
    col = bpy.data.collections.get(col_name)
    if col is None:
        raise RuntimeError(f"Required kit collection '{col_name}' not found in .blend scene.")

    KIT_DIR.mkdir(parents=True, exist_ok=True)
    ensure_layer_collections_selectable(bpy.context.view_layer.layer_collection)

    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    bpy.ops.object.select_all(action="DESELECT")
    objs = list(col.all_objects)
    if not objs:
        raise RuntimeError(f"Collection '{col_name}' contains 0 objects to export.")

    for obj in objs:
        obj.hide_viewport = False
        obj.hide_set(False)
        obj.select_set(True)

    out_path = KIT_DIR / filename
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    bpy.ops.object.select_all(action="DESELECT")
    print(f"  [SYNC GLB] {col_name} -> {filename} ({out_path.stat().st_size // 1024} KB)")


def extract_layout_manifest_from_scene() -> dict:
    markers_col = bpy.data.collections.get("SIM_MARKERS")
    if markers_col is None:
        raise RuntimeError("Required 'SIM_MARKERS' collection not found in .blend scene.")

    bpy.context.view_layer.update()
    objs = {obj.name: obj for obj in markers_col.all_objects}

    hall_obj = objs.get("MARKER_HALL")
    if hall_obj is None:
        raise RuntimeError("Missing 'MARKER_HALL' Empty in 'SIM_MARKERS'.")

    hall = {
        "x": float(hall_obj.get("half_x", 54.0)),
        "z": float(hall_obj.get("half_z", 35.0)),
        "wallH": float(hall_obj.get("wallH", 10.8)),
    }
    levels = json.loads(str(hall_obj.get("levels_json", "[0.9, 2.0, 3.1, 4.2, 5.3, 6.4, 7.5, 8.6]")))
    rack_height = float(hall_obj.get("rackHeight", 9.6))

    rack_rows = []
    for name in sorted(k for k in objs if k.startswith("MARKER_RACK_")):
        o = objs[name]
        tx, _, tz = three_from_blender(o.matrix_world.translation)
        rack_rows.append(
            {
                "id": str(o.get("id", name.replace("MARKER_RACK_", ""))),
                "block": str(o.get("block", "A")),
                "x": tx,
                "z": tz,
                "length": float(o.get("length", 24.0)),
                "levels": int(o.get("levels", len(levels))),
                "slotsPerLevel": int(o.get("slotsPerLevel", 24)),
            }
        )

    acr_aisles = []
    for name in sorted(k for k in objs if k.startswith("MARKER_AISLE_")):
        o = objs[name]
        cx, _, cz = three_from_blender(o.matrix_world.translation)
        span_x = float(o.get("spanX", 21.6))
        transfer_offset_x = float(o.get("transferOffsetX", -14.5))
        acr_aisles.append(
            {
                "id": str(o.get("id", name.replace("MARKER_AISLE_", ""))),
                "block": str(o.get("block", "A")),
                "z": cz,
                "xMin": round(cx - span_x / 2.0, 3),
                "xMax": round(cx + span_x / 2.0, 3),
                "transferX": round(cx + transfer_offset_x, 3),
                "northRow": str(o.get("northRow", "A1")),
                "southRow": str(o.get("southRow", "A2")),
            }
        )

    station_order = {"WS1": 0, "WS3": 1, "WS2": 2, "WS4": 3, "WS5": 4}
    stations = []
    for name in sorted(
        (k for k in objs if k.startswith("MARKER_STATION_")),
        key=lambda k: station_order.get(k.replace("MARKER_STATION_", ""), 99),
    ):
        o = objs[name]
        sx, _, sz = three_from_blender(o.matrix_world.translation)
        sid = str(o.get("id", name.replace("MARKER_STATION_", "")))
        stations.append(
            {
                "id": sid,
                "kind": str(o.get("kind", "loader")),
                "name": str(o.get("name", sid)),
                "nameVi": str(o.get("nameVi", sid)),
                "descEn": str(o.get("descEn", "")),
                "descVi": str(o.get("descVi", "")),
                "x": sx,
                "z": sz,
                "rate": int(o.get("rate", 60)),
                "queue": int(o.get("queue", 8)),
            }
        )

    # AMR loop geometry is SAFETY-CRITICAL: the loop rects must keep the AMRs
    # clear of the rack uprights / end protectors (see scripts/collision-check.mjs).
    # Collision fix 2026-12-07 (verified by scripts/loop-sweep.mjs, min upright
    # clearance 0.32 m): loop-a centre (-21.5, -5.5), sizeX 23.0, sizeZ 37.0,
    # corner 1.6; loop-b centre (10.25, -5.5), sizeX 22.5, sizeZ 37.0, corner 1.6.
    # The old rects (z0 -18.0, corner 2.6) drove AMRs through the A2/B2 upright
    # lines and the row end protectors. If the MARKER_LOOP_* objects in
    # master.blend still carry the old values, a re-sync REVERTS the fix —
    # move the markers to the values above first.
    loops = []
    for name in sorted(k for k in objs if k.startswith("MARKER_LOOP_")):
        o = objs[name]
        lx, _, lz = three_from_blender(o.matrix_world.translation)
        sx = float(o.get("sizeX", 23.5)) * float(o.scale.x)
        sz = float(o.get("sizeZ", 31.2)) * float(o.scale.y)
        loops.append(
            {
                "id": str(o.get("id", name.replace("MARKER_LOOP_", ""))),
                "name": str(o.get("name", "")),
                "x0": round(lx - sx / 2.0, 3),
                "z0": round(lz - sz / 2.0, 3),
                "x1": round(lx + sx / 2.0, 3),
                "z1": round(lz + sz / 2.0, 3),
                "corner": float(o.get("corner", 2.6)),
            }
        )

    conv_order = {"CV-IN": 0, "CV-U": 1, "CV-L": 2}
    conveyors = []
    for name in sorted(
        (k for k in objs if k.startswith("MARKER_CONVEYOR_")),
        key=lambda k: conv_order.get(k.replace("MARKER_CONVEYOR_", ""), 99),
    ):
        o = objs[name]
        cx, _, cz = three_from_blender(o.matrix_world.translation)
        rel_pts = json.loads(str(o.get("relPoints_json", "[]")))
        pts = [[round(cx + float(px), 3), round(cz + float(pz), 3)] for px, pz in rel_pts]
        conveyors.append(
            {
                "id": str(o.get("id", name.replace("MARKER_CONVEYOR_", ""))),
                "name": str(o.get("name", "")),
                "points": pts,
            }
        )

    dock_doors = []
    for name in sorted(k for k in objs if k.startswith("MARKER_DOCK_")):
        _, _, dz = three_from_blender(objs[name].matrix_world.translation)
        dock_doors.append(dz)
    dock_doors.sort()

    chargers = []
    for name in sorted(k for k in objs if k.startswith("MARKER_CHG_")):
        o = objs[name]
        cx, _, cz = three_from_blender(o.matrix_world.translation)
        chargers.append({"id": str(o.get("id", name.replace("MARKER_CHG_", ""))), "x": cx, "z": cz})

    acr_chargers = []
    for name in sorted(k for k in objs if k.startswith("MARKER_ACR_CHG_")):
        o = objs[name]
        cx, _, cz = three_from_blender(o.matrix_world.translation)
        acr_chargers.append({"id": str(o.get("id", name.replace("MARKER_ACR_CHG_", ""))), "x": cx, "z": cz})

    forklift_lanes = []
    for name in sorted(k for k in objs if k.startswith("MARKER_FLT_LANE_")):
        o = objs[name]
        lx, _, lz = three_from_blender(o.matrix_world.translation)
        span_x = float(o.get("spanX", 14.8))
        forklift_lanes.append(
            {
                "id": str(o.get("id", name.replace("MARKER_FLT_LANE_", ""))),
                "name": str(o.get("name", "")),
                "z": lz,
                "xStaging": round(lx - span_x / 2.0, 3),
                "xDock": round(lx + span_x / 2.0, 3),
            }
        )

    preset_order = ["Overview", "Front", "Left", "Right", "Back"]
    presets = []
    for pname in preset_order:
        cam_obj = objs.get(f"CAM_{pname}")
        if cam_obj is None:
            continue
        pos = list(three_from_blender(cam_obj.matrix_world.translation))
        tgt_obj = objs.get(f"CAM_TARGET_{pname}")
        if tgt_obj is not None:
            target = list(three_from_blender(tgt_obj.matrix_world.translation))
        else:
            # Fallback: project 35 m along camera -Z forward vector
            fwd = cam_obj.matrix_world.to_quaternion() @ Vector((0.0, 0.0, -35.0))
            target = list(three_from_blender(cam_obj.matrix_world.translation + fwd))
        presets.append({"name": pname, "pos": pos, "target": target})

    shuttle_block = None
    sb_obj = objs.get("MARKER_SHUTTLE_BLOCK_C")
    if sb_obj is not None:
        sbx, _, sbz = three_from_blender(sb_obj.matrix_world.translation)
        shuttle_block = {
            "id": str(sb_obj.get("id", "C")),
            "x": sbx,
            "z": sbz,
            "cols": int(sb_obj.get("cols", 12)),
            "lanes": int(sb_obj.get("lanes", 5)),
            "colPitch": float(sb_obj.get("colPitch", 2.0)),
            "lanePitch": float(sb_obj.get("lanePitch", 1.4)),
            "levels": [float(v) for v in json.loads(str(sb_obj.get("levels_json", "[0.25,1.85,3.45,5.05]")))],
            "lifterX": float(sb_obj.get("lifterX", 5.6)),
            "rackHeight": float(sb_obj.get("rackHeight", 6.4)),
        }

    return {
        "generatedBy": "tools/blender_export_sync.py (live SIM_MARKERS from virtual_warehouse_master.blend)",
        "hall": hall,
        "levels": levels,
        "rackHeight": rack_height,
        "rackRows": rack_rows,
        "acrAisles": acr_aisles,
        "stations": stations,
        "loops": loops,
        "conveyors": conveyors,
        "dockDoors": dock_doors,
        "chargers": chargers,
        "acrChargers": acr_chargers,
        "forkliftLanes": forklift_lanes,
        "shuttleBlock": shuttle_block,
        "presets": presets,
    }


def sync_from_open_blend() -> None:
    print("Synchronizing 7 modular .glb kits + layout JSON from open Blender master scene...")
    for col_name, glb_file in KIT_COLLECTION_MAP:
        export_collection_glb(col_name, glb_file)

    manifest = extract_layout_manifest_from_scene()
    LAYOUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    LAYOUT_JSON.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"  [SYNC JSON] {LAYOUT_JSON} ({len(manifest['rackRows'])} racks, {len(manifest['acrAisles'])} aisles)")


if __name__ == "__main__":
    sync_from_open_blend()
