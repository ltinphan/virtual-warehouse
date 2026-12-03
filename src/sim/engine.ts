/**
 * Discrete + frame-interpolated ASRS simulation engine:
 *  - 6 Telescopic Case-Handling Robots (ACR-01..06) in narrow high-bay aisles
 *  - 4 Fast Floor Shuttle AMRs (AMR-01..04) on one-way station transfer loops
 *  - 2 Autonomous SimReady Forklifts (FLT-01..02) shuttling dock pallets
 *
 * Runs outside React — 3D components read mutable state in useFrame so
 * animation updates never trigger React re-renders.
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
  type Loop,
} from './layout';

export type RobotKind = 'acr' | 'amr' | 'forklift';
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

export interface RobotState {
  id: string;
  kind: RobotKind;
  modelName: string;
  assetSource: string;
  zoneName: string;
  zoneNameVi: string;
  loopId: string;
  /** 0..1 along loop curve (used by floor AMRs) */
  u: number;
  speed: number;
  battery: number;
  mode: RobotMode;
  pos: THREE.Vector3;
  /** heading in radians (rotation.y) */
  heading: number;
  task: string;
  taskVi: string;
  phaseLabel: string;
  phaseLabelVi: string;
  /** Vertical carriage / fork height in metres */
  liftY: number;
  /** Target shelf level index (0..5) for ACRs */
  targetLevel: number;
  /** Sideways telescopic fork extension (-1..1) in robot local X */
  forkExtend: number;
  forkSide: 1 | -1;
  carriageHasTote: boolean;
  /** Number of totes/pallets currently onboard (0..4 for ACR, 0..1 for AMR/FLT) */
  carriedTotes: number;
  maxTotes: number;
  acrPhase: AcrPhase;
  fltPhase: ForkliftPhase;
  aisleIndex: number;
  laneIndex: number;
  targetX: number;
  phaseTimer: number;
  pickCounter: number;
  /** Charger diversion state */
  from: THREE.Vector3;
  to: THREE.Vector3;
  divertT: number;
  divertDur: number;
  resumeU: number;
  resumeX: number;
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

/** Rounded-rectangle closed curve (smooth corners, one-way clockwise). */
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
  return aisle.xMin + slot * span;
}

function deterministicLevel(aisleIdx: number, step: number): number {
  return (aisleIdx * 3 + step * 2 + 1) % LEVELS.length;
}

export interface Sim {
  robots: RobotState[];
  curves: Map<string, THREE.CatmullRomCurve3>;
  lengths: Map<string, number>;
  totalPicks: number;
  completedOrders: number;
  activeOrders: number;
  waveUntil: number;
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

  // 1. Six Tall Telescopic ACRs (ACR-01 .. ACR-06) — one dedicated narrow aisle each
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
    const bayX = deterministicBayX(i, 1);
    const startX = phase === 'toTransfer' ? (aisle.xMin + aisle.transferX) * 0.5 : bayX;
    const startLift =
      phase === 'extending' || phase === 'retracting'
        ? LEVELS[lvl]
        : phase === 'lifting'
          ? LEVELS[Math.max(1, lvl - 1)]
          : 1.05;
    const rowId = i % 2 === 0 ? aisle.northRow : aisle.southRow;
    const heading = i < 3 ? -Math.PI / 2 : Math.PI / 2;
    // When heading = -PI/2, local +X points to +Z (southRow); when +PI/2, local +X points to -Z (northRow)
    const forkSide: 1 | -1 = i % 2 === 0 ? 1 : -1;

