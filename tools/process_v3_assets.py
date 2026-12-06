"""
Process uploaded industrial robot .obj meshes & OpenRobotics Gazebo Fuel assets
into clean, metric 1:1, PBR-shaded, articulated WebGL .glb packages.

Outputs:
  public/models/robots/ctu_acr.glb          (9.6 m articulated ACR using CTU sculpted chassis/mast)
  public/models/robots/latent_amr.glb       (0.256 m under-rack Latent AMR with animated K50_Lift_Deck)
  public/models/robots/forklift_agv.glb     (2.03 m autonomous stacker Forklift AGV with AGV_Forks)
  public/models/robots/four_way_shuttle.glb (0.182 m 4-Way Pallet Shuttle with Shuttle_Lift_Deck)
  public/models/fuel/delivery_truck.glb     (8.6 m OpenRobotics TruckDelivery, CC BY 4.0)
  public/models/fuel/safety_bollard.glb     (0.95 m OpenRobotics Bollard, CC0)
  public/models/fuel/warehouse_operator.glb (1.68 m OpenRobotics Casual female + hi-vis vest, CC0)

Run:
  blender --background --python tools/process_v3_assets.py -- <source_root>
  # <source_root> may also come from $VW_V3_SCRATCH, or default to <repo>/scratch/
  # (see resolve_source_root() below). It must contain uploaded_models/ and
  # fetched_assets/ (see THIRD_PARTY_NOTICES.md §3 for the asset provenance).
"""
from __future__ import annotations

import math
import os
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

REPO_ROOT = Path(__file__).resolve().parent.parent
ROBOTS_OUT = REPO_ROOT / "public" / "models" / "robots"
FUEL_OUT = REPO_ROOT / "public" / "models" / "fuel"
ROBOTS_OUT.mkdir(parents=True, exist_ok=True)
FUEL_OUT.mkdir(parents=True, exist_ok=True)

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def resolve_source_root() -> Path:
    """Resolve the .obj source root.

    Priority: ``<source_root>`` CLI argument, then the ``VW_V3_SCRATCH``
    environment variable, then the repo-relative ``scratch/`` directory.
    (The previously hardcoded devbox path is intentionally gone: the
    script must be re-runnable on any machine.)
    """
    if argv:
        return Path(argv[0])
    env_root = os.environ.get("VW_V3_SCRATCH")
    if env_root:
        return Path(env_root)
    return REPO_ROOT / "scratch"


