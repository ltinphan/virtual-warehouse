#!/usr/bin/env python3
"""
Layer 1 — Parametric B-Rep Mechanical CAD Generator (ISO 10303-21 .STEP)
========================================================================
Generates exact 1:1 millimeter NURBS B-Rep .STEP assemblies using OpenCASCADE
(build123d) so mechanical components can be opened, inspected, and edited in
Solidcraft / SolidWorks / Fusion 360 / FreeCAD / Onshape on macOS, alongside
the Blender 4.x master scene (`tools/blender_build_twin.py`).

Outputs in `cad/exports/`:
  1. acr_9m6_assembly.step          (9.63 m twin-mast 6-tray telescopic ACR)
  2. k50_underrack_amr.step         (Low-profile under-rack shuttle AMR)
  3. asrs_double_deep_rack_bay.step (8-level double-deep ASRS rack bay w/ AMR underpass)
  4. asrs_ribbed_tote_600x400.step  (600x400x300 mm ribbed ASRS plastic tote)
  5. multitote_loader.step          (Simultaneous 4-tote vertical loader & steel rollers)
  6. upick_gtp_workstation.step     (Ergonomic U-conveyor Pick-to-Light + Put-Wall)
"""
from pathlib import Path
from build123d import (
    Align,
    Axis,
    Box,
    Compound,
    Cylinder,
    Pos,
    Rot,
    export_step,
    export_stl,
    fillet,
)

OUT_DIR = Path(__file__).resolve().parent / "exports"
STL_CACHE = Path(__file__).resolve().parent / "stl_cache"


def save_cad(part: Compound, stem: str) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    STL_CACHE.mkdir(parents=True, exist_ok=True)
    step_path = OUT_DIR / f"{stem}.step"
    stl_path = STL_CACHE / f"{stem}.stl"
    export_step(part, str(step_path))
    export_stl(part, str(stl_path), tolerance=1.5, angular_tolerance=0.25)
    bb = part.bounding_box().size
    print(
        f"  [CAD] {step_path.name} ({step_path.stat().st_size // 1024} KB) "
        f"extents={round(bb.X)}x{round(bb.Y)}x{round(bb.Z)} mm"
    )


def build_tote_600x400() -> Compound:
    # Exact 600 x 400 x 300 mm Euro ASRS Tote (origin at bottom center)
    outer = Box(584, 384, 270, align=(Align.CENTER, Align.CENTER, Align.MIN))
    outer = fillet(outer.edges().filter_by(Axis.Z), radius=14)
    cavity = Pos(0, 0, 18) * Box(552, 352, 260, align=(Align.CENTER, Align.CENTER, Align.MIN))
    rim = Pos(0, 0, 268) * Box(600, 400, 32, align=(Align.CENTER, Align.CENTER, Align.MIN))
    rim_cut = Pos(0, 0, 265) * Box(552, 352, 40, align=(Align.CENTER, Align.CENTER, Align.MIN))
    shell = (outer + rim) - cavity - rim_cut

    ribs = []
    for x in (-190, 0, 190):
        for y in (-194, 194):
            ribs.append(Pos(x, y, 20) * Box(12, 12, 245, align=(Align.CENTER, Align.CENTER, Align.MIN)))
    for y in (-105, 105):
        for x in (-294, 294):
            ribs.append(Pos(x, y, 20) * Box(12, 12, 245, align=(Align.CENTER, Align.CENTER, Align.MIN)))

    return Compound(label="ASRS_Tote_600x400x300", children=[shell, *ribs])


