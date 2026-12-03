/**
 * Warehouse layout loaded directly from `generated-layout.json` (exported from
 * `SIM_MARKERS` in `blender/virtual_warehouse_master.blend` by `tools/blender_build_twin.py`).
 * Single source of truth between the 3D Blender/CAD scene and the Web Simulator.
 */
import generated from './generated-layout.json';

export const HALL = generated.hall;

export interface RackRow {
  id: string;
  block: 'A' | 'B';
  x: number;
  z: number;
  length: number;
  levels: number;
  slotsPerLevel: number;
}

export const RACK_ROWS: RackRow[] = generated.rackRows as RackRow[];

/** 8 high-bay shelf levels (0.90 m .. 8.60 m; 0.90 m bottom clearance lets K50 AMRs pass underneath). */
export const LEVELS: number[] = generated.levels;
export const RACK_HEIGHT: number = generated.rackHeight;

export interface AcrAisle {
  id: string;
  block: 'A' | 'B';
  z: number;
  xMin: number;
  xMax: number;
  transferX: number;
  northRow: string;
  southRow: string;
}

export const ACR_AISLES: AcrAisle[] = generated.acrAisles as AcrAisle[];

/** Deterministic pseudo-random fill per rack row/level/slot (stable across runs). */
export function slotFilled(rowId: string, level: number, slot: number, fill: number): boolean {
  let h = 2166136261;
  const s = `${rowId}:${level}:${slot}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295 < fill;
}

export type StationKind = 'loader' | 'u-pick' | 'loop-out' | 'pallet';

export interface Station {
  id: string;
  kind: StationKind;
  name: string;
  nameVi: string;
  descEn: string;
  descVi: string;
  x: number;
  z: number;
  rate: number;
  queue: number;
}

export const STATIONS: Station[] = generated.stations as Station[];

export interface Conveyor {
  id: string;
  name: string;
  points: Array<[number, number]>;
}

export const CONVEYORS: Conveyor[] = generated.conveyors as Conveyor[];

export const DOCK_DOORS: number[] = generated.dockDoors;

export const CHARGERS: Array<{ id: string; x: number; z: number }> = generated.chargers;
export const ACR_CHARGERS: Array<{ id: string; x: number; z: number }> = generated.acrChargers;

export interface Loop {
  id: string;
  name: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  corner: number;
}

export const LOOPS: Loop[] = generated.loops;

export interface ForkliftLane {
  id: string;
  name: string;
  z: number;
  xStaging: number;
  xDock: number;
}

export const FORKLIFT_LANES: ForkliftLane[] = generated.forkliftLanes;

export interface CameraPreset {
  name: string;
  pos: [number, number, number];
  target: [number, number, number];
}

export const PRESETS: CameraPreset[] = generated.presets as CameraPreset[];

export interface ZonePreset extends CameraPreset {
  id: string;
  labelEn: string;
  labelVi: string;
  select?: { type: 'robot' | 'rack' | 'station'; id: string };
}

export const ZONES: ZonePreset[] = [
  {
    id: 'zone-acr',
    name: 'ACR Racks',
    labelEn: 'ACR Racks',
    labelVi: 'Kệ cao ACR',
    pos: [-14, 12.5, 6],
    target: [-26, 5.0, -16.75],
    select: { type: 'robot', id: 'ACR-02' },
  },
  {
    id: 'zone-loader',
    name: 'Loader',
    labelEn: 'HaiPort Loader',
    labelVi: 'Trạm HaiPort',
    pos: [-23, 9.5, 34],
    target: [-34, 2.4, 19],
    select: { type: 'station', id: 'WS1' },
  },
  {
    id: 'zone-upick',
    name: 'U-Pick',
    labelEn: 'U-Pick',
    labelVi: 'Trạm Chữ U',
    pos: [-10, 9.5, 38],
    target: [-10, 1.8, 22],
    select: { type: 'station', id: 'WS3' },
  },
  {
    id: 'zone-loop',
    name: 'Outbound Arm',
    labelEn: 'Outbound Arm',
    labelVi: 'Cánh tay Xuất',
    pos: [18, 9.5, 38],
    target: [16, 1.8, 22],
    select: { type: 'station', id: 'WS2' },
  },
  {
    id: 'zone-dock',
    name: 'Dock Forklifts',
    labelEn: 'Dock',
    labelVi: 'Cửa Dock',
    pos: [22, 10.5, 20],
    target: [39, 2.2, -5],
    select: { type: 'robot', id: 'FLT-01' },
  },
];

export interface Hotspot {
  id: string;
  label: string;
  labelVi: string;
  pos: [number, number, number];
  robotId?: string;
  robotY?: number;
  select?: { type: 'robot' | 'rack' | 'station'; id: string };
}

export const HOTSPOTS: Hotspot[] = [
  { id: 'hs-rack-a', label: 'Rack Block A', labelVi: 'Khối Kệ A · 8 tầng', pos: [-28, 10.6, -25.0], select: { type: 'rack', id: 'A1' } },
  { id: 'hs-rack-b', label: 'Rack Block B', labelVi: 'Khối Kệ B · 8 tầng', pos: [6, 10.6, -25.0], select: { type: 'rack', id: 'B1' } },
  { id: 'hs-ws1', label: 'Inbound Station', labelVi: 'Trạm Nạp HaiPort', pos: [-34, 5.4, 19], select: { type: 'station', id: 'WS1' } },
  { id: 'hs-ws3', label: 'U-Shaped Picking', labelVi: 'Trạm Chọn Chữ U', pos: [-10, 4.2, 24], select: { type: 'station', id: 'WS3' } },
  { id: 'hs-ws2', label: 'Outbound Station', labelVi: 'Trạm Xuất Loop & Arm', pos: [16, 4.2, 24], select: { type: 'station', id: 'WS2' } },
  { id: 'hs-dock', label: 'Loading Dock · 5 Bays', labelVi: 'Khu Dock · 5 Cửa Xuất', pos: [43, 6.8, -5], select: { type: 'station', id: 'WS4' } },
  { id: 'hs-chg', label: 'Smart Charging', labelVi: 'Trạm Sạc Tự Động', pos: [41, 2.5, 28.5] },
  { id: 'hs-acr', label: 'ACR 10m Fleet', labelVi: 'Đội Robot ACR 10m', pos: [0, 5.4, 0], robotId: 'ACR-06', robotY: 5.4, select: { type: 'robot', id: 'ACR-06' } },
  { id: 'hs-amr', label: 'Under-Rack AMR Fleet', labelVi: 'Đội AMR Chui Gầm Kệ', pos: [0, 1.6, 0], robotId: 'AMR-01', robotY: 1.6, select: { type: 'robot', id: 'AMR-01' } },
];

export interface TourStop {
  name: string;
  nameVi: string;
  caption: string;
  captionVi: string;
  pos: [number, number, number];
  target: [number, number, number];
}

export const TOUR_STOPS: TourStop[] = [
  {
    name: 'Overview',
    nameVi: 'Toàn cảnh Nhà máy 1:1',
    caption: 'CAD + Blender 1:1 ASRS Digital Twin: 8-level high-bay racks, 10 m ACRs, under-rack K50 AMRs, and 5 dock bays.',
    captionVi: 'Bản sao số nhà máy ASRS tỷ lệ 1:1 (CAD + Blender): kệ cao 8 tầng, ACR 10m, AMR chui gầm kệ và 5 cửa Dock.',
    pos: [48, 42, 56],
    target: [-2, 1.5, -2],
  },
  {
    name: 'High-Bay ACR & Under-Rack AMR',
    nameVi: 'Kệ 8 tầng · ACR 10m & AMR gầm thấp',
    caption: '9.6 m telescopic ACRs pick up to Level 8 while low-profile K50 AMRs travel directly underneath the raised bottom shelf.',
    captionVi: 'Robot ACR 9,6m vươn càng 2 cấp tới tầng 8 trong khi AMR K50 gầm thấp xuyên thẳng qua gầm tầng kệ 1.',
    pos: [-14, 12.0, 6],
    target: [-26, 4.8, -16.75],
  },
  {
    name: 'Multi-Tote HaiPort Loader',
    nameVi: 'Trạm nạp/xả đa thùng HaiPort',
    caption: 'Blender-modeled vertical extractor portal transfers multi-tote batches onto steel induction rollers.',
    captionVi: 'Tháp nạp đa thùng đồng thời rút/đẩy lô thùng từ khay ACR sang dàn con lăn thép có rào chắn an toàn.',
    pos: [-23, 9.5, 34],
    target: [-34, 2.4, 19],
  },
  {
    name: 'U-Shaped Goods-to-Person',
    nameVi: 'Trạm chọn hàng chữ U',
    caption: 'Ergonomic U-conveyor workstation with Pick-to-Light gantry and 12-cubby order put-wall.',
    captionVi: 'Trạm chọn hàng chữ U tích hợp giàn đèn Pick-to-Light, màn hình HMI và tường chia đơn 12 hộc.',
    pos: [-10, 9.5, 38],
    target: [-10, 1.8, 22],
  },
  {
    name: 'Loop Conveyor, DWS & Robotic Arm',
    nameVi: 'Loop Conveyor, DWS & Cánh tay Robot',
    caption: '5-sided DWS laser vision tunnel paired with an NVIDIA SimReady 6-axis robotic arm palletizing cell.',
    captionVi: 'Hầm quét mã 5 mặt DWS kết hợp cánh tay robot 6 trục NVIDIA SimReady bốc xếp kiện hàng.',
    pos: [18, 9.5, 38],
    target: [16, 1.8, 22],
  },
  {
    name: 'Freight Dock & Autonomous Forklifts',
    nameVi: 'Cửa Dock & Xe nâng tự hành',
    caption: 'Five numbered dock bays with levelers, plain aluminum trailers, and two SimReady counterbalance forklifts.',
    captionVi: '5 cửa xuất nhập đánh số có sàn nâng thủy lực, container nhôm và 2 xe nâng tự hành SimReady.',
    pos: [22, 10.5, 20],
    target: [39, 2.2, -5],
  },
];