SRC_ROOT = resolve_source_root()


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr(
    name: str,
    rgba: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.5,
    emissive: tuple[float, float, float] | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if emissive and emission_strength > 0.0:
            bsdf.inputs["Emission Color"].default_value = (*emissive, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(
    name: str,
    size_xyz: tuple[float, float, float],
    loc_xyz: tuple[float, float, float],
    mat: bpy.types.Material,
    parent: bpy.types.Object | None = None,
    bevel: float = 0.008,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(f"{name}_mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((*size_xyz, 1.0)))
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.location = Vector(loc_xyz)
    return obj


def add_cyl(
    name: str,
    radius: float,
    depth: float,
    loc_xyz: tuple[float, float, float],
    mat: bpy.types.Material,
    parent: bpy.types.Object | None = None,
    segments: int = 16,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(f"{name}_mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segments,
        radius1=radius, radius2=radius, depth=depth,
    )
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.location = Vector(loc_xyz)
    return obj


def add_tote(
    name: str,
    loc_xyz: tuple[float, float, float],
    mat: bpy.types.Material,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    # Unified 600 x 400 x 300 mm tote (X=0.60, Y=0.40, Z=0.30 in Blender Z-up)
    return add_box(name, (0.60, 0.40, 0.30), (loc_xyz[0], loc_xyz[1], loc_xyz[2] + 0.15), mat, parent, bevel=0.012)


def import_and_normalize_obj(
    filepath: Path,
    rot_z_deg: float,
    scale_factor: float,
    decimate_ratio: float,
    name: str,
) -> bpy.types.Object:
    bpy.ops.wm.obj_import(filepath=str(filepath))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    assert meshes, f"No mesh imported from {filepath}"
    obj = meshes[0]
    obj.name = name

    # Apply initial OBJ import rotation + user Z rotation + uniform scale directly to mesh data
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Rotate around Blender Z and scale
    rot_m = Matrix.Rotation(math.radians(rot_z_deg), 4, "Z")
    scl_m = Matrix.Scale(scale_factor, 4)
    obj.data.transform(scl_m @ rot_m)

    # Center X/Y and ground min_z = 0.0
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    min_z = min(zs)
    obj.data.transform(Matrix.Translation((-cx, -cy, -min_z)))

    # Smooth-ish cleanup + decimation for snappy WebGL rendering
    if decimate_ratio < 0.99:
        mod = obj.modifiers.new(name="Decimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = decimate_ratio
        bpy.ops.object.modifier_apply(modifier=mod.name)

    # Clear imported dummy materials
    obj.data.materials.clear()
    # Smooth shading with weighted normals look
    for p in obj.data.polygons:
        p.use_smooth = False
    obj.data.update()
    return obj


def assign_materials_by_face(obj: bpy.types.Object, mats: list[bpy.types.Material], classifier) -> None:
    obj.data.materials.clear()
    for m in mats:
        obj.data.materials.append(m)
    verts = obj.data.vertices
    for poly in obj.data.polygons:
        c = Vector((0.0, 0.0, 0.0))
        for vi in poly.vertices:
            c += verts[vi].co
        c /= max(1, len(poly.vertices))
        poly.material_index = classifier(c, poly.normal)


def split_faces_to_child(
    src_obj: bpy.types.Object,
    child_name: str,
    predicate,
    pivot_z: float,
    parent: bpy.types.Object,
) -> bpy.types.Object:
    """Extract polygons matching predicate(centroid, normal) into a separate articulated child mesh."""
    bm_src = bmesh.new()
    bm_src.from_mesh(src_obj.data)
    bm_src.faces.ensure_lookup_table()

    bm_child = bmesh.new()
    v_map: dict[int, bmesh.types.BMVert] = {}
    to_remove = []

    for f in bm_src.faces:
        c = f.calc_center_median()
        if predicate(c, f.normal):
            new_verts = []
            for v in f.verts:
                if v.index not in v_map:
                    nv = bm_child.verts.new(v.co - Vector((0.0, 0.0, pivot_z)))
                    v_map[v.index] = nv
                new_verts.append(v_map[v.index])
            try:
                nf = bm_child.faces.new(new_verts)
                nf.material_index = f.material_index
            except ValueError:
                pass
            to_remove.append(f)

    if to_remove:
        bmesh.ops.delete(bm_src, geom=to_remove, context="FACES")

    bm_src.to_mesh(src_obj.data)
    bm_src.free()
    src_obj.data.update()

    child_mesh = bpy.data.meshes.new(f"{child_name}_mesh")
    bm_child.to_mesh(child_mesh)
    bm_child.free()
    for m in src_obj.data.materials:
        child_mesh.materials.append(m)
    child_obj = bpy.data.objects.new(child_name, child_mesh)
    bpy.context.scene.collection.objects.link(child_obj)
    child_obj.parent = parent
    child_obj.location = Vector((0.0, 0.0, pivot_z))
    return child_obj


def export_glb(filepath: Path) -> None:
    bpy.ops.export_scene.gltf(
        filepath=str(filepath),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_texcoords=True,
        export_normals=True,
    )
    print(f"  [EXPORT] {filepath.name} ({filepath.stat().st_size / 1024:.1f} KB)")


# ---------------------------------------------------------------------------
# 1. CTU / ACR 9.6 m Robot (`ctu_acr.glb`)
# ---------------------------------------------------------------------------
def build_ctu_acr() -> None:
    reset_scene()
    root = bpy.data.objects.new("ACR_Root", None)
    bpy.context.scene.collection.objects.link(root)

    # Rotate +90 deg so -X (pick head side) maps to -Y (glTF +Z forward)
    body = import_and_normalize_obj(
        SRC_ROOT / "uploaded_models/ctu/CTU.obj",
        rot_z_deg=90.0,
        scale_factor=3.45,
        decimate_ratio=0.14,
        name="CTU_Chassis_Base",
    )
    body.parent = root

    m_silver = make_pbr("CTU_Silver_Chassis", (0.72, 0.76, 0.80, 1.0), metallic=0.62, roughness=0.34)
    m_alum = make_pbr("CTU_Brushed_Alum", (0.80, 0.83, 0.87, 1.0), metallic=0.78, roughness=0.28)
    m_dark = make_pbr("CTU_Anodized_Black", (0.11, 0.13, 0.16, 1.0), metallic=0.35, roughness=0.46)
    m_slate = make_pbr("CTU_Slate_Steel", (0.20, 0.25, 0.31, 1.0), metallic=0.55, roughness=0.38)
    m_cyan = make_pbr("CTU_Cyan_Accent", (0.02, 0.65, 0.88, 1.0), metallic=0.15, roughness=0.32)
    m_beacon = make_pbr("CTU_Beacon_Mat", (0.06, 0.85, 0.45, 1.0), roughness=0.25, emissive=(0.06, 0.90, 0.45), emission_strength=2.2)
    m_tote_blue = make_pbr("CTU_Tote_Blue", (0.10, 0.34, 0.72, 1.0), roughness=0.48)
    m_tote_cyan = make_pbr("CTU_Tote_Cyan", (0.06, 0.48, 0.62, 1.0), roughness=0.48)
    m_card = make_pbr("CTU_Cardboard", (0.68, 0.50, 0.28, 1.0), roughness=0.82)

    # Color sculpted CTU mesh regions matching main_page.png
    def classify_ctu(c: Vector, _n: Vector) -> int:
        if c.z < 0.14:
            return 2  # dark base bumper skirt
        if c.z < 0.42:
            # front pick cradle (y < -0.18) is black; chassis deck is silver
            return 2 if (c.y < -0.16 and c.z > 0.24) else 0
        if c.y > 0.16:
            return 2  # rear black buffer trays
        if c.z > 3.40 and abs(c.x) < 0.22:
            return 4  # top status header
        return 1  # brushed aluminum twin mast

    assign_materials_by_face(body, [m_silver, m_alum, m_dark, m_slate, m_beacon], classify_ctu)

    # Seamlessly extend twin brushed-aluminum mast rails from 3.70 m up to 9.60 m for 8-level high-bay racks
    for sx in (-0.36, 0.36):
        add_box(f"ACR_MastExt_{sx:+.2f}", (0.12, 0.16, 5.95), (sx, -0.02, 6.62), m_alum, root, bevel=0.01)
    for hz in (5.0, 6.5, 8.0, 9.54):
        add_box(f"ACR_Cross_{hz:.1f}", (0.86, 0.14, 0.11), (0.0, -0.02, hz), m_slate, root, bevel=0.008)

    # Top glowing status beacon & spinning LiDAR (matches Amrs.tsx rig names)
    add_box("ACR_Beacon", (0.54, 0.08, 0.14), (0.0, -0.02, 9.48), m_beacon, root, bevel=0.01)
    add_cyl("ACR_Lidar", 0.085, 0.14, (0.0, -0.68, 0.46), m_dark, root)

    # 6 onboard tote buffer slots at y = 0.85 + idx * 0.66 (matches CAD & engine.ts)
    tote_mats = [m_tote_blue, m_tote_cyan, m_card, m_tote_blue, m_tote_cyan, m_card]
    for idx in range(6):
        tz = 0.85 + idx * 0.66
        if idx >= 4:
            # Add upper trays 4 & 5 above CTU's sculpted 5-tray zone
            add_box(f"ACR_UpperTray_{idx}", (0.76, 0.48, 0.04), (0.0, 0.34, tz - 0.02), m_dark, root, bevel=0.005)
        add_tote(f"ACR_Tray_Tote_{idx}", (0.0, 0.34, tz), tote_mats[idx], root)

    # Articulated 2-stage telescopic lift carriage (exact rig contract with Amrs.tsx: 0.48 / 0.52 reach to 1.70 m)
    carriage = bpy.data.objects.new("ACR_Lift_Carriage", None)
    bpy.context.scene.collection.objects.link(carriage)
    carriage.parent = root
    carriage.location = Vector((0.0, -0.34, 0.90))
    add_box("ACR_Carriage_Frame", (1.04, 0.58, 0.12), (0.0, 0.0, 0.0), m_slate, carriage, bevel=0.01)
    add_box("ACR_Carriage_ClampL", (0.10, 0.56, 0.30), (-0.48, 0.0, 0.18), m_dark, carriage, bevel=0.008)
    add_box("ACR_Carriage_ClampR", (0.10, 0.56, 0.30), (0.48, 0.0, 0.18), m_dark, carriage, bevel=0.008)

    stage1 = bpy.data.objects.new("ACR_Fork_Stage1", None)
    bpy.context.scene.collection.objects.link(stage1)
    stage1.parent = carriage
    stage1.location = Vector((0.0, 0.0, 0.06))
    for fy in (-0.21, 0.21):
        add_box(f"ACR_S1_Rail_{fy:+.2f}", (1.08, 0.065, 0.055), (0.0, fy, 0.0), m_alum, stage1, bevel=0.005)

    stage2 = bpy.data.objects.new("ACR_Fork_Stage2", None)
    bpy.context.scene.collection.objects.link(stage2)
    stage2.parent = stage1
    stage2.location = Vector((0.0, 0.0, 0.05))
    for fy in (-0.20, 0.20):
        add_box(f"ACR_S2_Rail_{fy:+.2f}", (1.12, 0.055, 0.045), (0.0, fy, 0.0), m_cyan, stage2, bevel=0.005)
    add_box("ACR_S2_Plate", (0.68, 0.44, 0.025), (0.0, 0.0, 0.025), m_dark, stage2, bevel=0.004)
    add_tote("ACR_Carriage_Tote", (0.0, 0.0, 0.04), m_tote_cyan, stage2)

    export_glb(ROBOTS_OUT / "ctu_acr.glb")


# ---------------------------------------------------------------------------
# 2. Latent Under-Rack AMR (`latent_amr.glb`)
# ---------------------------------------------------------------------------
def build_latent_amr() -> None:
    reset_scene()
    root = bpy.data.objects.new("K50_Root", None)
    bpy.context.scene.collection.objects.link(root)

    body = import_and_normalize_obj(
        SRC_ROOT / "uploaded_models/latent_agv/57561acfdc58441081e73afa8dd0b7dd.obj",
        rot_z_deg=0.0,
        scale_factor=0.92,
        decimate_ratio=0.14,
        name="Latent_AMR_Body",
    )
    body.parent = root

    m_orange = make_pbr("AMR_Safety_Orange", (0.88, 0.34, 0.05, 1.0), metallic=0.18, roughness=0.34)
    m_charcoal = make_pbr("AMR_Charcoal_Steel", (0.10, 0.12, 0.15, 1.0), metallic=0.35, roughness=0.48)
    m_wheel = make_pbr("AMR_Wheel_Dark", (0.07, 0.08, 0.10, 1.0), metallic=0.25, roughness=0.58)
    m_estop = make_pbr("AMR_EStop_Red", (0.85, 0.08, 0.08, 1.0), roughness=0.30)
    m_led = make_pbr("K50_Status_LED_Mat", (0.09, 0.85, 0.35, 1.0), roughness=0.22, emissive=(0.09, 0.88, 0.35), emission_strength=2.5)
    m_tote = make_pbr("AMR_Tote_Blue", (0.11, 0.36, 0.75, 1.0), roughness=0.48)

    def classify_amr(c: Vector, _n: Vector) -> int:
        if c.z > 0.205:
            return 1  # black top lifting deck
        if c.z < 0.068:
            return 1  # matte charcoal bumper skirt
        if abs(c.x) > 0.31 and abs(c.y) < 0.18:
            return 2  # drive wheels
        if abs(c.y) > 0.45 and c.z < 0.13:
            return 1  # front/rear sensor fascia
        return 0  # industrial safety orange body shell

    assign_materials_by_face(body, [m_orange, m_charcoal, m_wheel, m_estop], classify_amr)

    # Split top circular-cutout lifting plate into animated K50_Lift_Deck
    deck = split_faces_to_child(
        body,
        "K50_Lift_Deck",
        predicate=lambda c, _n: c.z > 0.205,
        pivot_z=0.22,
        parent=root,
    )
    add_tote("K50_Carried_Tote", (0.0, 0.0, 0.045), m_tote, deck)

    # Front & rear glowing status LED strips (isolated node K50_Status_LED)
    add_box("K50_Status_LED", (0.28, 0.025, 0.032), (0.0, -0.495, 0.082), m_led, root, bevel=0.004)
    add_box("K50_Status_LED_Rear", (0.28, 0.025, 0.032), (0.0, 0.495, 0.082), m_led, root, bevel=0.004)

    export_glb(ROBOTS_OUT / "latent_amr.glb")


# ---------------------------------------------------------------------------
# 3. Autonomous Forklift AGV (`forklift_agv.glb`)
# ---------------------------------------------------------------------------
def build_forklift_agv() -> None:
    reset_scene()
    root = bpy.data.objects.new("AGV_Forklift_Root", None)
    bpy.context.scene.collection.objects.link(root)

    # Rotate +90 deg so forks (-X in raw OBJ) point along -Y (glTF +Z forward!)
    body = import_and_normalize_obj(
        SRC_ROOT / "uploaded_models/forklift_agv/Forklift AGV.obj",
        rot_z_deg=90.0,
        scale_factor=2.30,
        decimate_ratio=0.14,
        name="Forklift_AGV_Body",
    )
    body.parent = root

    m_graphite = make_pbr("AGV_Graphite", (0.11, 0.13, 0.16, 1.0), metallic=0.45, roughness=0.40)
    m_steel = make_pbr("AGV_Dark_Steel", (0.22, 0.26, 0.31, 1.0), metallic=0.68, roughness=0.34)
    m_amber = make_pbr("AGV_Safety_Amber", (0.92, 0.56, 0.05, 1.0), metallic=0.15, roughness=0.32)
    m_beacon = make_pbr("AGV_Red_Lidar", (0.90, 0.12, 0.10, 1.0), roughness=0.22, emissive=(0.95, 0.14, 0.10), emission_strength=2.4)

    def classify_flt(c: Vector, _n: Vector) -> int:
        if c.z > 1.82 and abs(c.x) < 0.18:
            return 3  # red top LiDAR safety beacon
        if c.y < -0.05 and c.z < 0.35:
            return 1  # forged steel forks
        if c.z < 0.16 and c.y > 0.25:
            return 2  # rear safety bumper stripe
        return 0  # matte graphite body & mast

    assign_materials_by_face(body, [m_graphite, m_steel, m_amber, m_beacon], classify_flt)

    # Split protruding front fork tines into animated AGV_Forks node
    split_faces_to_child(
        body,
        "AGV_Forks",
        predicate=lambda c, _n: c.y < -0.10 and c.z < 0.32,
        pivot_z=0.08,
        parent=root,
    )

    export_glb(ROBOTS_OUT / "forklift_agv.glb")


# ---------------------------------------------------------------------------
# 4. 4-Way Pallet Shuttle (`four_way_shuttle.glb`)
# ---------------------------------------------------------------------------
def build_four_way_shuttle() -> None:
    reset_scene()
    root = bpy.data.objects.new("Shuttle_Root", None)
    bpy.context.scene.collection.objects.link(root)

    body = import_and_normalize_obj(
        SRC_ROOT / "uploaded_models/four_way_shuttle/4-way Shuttle.obj",
        rot_z_deg=0.0,
        scale_factor=1.22,
        decimate_ratio=0.14,
        name="Shuttle_Chassis",
    )
    body.parent = root

    m_pearl = make_pbr("Shuttle_Pearl_Gray", (0.82, 0.85, 0.88, 1.0), metallic=0.28, roughness=0.35)
    m_pad = make_pbr("Shuttle_Diamond_Pad", (0.14, 0.17, 0.21, 1.0), metallic=0.45, roughness=0.52)
    m_wheel = make_pbr("Shuttle_Wheel", (0.07, 0.08, 0.10, 1.0), metallic=0.35, roughness=0.50)
    m_hazard = make_pbr("Shuttle_Hazard_Yellow", (0.94, 0.72, 0.04, 1.0), roughness=0.38)
    m_led = make_pbr("Shuttle_LED_Mat", (0.04, 0.78, 0.92, 1.0), roughness=0.20, emissive=(0.04, 0.82, 0.96), emission_strength=2.5)

    def classify_shuttle(c: Vector, _n: Vector) -> int:
        if c.z > 0.125:
            return 1  # dark anti-slip dual lift rails
        if c.z < 0.085 and abs(c.x) > 0.39:
            return 2  # side bogie wheels
        if abs(c.y) > 0.45 and 0.06 < c.z < 0.12:
            return 3  # safety yellow corner bumper zones
        return 0  # pearl white-gray body

    assign_materials_by_face(body, [m_pearl, m_pad, m_wheel, m_hazard], classify_shuttle)

    # Separate top dual lifting rails into Shuttle_Lift_Deck so pallets visibly lift off the rack rails
    split_faces_to_child(
        body,
        "Shuttle_Lift_Deck",
        predicate=lambda c, _n: c.z > 0.122,
        pivot_z=0.13,
        parent=root,
    )

    add_box("Shuttle_Status_LED", (0.24, 0.025, 0.026), (0.0, -0.515, 0.068), m_led, root, bevel=0.004)
    add_box("Shuttle_Status_LED_Rear", (0.24, 0.025, 0.026), (0.0, 0.515, 0.068), m_led, root, bevel=0.004)

    export_glb(ROBOTS_OUT / "four_way_shuttle.glb")


# ---------------------------------------------------------------------------
# 5. OpenRobotics Gazebo Fuel Assets (CC0 / CC BY 4.0)
# ---------------------------------------------------------------------------
def build_delivery_truck() -> None:
    reset_scene()
    truck_obj_path = SRC_ROOT / "fetched_assets/gazebo_fuel/delivery_truck/meshes/truck.obj"
    # truck.obj in Gazebo Fuel is Z-up natively; import with Y forward / Z up so wheels sit flat
    bpy.ops.wm.obj_import(filepath=str(truck_obj_path), forward_axis="Y", up_axis="Z")
    obj = [o for o in bpy.context.scene.objects if o.type == "MESH"][0]
    obj.name = "Delivery_Truck"
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Inspect size; scale length to 8.6 m and ground min_z = 0
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    sx, sy, sz = max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)
    # Longest horizontal axis should become 8.6 m along X (dock bay faces +X/-X)
    cur_len = max(sx, sy)
    scale = 8.6 / max(0.01, cur_len)
    if sy > sx:
        obj.data.transform(Matrix.Rotation(math.radians(90.0), 4, "Z"))
    obj.data.transform(Matrix.Scale(scale, 4))
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    obj.data.transform(Matrix.Translation((-(min(xs) + max(xs)) * 0.5, -(min(ys) + max(ys)) * 0.5, -min(zs))))

    # Resize diffuse image to 512px max for fast web loading
    for img in bpy.data.images:
        if img.size[0] > 512 or img.size[1] > 512:
            img.scale(512, 512)
            img.pack()
    export_glb(FUEL_OUT / "delivery_truck.glb")


def build_safety_bollard() -> None:
    reset_scene()
    bollard_path = SRC_ROOT / "fetched_assets/gazebo_fuel/safety_bollard/meshes/Bollard.glb"
    bpy.ops.import_scene.gltf(filepath=str(bollard_path))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    obj = meshes[0]
    obj.name = "Safety_Bollard"
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Bollard.glb lies along -Y; stand upright along +Z and scale height to 0.96 m
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    if (max(ys) - min(ys)) > (max(zs) - min(zs)):
        obj.data.transform(Matrix.Rotation(math.radians(90.0), 4, "X"))
    zs = [v.co.z for v in obj.data.vertices]
    scale = 0.96 / max(0.01, max(zs) - min(zs))
    obj.data.transform(Matrix.Scale(scale, 4))
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    obj.data.transform(Matrix.Translation((-(min(xs) + max(xs)) * 0.5, -(min(ys) + max(ys)) * 0.5, -min(zs))))

    m_yellow = make_pbr("Bollard_Yellow", (0.94, 0.68, 0.04, 1.0), metallic=0.22, roughness=0.38)
    m_band = make_pbr("Bollard_Black_Band", (0.09, 0.10, 0.12, 1.0), metallic=0.15, roughness=0.45)
    assign_materials_by_face(obj, [m_yellow, m_band], lambda c, _n: 1 if 0.64 < c.z < 0.78 else 0)
    export_glb(FUEL_OUT / "safety_bollard.glb")


def build_warehouse_operator() -> None:
    reset_scene()
    op_obj = SRC_ROOT / "fetched_assets/gazebo_fuel/warehouse_operator/converted/operator.obj"
    bpy.ops.wm.obj_import(filepath=str(op_obj), forward_axis="Y", up_axis="Z")
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    assert meshes, "Failed to import operator.obj"

    # Join all sub-meshes into a single clean operator mesh for 1 draw call
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = "Warehouse_Operator"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Ensure standing upright along +Z and height = 1.68 m
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    sx, sy, sz = max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)
    if sy > sz and sy > sx:
        obj.data.transform(Matrix.Rotation(math.radians(90.0), 4, "X"))
    zs = [v.co.z for v in obj.data.vertices]
    scale = 1.68 / max(0.01, max(zs) - min(zs))
    obj.data.transform(Matrix.Scale(scale, 4))
    xs = [v.co.x for v in obj.data.vertices]
    ys = [v.co.y for v in obj.data.vertices]
    zs = [v.co.z for v in obj.data.vertices]
    obj.data.transform(Matrix.Translation((-(min(xs) + max(xs)) * 0.5, -(min(ys) + max(ys)) * 0.5, -min(zs))))

    # Decimate smoothly to ~4,500 tris for lightweight WebGL rendering
    mod = obj.modifiers.new(name="Decimate", type="DECIMATE")
    mod.ratio = 0.16
    bpy.ops.object.modifier_apply(modifier=mod.name)

    # Tint shirt/jacket material toward industrial hi-vis vest lime-yellow while keeping face/hair/shoes textures
    for mat in obj.data.materials:
        if mat and ("casualsuit" in mat.name.lower() or "suit" in mat.name.lower()):
            bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat.use_nodes else None
            if bsdf:
                # Disconnect diffuse image on suit01 (jacket/torso) and give clean hi-vis safety vest color
                if "01" in mat.name:
                    for link in list(mat.node_tree.links):
                        if link.to_socket == bsdf.inputs["Base Color"]:
                            mat.node_tree.links.remove(link)
                    bsdf.inputs["Base Color"].default_value = (0.76, 0.88, 0.10, 1.0)
                    bsdf.inputs["Roughness"].default_value = 0.65

    # Downscale packed textures to 256px max to keep operator.glb compact (<250 KB)
    for img in bpy.data.images:
        if img.size[0] > 256 or img.size[1] > 256:
            img.scale(256, 256)
            img.pack()

    export_glb(FUEL_OUT / "warehouse_operator.glb")


def main() -> None:
    if not SRC_ROOT.exists():
        raise SystemExit(
            f"Source root not found: {SRC_ROOT} — pass <source_root> as an argument "
            "or set the VW_V3_SCRATCH environment variable."
        )
    print("Processing 4 uploaded industrial robots + 3 Gazebo Fuel assets...")
    build_ctu_acr()
    build_latent_amr()
    build_forklift_agv()
    build_four_way_shuttle()
    build_delivery_truck()
    build_safety_bollard()
    build_warehouse_operator()
    print("All 7 custom/Fuel .glb packages exported successfully.")


if __name__ == "__main__":
    main()