    robots.push({
      id: `ACR-${String(i + 1).padStart(2, '0')}`,
      kind: 'acr',
      modelName: 'Telescopic Multi-Tray ACR · 8.2 m (4-Tote Buffer)',
      assetSource: 'Articulated CAD Procedural Assembly',
      zoneName: `High-Bay Block ${aisle.block} · Aisle ${(i % 3) + 1}`,
      zoneNameVi: `Kệ cao Khối ${aisle.block} · Lối đi ${(i % 3) + 1}`,
      loopId: aisle.id,
      u: 0,
      speed: 1.55 + (i % 3) * 0.12,
      battery: 68 + ((i * 19) % 30),
      mode: 'route',
      pos: new THREE.Vector3(startX, 0, aisle.z),
      heading,
      task: `Picking tote at Rack ${rowId} · Level ${lvl + 1}`,
      taskVi: `Gắp thùng tại Kệ ${rowId} · Tầng ${lvl + 1}`,
      phaseLabel: `Mast at L${lvl + 1}`,
      phaseLabelVi: `Trụ nâng tầng ${lvl + 1}`,
      liftY: startLift,
      targetLevel: lvl,
      forkExtend: phase === 'extending' ? 0.65 * forkSide : phase === 'retracting' ? 0.5 * forkSide : 0,
      forkSide,
      carriageHasTote: phase === 'retracting',
      carriedTotes: (i + 1) % 4,
      maxTotes: 4,
      acrPhase: phase,
      fltPhase: 'toDock',
      aisleIndex: i,
      laneIndex: 0,
      targetX: phase === 'toTransfer' ? aisle.transferX : deterministicBayX(i, 2),
      phaseTimer: 0.25,
      pickCounter: i + 2,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      divertT: 0,
      divertDur: 1,
      resumeU: 0,
      resumeX: startX,
      chargerIndex: i < 3 ? 0 : 1,
    });
  }

  // 2. Four Fast Floor Shuttle AMRs (AMR-01 .. AMR-04)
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
      modelName: 'Low-Profile Shuttle AMR · 600 kg',
      assetSource: 'NVIDIA SimReady CC-BY-4.0 (robotics_small_bot_a01)',
      zoneName: isWest ? 'West Loader ↔ U-Pick Loop' : 'East Buffer ↔ Outbound Loop',
      zoneNameVi: isWest ? 'Tuyến Loader ↔ Trạm chữ U' : 'Tuyến Đệm ↔ Trạm Xuất Loop',
      loopId: loop.id,
      u,
      speed: 1.45 + (i % 2) * 0.2,
      battery: 58 + ((i * 29) % 38),
      mode: 'route',
      pos: pos.clone(),
      heading: Math.atan2(tan.x, tan.z),
      task: isWest ? 'Shuttling totes to U-Shaped Picking' : 'Feeding totes to Outbound Loop',
      taskVi: isWest ? 'Chuyển thùng ra Trạm chọn chữ U' : 'Cấp thùng ra Băng chuyền Loop',
      phaseLabel: u < 0.55 ? 'Loaded · In transit' : 'Returning empty',
      phaseLabelVi: u < 0.55 ? 'Có tải · Đang chạy' : 'Quay về lấy thùng',
      liftY: 0.52,
      targetLevel: 0,
      forkExtend: 0,
      forkSide: 1,
      carriageHasTote: false,
      carriedTotes: u < 0.55 ? 1 : 0,
      maxTotes: 1,
      acrPhase: 'toBay',
      fltPhase: 'toDock',
      aisleIndex: 0,
      laneIndex: 0,
      targetX: 0,
      phaseTimer: 0,
      pickCounter: 0,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      divertT: 0,
      divertDur: 1,
      resumeU: u,
      resumeX: 0,
      chargerIndex: i % CHARGERS.length,
    });
  }

  // 3. Two Autonomous SimReady Forklifts (FLT-01 .. FLT-02)
  for (let i = 0; i < 2; i++) {
    const lane = FORKLIFT_LANES[i];
    const startX = i === 0 ? 36.5 : 41.0;
    const startPhase: ForkliftPhase = i === 0 ? 'toDock' : 'toStaging';
    robots.push({
      id: `FLT-${String(i + 1).padStart(2, '0')}`,
      kind: 'forklift',
      modelName: 'Autonomous Counterbalance Forklift · 1,500 kg',
      assetSource: 'NVIDIA SimReady CC-BY-4.0 (vehicle_forklift_blue_a01)',
      zoneName: lane.name,
      zoneNameVi: i === 0 ? 'Hành lang Dock Bắc' : 'Hành lang Dock Nam',
      loopId: lane.id,
      u: 0,
      speed: 1.25,
      battery: 82 + i * 9,
      mode: 'route',
      pos: new THREE.Vector3(startX, 0, lane.z),
      heading: startPhase === 'toDock' ? Math.PI / 2 : -Math.PI / 2,
      task: startPhase === 'toDock' ? 'Loading freight bay trailer' : 'Transferring pallet to staging',
      taskVi: startPhase === 'toDock' ? 'Xếp pallet lên cửa xe tải' : 'Đưa pallet về bãi tập kết',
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
      aisleIndex: 0,
      laneIndex: i,
      targetX: startPhase === 'toDock' ? lane.xDock : lane.xStaging,
      phaseTimer: 0,
      pickCounter: 0,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      divertT: 0,
      divertDur: 1,
      resumeU: 0,
      resumeX: startX,
      chargerIndex: i,
    });
  }

  const state: Sim = {
    robots,
    curves,
    lengths,
    totalPicks: 148,
    completedOrders: 42,
    activeOrders: 18,
    waveUntil: 0,
    tick,
    triggerPeakWave() {
      const now = performance.now();
      state.waveUntil = Math.max(now, state.waveUntil) + 25000;
      state.activeOrders = Math.min(99, state.activeOrders + 24);
    },
  };

  function tickAcr(r: RobotState, dt: number, boost: number): void {
    const aisle = ACR_AISLES[r.aisleIndex];
    const spd = r.speed * boost;

    if (r.mode === 'toCharger' || r.mode === 'toRoute') {
      r.divertT += dt * boost;
      const k = Math.min(1, r.divertT / r.divertDur);
      r.pos.lerpVectors(r.from, r.to, k);
      const dir = new THREE.Vector3().subVectors(r.to, r.from);
      if (dir.lengthSq() > 0.001) r.heading = Math.atan2(dir.x, dir.z);
      r.phaseLabel = r.mode === 'toCharger' ? 'Diverting to ACR charger' : 'Re-entering aisle';
      r.phaseLabelVi = r.mode === 'toCharger' ? 'Rẽ vào trụ sạc nhanh' : 'Quay lại lối đi kệ';
      if (k >= 1) {
        if (r.mode === 'toCharger') {
          r.mode = 'charging';
        } else {
          r.mode = 'route';
        }
      }
      return;
    }

    if (r.mode === 'charging') {
      r.battery = Math.min(100, r.battery + 9 * dt);
      r.task = 'Fast-charging at upright mast';
      r.taskVi = 'Sạc nhanh tại trụ sạc đứng';
      r.phaseLabel = 'Charging · 48V DC';
      r.phaseLabelVi = 'Đang sạc nhanh 48V';
      if (r.battery >= 96) {
        r.mode = 'toRoute';
        r.from.copy(r.pos);
        r.to.set(aisle.transferX, 0, aisle.z);
        r.divertDur = Math.max(1.2, r.from.distanceTo(r.to) / 1.5);
        r.divertT = 0;
      }
      return;
    }

    r.battery = Math.max(10, r.battery - 0.11 * dt);
    // The fork extends sideways in the robot's local frame, so which rack
    // it faces depends on BOTH forkSide and heading: rotation.y = -π/2
    // maps local +X to world +Z (south), +π/2 maps it to world -Z (north).
    // Block B ACRs (heading +π/2) have forkSide = 1 on the north side.
    const forkDirZ = r.forkSide * (r.heading < 0 ? 1 : -1);
    const activeRow = forkDirZ > 0 ? aisle.southRow : aisle.northRow;

    switch (r.acrPhase) {
      case 'toBay': {
        const dx = r.targetX - r.pos.x;
        const step = spd * dt;
        r.heading = dx >= 0 ? Math.PI / 2 : -Math.PI / 2;
        if (Math.abs(dx) <= step) {
          r.pos.x = r.targetX;
          r.acrPhase = 'lifting';
        } else {
          r.pos.x += Math.sign(dx) * step;
        }
        r.task = `Moving to Rack ${activeRow} · Level ${r.targetLevel + 1}`;
        r.taskVi = `Di chuyển tới Kệ ${activeRow} · Tầng ${r.targetLevel + 1}`;
        r.phaseLabel = `Cruising (${r.carriedTotes}/4 totes)`;
        r.phaseLabelVi = `Di chuyển (${r.carriedTotes}/4 thùng)`;
        break;
      }
      case 'lifting': {
        const targetY = LEVELS[r.targetLevel];
        const dy = targetY - r.liftY;
        const liftSpd = 2.6 * boost * dt;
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
        r.phaseTimer += dt * boost;
        const k = Math.min(1, r.phaseTimer / 0.55);
        r.forkExtend = k * r.forkSide;
        r.task = `Extracting tote from Rack ${activeRow} · L${r.targetLevel + 1}`;
        r.taskVi = `Vươn càng lấy thùng Kệ ${activeRow} · Tầng ${r.targetLevel + 1}`;
        r.phaseLabel = 'Telescopic fork extending';
        r.phaseLabelVi = 'Đang vươn càng gắp';
        if (k >= 1) {
          r.carriageHasTote = true;
          r.acrPhase = 'retracting';
          r.phaseTimer = 0;
        }
        break;
      }
      case 'retracting': {
        r.phaseTimer += dt * boost;
        const k = Math.min(1, r.phaseTimer / 0.55);
        r.forkExtend = (1 - k) * r.forkSide;
        r.task = `Retracting tote from Rack ${activeRow}`;
        r.taskVi = `Thu càng kéo thùng ra khỏi Kệ ${activeRow}`;
        r.phaseLabel = 'Retracting tote onto mast';
        r.phaseLabelVi = 'Thu càng kéo thùng về trụ';
        if (k >= 1) {
          r.forkExtend = 0;
          r.acrPhase = 'lowering';
        }
        break;
      }
      case 'lowering': {
        const trayY = 1.05 + Math.min(3, r.carriedTotes) * 0.68;
        const dy = trayY - r.liftY;
        const liftSpd = 2.8 * boost * dt;
        r.task = `Stowing tote into buffer tray #${Math.min(4, r.carriedTotes + 1)}`;
        r.taskVi = `Xếp thùng vào khay đệm #${Math.min(4, r.carriedTotes + 1)}`;
        r.phaseLabel = `Stowing into buffer tray #${Math.min(4, r.carriedTotes + 1)}`;
        r.phaseLabelVi = `Xếp thùng vào khay đệm #${Math.min(4, r.carriedTotes + 1)}`;
        if (Math.abs(dy) <= liftSpd) {
          r.liftY = trayY;
          r.carriageHasTote = false;
          r.carriedTotes = Math.min(r.maxTotes, r.carriedTotes + 1);
          r.pickCounter++;
          state.totalPicks++;
          if (r.carriedTotes >= 3) {
            r.targetX = aisle.transferX;
            r.acrPhase = 'toTransfer';
          } else {
            r.targetX = deterministicBayX(r.aisleIndex, r.pickCounter);
            r.targetLevel = deterministicLevel(r.aisleIndex, r.pickCounter);
            r.forkSide = r.pickCounter % 2 === 0 ? 1 : -1;
            r.acrPhase = 'toBay';
          }
        } else {
          r.liftY += Math.sign(dy) * liftSpd;
        }
        break;
      }
      case 'toTransfer': {
        const dx = aisle.transferX - r.pos.x;
        const step = spd * dt;
        r.heading = dx >= 0 ? Math.PI / 2 : -Math.PI / 2;
        r.liftY += (1.05 - r.liftY) * Math.min(1, dt * 4);
        r.task = `Delivering ${r.carriedTotes} totes to Automated Loader`;
        r.taskVi = `Chuyển ${r.carriedTotes} thùng ra Tháp Loader`;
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
        r.task = 'Transferring multi-tote batch to conveyor buffer';
        r.taskVi = 'Xả lô thùng sang tháp đệm băng chuyền';
        r.phaseLabel = 'Multi-tote auto handoff';
        r.phaseLabelVi = 'Đang bàn giao thùng tự động';
        if (r.phaseTimer > 0.7 && r.carriedTotes > 1) {
          r.carriedTotes = 1;
        }
        if (r.phaseTimer >= 1.35) {
          r.carriedTotes = 0;
          state.completedOrders++;
          if (state.activeOrders > 14) state.activeOrders--;
          if (r.battery < 24) {
            const ch = ACR_CHARGERS[r.chargerIndex];
            r.mode = 'toCharger';
            r.from.copy(r.pos);
            r.to.set(ch.x, 0, ch.z);
            r.divertDur = Math.max(1.2, r.from.distanceTo(r.to) / 1.5);
            r.divertT = 0;
          }
          // Always reset the phase and pick a fresh target here: the batch
          // was already counted above, so returning from the charger must
          // not re-run the unloading branch (double-count, M2).
          r.pickCounter++;
          r.targetX = deterministicBayX(r.aisleIndex, r.pickCounter);
          r.targetLevel = deterministicLevel(r.aisleIndex, r.pickCounter);
          r.forkSide = r.pickCounter % 2 === 0 ? 1 : -1;
          r.acrPhase = 'toBay';
          r.phaseTimer = 0;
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
      r.phaseLabel = r.carriedTotes ? 'Carrying tote · Deck raised' : 'Returning to loader';
      r.phaseLabelVi = r.carriedTotes ? 'Đang chở thùng · Đã nâng mâm' : 'Quay lại nhận thùng';
      r.task = r.carriedTotes
        ? isWest
          ? 'Delivering tote to U-Shaped Picking'
          : 'Delivering tote to Outbound Loop'
        : isWest
          ? 'Fetching tote from Inbound Loader'
          : 'Fetching tote from East Buffer';
      r.taskVi = r.carriedTotes
        ? isWest
          ? 'Giao thùng tới Trạm chọn chữ U'
          : 'Giao thùng tới Băng chuyền Xuất'
        : isWest
          ? 'Nhận thùng từ Tháp Loader'
          : 'Nhận thùng từ Đệm Khối B';
      r.battery = Math.max(0, r.battery - 0.14 * dt);
      if (r.battery < 25) {
        r.mode = 'toCharger';
        r.resumeU = r.u;
        r.from.copy(r.pos);
        const ch = CHARGERS[r.chargerIndex];
        r.to.set(ch.x, 0, ch.z);
        r.divertDur = Math.max(1.2, r.from.distanceTo(r.to) / 1.4);
        r.divertT = 0;
      }
    } else if (r.mode === 'toCharger' || r.mode === 'toRoute') {
      r.divertT += dt * boost;
      const k = Math.min(1, r.divertT / r.divertDur);
      r.pos.lerpVectors(r.from, r.to, k);
      const dir = new THREE.Vector3().subVectors(r.to, r.from);
      if (dir.lengthSq() > 0.001) r.heading = Math.atan2(dir.x, dir.z);
      // Keep carried totes visible while diverting to charge (n5): the
      // 'route' branch recomputes carriedTotes from r.u on rejoin, so
      // nothing goes stale — the tote just rides along to the charger.
      r.task = r.mode === 'toCharger' ? 'Heading to induction charger' : 'Rejoining shuttle loop';
      r.taskVi = r.mode === 'toCharger' ? 'Di chuyển tới đế sạc cảm ứng' : 'Nhập lại vòng trung chuyển';
      r.phaseLabel = r.mode === 'toCharger' ? 'Low battery transit' : 'Returning to route';
      r.phaseLabelVi = r.mode === 'toCharger' ? 'Pin yếu · Đi sạc' : 'Quay lại tuyến';
      if (k >= 1) {
        if (r.mode === 'toCharger') {
          r.mode = 'charging';
        } else {
          r.mode = 'route';
          r.u = r.resumeU;
        }
      }
    } else if (r.mode === 'charging') {
      r.battery = Math.min(100, r.battery + 8.5 * dt);
      r.task = 'Charging on floor pad';
      r.taskVi = 'Đang sạc trên đế cảm ứng';
      r.phaseLabel = 'Inductive charging';
      r.phaseLabelVi = 'Sạc cảm ứng tự động';
      if (r.battery >= 95) {
        r.mode = 'toRoute';
        r.from.copy(r.pos);
        r.to.copy(curve.getPointAt(r.resumeU));
        r.divertDur = Math.max(1.2, r.from.distanceTo(r.to) / 1.4);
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
        r.taskVi = 'Tiến vào cửa bốc dỡ container';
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
        r.task = 'Lifting inbound pallet from dock door';
        r.taskVi = 'Xúc nâng pallet hàng từ cửa xe tải';
        r.phaseLabel = 'Forks elevating pallet';
        r.phaseLabelVi = 'Càng nâng pallet hàng';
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
        r.task = 'Transporting pallet to staging zone';
        r.taskVi = 'Chở pallet vào bãi tập kết trung chuyển';
        r.phaseLabel = 'Carrying 650 kg pallet';
        r.phaseLabelVi = 'Đang chở pallet 650 kg';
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
        r.task = 'Setting pallet onto staging lane';
        r.taskVi = 'Hạ đặt pallet xuống khu tập kết';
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

  function tick(dt: number, now: number): void {
    if (dt <= 0) return;
    const clampedDt = Math.min(0.25, dt);
    const waveBoost = now < state.waveUntil ? 1.38 : 1.0;
    for (const r of robots) {
      if (r.kind === 'acr') tickAcr(r, clampedDt, waveBoost);
      else if (r.kind === 'amr') tickAmr(r, clampedDt, waveBoost);
      else tickForklift(r, clampedDt, waveBoost);
    }
  }

  return state;
}

export const sim = createSim();

const simStartedAt = performance.now();
/** Picks already counted before this session started (seeded baseline). */
const picksAtStart = sim.totalPicks;
/**
 * Wall-clock ms of the last sim advance, by EITHER the frame tick or the
 * fallback interval — the one shared clock both paths advance from (M1).
 * Before this, a slow frame (e.g. a 250 ms gap) was counted once by the
 * frame tick (full dt) and again by the fallback (+0.1 s) — ~40% fast at 1×.
 */
let lastAdvanceAt = 0;

/** Seconds since the sim started. */
export function getUptimeSeconds(): number {
  return (performance.now() - simStartedAt) / 1000;
}

/** Advance simulation from R3F useFrame at smooth frame rate. */
export function stepSimFromFrame(dt: number, speedMultiplier: number): void {
  const now = performance.now();
  // Advance only by the wall time since the last advance (either path),
  // capped at 0.25 s — the passed dt is the same interval on the first
  // frame, but the clock is the single source of truth afterwards, so the
  // fallback can never double-count time the frame tick already covered.
  const elapsed =
    lastAdvanceAt === 0
      ? Math.min(0.25, dt)
      : Math.min(0.25, Math.max(0, (now - lastAdvanceAt) / 1000));
  lastAdvanceAt = now;
  if (speedMultiplier <= 0) return;
  sim.tick(elapsed * speedMultiplier, now);
}

let timer: ReturnType<typeof setInterval> | null = null;

/** Fallback 100 ms simulation tick when WebGL tab is throttled or running slow in headless software GL. */
export function startSim(getSpeed?: () => number): void {
  if (timer) return;
  timer = setInterval(() => {
    const now = performance.now();
    if (now - lastAdvanceAt < 140) return;
    const mult = getSpeed ? getSpeed() : 1;
    // Advance only the time since the last advance (either path), so a
    // frame tick landing just after this check is never double-counted.
    // The clock is updated even while paused so resuming injects no jump.
    const elapsed = Math.min(0.25, (now - lastAdvanceAt) / 1000);
    lastAdvanceAt = now;
    if (mult > 0) sim.tick(elapsed * mult, now);
  }, 100);
}

/** Find a robot by id. */
export function getRobot(id: string): RobotState | undefined {
  return sim.robots.find((r) => r.id === id);
}

/** Snapshot WES / ESS live operational metrics for the showroom HUD. */
export function getWesMetrics(): WesMetrics {
  const now = performance.now();
  const waveActive = now < sim.waveUntil;
  const waveRemainingSec = waveActive ? Math.ceil((sim.waveUntil - now) / 1000) : 0;
  // Picks/hr is derived from picks actually completed in this session, not
  // scripted: the seeded baseline is pre-session, so only the delta counts.
  // The 60 s floor keeps the first minute from extrapolating a handful of
  // picks into an absurd hourly rate. During a Peak Wave the rate rises
  // naturally because the sim itself ticks faster.
  const uptimeSec = Math.max(60, (now - simStartedAt) / 1000);
  const picksPerHour = Math.round(((sim.totalPicks - picksAtStart) / uptimeSec) * 3600);
  const activeFleet = sim.robots.filter((r) => r.mode !== 'charging').length;
  // Storage density is a fact about the rack layout, not a marketing
  // multiple: 6 levels × total bays across all rows.
  const totalBays = RACK_ROWS.reduce((n, row) => n + row.levels * row.slotsPerLevel, 0);
  return {
    picksPerHour,
    activeOrders: sim.activeOrders,
    completedOrders: sim.completedOrders,
    totalPicks: sim.totalPicks,
    storageDensityLabel: `6L · ${totalBays.toLocaleString()} bays`,
    activeFleet,
    totalFleet: sim.robots.length,
    waveActive,
    waveRemainingSec,
  };
}