def build_acr_9m6() -> Compound:
    parts = []
    # 1. Chamfered differential-drive base chassis (1080 x 1480 mm)
    base = Pos(0, 0, 35) * Box(1080, 1480, 295, align=(Align.CENTER, Align.CENTER, Align.MIN))
    base = fillet(base.edges().filter_by(Axis.Z), radius=45)
    lidar_cut_f = Pos(0, 740, 95) * Box(360, 110, 90, align=(Align.CENTER, Align.CENTER, Align.MIN))
    lidar_cut_r = Pos(0, -740, 95) * Box(360, 110, 90, align=(Align.CENTER, Align.CENTER, Align.MIN))
    parts.append(base - lidar_cut_f - lidar_cut_r)

    # 4 drive & omni wheels
    for wx in (-460, 460):
        for wy in (-480, 480):
            wheel = Pos(wx, wy, 90) * Rot(0, 90, 0) * Cylinder(radius=90, height=68)
            parts.append(wheel)

    # 2. Twin extruded T-slot vertical masts (at y=+240 mm forward of center)
    for mx in (-435, 435):
        mast = Pos(mx, 240, 330) * Box(92, 118, 9150, align=(Align.CENTER, Align.CENTER, Align.MIN))
        slot = Pos(mx, 240, 340) * Box(32, 124, 9120, align=(Align.CENTER, Align.CENTER, Align.MIN))
        parts.append(mast - slot)

    # Top pulley crosshead & stabilizer (reaches z = 9630 mm)
    head = Pos(0, 240, 9480) * Box(1040, 260, 150, align=(Align.CENTER, Align.CENTER, Align.MIN))
    head = fillet(head.edges().filter_by(Axis.Z), radius=18)
    parts.append(head)

    # 3. 6-tier cantilevered rear tote buffer rack: 850 + lvl * 660 mm (matches Blender & engine.ts)
    for rx in (-415, 415):
        parts.append(Pos(rx, -580, 330) * Box(48, 48, 4650, align=(Align.CENTER, Align.CENTER, Align.MIN)))
    for lvl in range(6):
        tz = 850 + lvl * 660
        tray_l = Pos(-290, -290, tz) * Box(85, 620, 34, align=(Align.CENTER, Align.CENTER, Align.MIN))
        tray_r = Pos(290, -290, tz) * Box(85, 620, 34, align=(Align.CENTER, Align.CENTER, Align.MIN))
        cross = Pos(0, -580, tz) * Box(830, 42, 38, align=(Align.CENTER, Align.CENTER, Align.MIN))
        parts.extend([tray_l, tray_r, cross])

    # 4. Telescopic Lift Carriage & 2-Stage Fork reference assembly (1120 mm blade width)
    carriage = Pos(0, 240, 1460) * Box(1040, 580, 165, align=(Align.CENTER, Align.CENTER, Align.MIN))
    fork_l = Pos(0, 450, 1625) * Box(1120, 85, 45, align=(Align.CENTER, Align.CENTER, Align.MIN))
    fork_r = Pos(0, 30, 1625) * Box(1120, 85, 45, align=(Align.CENTER, Align.CENTER, Align.MIN))
    parts.extend([carriage, fork_l, fork_r])

    return Compound(label="ACR_9m6_Telescopic_Robot", children=parts)


def build_k50_amr() -> Compound:
    # Low-profile 760 x 942 x 256 mm under-rack shuttle AMR
    body = Pos(0, 0, 30) * Box(760, 920, 190, align=(Align.CENTER, Align.CENTER, Align.MIN))
    body = fillet(body.edges().filter_by(Axis.Z), radius=90)
    turntable = Pos(0, 0, 220) * Cylinder(radius=275, height=36, align=(Align.CENTER, Align.CENTER, Align.MIN))
    bumper_f = Pos(0, 462, 55) * Box(520, 18, 48, align=(Align.CENTER, Align.CENTER, Align.MIN))
    bumper_r = Pos(0, -462, 55) * Box(520, 18, 48, align=(Align.CENTER, Align.CENTER, Align.MIN))
    wheels = [
        Pos(wx, wy, 55) * Rot(0, 90, 0) * Cylinder(radius=55, height=44)
        for wx in (-320, 320)
        for wy in (-260, 260)
    ]
    return Compound(label="K50_UnderRack_AMR", children=[body, turntable, bumper_f, bumper_r, *wheels])


