#!/usr/bin/env python3
"""
Layer 2 — Blender 4.x Parametric Master Scene Builder (`tools/blender_build_twin.py`)
=====================================================================================
Run headless (explicit parametric rebuild):
    blender --background --python-exit-code 1 --python tools/blender_build_twin.py -- --force-overwrite

Note: For routine synchronization after editing `blender/virtual_warehouse_master.blend`
in Blender, run `npm run pipeline:3d` (`tools/blender_export_sync.py`) instead — this
builder refuses to overwrite an existing `.blend` file unless `--force-overwrite` is passed.

What this script does:
  1. Authors beveled, PBR-textured CAD-grade 3D equipment modules in metric 1:1 scale
     (1 unit = 1.0 m; -Y forward in Blender -> +Z forward in glTF / Three.js; +Z up -> +Y up).
  2. Populates the complete 1:1 Showroom Master Scene (108 m x 70 m x 10.8 m) with linked
     instances, Sun lighting, 5 Blender Preset Cameras (with Track-To target Empties), and
     `SIM_MARKERS` Empties, saving `blender/virtual_warehouse_master.blend`.
  3. Invokes `blender_export_sync.sync_from_open_blend()` to export all 7 articulated /
     modular `.glb` packages into `public/models/kit/`:
       - acr_robot_9m6.glb        (9.6 m twin-mast 6-tray telescopic ACR w/ rigged carriage & 2-stage fork)
       - k50_amr.glb              (Low-profile under-rack shuttle AMR w/ lift turntable & tote)
       - multi_tote_loader.glb    (Simultaneous 4-tote vertical loader + safety fence + steel rollers)
       - upick_station.glb        (Ergonomic Pick-to-Light gantry + HMI + 12-cubby Put-Wall)
       - outbound_dws_cell.glb    (5-sided DWS laser vision tunnel + packing console + arm pedestal)
       - charger_acr.glb          (Upright ACR fast-charger contact mast)
       - charger_amr.glb          (Inductive AMR floor charging pad)
     and extract `src/sim/generated-layout.json` live from the `SIM_MARKERS` objects.
"""
import json
import math
from pathlib import Path
import bpy
import bmesh
from mathutils import Euler, Vector

ROOT_DIR = Path(__file__).resolve().parent.parent
KIT_DIR = ROOT_DIR / "public" / "models" / "kit"
BLEND_OUT = ROOT_DIR / "blender" / "virtual_warehouse_master.blend"
LAYOUT_JSON = ROOT_DIR / "src" / "sim" / "generated-layout.json"


# ---------------------------------------------------------------------------
# Coordinate helper: Three.js (x, y_up, z_fwd) -> Blender (x, -z_fwd, y_up)
# Because Blender glTF exporter maps (x_b, y_b, z_b) -> (x_b, z_b, -y_b)
# ---------------------------------------------------------------------------
def bpos(x: float, y_up: float, z_fwd: float) -> tuple[float, float, float]:
    return (float(x), float(-z_fwd), float(y_up))


def bsize(sx: float, sy_up: float, sz_fwd: float) -> tuple[float, float, float]:
    return (float(sx), float(sz_fwd), float(sy_up))


