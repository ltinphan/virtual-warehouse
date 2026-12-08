/**
 * Shared-clock discrete + frame-interpolated ASRS simulation engine:
 *  - 6 Twin-Mast 9.6 m Telescopic CTU/ACRs (ACR-01..06, 6-tote buffer, 8-level reach)
 *  - 4 Under-Rack Latent AMRs (AMR-01..04, passing under 0.90 m bottom shelf)
 *  - 2 Autonomous Forklift AGVs (FLT-01 stacker AGV + FLT-02 SimReady counterbalance)
 *  - 2 Autonomous 4-Way Pallet Shuttles (SHL-01..02 on Block C 4-level pallet rails)
 */
import * as THREE from 'three';
import {
  ACR_AISLES,
  ACR_CHARGERS,
  CHARGERS,
  FORKLIFT_LANES,
  LEVELS,
  LOOPS,
  RACK_ROWS,
  SHUTTLE_BLOCK,
  SHUTTLE_CROSS_AISLE_LANE,
  SHUTTLE_STORAGE_SLOTS,
  type AcrAisle,
  type Loop,
} from './layout';

/** Shared speed/rate multiplier applied across robots, conveyors, and stations during a Peak Wave. */
export const PEAK_WAVE_BOOST = 1.38;

export type RobotKind = 'acr' | 'amr' | 'forklift' | 'shuttle';
export type RobotMode = 'route' | 'toCharger' | 'charging' | 'toRoute';
export type AcrPhase =
  | 'toBay'
  | 'lifting'
  | 'extending'
  | 'retracting'
  | 'lowering'
  | 'toTransfer'
  | 'unloading';
export type ForkliftPhase = 'toDock' | 'pickingPallet' | 'toStaging' | 'droppingPallet';
export type ShuttlePhase =
  | 'toColumn'
  | 'enteringLane'
  | 'liftingPallet'
  | 'exitingLane'
  | 'toLifter'
  | 'droppingAtLifter';

export interface RobotState {
  id: string;
  kind: RobotKind;
  modelName: string;
  assetSource: string;
  zoneName: string;
  zoneNameVi: string;
  loopId: string;
  u: number;
  speed: number;
  battery: number;
  mode: RobotMode;
  pos: THREE.Vector3;
  heading: number;
  task: string;
  taskVi: string;
  phaseLabel: string;
  phaseLabelVi: string;
  liftY: number;
  targetLevel: number;
  forkExtend: number;
  forkSide: 1 | -1;
  carriageHasTote: boolean;
  carriedTotes: number;
  maxTotes: number;
  acrPhase: AcrPhase;
  fltPhase: ForkliftPhase;
  shuttlePhase: ShuttlePhase;
  shuttleY: number;
  aisleIndex: number;
  laneIndex: number;
  targetX: number;
  targetZ: number;
  phaseTimer: number;
  pickCounter: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  divertT: number;
  divertDur: number;
  /** Optional mid-point of a two-leg divert (from -> divertVia -> to), used so
   * a charger divert can route around a structure instead of cutting through
   * it. Null = single straight leg. */
  divertVia: THREE.Vector3 | null;
  /** Current leg of a two-leg divert: 0 = from -> via, 1 = via -> to. */
  divertLeg: number;
  /** Divert travel speed (m/s) — reused for both legs of a two-leg divert. */
  divertSpeed: number;
  resumeU: number;
  chargerIndex: number;
}

export interface WesMetrics {
  picksPerHour: number;
  activeOrders: number;
  completedOrders: number;
  totalPicks: number;
  storageDensityLabel: string;
  activeFleet: number;
  totalFleet: number;
  waveActive: boolean;
  waveRemainingSec: number;
}

const TOTAL_BAYS =
  RACK_ROWS.reduce((acc, r) => acc + r.levels * r.slotsPerLevel, 0) + SHUTTLE_STORAGE_SLOTS;

/** Block C storage lanes (every lane except the center X cross-aisle). */
const SHUTTLE_STORAGE_LANES = Array.from({ length: SHUTTLE_BLOCK.lanes }, (_, i) => i).filter(
  (i) => i !== SHUTTLE_CROSS_AISLE_LANE,
);

function roundedRectCurve(loop: Loop, y: number): THREE.CatmullRomCurve3 {
  const { x0, z0, x1, z1, corner: r } = loop;
  const pts: THREE.Vector3[] = [];
  const corners: Array<[number, number, number, number]> = [
    [x1 - r, z0 + r, -Math.PI / 2, 0],
    [x1 - r, z1 - r, 0, Math.PI / 2],
    [x0 + r, z1 - r, Math.PI / 2, Math.PI],
    [x0 + r, z0 + r, Math.PI, (3 * Math.PI) / 2],
  ];
  for (const [cx, cz, a0, a1] of corners) {
    for (let i = 0; i <= 2; i++) {
      const a = a0 + ((a1 - a0) * i) / 2;
      pts.push(new THREE.Vector3(cx + r * Math.cos(a), y, cz + r * Math.sin(a)));
    }
  }
  return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.1);
}

function deterministicBayX(aisleIdx: number, step: number): number {
  const aisle = ACR_AISLES[aisleIdx];
  const span = aisle.xMax - aisle.xMin;
  const slot = ((aisleIdx * 7 + step * 5 + 3) % 18) / 17;
  const rawX = aisle.xMin + slot * span;
  // Snap to the nearest rack-tote slot centre so the 0.44 m wide fork never
  // passes within 0.2625 m of a rack upright (fork half-width 0.22 m + upright
  // half 0.0425 m). Slot centres sit exactly mid-bay, 0.5 m from either upright
  // (Racks.tsx: totes at row.x - length/2 + gap * (s + 0.5), gap = 1.0 m).
  const row = RACK_BY_ID.get(aisle.northRow) ?? RACK_BY_ID.get(aisle.southRow);
  if (!row) return rawX;
  const gap = row.length / row.slotsPerLevel;
  const s = Math.round((rawX - (row.x - row.length / 2)) / gap - 0.5);
  const snapped =
    row.x - row.length / 2 + gap * (Math.min(row.slotsPerLevel - 1, Math.max(0, s)) + 0.5);
  return Math.min(aisle.xMax, Math.max(aisle.xMin, snapped));
}

function deterministicLevel(aisleIdx: number, step: number): number {
  return (aisleIdx * 3 + step * 3 + 1) % LEVELS.length;
}

const RACK_BY_ID = new Map(RACK_ROWS.map((r) => [r.id, r]));
/** Max 2-stage telescopic fork stroke (m) keeping >=20 cm mechanical rail overlap. */
const MAX_FORK_STROKE_M = 1.85;

/**
 * CTU (ACR) lift-carriage alignment, measured from public/models/robots/ctu_acr.glb
 * (see scripts/glb-inspect.mjs) and src/scene/Racks.tsx / src/scene/Amrs.tsx:
 * - fork plate top sits 0.1475 m above the carriage origin; rack totes rest 0.05 m
 *   above their beam level, so at the old pick height (carriage = beam level) the
 *   plate top stabbed 0.0975 m through the tote during extend/retract.
 * - a carried tote bottom sits 0.15 m above the carriage origin; buffer-tray totes
 *   rest on the tray level, so at the old stow height (carriage = tray level) the
 *   carried tote dropped 0.15 m in one frame at the swap.
 * The carriage therefore stops PICK_CARRIAGE_DROP_M below the beam level at pick
 * (plate top clears the tote bottom by 0.0325 m) and STOW_CARRIAGE_DROP_M below the
 * tray level at stow (carried tote bottom lands exactly on the tray tote bottom).
 */