def build_rack_bay_8level() -> Compound:
    # 1-Bay x 8-Level Double-Deep ASRS Rack Module (~2150 x 1500 x 9600 mm outer w/ guards; 1450 mm frame depth)
    # Level 1 starts at z = 850 mm (top at ~900 mm) so K50 AMRs (256 mm tall) pass freely underneath!
    parts = []
    for ux in (-1000, 1000):
        for uy in (-687, 687):
            up = Pos(ux, uy, 0) * Box(85, 75, 9600, align=(Align.CENTER, Align.CENTER, Align.MIN))
            guard = Pos(ux, uy, 0) * Box(150, 140, 520, align=(Align.CENTER, Align.CENTER, Align.MIN))
            parts.extend([up, guard])
        for hz in range(850, 9600, 1100):
            parts.append(Pos(ux, 0, hz) * Box(55, 1375, 45, align=(Align.CENTER, Align.CENTER, Align.MIN)))

    # 8 Shelf Beam Levels (850 mm .. 8550 mm, pitch 1100 mm)
    for lvl in range(8):
        bz = 850 + lvl * 1100
        for by in (-687, 0, 687):
            parts.append(Pos(0, by, bz) * Box(2000, 55, 85, align=(Align.CENTER, Align.CENTER, Align.MIN)))

    return Compound(label="ASRS_8Level_Rack_Bay", children=parts)


def build_multitote_loader() -> Compound:
    # Simultaneous 4-tote vertical loader portal + powered steel roller conveyor bed
    parts = []
    for px in (-780, 780):
        for py in (-680, 680):
            parts.append(Pos(px, py, 0) * Box(110, 110, 4300, align=(Align.CENTER, Align.CENTER, Align.MIN)))
    cap = Pos(0, 0, 4300) * Box(1720, 1520, 160, align=(Align.CENTER, Align.CENTER, Align.MIN))
    parts.append(cap)
    # 4 synchronized extractor trays (matches Blender 4-tray extractor)
    for i in range(4):
        tz = 900 + i * 560
        parts.append(Pos(0, 0, tz) * Box(1380, 920, 55, align=(Align.CENTER, Align.CENTER, Align.MIN)))
    # Side roller bed
    for ry in (-420, 420):
        parts.append(Pos(1950, ry, 780) * Box(2300, 70, 120, align=(Align.CENTER, Align.CENTER, Align.MIN)))
    for rx in range(900, 3050, 220):
        parts.append(Pos(rx, 0, 840) * Rot(90, 0, 0) * Cylinder(radius=32, height=780))
    return Compound(label="MultiTote_Vertical_Loader", children=parts)


def build_upick_station() -> Compound:
    parts = []
    # Ergonomic anti-fatigue platform
    plat = Box(3200, 1800, 65, align=(Align.CENTER, Align.CENTER, Align.MIN))
    parts.append(plat)
    # Pick-to-Light Gantry Arch
    for gx in (-1550, 1550):
        parts.append(Pos(gx, -850, 0) * Box(110, 110, 2850, align=(Align.CENTER, Align.CENTER, Align.MIN)))
    parts.append(Pos(0, -850, 2850) * Box(3250, 160, 150, align=(Align.CENTER, Align.CENTER, Align.MIN)))
    # 12-Cubby Put-Wall (4 cols x 3 levels)
    pw_outer = Pos(0, 1150, 0) * Box(3600, 650, 2450, align=(Align.CENTER, Align.CENTER, Align.MIN))
    cuts = []
    for cx in (-1300, -433, 433, 1300):
        for cz in (320, 1020, 1720):
            cuts.append(Pos(cx, 1120, cz) * Box(760, 620, 580, align=(Align.CENTER, Align.CENTER, Align.MIN)))
    for c in cuts:
        pw_outer = pw_outer - c
    parts.append(pw_outer)
    # Angled HMI stand
    parts.append(Pos(0, -550, 0) * Cylinder(radius=48, height=1250, align=(Align.CENTER, Align.CENTER, Align.MIN)))
    parts.append(Pos(0, -550, 1280) * Rot(25, 0, 0) * Box(640, 55, 420))
    return Compound(label="UPick_GTP_Workstation", children=parts)


def main() -> None:
    print("Generating ISO 10303-21 B-Rep .STEP CAD assemblies...")
    save_cad(build_tote_600x400(), "asrs_ribbed_tote_600x400")
    save_cad(build_acr_9m6(), "acr_9m6_assembly")
    save_cad(build_k50_amr(), "k50_underrack_amr")
    save_cad(build_rack_bay_8level(), "asrs_double_deep_rack_bay")
    save_cad(build_multitote_loader(), "multitote_loader")
    save_cad(build_upick_station(), "upick_gtp_workstation")
    print("All 6 parametric .STEP CAD assemblies generated successfully.")


if __name__ == "__main__":
    main()