# ---------------------------------------------------------------------------
# Reset & PBR Material Library
# ---------------------------------------------------------------------------
def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def make_pbr(
    name: str,
    hex_color: str,
    metallic: float = 0.2,
    roughness: float = 0.45,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")

    def srgb_to_lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    h = hex_color.lstrip("#")
    r, g, b = (srgb_to_lin(int(h[i : i + 2], 16) / 255.0) for i in (0, 2, 4))
    bsdf.inputs["Base Color"].default_value = (r, g, b, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness

    if emission_hex and emission_strength > 0:
        eh = emission_hex.lstrip("#")
        er, eg, eb = (srgb_to_lin(int(eh[i : i + 2], 16) / 255.0) for i in (0, 2, 4))
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (er, eg, eb, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = (er, eg, eb, 1.0)
    return mat


def create_materials() -> dict[str, bpy.types.Material]:
    return {
        "graphite": make_pbr("MAT_Graphite_Steel", "#1d2530", metallic=0.58, roughness=0.38),
        "slate": make_pbr("MAT_Slate_Metal", "#3b4754", metallic=0.62, roughness=0.40),
        "alu": make_pbr("MAT_Brushed_Aluminum", "#d4dde6", metallic=0.88, roughness=0.26),
        "cobalt": make_pbr("MAT_Cobalt_Body", "#0d3d8f", metallic=0.32, roughness=0.34),
        "cyan_metal": make_pbr("MAT_Cyan_Accent", "#0284c7", metallic=0.35, roughness=0.32),
        "yellow": make_pbr("MAT_Safety_Yellow", "#e5a812", metallic=0.22, roughness=0.36),
        "amber": make_pbr("MAT_Safety_Amber", "#e67e17", metallic=0.28, roughness=0.38),
        "rubber": make_pbr("MAT_Rubber_Tire", "#14171c", metallic=0.04, roughness=0.84),
        "roller": make_pbr("MAT_Chrome_Roller", "#bcc6d0", metallic=0.92, roughness=0.18),
        "tote_blue": make_pbr("MAT_Tote_Blue", "#1d5bbf", metallic=0.05, roughness=0.50),
        "tote_cyan": make_pbr("MAT_Tote_Cyan", "#0369a1", metallic=0.05, roughness=0.50),
        "tote_slate": make_pbr("MAT_Tote_Slate", "#334155", metallic=0.06, roughness=0.52),
        "cardboard": make_pbr("MAT_Kraft_Carton", "#b48248", metallic=0.02, roughness=0.82),
        "floor_mat": make_pbr("MAT_AntiFatigue_Mat", "#202731", metallic=0.05, roughness=0.88),
        "copper": make_pbr("MAT_Copper_Contact", "#c87533", metallic=0.92, roughness=0.25),
        "led_green": make_pbr("MAT_LED_Green", "#22c55e", 0.0, 0.25, "#22c55e", 2.2),
        "led_cyan": make_pbr("MAT_LED_Cyan", "#06b6d4", 0.0, 0.25, "#06b6d4", 2.0),
        "led_red": make_pbr("MAT_LED_Red", "#ef4444", 0.0, 0.25, "#ef4444", 2.6),
        "hmi_screen": make_pbr("MAT_HMI_Screen", "#0b3d91", 0.05, 0.2, "#1d6ff2", 1.4),
    }


# ---------------------------------------------------------------------------
# Geometry Builders (Beveled CAD Boxes, Cylinders, Empties)
# ---------------------------------------------------------------------------
def ensure_collection(name: str, parent: bpy.types.Collection | None = None) -> bpy.types.Collection:
    col = bpy.data.collections.get(name)
    if not col:
        col = bpy.data.collections.new(name)
        (parent or bpy.context.scene.collection).children.link(col)
    return col


def link_exclusively(obj: bpy.types.Object, col: bpy.types.Collection) -> None:
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def add_empty(name: str, pos_three: tuple[float, float, float], col: bpy.types.Collection, parent=None) -> bpy.types.Object:
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = "PLAIN_AXES"
    emp.empty_display_size = 0.25
    col.objects.link(emp)
    if parent:
        emp.parent = parent
    emp.location = bpos(*pos_three)
    return emp


def add_bevel_box(
    name: str,
    size_three: tuple[float, float, float],
    pos_three: tuple[float, float, float],
    mat: bpy.types.Material,
    col: bpy.types.Collection,
    parent: bpy.types.Object | None = None,
    bevel: float = 0.012,
    rot_three: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(f"{name}_mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = bsize(*size_three)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=min(bevel, min(sx, sy, sz) * 0.28),
            segments=2,
            profile=0.5,
            affect="EDGES",
        )
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    if parent:
        obj.parent = parent
    obj.location = bpos(*pos_three)
    if any(rot_three):
        # Three (rx, ry, rz) -> Blender (rx, -rz, ry)
        obj.rotation_euler = Euler((rot_three[0], -rot_three[2], rot_three[1]), "XYZ")
    return obj


def add_cyl(
    name: str,
    radius: float,
    length: float,
    pos_three: tuple[float, float, float],
    mat: bpy.types.Material,
    col: bpy.types.Collection,
    parent: bpy.types.Object | None = None,
    axis: str = "Y",
    vertices: int = 20,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(f"{name}_mesh")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=vertices, radius1=radius, radius2=radius, depth=length)
    if axis == "X":
        bmesh.ops.rotate(bm, matrix=Euler((0.0, math.pi / 2, 0.0)).to_matrix(), verts=bm.verts)
    elif axis == "Z":
        # Three.js Z forward is Blender Y
        bmesh.ops.rotate(bm, matrix=Euler((math.pi / 2, 0.0, 0.0)).to_matrix(), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    if parent:
        obj.parent = parent
    obj.location = bpos(*pos_three)
    return obj


def add_ribbed_tote(
    name: str,
    pos_three: tuple[float, float, float],
    mat: bpy.types.Material,
    col: bpy.types.Collection,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """Single-mesh beveled ASRS tote with upper stacking rim (0.60 x 0.30 x 0.40 m — matches 600x400x300 mm CAD)."""
    mesh = bpy.data.meshes.new(f"{name}_mesh")
    bm = bmesh.new()
    # Main body (0.58 x 0.26 x 0.38 m) + top stacking collar (0.60 x 0.04 x 0.40 m) -> exact 0.60 x 0.30 x 0.40 m
    b1 = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=bsize(0.58, 0.26, 0.38), verts=b1["verts"])
    bmesh.ops.translate(bm, vec=bpos(0, 0.13, 0), verts=b1["verts"])

    b2 = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=bsize(0.60, 0.04, 0.40), verts=b2["verts"])
    bmesh.ops.translate(bm, vec=bpos(0, 0.28, 0), verts=b2["verts"])

    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.008, segments=1, affect="EDGES")
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    if parent:
        obj.parent = parent
    obj.location = bpos(*pos_three)
    return obj


# ---------------------------------------------------------------------------
# Module 1: 9.6 m Twin-Mast 6-Tray Telescopic ACR (`acr_robot_9m6.glb`)
# ---------------------------------------------------------------------------
def build_acr_module(mats: dict[str, bpy.types.Material]) -> bpy.types.Collection:
    col = ensure_collection("04_Robot_ACR_9m6")
    root = add_empty("ACR_Root", (0, 0, 0), col)

    # Beveled base chassis + cobalt side cowls + safety bumpers
    add_bevel_box("ACR_Base_Frame", (1.06, 0.30, 1.48), (0, 0.21, 0), mats["graphite"], col, root, bevel=0.028)
    add_bevel_box("ACR_Side_Cowl", (1.11, 0.13, 1.14), (0, 0.28, 0), mats["cobalt"], col, root, bevel=0.018)
    add_bevel_box("ACR_Bumper_Front", (1.02, 0.07, 0.07), (0, 0.11, 0.75), mats["yellow"], col, root, bevel=0.01)
    add_bevel_box("ACR_Bumper_Rear", (1.02, 0.07, 0.07), (0, 0.11, -0.75), mats["yellow"], col, root, bevel=0.01)

    for i, (wx, wz) in enumerate([(-0.46, 0.48), (0.46, 0.48), (-0.46, -0.48), (0.46, -0.48)]):
        add_cyl(f"ACR_Wheel_{i}", 0.09, 0.07, (wx, 0.09, wz), mats["rubber"], col, root, axis="X")

    add_cyl("ACR_Lidar", 0.072, 0.095, (0, 0.41, 0.62), mats["graphite"], col, root, axis="Y", vertices=16)

    # Twin extruded aluminum masts + cross-ties + top pulley head (mast head top at 9.65 m)
    for side, mx in [("L", -0.44), ("R", 0.44)]:
        add_bevel_box(f"ACR_Mast_{side}", (0.11, 9.18, 0.14), (mx, 4.94, 0.24), mats["alu"], col, root, bevel=0.008)
        add_bevel_box(f"ACR_Mast_Rail_{side}", (0.04, 9.10, 0.16), (mx, 4.94, 0.24), mats["slate"], col, root, bevel=0.004)

    for tie_y in (3.2, 6.3):
        add_bevel_box(f"ACR_Mast_Tie_{int(tie_y)}", (0.80, 0.07, 0.08), (0, tie_y, 0.16), mats["slate"], col, root, bevel=0.006)

    add_bevel_box("ACR_Mast_Head", (1.06, 0.18, 0.28), (0, 9.56, 0.24), mats["cyan_metal"], col, root, bevel=0.016)
    add_cyl("ACR_Beacon", 0.085, 0.18, (0, 9.74, 0.24), mats["led_green"], col, root, axis="Y", vertices=14)

    # 6-tier cantilevered rear tote buffer rack (0.85 + idx * 0.66 m — matches CAD & engine.ts)
    for side, rx in [("L", -0.41), ("R", 0.41)]:
        add_bevel_box(f"ACR_Buffer_Post_{side}", (0.055, 4.35, 0.055), (rx, 2.52, -0.58), mats["slate"], col, root, bevel=0.005)

    tote_mats = [mats["tote_blue"], mats["tote_cyan"], mats["cardboard"], mats["tote_slate"], mats["tote_blue"], mats["tote_cyan"]]
    for idx in range(6):
        ty = 0.85 + idx * 0.66
        add_bevel_box(f"ACR_Buffer_Shelf_{idx}", (0.86, 0.045, 0.62), (0, ty, -0.30), mats["slate"], col, root, bevel=0.005)
        add_ribbed_tote(f"ACR_Tray_Tote_{idx}", (0, ty + 0.03, -0.30), tote_mats[idx], col, root)

    # Articulated Lift Carriage -> 2-Stage Telescopic Fork -> Carried Tote
    # Sized so Stage 1 (0.48 * reach) + Stage 2 (0.52 * reach) maintain >= 21 cm rail overlap at 1.70 m reach
    carriage = add_empty("ACR_Lift_Carriage", (0, 0.0, 0.24), col, root)
    add_bevel_box("ACR_Carriage_Body", (1.04, 0.19, 0.60), (0, 0, 0), mats["amber"], col, carriage, bevel=0.014)

    stage1 = add_empty("ACR_Fork_Stage1", (0, 0.10, 0), col, carriage)
    add_bevel_box("ACR_Stage1_Slide", (1.08, 0.045, 0.50), (0, 0, 0), mats["slate"], col, stage1, bevel=0.005)

    stage2 = add_empty("ACR_Fork_Stage2", (0, 0.04, 0), col, stage1)
    add_bevel_box("ACR_Fork_Blade_F", (1.12, 0.04, 0.085), (0, 0, 0.21), mats["graphite"], col, stage2, bevel=0.005)
    add_bevel_box("ACR_Fork_Blade_R", (1.12, 0.04, 0.085), (0, 0, -0.21), mats["graphite"], col, stage2, bevel=0.005)
    add_ribbed_tote("ACR_Carriage_Tote", (0, 0.02, 0), mats["tote_cyan"], col, stage2)

    return col


# ---------------------------------------------------------------------------
# Module 2: Low-Profile Under-Rack K50 Shuttle AMR (`k50_amr.glb`)
# ---------------------------------------------------------------------------
def build_k50_module(mats: dict[str, bpy.types.Material]) -> bpy.types.Collection:
    col = ensure_collection("05_Robot_K50_AMR")
    root = add_empty("K50_Root", (0, 0, 0), col)

    add_bevel_box("K50_Chassis", (0.78, 0.19, 0.94), (0, 0.125, 0), mats["graphite"], col, root, bevel=0.045)
    add_bevel_box("K50_Trim", (0.80, 0.05, 0.72), (0, 0.16, 0), mats["cobalt"], col, root, bevel=0.015)
    add_bevel_box("K50_Status_LED", (0.34, 0.035, 0.04), (0, 0.17, 0.47), mats["led_green"], col, root, bevel=0.005)

    for i, (wx, wz) in enumerate([(-0.33, 0.28), (0.33, 0.28), (-0.33, -0.28), (0.33, -0.28)]):
        add_cyl(f"K50_Wheel_{i}", 0.055, 0.045, (wx, 0.055, wz), mats["rubber"], col, root, axis="X", vertices=14)

    deck = add_empty("K50_Lift_Deck", (0, 0.23, 0), col, root)
    add_cyl("K50_Turntable", 0.28, 0.04, (0, 0.02, 0), mats["alu"], col, deck, axis="Y", vertices=20)
    add_ribbed_tote("K50_Carried_Tote", (0, 0.04, 0), mats["tote_blue"], col, deck)

    return col


# ---------------------------------------------------------------------------
# Module 3: Simultaneous 4-Tote Vertical Loader (`multi_tote_loader.glb`)
# ---------------------------------------------------------------------------
def build_multitote_module(mats: dict[str, bpy.types.Material]) -> bpy.types.Collection:
    col = ensure_collection("06_Station_MultiTote_Loader")
    root = add_empty("MTL_Root", (0, 0, 0), col)

    # 4-post structural loader tower (x = -1.1, z = -0.4, height = 4.35 m)
    for idx, (px, pz) in enumerate([(-1.85, -1.1), (-0.35, -1.1), (-1.85, 0.3), (-0.35, 0.3)]):
        add_bevel_box(f"MTL_Post_{idx}", (0.11, 4.35, 0.11), (px, 2.175, pz), mats["graphite"], col, root, bevel=0.01)

    add_bevel_box("MTL_Top_Cap", (1.68, 0.20, 1.58), (-1.10, 4.42, -0.40), mats["cobalt"], col, root, bevel=0.018)
    add_cyl("MTL_Tower_Beacon", 0.07, 0.16, (-1.10, 4.60, -0.40), mats["led_cyan"], col, root, axis="Y", vertices=14)

    # Animated 4-tote extractor carriage (4 trays matching CAD `multitote_loader.step`)
    ext = add_empty("MTL_Extractor", (-1.10, 0.95, -0.40), col, root)
    for i in range(4):
        dy = i * 0.56
        add_bevel_box(f"MTL_Tray_{i}", (1.28, 0.05, 0.88), (0, dy, 0), mats["amber"], col, ext, bevel=0.006)
        add_ribbed_tote(f"MTL_Tote_{i}", (0, dy + 0.03, 0), mats["tote_blue" if i % 2 == 0 else "tote_cyan"], col, ext)

    # Safety fencing & optical light-curtain pillars
    for side, fx in [("L", -2.55), ("R", 2.55)]:
        add_bevel_box(f"MTL_Fence_PostA_{side}", (0.08, 1.75, 0.08), (fx, 0.875, -1.65), mats["yellow"], col, root, bevel=0.008)
        add_bevel_box(f"MTL_Fence_PostB_{side}", (0.08, 1.75, 0.08), (fx, 0.875, 1.65), mats["yellow"], col, root, bevel=0.008)
        add_bevel_box(f"MTL_Fence_RailTop_{side}", (0.06, 0.06, 3.30), (fx, 1.68, 0), mats["yellow"], col, root, bevel=0.006)
        add_bevel_box(f"MTL_Fence_RailMid_{side}", (0.05, 0.05, 3.30), (fx, 0.90, 0), mats["yellow"], col, root, bevel=0.006)

    # Powered induction roller table + HMI console
    add_bevel_box("MTL_Roller_Rail_F", (2.25, 0.12, 0.07), (1.05, 0.84, 0.85), mats["slate"], col, root, bevel=0.008)
    add_bevel_box("MTL_Roller_Rail_R", (2.25, 0.12, 0.07), (1.05, 0.84, 0.05), mats["slate"], col, root, bevel=0.008)
    for r_i in range(9):
        rx = 0.05 + r_i * 0.25
        add_cyl(f"MTL_Roller_{r_i}", 0.032, 0.74, (rx, 0.86, 0.45), mats["roller"], col, root, axis="Z", vertices=12)
    for lx in (0.1, 2.0):
        add_bevel_box(f"MTL_Leg_{lx}", (0.08, 0.80, 0.78), (lx, 0.40, 0.45), mats["graphite"], col, root, bevel=0.006)

    add_cyl("MTL_HMI_Post", 0.045, 1.35, (1.85, 0.675, -0.35), mats["graphite"], col, root, axis="Y", vertices=12)
    add_bevel_box("MTL_HMI_Screen", (0.64, 0.42, 0.05), (1.85, 1.42, -0.35), mats["hmi_screen"], col, root, bevel=0.008, rot_three=(-0.22, 0, 0))

    return col


# ---------------------------------------------------------------------------
# Module 4: Ergonomic U-Shaped Picking Workstation (`upick_station.glb`)
# ---------------------------------------------------------------------------
def build_upick_module(mats: dict[str, bpy.types.Material]) -> bpy.types.Collection:
    col = ensure_collection("07_Station_UPick_GTP")
    root = add_empty("UPick_Root", (0, 0, 0), col)

    add_bevel_box("UP_Platform", (4.40, 0.06, 2.70), (0, 0.03, 0.10), mats["floor_mat"], col, root, bevel=0.015)

    # Pick-to-Light Gantry Arch
    add_bevel_box("UP_Arch_L", (0.12, 2.90, 0.12), (-1.65, 1.45, -1.10), mats["graphite"], col, root, bevel=0.01)
    add_bevel_box("UP_Arch_R", (0.12, 2.90, 0.12), (1.65, 1.45, -1.10), mats["graphite"], col, root, bevel=0.01)
    add_bevel_box("UP_Arch_Header", (3.44, 0.18, 0.20), (0, 2.88, -1.10), mats["cobalt"], col, root, bevel=0.014)
    add_bevel_box("UPick_Light_Strip", (2.85, 0.065, 0.07), (0, 2.76, -1.00), mats["led_green"], col, root, bevel=0.006)

    # Operator WES Touchscreen Console
    add_cyl("UP_HMI_Stand", 0.05, 1.28, (0, 0.64, -0.72), mats["slate"], col, root, axis="Y", vertices=14)
    add_bevel_box("UP_HMI_Panel", (0.72, 0.46, 0.055), (0, 1.38, -0.72), mats["hmi_screen"], col, root, bevel=0.008, rot_three=(-0.28, 0, 0))

    # 12-Cubby Angled Order Put-Wall + Active Order Totes
    add_bevel_box("UP_PutWall_Back", (3.85, 2.55, 0.10), (0, 1.28, 1.58), mats["slate"], col, root, bevel=0.012)
    for sx in (-1.88, -0.63, 0.63, 1.88):
        add_bevel_box(f"UP_PW_Div_{sx}", (0.06, 2.50, 0.68), (sx, 1.26, 1.26), mats["graphite"], col, root, bevel=0.006)
    for sy in (0.48, 1.18, 1.88, 2.52):
        add_bevel_box(f"UP_PW_Shelf_{sy}", (3.82, 0.055, 0.68), (0, sy, 1.26), mats["amber"], col, root, bevel=0.006)

    for ci, cx in enumerate([-1.25, 0.0, 1.25]):
        for rj, cy in enumerate([0.52, 1.22, 1.92]):
            tmat = mats["tote_blue"] if (ci + rj) % 2 == 0 else mats["cardboard"]
            add_ribbed_tote(f"UP_PW_Tote_{ci}_{rj}", (cx, cy, 1.24), tmat, col, root)

    return col


# ---------------------------------------------------------------------------
# Module 5: Outbound DWS Vision Tunnel & Arm Cell (`outbound_dws_cell.glb`)
# ---------------------------------------------------------------------------
def build_outbound_module(mats: dict[str, bpy.types.Material]) -> bpy.types.Collection:
    col = ensure_collection("08_Station_Loop_DWS")
    root = add_empty("Outbound_Root", (0, 0, 0), col)

    # 5-Sided DWS Barcode / Dimensioning Tunnel spanning conveyor at z = -2.0
    add_bevel_box("DWS_Leg_L", (0.12, 2.65, 0.42), (-2.95, 1.325, -2.0), mats["graphite"], col, root, bevel=0.01)
    add_bevel_box("DWS_Leg_R", (0.12, 2.65, 0.42), (-1.45, 1.325, -2.0), mats["graphite"], col, root, bevel=0.01)
    add_bevel_box("DWS_Hood", (1.68, 0.28, 0.56), (-2.20, 2.68, -2.0), mats["cobalt"], col, root, bevel=0.016)
    add_bevel_box("DWS_Laser_Bar", (1.34, 0.045, 0.12), (-2.20, 2.52, -2.0), mats["led_red"], col, root, bevel=0.005)

    # Robotic Arm Pedestal Base (at x=1.8, z=0.4)
    add_cyl("Arm_Pedestal_Base", 0.52, 0.12, (1.80, 0.06, 0.40), mats["graphite"], col, root, axis="Y", vertices=20)
    add_cyl("Arm_Pedestal_Col", 0.38, 0.62, (1.80, 0.39, 0.40), mats["yellow"], col, root, axis="Y", vertices=20)

    # Packing Workbench + HMI
    add_bevel_box("Out_Bench_Top", (2.40, 0.10, 1.08), (-2.20, 0.92, 0.60), mats["alu"], col, root, bevel=0.01)
    for lx in (-3.25, -1.15):
        add_bevel_box(f"Out_Bench_Leg_{lx}", (0.09, 0.88, 0.96), (lx, 0.44, 0.60), mats["graphite"], col, root, bevel=0.006)
    add_bevel_box("Out_HMI", (0.66, 0.42, 0.055), (-1.60, 1.44, 0.28), mats["hmi_screen"], col, root, bevel=0.008, rot_three=(-0.22, 0, 0))

    return col


# ---------------------------------------------------------------------------
# Module 6: Chargers (`chargers.glb`)
# ---------------------------------------------------------------------------
def build_chargers_module(mats: dict[str, bpy.types.Material]) -> tuple[bpy.types.Collection, bpy.types.Collection]:
    col_acr = ensure_collection("09A_Charger_ACR")
    root_acr = add_empty("ACR_Charger_Root", (0, 0, 0), col_acr)
    add_bevel_box("ACR_Chg_Cabinet", (0.88, 2.35, 0.78), (0, 1.175, 0), mats["graphite"], col_acr, root_acr, bevel=0.022)
    add_bevel_box("ACR_Chg_Header", (0.90, 0.24, 0.80), (0, 2.26, 0), mats["cobalt"], col_acr, root_acr, bevel=0.014)
    add_bevel_box("ACR_Chg_LED", (0.52, 0.12, 0.04), (0, 1.82, 0.40), mats["led_green"], col_acr, root_acr, bevel=0.005)
    add_bevel_box("ACR_Chg_Shoe_L", (0.14, 0.08, 0.14), (-0.22, 0.36, 0.42), mats["copper"], col_acr, root_acr, bevel=0.008)
    add_bevel_box("ACR_Chg_Shoe_R", (0.14, 0.08, 0.14), (0.22, 0.36, 0.42), mats["copper"], col_acr, root_acr, bevel=0.008)

    col_amr = ensure_collection("09B_Charger_AMR")
    root_amr = add_empty("AMR_Charger_Root", (0, 0, 0), col_amr)
    add_bevel_box("AMR_Chg_Pad", (2.20, 0.08, 1.65), (0, 0.04, 0), mats["graphite"], col_amr, root_amr, bevel=0.02)
    add_bevel_box("AMR_Chg_Coil", (1.65, 0.025, 1.18), (0, 0.09, 0), mats["led_green"], col_amr, root_amr, bevel=0.006)
    add_bevel_box("AMR_Chg_Pillar", (0.44, 0.75, 0.28), (0, 0.38, -0.68), mats["slate"], col_amr, root_amr, bevel=0.014)

    return col_acr, col_amr


# ---------------------------------------------------------------------------
# Export Individual Collection as Clean Y-Up glTF 2.0 (.glb)
# ---------------------------------------------------------------------------
def export_collection_glb(col: bpy.types.Collection, filename: str) -> None:
    KIT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in col.all_objects:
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
    print(f"  [GLB] {filename} ({out_path.stat().st_size // 1024} KB)")


# ---------------------------------------------------------------------------
# Author 1:1 Showroom Layout in `SIM_MARKERS` + Full Master .blend Preview
# ---------------------------------------------------------------------------
def build_master_showroom(
    mats: dict[str, bpy.types.Material],
    kit_collections: dict[str, bpy.types.Collection],
) -> None:
    """
    Populates `SIM_MARKERS` Empties & 5 Blender Preset Cameras (with Track-To target
    Empties and custom properties) for the 1:1 ASRS warehouse showroom (108 m x 70 m x 10.8 m,
    8-level narrow-aisle high-bay racks w/ under-rack K50 AMR clearance, 6 ACR aisles,
    4 stations, 5 dock doors) and saves `blender/virtual_warehouse_master.blend`.
    """
    hall = {"x": 54, "z": 35, "wallH": 10.8}
    levels = [0.90, 2.00, 3.10, 4.20, 5.30, 6.40, 7.50, 8.60]
    rack_height = 9.60

    # Narrow-aisle high-bay ASRS pitch: 3.40 m center-to-center (1.95 m clear aisle
    # between +-0.725 m rack faces; 1.70 m from aisle centerline to rack row center,
    # matching the 2-stage telescopic ACR fork stroke with >=21 cm rail overlap).
    rack_rows = [
        {"id": "A1", "block": "A", "x": -26.0, "z": -22.2, "length": 24.0, "levels": 8, "slotsPerLevel": 24},
        {"id": "A2", "block": "A", "x": -26.0, "z": -18.8, "length": 24.0, "levels": 8, "slotsPerLevel": 24},
        {"id": "A3", "block": "A", "x": -26.0, "z": -15.4, "length": 24.0, "levels": 8, "slotsPerLevel": 24},
        {"id": "A4", "block": "A", "x": -26.0, "z": -12.0, "length": 24.0, "levels": 8, "slotsPerLevel": 24},
        {"id": "B1", "block": "B", "x": 4.0, "z": -22.2, "length": 24.0, "levels": 8, "slotsPerLevel": 24},
        {"id": "B2", "block": "B", "x": 4.0, "z": -18.8, "length": 24.0, "levels": 8, "slotsPerLevel": 24},
        {"id": "B3", "block": "B", "x": 4.0, "z": -15.4, "length": 24.0, "levels": 8, "slotsPerLevel": 24},
        {"id": "B4", "block": "B", "x": 4.0, "z": -12.0, "length": 24.0, "levels": 8, "slotsPerLevel": 24},
    ]

    acr_aisles = [
        {"id": "aisle-a1", "block": "A", "z": -20.5, "xMin": -36.8, "xMax": -15.2, "transferX": -40.5, "northRow": "A1", "southRow": "A2"},
        {"id": "aisle-a2", "block": "A", "z": -17.1, "xMin": -36.8, "xMax": -15.2, "transferX": -40.5, "northRow": "A2", "southRow": "A3"},
        {"id": "aisle-a3", "block": "A", "z": -13.7, "xMin": -36.8, "xMax": -15.2, "transferX": -40.5, "northRow": "A3", "southRow": "A4"},
        {"id": "aisle-b1", "block": "B", "z": -20.5, "xMin": -6.8, "xMax": 14.8, "transferX": 18.5, "northRow": "B1", "southRow": "B2"},
        {"id": "aisle-b2", "block": "B", "z": -17.1, "xMin": -6.8, "xMax": 14.8, "transferX": 18.5, "northRow": "B2", "southRow": "B3"},
        {"id": "aisle-b3", "block": "B", "z": -13.7, "xMin": -6.8, "xMax": 14.8, "transferX": 18.5, "northRow": "B3", "southRow": "B4"},
    ]

    stations = [
        {
            "id": "WS1",
            "kind": "loader",
            "name": "Inbound Station",
            "nameVi": "Trạm Nạp Đa Thùng Tự Động",
            "descEn": "Simultaneous 4-tote vertical loader/unloader with safety light curtains",
            "descVi": "Tháp nạp/xả đồng thời 4 thùng từ ACR kèm rèm quang an toàn",
            "x": -34.0,
            "z": 19.0,
            "rate": 76,
            "queue": 9,
        },
        {
            "id": "WS3",
            "kind": "u-pick",
            "name": "U-Shaped Picking Station",
            "nameVi": "Trạm Chọn Hàng Chữ U",
            "descEn": "Ergonomic Goods-to-Person U-conveyor with Pick-to-Light & 12-slot Put-Wall",
            "descVi": "Băng chuyền chữ U Goods-to-Person tích hợp đèn Pick-to-Light & Put-Wall 12 ô",
            "x": -10.0,
            "z": 24.0,
            "rate": 88,
            "queue": 12,
        },
        {
            "id": "WS2",
            "kind": "loop-out",
            "name": "Outbound Station",
            "nameVi": "Trạm Xuất Loop & Cánh Tay Robot",
            "descEn": "High-volume loop conveyor with 5-sided DWS scanner & SimReady robotic arm",
            "descVi": "Băng chuyền vòng khép kín kèm cổng quét DWS & cánh tay robot SimReady",
            "x": 16.0,
            "z": 24.0,
            "rate": 104,
            "queue": 15,
        },
        {
            "id": "WS4",
            "kind": "pallet",
            "name": "Pallet Staging Zone",
            "nameVi": "Bãi Tập Kết Pallet Dock",
            "descEn": "Dock pallet staging lanes served by autonomous stacker AGVs and forklifts",
            "descVi": "Làn tập kết pallet xuất nhập phục vụ bởi xe nâng tự hành AGV & forklift",
            "x": 33.0,
            "z": -5.0,
            "rate": 36,
            "queue": 5,
        },
        {
            "id": "WS5",
            "kind": "shuttle-block",
            "name": "4-Way Shuttle Block C",
            "nameVi": "Khối Kệ Shuttle 4 Hướng C",
            "descEn": "4-level high-density Euro pallet block (240 slots) with vertical lifter & dual 4-way shuttles",
            "descVi": "Khối kệ pallet mật độ cao 4 tầng (240 ô) có thang nâng đứng & 2 xe con thoi 4 hướng",
            "x": -8.0,
            "z": -28.8,
            "rate": 52,
            "queue": 7,
        },
    ]

    loops = [
        {"id": "loop-a", "name": "Block A Under-Rack ↔ U-Pick Loop", "x0": -33.5, "z0": -18.0, "x1": -10.0, "z1": 13.0, "corner": 2.6},
        {"id": "loop-b", "name": "Block B Under-Rack ↔ Outbound Loop", "x0": -2.0, "z0": -18.0, "x1": 21.5, "z1": 13.0, "corner": 2.6},
    ]

    conveyors = [
        {"id": "CV-IN", "name": "Inbound Roller Line", "points": [[-40.5, 16.5], [-26.5, 16.5], [-26.5, 18.2], [-40.5, 18.2]]},
        {"id": "CV-U", "name": "U-shaped Conveyor", "points": [[-18.0, 17.5], [-2.0, 17.5], [-2.0, 22.0], [-14.0, 22.0], [-14.0, 19.6], [-18.0, 19.6]]},
        {"id": "CV-L", "name": "Loop Conveyor", "points": [[7.0, 17.5], [25.0, 17.5], [25.0, 22.0], [7.0, 22.0]]},
    ]

    dock_doors = [-20, -10, 0, 10, 20]
    chargers = [{"id": "CHG-1", "x": 38.0, "z": 28.5}, {"id": "CHG-2", "x": 44.0, "z": 28.5}]
    acr_chargers = [{"id": "ACR-CHG-1", "x": -45.5, "z": -24.5}, {"id": "ACR-CHG-2", "x": 23.5, "z": -24.5}]
    forklift_lanes = [
        {"id": "dock-north", "name": "North Dock Lane", "z": -15.0, "xStaging": 32.0, "xDock": 46.8},
        {"id": "dock-south", "name": "South Dock Lane", "z": 5.0, "xStaging": 32.0, "xDock": 46.8},
    ]

    presets = [
        {"name": "Overview", "pos": [48, 42, 56], "target": [-2, 1.5, -2]},
        {"name": "Front", "pos": [0, 9.5, 50], "target": [0, 4.0, -4]},
        {"name": "Left", "pos": [-50, 14, 4], "target": [-14, 4.5, -8]},
        {"name": "Right", "pos": [49, 14, 4], "target": [10, 4.0, -4]},
        {"name": "Back", "pos": [-4, 14, -48], "target": [-4, 4.5, -6]},
    ]

    markers_col = ensure_collection("SIM_MARKERS")
    showroom_col = ensure_collection("00_Showroom_1to1_Scene")

    add_bevel_box("Master_Floor_Slab", (hall["x"] * 2, 0.2, hall["z"] * 2), (0, -0.1, 0), mats["slate"], showroom_col, bevel=0.0)

    m_hall = add_empty("MARKER_HALL", (0, 0, 0), markers_col)
    m_hall["half_x"] = float(hall["x"])
    m_hall["half_z"] = float(hall["z"])
    m_hall["wallH"] = float(hall["wallH"])
    m_hall["rackHeight"] = float(rack_height)
    m_hall["levels_json"] = json.dumps(levels)

    for row in rack_rows:
        m = add_empty(f"MARKER_RACK_{row['id']}", (row["x"], 0, row["z"]), markers_col)
        m["id"] = row["id"]
        m["block"] = row["block"]
        m["levels"] = int(row["levels"])
        m["length"] = float(row["length"])
        m["slotsPerLevel"] = int(row["slotsPerLevel"])

    for i, aisle in enumerate(acr_aisles):
        cx = (aisle["xMin"] + aisle["xMax"]) / 2.0
        m = add_empty(f"MARKER_AISLE_{aisle['id']}", (cx, 0, aisle["z"]), markers_col)
        m["id"] = aisle["id"]
        m["block"] = aisle["block"]
        m["spanX"] = float(aisle["xMax"] - aisle["xMin"])
        m["transferOffsetX"] = float(aisle["transferX"] - cx)
        m["northRow"] = aisle["northRow"]
        m["southRow"] = aisle["southRow"]

        inst = bpy.data.objects.new(f"Preview_ACR_{i+1:02d}", None)
        inst.instance_type = "COLLECTION"
        inst.instance_collection = kit_collections["acr"]
        inst.location = bpos(cx, 0, aisle["z"])
        showroom_col.objects.link(inst)

    st_map = {"loader": "multitote", "u-pick": "upick", "loop-out": "outbound"}
    for st in stations:
        m = add_empty(f"MARKER_STATION_{st['id']}", (st["x"], 0, st["z"]), markers_col)
        for key in ("id", "kind", "name", "nameVi", "descEn", "descVi", "rate", "queue"):
            m[key] = st[key]
        if st["kind"] in st_map:
            inst = bpy.data.objects.new(f"Preview_Station_{st['id']}", None)
            inst.instance_type = "COLLECTION"
            inst.instance_collection = kit_collections[st_map[st["kind"]]]
            inst.location = bpos(st["x"], 0, st["z"])
            showroom_col.objects.link(inst)

    for lp in loops:
        lx = (lp["x0"] + lp["x1"]) / 2.0
        lz = (lp["z0"] + lp["z1"]) / 2.0
        m = add_empty(f"MARKER_LOOP_{lp['id']}", (lx, 0, lz), markers_col)
        m["id"] = lp["id"]
        m["name"] = lp["name"]
        m["sizeX"] = float(lp["x1"] - lp["x0"])
        m["sizeZ"] = float(lp["z1"] - lp["z0"])
        m["corner"] = float(lp["corner"])

    for cv in conveyors:
        pts = cv["points"]
        cx = sum(p[0] for p in pts) / len(pts)
        cz = sum(p[1] for p in pts) / len(pts)
        m = add_empty(f"MARKER_CONVEYOR_{cv['id']}", (cx, 0, cz), markers_col)
        m["id"] = cv["id"]
        m["name"] = cv["name"]
        m["relPoints_json"] = json.dumps([[round(p[0] - cx, 3), round(p[1] - cz, 3)] for p in pts])

    for i, dz in enumerate(dock_doors):
        add_empty(f"MARKER_DOCK_{i+1:02d}", (hall["x"], 0, dz), markers_col)

    for ch in chargers:
        m = add_empty(f"MARKER_CHG_{ch['id']}", (ch["x"], 0, ch["z"]), markers_col)
        m["id"] = ch["id"]

    for ach in acr_chargers:
        m = add_empty(f"MARKER_ACR_CHG_{ach['id']}", (ach["x"], 0, ach["z"]), markers_col)
        m["id"] = ach["id"]

    for fl in forklift_lanes:
        lx = (fl["xStaging"] + fl["xDock"]) / 2.0
        m = add_empty(f"MARKER_FLT_LANE_{fl['id']}", (lx, 0, fl["z"]), markers_col)
        m["id"] = fl["id"]
        m["name"] = fl["name"]
        m["spanX"] = float(fl["xDock"] - fl["xStaging"])

    # Block C: 4-Way Shuttle High-Density Pallet Storage + Vertical Pallet Lifter
    sb = add_empty("MARKER_SHUTTLE_BLOCK_C", (-8.0, 0.0, -28.8), markers_col)
    sb["id"] = "C"
    sb["cols"] = 12
    sb["lanes"] = 5
    sb["colPitch"] = 2.0
    sb["lanePitch"] = 1.4
    sb["levels_json"] = json.dumps([0.25, 1.85, 3.45, 5.05])
    sb["lifterX"] = 5.6
    sb["rackHeight"] = 6.4

    # 5 Blender Preset Cameras + editable Target Empties with Track-To constraints
    for p in presets:
        tgt_emp = add_empty(f"CAM_TARGET_{p['name']}", tuple(p["target"]), markers_col)
        cam_data = bpy.data.cameras.new(f"CAM_{p['name']}")
        cam_data.lens = 38
        cam_obj = bpy.data.objects.new(f"CAM_{p['name']}", cam_data)
        cam_obj.location = bpos(*p["pos"])
        markers_col.objects.link(cam_obj)
        track = cam_obj.constraints.new(type="TRACK_TO")
        track.target = tgt_emp
        track.track_axis = "TRACK_NEGATIVE_Z"
        track.up_axis = "UP_Y"
        if p["name"] == "Overview":
            bpy.context.scene.camera = cam_obj

    sun_data = bpy.data.lights.new("Sun_Key", type="SUN")
    sun_data.energy = 3.2
    sun_obj = bpy.data.objects.new("Sun_Key", sun_data)
    sun_obj.location = bpos(40, 55, 25)
    sun_obj.rotation_euler = Euler((0.65, 0.25, -0.55), "XYZ")
    showroom_col.objects.link(sun_obj)

    BLEND_OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_OUT), compress=True)
    print(f"  [BLEND] Saved master scene: {BLEND_OUT} ({BLEND_OUT.stat().st_size // 1024} KB)")


def main() -> None:
    import sys

    if BLEND_OUT.exists() and "--force-overwrite" not in sys.argv:
        raise RuntimeError(
            f"Refusing to overwrite existing master scene '{BLEND_OUT}'. "
            "Run 'npm run pipeline:3d' (tools/blender_export_sync.py) to sync manual Blender edits, "
            "or pass '-- --force-overwrite' ('npm run pipeline:rebuild') to rebuild from Python."
        )

    tools_dir = str(Path(__file__).resolve().parent)
    if tools_dir not in sys.path:
        sys.path.insert(0, tools_dir)
    from blender_export_sync import sync_from_open_blend

    print("Building 1:1 ASRS Factory Kit & Master Scene in Blender 4.x...")
    reset_scene()
    mats = create_materials()

    col_acr = build_acr_module(mats)
    col_k50 = build_k50_module(mats)
    col_mtl = build_multitote_module(mats)
    col_up = build_upick_module(mats)
    col_out = build_outbound_module(mats)
    build_chargers_module(mats)

    build_master_showroom(
        mats,
        {
            "acr": col_acr,
            "k50": col_k50,
            "multitote": col_mtl,
            "upick": col_up,
            "outbound": col_out,
        },
    )
    # Export all 7 .glb kits + generated-layout.json through the exact same
    # live-marker sync path used by `npm run pipeline:3d`.
    sync_from_open_blend()
    print("Blender 4.x parametric rebuild + sync completed successfully.")


if __name__ == "__main__":
    main()