const PICK_CARRIAGE_DROP_M = 0.13;
const STOW_CARRIAGE_DROP_M = 0.15;

/**
 * ACR fast-charger parking offset: the charger is a 0.88 x 0.78 m cabinet, 2.35 m
 * tall (public/models/kit/charger_acr.glb). Parking the ACR centre on the cabinet
 * centre swallowed the mast inside the ACR chassis; the ACR now stops 1.6 m south
 * of the mast, flank to the charging shoes (z +0.42 m on the cabinet face).
 */
const ACR_CHARGER_PARK_OFFSET_M = 1.6;
/** AMR inductive-charger parking: coil top is 0.102 m (charger_amr.glb); park 0.15 m
 * south of the pad centre so the AMR rear clears the charger's back pillar. */
const AMR_CHARGER_COIL_TOP_M = 0.102;
const AMR_CHARGER_PARK_Z_M = 0.15;
/** Fork tines are centred 0.34 m ahead of the ACR root along its local +Z
 * (ctu_acr.glb: carriage origin z +0.34, tines at local z 0.14 / 0.54). The
 * ACR must therefore stop 0.34 m short of the tote slot centre (in its
 * direction of travel) so the tines straddle the tote instead of overshooting
 * it — the outer tine otherwise clips the far bay upright by ~0.03 m. */
const FORK_CENTRE_OFFSET_M = 0.34;

/**
 * Resolve which rack row (northRow at -Z or southRow at +Z) the ACR's local +X/-X
 * telescopic fork physically reaches into given its current yaw `heading`, and
 * compute the exact metric fork stroke + optional lateral aisle approach so the
 * fork blades and carried tote always reach `row.z` cleanly.
 */
function resolveForkTarget(
  heading: number,
  forkSide: 1 | -1,
  aisle: AcrAisle,
): {
  rowId: string;
  rowZ: number;
  forkStrokeM: number;
  lateralApproachM: number;
  worldZSign: 1 | -1;
} {
  const worldZDir = -forkSide * Math.sin(heading);
  const worldZSign: 1 | -1 = worldZDir >= 0 ? 1 : -1;
  const rowId = worldZDir >= 0 ? aisle.southRow : aisle.northRow;
  const row = RACK_BY_ID.get(rowId);
  const rowZ = row ? row.z : aisle.z + worldZSign * 1.7;
  const distM = Math.abs(rowZ - aisle.z);
  const forkStrokeM = Math.min(MAX_FORK_STROKE_M, distM);
  const lateralApproachM = Math.max(0, distM - forkStrokeM);
  return { rowId, rowZ, forkStrokeM, lateralApproachM, worldZSign };
}

function resolveForkRow(heading: number, forkSide: 1 | -1, aisle: AcrAisle): string {
  return resolveForkTarget(heading, forkSide, aisle).rowId;
}

export interface Sim {
  robots: RobotState[];
  curves: Map<string, THREE.CatmullRomCurve3>;
  lengths: Map<string, number>;
  totalPicks: number;
  completedOrders: number;
  activeOrders: number;
  waveUntil: number;
  /** Sliding-window simulated timestamps (seconds) of completed tote picks */
  pickHistorySec: number[];
  simClockSec: number;
  /** Accumulated simulation time weighted by Peak Wave boost, driving station machinery & conveyors */
  boostedClockSec: number;
  /** Live elevation (m) of the Block C Vertical Pallet Lifter carriage */
  lifterY: number;
  tick: (dt: number, now: number) => void;
  triggerPeakWave: () => void;
}

function createSim(): Sim {
  const curves = new Map<string, THREE.CatmullRomCurve3>();
  const lengths = new Map<string, number>();
  for (const loop of LOOPS) {
    const c = roundedRectCurve(loop, 0);
    curves.set(loop.id, c);
    lengths.set(loop.id, c.getLength());
  }

  const robots: RobotState[] = [];

  // 1. Six 9.6 m Twin-Mast Telescopic ACRs (ACR-01 .. ACR-06)
  const initialPhases: AcrPhase[] = [
    'lifting',
    'extending',
    'toBay',
    'retracting',
    'toTransfer',
    'lifting',
  ];
  for (let i = 0; i < 6; i++) {
    const aisle = ACR_AISLES[i];
    const phase = initialPhases[i];
    const lvl = deterministicLevel(i, 1);
    const slotX = deterministicBayX(i, 1);
    const slotX2 = deterministicBayX(i, 2);
    const rawStartX = phase === 'toTransfer' ? (aisle.xMin + aisle.transferX) * 0.5 : slotX;
    const rawTargetX = phase === 'toTransfer' ? aisle.transferX : slotX2;
    const heading =
      phase === 'toBay' || phase === 'toTransfer'
        ? rawTargetX >= rawStartX
          ? Math.PI / 2
          : -Math.PI / 2
        : i < 3
          ? -Math.PI / 2
          : Math.PI / 2;
    // Fork tines sit 0.34 m ahead of the ACR root: stop short of the slot
    // centre so the tines straddle the tote (see FORK_CENTRE_OFFSET_M).
    const startX =
      phase === 'toTransfer' ? rawStartX : slotX - FORK_CENTRE_OFFSET_M * Math.sin(heading);
    const targetX =
      phase === 'toTransfer'
        ? rawTargetX
        : slotX2 - FORK_CENTRE_OFFSET_M * Math.sign(slotX2 - rawStartX);
    const forkSide: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const { rowId, forkStrokeM, lateralApproachM, worldZSign } = resolveForkTarget(
      heading,
      forkSide,
      aisle,
    );
    const initProgress = phase === 'extending' ? 0.65 : phase === 'retracting' ? 0.5 : 0;
    const startZ = aisle.z + initProgress * worldZSign * lateralApproachM;
    const startLift =
      phase === 'extending' || phase === 'retracting'
        ? LEVELS[lvl] - PICK_CARRIAGE_DROP_M
        : phase === 'lifting'
          ? LEVELS[Math.max(1, lvl - 1)]
          : 1.05;

    robots.push({
      id: `ACR-${String(i + 1).padStart(2, '0')}`,
      kind: 'acr',
      modelName: '9.6 m Twin-Mast Telescopic CTU/ACR · 6-Tray Buffer',
      assetSource: 'Sculpted CTU Chassis + Blender 4.x Articulated 9.6 m Rig (ctu_acr.glb)',
      zoneName: `High-Bay Block ${aisle.block} · Aisle ${(i % 3) + 1}`,
      zoneNameVi: `Kệ 8 tầng Khối ${aisle.block} · Lối đi ${(i % 3) + 1}`,
      loopId: aisle.id,
      u: 0,
      speed: 1.65 + (i % 3) * 0.12,
      battery: 68 + ((i * 19) % 30),
      mode: 'route',
      pos: new THREE.Vector3(startX, 0, startZ),
      heading,
      task: `Picking tote at Rack ${rowId} · Level ${lvl + 1}`,
      taskVi: `Gắp thùng tại Kệ ${rowId} · Tầng ${lvl + 1}`,
      phaseLabel: `Mast at L${lvl + 1}`,
      phaseLabelVi: `Trụ nâng tầng ${lvl + 1}`,
      liftY: startLift,
      targetLevel: lvl,
      forkExtend: initProgress * forkSide * forkStrokeM,
      forkSide,
      carriageHasTote: phase === 'retracting',
      carriedTotes: phase === 'toTransfer' ? 6 : i % 6,
      maxTotes: 6,
      acrPhase: phase,
      fltPhase: 'toDock',
      shuttlePhase: 'toColumn',
      shuttleY: 0,
      aisleIndex: i,
      laneIndex: 0,
      targetX,
      targetZ: startZ,
      phaseTimer: 0.25,
      pickCounter: i + 2,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      divertT: 0,
      divertDur: 1,
      divertVia: null,
      divertLeg: 0,
      divertSpeed: 1.6,
      resumeU: 0,
      chargerIndex: i < 3 ? 0 : 1,
    });
  }

  // 2. Four Under-Rack Latent Shuttle AMRs (AMR-01 .. AMR-04)
  for (let i = 0; i < 4; i++) {
    const loop = LOOPS[i < 2 ? 0 : 1];
    const u = ((i % 2) + 0.35) / 2;
    const curve = curves.get(loop.id)!;
    const pos = curve.getPointAt(u);
    const tan = curve.getTangentAt(u);
    const isWest = i < 2;
    robots.push({
      id: `AMR-${String(i + 1).padStart(2, '0')}`,
      kind: 'amr',
      modelName: 'Under-Rack Latent AMR · 0.26 m Low-Profile',
      assetSource: 'Sculpted Latent AGV + Blender 4.x Lift-Deck Rig (latent_amr.glb)',
      zoneName: isWest ? 'Block A Under-Rack ↔ U-Pick' : 'Block B Under-Rack ↔ Outbound',
      zoneNameVi: isWest ? 'Gầm Kệ A ↔ Trạm chữ U' : 'Gầm Kệ B ↔ Trạm Xuất Loop',
      loopId: loop.id,
      u,
      speed: 1.55 + (i % 2) * 0.2,
      battery: 58 + ((i * 29) % 38),
      mode: 'route',
      pos: pos.clone(),
      heading: Math.atan2(tan.x, tan.z),
      task: isWest ? 'Under-rack tote shuttle to U-Pick' : 'Under-rack pod feed to Outbound',
      taskVi: isWest ? 'Xuyên gầm kệ cấp thùng ra Trạm chữ U' : 'Xuyên gầm kệ kéo giá hàng ra Loop',
      phaseLabel: u < 0.56 ? 'Loaded · Lift deck raised' : 'Under-rack return leg',
      phaseLabelVi: u < 0.56 ? 'Có tải · Đã nâng mâm' : 'Chui gầm kệ quay về',
      liftY: 0.26,
      targetLevel: 0,
      forkExtend: 0,
      forkSide: 1,
      carriageHasTote: false,
      carriedTotes: u < 0.56 ? 1 : 0,
      maxTotes: 1,
      acrPhase: 'toBay',
      fltPhase: 'toDock',
      shuttlePhase: 'toColumn',
      shuttleY: 0,
      aisleIndex: 0,
      laneIndex: 0,
      targetX: 0,
      targetZ: 0,
      phaseTimer: 0,
      pickCounter: 0,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      divertT: 0,
      divertDur: 1,
      divertVia: null,
      divertLeg: 0,
      divertSpeed: 1.6,
      resumeU: u,
      chargerIndex: i % CHARGERS.length,
    });
  }

  // 3. Two Autonomous Forklifts (FLT-01 Stacker AGV + FLT-02 SimReady Counterbalance)
  for (let i = 0; i < 2; i++) {
    const lane = FORKLIFT_LANES[i];
    const startX = i === 0 ? 37.5 : 42.5;
    const startPhase: ForkliftPhase = i === 0 ? 'toDock' : 'toStaging';
    robots.push({
      id: `FLT-${String(i + 1).padStart(2, '0')}`,
      kind: 'forklift',
      modelName:
        i === 0
          ? 'Autonomous Stacker Forklift AGV · Unmanned'
          : 'Autonomous Counterbalance Forklift · SimReady',
      assetSource:
        i === 0
          ? 'Sculpted Forklift AGV + Blender 4.x Fork Rig (forklift_agv.glb)'
          : 'NVIDIA SimReady CC-BY-4.0 (vehicle_forklift_blue_a01)',
      zoneName: lane.name,
      zoneNameVi: i === 0 ? 'Hành lang Dock Bắc' : 'Hành lang Dock Nam',
      loopId: lane.id,
      u: 0,
      speed: 1.3,
      battery: 82 + i * 9,
      mode: 'route',
      pos: new THREE.Vector3(startX, 0, lane.z),
      heading: startPhase === 'toDock' ? Math.PI / 2 : -Math.PI / 2,
      task: startPhase === 'toDock' ? 'Loading freight bay trailer' : 'Transferring pallet to staging',
      taskVi: startPhase === 'toDock' ? 'Xếp pallet lên cửa container' : 'Đưa pallet về bãi tập kết',
      phaseLabel: startPhase === 'toDock' ? 'Approaching dock' : 'Carrying pallet',
      phaseLabelVi: startPhase === 'toDock' ? 'Tiến vào cửa Dock' : 'Đang chở pallet',
      liftY: startPhase === 'toStaging' ? 0.42 : 0.14,
      targetLevel: 0,
      forkExtend: 0,
      forkSide: 1,
      carriageHasTote: false,
      carriedTotes: startPhase === 'toStaging' ? 1 : 0,
      maxTotes: 1,
      acrPhase: 'toBay',
      fltPhase: startPhase,
      shuttlePhase: 'toColumn',
      shuttleY: 0,
      aisleIndex: 0,
      laneIndex: i,
      targetX: startPhase === 'toDock' ? lane.xDock : lane.xStaging,
      targetZ: lane.z,
      phaseTimer: 0,
      pickCounter: 0,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      divertT: 0,
      divertDur: 1,
      divertVia: null,
      divertLeg: 0,
      divertSpeed: 1.6,
      resumeU: 0,
      chargerIndex: i,
    });
  }

  // 4. Two Autonomous 4-Way Pallet Shuttles (SHL-01 .. SHL-02) on High-Density Block C
  const sb = SHUTTLE_BLOCK;
  const colX = (colIdx: number) => sb.x - ((sb.cols - 1) * sb.colPitch) / 2 + colIdx * sb.colPitch;
  const laneZ = (laneIdx: number) => sb.z - ((sb.lanes - 1) * sb.lanePitch) / 2 + laneIdx * sb.lanePitch;
  const mainRailZ = sb.z; // center cross-aisle rail (lane index 2)

  for (let i = 0; i < 2; i++) {
    const startLvl = i === 0 ? 1 : 2; // Level 2 (1.85 m) & Level 3 (3.45 m)
    const startCol = i === 0 ? 4 : 8;
    const initTargetCol = i === 0 ? 2 : 9;
    const initTargetLane = i === 0 ? 0 : 4;
    const lvlY = sb.levels[startLvl] ?? 1.85;
    robots.push({
      id: `SHL-${String(i + 1).padStart(2, '0')}`,
      kind: 'shuttle',
      modelName: 'Autonomous 4-Way Pallet Shuttle · High-Density ASRS',
      assetSource: 'Sculpted 4-Way Shuttle + Blender 4.x Dual-Rail Lift Rig (four_way_shuttle.glb)',
      zoneName: `4-Way Pallet Block C · Level ${startLvl + 1}`,
      zoneNameVi: `Khối Kệ Shuttle 4 Hướng C · Tầng ${startLvl + 1}`,
      loopId: `shuttle-block-c-l${startLvl + 1}`,
      u: 0,
      speed: 1.45 + i * 0.15,
      battery: 79 + i * 11,
      mode: 'route',
      pos: new THREE.Vector3(colX(startCol), lvlY, mainRailZ),
      heading: Math.PI / 2,
      task: `Navigating X-rail to Column C${initTargetCol + 1} · Level ${startLvl + 1}`,
      taskVi: `Chạy trục X tới Cột C${initTargetCol + 1} · Tầng ${startLvl + 1}`,
      phaseLabel: '4-Way X-axis rail travel',
      phaseLabelVi: 'Chạy ray ngang trục X',
      liftY: 0.13,
      targetLevel: startLvl,
      forkExtend: 0,
      forkSide: 1,
      carriageHasTote: false,
      carriedTotes: i === 1 ? 1 : 0,
      maxTotes: 1,
      acrPhase: 'toBay',
      fltPhase: 'toDock',
      shuttlePhase: i === 0 ? 'toColumn' : 'toLifter',
      shuttleY: lvlY,
      aisleIndex: startLvl,
      laneIndex: initTargetLane,
      targetX: i === 0 ? colX(initTargetCol) : sb.lifterX - 1.5,
      targetZ: i === 0 ? laneZ(initTargetLane) : mainRailZ,
      phaseTimer: 0,
      pickCounter: i + 1,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      divertT: 0,
      divertDur: 1,
      divertVia: null,
      divertLeg: 0,
      divertSpeed: 1.6,
      resumeU: 0,
      chargerIndex: i,
    });
  }

  // Seed sliding-window pick history over [-60s .. 0s] at baseline cadence (~0.4 picks/s = 1,440/hr)
  const seededHistory: number[] = [];
  for (let t = -59.5; t <= 0; t += 2.5) {
    seededHistory.push(t);
  }

  const state: Sim = {
    robots,
    curves,
    lengths,
    totalPicks: 164,
    completedOrders: 46,
    activeOrders: 18,
    waveUntil: 0,
    pickHistorySec: seededHistory,
    simClockSec: 0,
    boostedClockSec: 0,
    lifterY: sb.levels[2] ?? 3.45,
    tick,
    triggerPeakWave() {
      const now = performance.now();
      state.waveUntil = Math.max(now, state.waveUntil) + 25000;
      state.activeOrders = Math.min(99, state.activeOrders + 24);
    },
  };

  function advanceNextAcrPickTarget(r: RobotState): void {
    r.pickCounter++;
    const slotX = deterministicBayX(r.aisleIndex, r.pickCounter);
    // Stop FORK_CENTRE_OFFSET_M short of the slot centre (in the direction of
    // travel) so the fork tines — centred 0.34 m ahead of the ACR root — land
    // on the tote instead of overshooting it.
    r.targetX = slotX - FORK_CENTRE_OFFSET_M * Math.sign(slotX - r.pos.x);
    r.targetLevel = deterministicLevel(r.aisleIndex, r.pickCounter);
    r.forkSide = r.pickCounter % 2 === 0 ? 1 : -1;
    r.acrPhase = 'toBay';
    r.phaseTimer = 0;
  }

  /**
   * Advance a toCharger/toRoute divert. Returns true when the divert finishes.
   * If r.divertVia is set, the divert runs in two legs (from -> via -> to) so
   * the path can route around a structure (the ACR transfer buffer) instead
   * of cutting straight through it. Vertical profile: climb to the target
   * height in the first half of each leg and descend in the second half, so
   * an AMR is already up on its charger coil before its footprint reaches it.
   */
  function stepDivert(r: RobotState, dt: number, boost: number): boolean {
    r.divertT += dt * boost;
    const legEnd = r.divertLeg === 0 && r.divertVia ? r.divertVia : r.to;
    const k = Math.min(1, r.divertT / r.divertDur);
    r.pos.lerpVectors(r.from, legEnd, k);
    const yFrac = legEnd.y > r.from.y ? Math.min(1, k * 2) : Math.max(0, (k - 0.5) * 2);
    r.pos.y = r.from.y + (legEnd.y - r.from.y) * yFrac;
    const dir = new THREE.Vector3().subVectors(legEnd, r.from);
    if (dir.lengthSq() > 0.001) r.heading = Math.atan2(dir.x, dir.z);
    if (k < 1) return false;
    if (r.divertLeg === 0 && r.divertVia) {
      r.divertLeg = 1;
      r.from.copy(r.divertVia);
      r.divertT = 0;
      r.divertDur = Math.max(1.2, r.from.distanceTo(r.to) / r.divertSpeed);
      return false;
    }
    return true;
  }

  function tickAcr(r: RobotState, dt: number, boost: number): void {
    const aisle = ACR_AISLES[r.aisleIndex];
    const spd = r.speed * boost;

    if (r.mode === 'toCharger' || r.mode === 'toRoute') {
      const done = stepDivert(r, dt, boost);
      r.task = r.mode === 'toCharger' ? 'Diverting to ACR fast charger' : 'Re-entering high-bay aisle';
      r.taskVi = r.mode === 'toCharger' ? 'Di chuyển ra trụ sạc nhanh ACR' : 'Quay lại lối đi kệ cao';
      r.phaseLabel = r.mode === 'toCharger' ? 'Heading to 48V mast' : 'Returning to aisle';
      r.phaseLabelVi = r.mode === 'toCharger' ? 'Đi sạc nhanh' : 'Về tuyến kệ';
      if (done) {
        r.mode = r.mode === 'toCharger' ? 'charging' : 'route';
        r.divertVia = null;
        r.divertLeg = 0;
      }
      return;
    }

    if (r.mode === 'charging') {
      r.battery = Math.min(100, r.battery + 9 * dt);
      r.task = 'Fast-charging at upright contact mast';
      r.taskVi = 'Sạc nhanh tại trụ tiếp điện đứng';
      r.phaseLabel = 'Charging · 48V DC';
      r.phaseLabelVi = 'Đang sạc nhanh 48V';
      if (r.battery >= 96) {
        r.mode = 'toRoute';
        r.from.copy(r.pos);
        r.to.set(aisle.transferX, 0, aisle.z);
        // Two-leg return: west/east along the charger row, then north up the
        // transfer lane — the straight line would cut the buffer tower posts.
        const ch = ACR_CHARGERS[r.chargerIndex];
        r.divertVia = new THREE.Vector3(
          aisle.transferX,
          0,
          ch.z + ACR_CHARGER_PARK_OFFSET_M,
        );
        r.divertLeg = 0;
        r.divertSpeed = 1.6;
        r.divertDur = Math.max(1.2, r.from.distanceTo(r.divertVia) / r.divertSpeed);
        r.divertT = 0;
      }
      return;
    }

    r.battery = Math.max(10, r.battery - 0.11 * dt);

    switch (r.acrPhase) {
      case 'toBay': {
        const dx = r.targetX - r.pos.x;
        const step = spd * dt;
        r.heading = dx >= 0 ? Math.PI / 2 : -Math.PI / 2;
        r.pos.z = aisle.z;
        const activeRow = resolveForkRow(r.heading, r.forkSide, aisle);
        if (Math.abs(dx) <= step) {
          r.pos.x = r.targetX;
          r.acrPhase = 'lifting';
        } else {
          r.pos.x += Math.sign(dx) * step;
        }
        r.task = `Moving to Rack ${activeRow} · Level ${r.targetLevel + 1}`;
        r.taskVi = `Di chuyển tới Kệ ${activeRow} · Tầng ${r.targetLevel + 1}`;
        r.phaseLabel = `Cruising (${r.carriedTotes}/${r.maxTotes} totes)`;
        r.phaseLabelVi = `Di chuyển (${r.carriedTotes}/${r.maxTotes} thùng)`;
        break;
      }
      case 'lifting': {
        const activeRow = resolveForkRow(r.heading, r.forkSide, aisle);
        // Stop the carriage PICK_CARRIAGE_DROP_M below the beam level so the
        // fork plate top (carriage + 0.1475 m) clears the rack tote bottom
        // (beam level + 0.05 m) instead of stabbing through the tote.
        const targetY = LEVELS[r.targetLevel] - PICK_CARRIAGE_DROP_M;
        const dy = targetY - r.liftY;
        const liftSpd = 2.8 * boost * dt;
        if (Math.abs(dy) <= liftSpd) {
          r.liftY = targetY;
          r.acrPhase = 'extending';
          r.phaseTimer = 0;
        } else {
          r.liftY += Math.sign(dy) * liftSpd;
        }
        r.task = `Elevating mast at Rack ${activeRow} · L${r.targetLevel + 1}`;
        r.taskVi = `Nâng cụm gắp tại Kệ ${activeRow} · Tầng ${r.targetLevel + 1}`;
        r.phaseLabel = `Lifting carriage → ${targetY.toFixed(1)} m`;
        r.phaseLabelVi = `Nâng cụm gắp → ${targetY.toFixed(1)} m`;
        break;
      }
      case 'extending': {
        const { rowId, forkStrokeM, lateralApproachM, worldZSign } = resolveForkTarget(
          r.heading,
          r.forkSide,
          aisle,
        );
        r.phaseTimer += dt * boost;
        const k = Math.min(1, r.phaseTimer / 0.55);
        r.forkExtend = k * r.forkSide * forkStrokeM;
        r.pos.z = aisle.z + k * worldZSign * lateralApproachM;
        r.task = `Extending 2-stage fork into Rack ${rowId} · L${r.targetLevel + 1}`;
        r.taskVi = `Vươn càng 2 cấp vào Kệ ${rowId} · Tầng ${r.targetLevel + 1}`;
        r.phaseLabel = '2-stage fork extending';
        r.phaseLabelVi = 'Vươn càng telescopic';
        if (k >= 1) {
          r.carriageHasTote = true;
          r.acrPhase = 'retracting';
          r.phaseTimer = 0;
        }
        break;
      }
      case 'retracting': {
        const { rowId, forkStrokeM, lateralApproachM, worldZSign } = resolveForkTarget(
          r.heading,
          r.forkSide,
          aisle,
        );
        r.phaseTimer += dt * boost;
        const k = Math.min(1, r.phaseTimer / 0.55);
        const rem = 1 - k;
        r.forkExtend = rem * r.forkSide * forkStrokeM;
        r.pos.z = aisle.z + rem * worldZSign * lateralApproachM;
        r.task = `Retracting tote from Rack ${rowId} · L${r.targetLevel + 1}`;
        r.taskVi = `Kéo thùng từ Kệ ${rowId} · Tầng ${r.targetLevel + 1} về trụ`;
        r.phaseLabel = 'Retracting tote onto mast';
        r.phaseLabelVi = 'Thu càng kéo thùng về trụ';
        if (k >= 1) {
          r.forkExtend = 0;
          r.pos.z = aisle.z;
          r.acrPhase = 'lowering';
        }
        break;
      }
      case 'lowering': {
        const slotIdx = Math.min(r.maxTotes - 1, r.carriedTotes);
        // Stop the carriage STOW_CARRIAGE_DROP_M below the tray level so the
        // carried tote bottom (carriage + 0.15 m) lands exactly on the
        // buffer-tray tote bottom instead of dropping 0.15 m at the swap.
        const trayY = 0.85 + slotIdx * 0.66 - STOW_CARRIAGE_DROP_M;
        const dy = trayY - r.liftY;
        const liftSpd = 3.0 * boost * dt;
        r.task = `Stowing tote into onboard buffer tray #${slotIdx + 1}`;
        r.taskVi = `Xếp thùng vào khay đệm trên thân #${slotIdx + 1}`;
        r.phaseLabel = `Stowing into tray #${slotIdx + 1}`;
        r.phaseLabelVi = `Xếp vào khay #${slotIdx + 1}`;
        if (Math.abs(dy) <= liftSpd) {
          r.liftY = trayY;
          r.carriageHasTote = false;
          r.carriedTotes = Math.min(r.maxTotes, r.carriedTotes + 1);
          state.totalPicks++;
          state.pickHistorySec.push(state.simClockSec);
          if (r.carriedTotes >= r.maxTotes) {
            r.targetX = aisle.transferX;
            r.acrPhase = 'toTransfer';
          } else {
            advanceNextAcrPickTarget(r);
          }
        } else {
          r.liftY += Math.sign(dy) * liftSpd;
        }
        break;
      }
      case 'toTransfer': {
        const dx = aisle.transferX - r.pos.x;
        const step = spd * dt;
        r.pos.z = aisle.z;
        r.heading = dx >= 0 ? Math.PI / 2 : -Math.PI / 2;
        r.liftY += (1.05 - r.liftY) * Math.min(1, dt * 4);
        r.task = `Delivering ${r.carriedTotes}-tote batch to Transfer Buffer`;
        r.taskVi = `Chuyển lô ${r.carriedTotes} thùng ra Tháp Đệm`;
        r.phaseLabel = 'Batch transit to buffer';
        r.phaseLabelVi = 'Vận chuyển lô thùng ra đệm';
        if (Math.abs(dx) <= step) {
          r.pos.x = aisle.transferX;
          r.acrPhase = 'unloading';
          r.phaseTimer = 0;
        } else {
          r.pos.x += Math.sign(dx) * step;
        }
        break;
      }
      case 'unloading': {
        r.phaseTimer += dt * boost;
        r.task = 'Simultaneous multi-tote handoff at transfer buffer';
        r.taskVi = 'Bàn giao đồng thời đa thùng sang tháp đệm';
        r.phaseLabel = 'Multi-tote auto handoff';
        r.phaseLabelVi = 'Đang xả lô thùng tự động';
        if (r.phaseTimer > 0.45 && r.carriedTotes > 3) {
          r.carriedTotes = 3;
        } else if (r.phaseTimer > 0.9 && r.carriedTotes > 1) {
          r.carriedTotes = 1;
        }
        if (r.phaseTimer >= 1.35) {
          r.carriedTotes = 0;
          state.completedOrders++;
          if (state.activeOrders > 14) state.activeOrders--;
          // Always reset phase & select next bay target BEFORE checking charger diversion
          // so returning from charger never re-runs completed unloading!
          advanceNextAcrPickTarget(r);
          if (r.battery < 24) {
            const ch = ACR_CHARGERS[r.chargerIndex];
            r.mode = 'toCharger';
            r.from.copy(r.pos);
            // Park beside the charger mast, not on top of it (see
            // ACR_CHARGER_PARK_OFFSET_M): the cabinet is 0.88 x 0.78 m.
            r.to.set(ch.x, 0, ch.z + ACR_CHARGER_PARK_OFFSET_M);
            // Two-leg divert: south down the transfer lane first, then
            // west/east along the charger row — the straight line from the
            // transfer point clips the buffer tower posts by up to 0.078 m.
            r.divertVia = new THREE.Vector3(
              aisle.transferX,
              0,
              ch.z + ACR_CHARGER_PARK_OFFSET_M,
            );
            r.divertLeg = 0;
            r.divertSpeed = 1.6;
            r.divertDur = Math.max(1.2, r.from.distanceTo(r.divertVia) / r.divertSpeed);
            r.divertT = 0;
          }
        }
        break;
      }
    }
  }

  function tickAmr(r: RobotState, dt: number, boost: number): void {
    const curve = curves.get(r.loopId)!;
    const len = lengths.get(r.loopId)!;
    const isWest = r.loopId === 'loop-a';

    if (r.mode === 'route') {
      r.u = (r.u + (r.speed * boost * dt) / len) % 1;
      const p = curve.getPointAt(r.u);
      const tan = curve.getTangentAt(r.u);
      r.pos.copy(p);
      r.heading = Math.atan2(tan.x, tan.z);
      r.carriedTotes = r.u < 0.56 ? 1 : 0;
      r.liftY = r.carriedTotes ? 0.27 : 0.23;
      r.phaseLabel = r.carriedTotes ? 'Loaded · Deck raised' : 'Under-rack return leg';
      r.phaseLabelVi = r.carriedTotes ? 'Đang chở thùng · Nâng mâm' : 'Chui gầm kệ quay về';
      r.task = r.carriedTotes
        ? isWest
          ? 'Delivering tote to U-Shaped Picking'
          : 'Delivering tote to Outbound Loop'
        : isWest
          ? 'Under-rack return to Block A buffer'
          : 'Under-rack return to Block B buffer';
      r.taskVi = r.carriedTotes
        ? isWest
          ? 'Giao thùng tới Trạm chọn chữ U'
          : 'Giao thùng tới Băng chuyền Xuất'
        : isWest
          ? 'Xuyên gầm Kệ A về điểm nhận thùng'
          : 'Xuyên gầm Kệ B về điểm nhận thùng';
      r.battery = Math.max(0, r.battery - 0.14 * dt);
      // Only divert to charger after completing tote drop-off (carriedTotes === 0)
      if (r.battery < 25 && r.carriedTotes === 0) {
        r.mode = 'toCharger';
        r.resumeU = r.u;
        r.from.copy(r.pos);
        const ch = CHARGERS[r.chargerIndex];
        // Park on the inductive coil (top 0.102 m) and 0.15 m south of the pad
        // centre so the AMR rear clears the charger's back pillar.
        r.to.set(ch.x, AMR_CHARGER_COIL_TOP_M, ch.z + AMR_CHARGER_PARK_Z_M);
        r.divertVia = null;
        r.divertLeg = 0;
        r.divertSpeed = 1.5;
        r.divertDur = Math.max(1.2, r.from.distanceTo(r.to) / r.divertSpeed);
        r.divertT = 0;
      }
    } else if (r.mode === 'toCharger' || r.mode === 'toRoute') {
      const done = stepDivert(r, dt, boost);
      r.task = r.mode === 'toCharger' ? 'Heading to inductive floor pad' : 'Rejoining under-rack shuttle loop';
      r.taskVi = r.mode === 'toCharger' ? 'Di chuyển tới đế sạc cảm ứng' : 'Nhập lại tuyến gầm kệ';
      r.phaseLabel = r.mode === 'toCharger' ? 'Unloaded · To charger' : 'Returning to loop';
      r.phaseLabelVi = r.mode === 'toCharger' ? 'Không tải · Đi sạc' : 'Quay lại tuyến';
      if (done) {
        if (r.mode === 'toCharger') {
          r.mode = 'charging';
        } else {
          r.mode = 'route';
          r.u = r.resumeU;
        }
        r.divertVia = null;
        r.divertLeg = 0;
      }
    } else if (r.mode === 'charging') {
      r.battery = Math.min(100, r.battery + 8.5 * dt);
      r.task = 'Charging on inductive floor pad';
      r.taskVi = 'Đang sạc trên đế cảm ứng';
      r.phaseLabel = 'Inductive charging';
      r.phaseLabelVi = 'Sạc cảm ứng tự động';
      if (r.battery >= 95) {
        r.mode = 'toRoute';
        r.from.copy(r.pos);
        r.to.copy(curve.getPointAt(r.resumeU));
        r.divertVia = null;
        r.divertLeg = 0;
        r.divertSpeed = 1.5;
        r.divertDur = Math.max(1.2, r.from.distanceTo(r.to) / r.divertSpeed);
        r.divertT = 0;
      }
    }
  }

  function tickForklift(r: RobotState, dt: number, boost: number): void {
    const lane = FORKLIFT_LANES[r.laneIndex];
    const spd = r.speed * boost;

    switch (r.fltPhase) {
      case 'toDock': {
        const dx = lane.xDock - r.pos.x;
        const step = spd * dt;
        r.heading = Math.PI / 2;
        r.liftY += (0.14 - r.liftY) * Math.min(1, dt * 4);
        r.task = 'Approaching freight trailer bay';
        r.taskVi = 'Tiến vào cửa container xuất nhập';
        r.phaseLabel = 'Unloaded · Forks lowered';
        r.phaseLabelVi = 'Không tải · Hạ càng';
        if (Math.abs(dx) <= step) {
          r.pos.x = lane.xDock;
          r.fltPhase = 'pickingPallet';
          r.phaseTimer = 0;
        } else {
          r.pos.x += Math.sign(dx) * step;
        }
        break;
      }
      case 'pickingPallet': {
        r.phaseTimer += dt * boost;
        const k = Math.min(1, r.phaseTimer / 1.1);
        r.liftY = 0.14 + k * 0.85;
        r.carriedTotes = k > 0.45 ? 1 : 0;
        r.task = 'Lifting palletized cargo at dock door';
        r.taskVi = 'Xúc nâng pallet hàng tại cửa Dock';
        r.phaseLabel = 'Forks elevating pallet';
        r.phaseLabelVi = 'Càng nâng pallet';
        if (k >= 1) {
          r.fltPhase = 'toStaging';
        }
        break;
      }
      case 'toStaging': {
        const dx = lane.xStaging - r.pos.x;
        const step = spd * dt;
        r.heading = -Math.PI / 2;
        r.liftY += (0.42 - r.liftY) * Math.min(1, dt * 3.5);
        r.carriedTotes = 1;
        r.task = 'Transporting pallet to staging lane';
        r.taskVi = 'Chở pallet vào làn tập kết';
        r.phaseLabel = 'Carrying pallet';
        r.phaseLabelVi = 'Đang chở pallet';
        if (Math.abs(dx) <= step) {
          r.pos.x = lane.xStaging;
          r.fltPhase = 'droppingPallet';
          r.phaseTimer = 0;
        } else {
          r.pos.x += Math.sign(dx) * step;
        }
        break;
      }
      case 'droppingPallet': {
        r.phaseTimer += dt * boost;
        const k = Math.min(1, r.phaseTimer / 0.9);
        r.liftY = 0.42 - k * 0.28;
        if (k > 0.6) r.carriedTotes = 0;
        r.task = 'Setting pallet onto staging floor';
        r.taskVi = 'Hạ đặt pallet xuống bãi tập kết';
        r.phaseLabel = 'Lowering forks';
        r.phaseLabelVi = 'Hạ càng bàn giao pallet';
        if (k >= 1) {
          r.carriedTotes = 0;
          r.fltPhase = 'toDock';
        }
        break;
      }
    }
  }

  let lifterOwnerId: string | null = null;

  function tickShuttle(r: RobotState, dt: number, boost: number): void {
    const spd = r.speed * boost;
    const dropX = sb.lifterX - 1.5;
    // Shuttle battery is display-only by design (deliberate sim simplification):
    // it drains slowly (0.015/s) and resets 32% -> 96% in one tick instead of
    // running a charge cycle. Unlike ACR/AMR, the 4-way shuttle has no
    // toCharger/charging mode — Block C has no charge point. Do not "fix"
    // this by adding one without a Block C charger to divert to.
    r.battery = Math.max(30, r.battery - dt * 0.015);
    if (r.battery <= 32) r.battery = 96;

    switch (r.shuttlePhase) {
      case 'toColumn': {
        const dx = r.targetX - r.pos.x;
        const step = spd * dt;
        r.heading = dx >= 0 ? Math.PI / 2 : -Math.PI / 2;
        r.liftY = 0.13;
        r.task = `Cross-aisle rail travel to storage lane (L${r.targetLevel + 1})`;
        r.taskVi = `Chạy ray ngang trục X vào cột kệ (Tầng ${r.targetLevel + 1})`;
        r.phaseLabel = '4-Way X-axis rail';
        r.phaseLabelVi = 'Di chuyển trục X';
        if (Math.abs(dx) <= step) {
          r.pos.x = r.targetX;
          r.shuttlePhase = 'enteringLane';
          r.phaseTimer = 0;
        } else {
          r.pos.x += Math.sign(dx) * step;
        }
        break;
      }
      case 'enteringLane': {
        const dz = r.targetZ - r.pos.z;
        const step = spd * 0.85 * dt;
        r.heading = dz >= 0 ? 0 : Math.PI;
        r.task = `Switching bogie wheels to Z-lane (L${r.targetLevel + 1})`;
        r.taskVi = `Đổi bánh trục Z tiến sâu vào làn pallet (Tầng ${r.targetLevel + 1})`;
        r.phaseLabel = '4-Way Z-axis lane entry';
        r.phaseLabelVi = 'Chuyển hướng trục Z vào làn kệ';
        if (Math.abs(dz) <= step) {
          r.pos.z = r.targetZ;
          r.shuttlePhase = 'liftingPallet';
          r.phaseTimer = 0;
        } else {
          r.pos.z += Math.sign(dz) * step;
        }
        break;
      }
      case 'liftingPallet': {
        r.phaseTimer += dt * boost;
        const k = Math.min(1, r.phaseTimer / 0.85);
        r.liftY = 0.13 + k * 0.065;
        if (k > 0.45) r.carriedTotes = 1;
        r.task = `Hydraulic jacking Euro pallet (L${r.targetLevel + 1})`;
        r.taskVi = `Kích thủy lực nâng pallet hàng (Tầng ${r.targetLevel + 1})`;
        r.phaseLabel = 'Lift deck raising pallet';
        r.phaseLabelVi = 'Nâng mặt sàn kẹp pallet';
        if (k >= 1) {
          r.carriedTotes = 1;
          r.shuttlePhase = 'exitingLane';
        }
        break;
      }
      case 'exitingLane': {
        const dz = mainRailZ - r.pos.z;
        const step = spd * 0.8 * dt;
        r.heading = dz >= 0 ? 0 : Math.PI;
        r.liftY = 0.195;
        r.carriedTotes = 1;
        r.task = `Extracting pallet out to main X-rail (L${r.targetLevel + 1})`;
        r.taskVi = `Đưa pallet từ làn kệ ra ray chính X (Tầng ${r.targetLevel + 1})`;
        r.phaseLabel = 'Loaded · Z-axis exit';
        r.phaseLabelVi = 'Có tải · Ra ray chính';
        if (Math.abs(dz) <= step) {
          r.pos.z = mainRailZ;
          r.targetX = dropX;
          r.shuttlePhase = 'toLifter';
        } else {
          r.pos.z += Math.sign(dz) * step;
        }
        break;
      }
      case 'toLifter': {
        const dx = dropX - r.pos.x;
        const step = spd * 0.9 * dt;
        r.heading = Math.PI / 2;
        r.liftY = 0.195;
        r.carriedTotes = 1;
        r.task = `Delivering pallet to Vertical Lifter (L${r.targetLevel + 1})`;
        r.taskVi = `Chở pallet tới Thang nâng đứng (Tầng ${r.targetLevel + 1})`;
        r.phaseLabel = 'Loaded · X-axis to lifter';
        r.phaseLabelVi = 'Có tải · Tới thang nâng';
        if (Math.abs(dx) <= step) {
          r.pos.x = dropX;
          r.shuttlePhase = 'droppingAtLifter';
          r.phaseTimer = 0;
        } else {
          r.pos.x += Math.sign(dx) * step;
        }
        break;
      }
      case 'droppingAtLifter': {
        // Exclusive arbitration: only one shuttle may command the shared Vertical Pallet Lifter at a time.
        if (lifterOwnerId === null) {
          lifterOwnerId = r.id;
        }
        if (lifterOwnerId !== r.id) {
          r.task = `Queued for Vertical Lifter at Level ${r.targetLevel + 1}`;
          r.taskVi = `Chờ lượt Thang nâng đứng tại Tầng ${r.targetLevel + 1}`;
          r.phaseLabel = 'Queued for pallet lifter';
          r.phaseLabelVi = 'Chờ lượt thang nâng';
          break;
        }

        const targetLiftY = r.shuttleY;
        const dy = targetLiftY - state.lifterY;
        if (Math.abs(dy) > 0.04) {
          state.lifterY += Math.sign(dy) * Math.min(Math.abs(dy), 1.8 * boost * dt);
          r.task = `Calling Vertical Lifter to Level ${r.targetLevel + 1}`;
          r.taskVi = `Gọi Thang nâng đứng tới Tầng ${r.targetLevel + 1}`;
          r.phaseLabel = 'Syncing with pallet lifter';
          r.phaseLabelVi = 'Đồng bộ thang nâng đứng';
        } else {
          state.lifterY = targetLiftY;
          r.phaseTimer += dt * boost;
          const k = Math.min(1, r.phaseTimer / 0.85);
          r.liftY = 0.195 - k * 0.065;
          if (k > 0.55) r.carriedTotes = 0;
          r.task = `Handing pallet onto Vertical Lifter (L${r.targetLevel + 1})`;
          r.taskVi = `Bàn giao pallet lên Thang nâng đứng (Tầng ${r.targetLevel + 1})`;
          r.phaseLabel = 'Lowering pallet to lifter';
          r.phaseLabelVi = 'Hạ pallet lên thang nâng';
          if (k >= 1) {
            r.carriedTotes = 0;
            r.pickCounter++;
            state.totalPicks++;
            state.completedOrders++;
            state.pickHistorySec.push(state.simClockSec);
            lifterOwnerId = null;
            // Pick next deterministic column & storage lane (never the cross-aisle) on this shuttle's level
            const nextCol = (r.pickCounter * 5 + r.targetLevel * 3) % sb.cols;
            const nonCenterLanes = SHUTTLE_STORAGE_LANES;
            const nextLane = nonCenterLanes[(r.pickCounter + r.targetLevel) % nonCenterLanes.length];
            r.laneIndex = nextLane;
            r.targetX = colX(nextCol);
            r.targetZ = laneZ(nextLane);
            r.shuttlePhase = 'toColumn';
            r.phaseTimer = 0;
          }
        }
        break;
      }
    }
    r.pos.y = r.shuttleY;
  }

  const MAX_SIM_SUBSTEP_SEC = 0.05;

  function stepOnce(stepDt: number, now: number): void {
    const waveBoost = now < state.waveUntil ? PEAK_WAVE_BOOST : 1.0;
    state.simClockSec += stepDt;
    state.boostedClockSec += stepDt * waveBoost;
    const cutoff = state.simClockSec - 60;
    while (state.pickHistorySec.length > 0 && state.pickHistorySec[0] < cutoff) {
      state.pickHistorySec.shift();
    }

    // Release ownership defensively if the owning shuttle left droppingAtLifter
    if (lifterOwnerId !== null) {
      const owner = robots.find((r) => r.id === lifterOwnerId);
      if (!owner || owner.shuttlePhase !== 'droppingAtLifter') {
        lifterOwnerId = null;
      }
    }

    for (const r of robots) {
      if (r.kind === 'acr') tickAcr(r, stepDt, waveBoost);
      else if (r.kind === 'amr') tickAmr(r, stepDt, waveBoost);
      else if (r.kind === 'forklift') tickForklift(r, stepDt, waveBoost);
      else tickShuttle(r, stepDt, waveBoost);
    }

    // When no shuttle holds or is queued for the Vertical Pallet Lifter, smoothly descend to floor outfeed level (0.25 m)
    const anyQueuedForLifter = robots.some((r) => r.kind === 'shuttle' && r.shuttlePhase === 'droppingAtLifter');
    if (lifterOwnerId === null && !anyQueuedForLifter) {
      const floorY = sb.levels[0] ?? 0.25;
      const dy = floorY - state.lifterY;
      if (Math.abs(dy) > 0.02) {
        state.lifterY += Math.sign(dy) * Math.min(Math.abs(dy), 1.4 * waveBoost * stepDt);
      }
    }
  }

  function tick(dt: number, now: number): void {
    if (dt <= 0) return;
    // Cap burst after long tab suspension to 2.0 s of simulated time, then integrate
    // in bounded 50 ms substeps so 2× mode never truncates frames >125 ms!
    let remaining = Math.min(2.0, dt);
    while (remaining > 1e-7) {
      const step = Math.min(MAX_SIM_SUBSTEP_SEC, remaining);
      stepOnce(step, now);
      remaining -= step;
    }
  }

  return state;
}

export const sim = createSim();

const simStartedAt = performance.now();
/** Shared wall-clock cursor so fallback interval and R3F useFrame never double-count elapsed time. */
let lastSimWallNow = performance.now();
let lastFrameWallNow = 0;

export function getUptimeSeconds(): number {
  return (performance.now() - simStartedAt) / 1000;
}

const MAX_WALL_DELTA_SEC = 0.5;

function advanceSimWallClock(now: number, speedMultiplier: number, fromFrame: boolean): void {
  const rawElapsedSec = Math.max(0, (now - lastSimWallNow) / 1000);
  lastSimWallNow = now;
  if (fromFrame) lastFrameWallNow = now;
  if (speedMultiplier <= 0 || rawElapsedSec <= 0) return;
  const wallDt = Math.min(MAX_WALL_DELTA_SEC, rawElapsedSec);
  sim.tick(wallDt * speedMultiplier, now);
}

/** Advance simulation smoothly from R3F useFrame using the shared wall-clock delta. */
export function stepSimFromFrame(_frameDt: number, speedMultiplier: number): void {
  advanceSimWallClock(performance.now(), speedMultiplier, true);
}

let timer: ReturnType<typeof setInterval> | null = null;

/** Fallback 100 ms simulation tick when WebGL rendering is throttled or slow (<7 FPS). */
export function startSim(getSpeed?: () => number): void {
  if (timer) return;
  lastSimWallNow = performance.now();
  timer = setInterval(() => {
    const now = performance.now();
    if (now - lastFrameWallNow < 140) return;
    const mult = getSpeed ? getSpeed() : 1;
    advanceSimWallClock(now, mult, false);
  }, 100);
}

export function getRobot(id: string): RobotState | undefined {
  return sim.robots.find((r) => r.id === id);
}

/** Derive WES / ESS operational telemetry directly from live simulation state. */
export function getWesMetrics(): WesMetrics {
  const now = performance.now();
  const waveActive = now < sim.waveUntil;
  const waveRemainingSec = waveActive ? Math.ceil((sim.waveUntil - now) / 1000) : 0;
  // Extrapolate hourly pick rate from actual tote picks recorded over the 60 s sliding window
  const picksPerHour = Math.round(sim.pickHistorySec.length * 60);
  const activeFleet = sim.robots.filter((r) => r.mode !== 'charging').length;
  return {
    picksPerHour,
    activeOrders: sim.activeOrders,
    completedOrders: sim.completedOrders,
    totalPicks: sim.totalPicks,
    storageDensityLabel: `${LEVELS.length}L · ${TOTAL_BAYS.toLocaleString()} bays`,
    activeFleet,
    totalFleet: sim.robots.length,
    waveActive,
    waveRemainingSec,
  };
}
