/**
 * Warehouse layout constants (metres). Clean-room ASRS geometry:
 * 2 high-bay 6-level rack blocks (8 rows), 6 narrow ACR aisles,
 * automated multi-tote loader, U-shaped picking station, loop-conveyor
 * outbound cell with robotic arm, 5-bay loading dock, and charging zones.
 */

export const HALL = { x: 52, z: 34, wallH: 10.5 };

export interface RackRow {
  id: string;
  block: 'A' | 'B';
  /** centre of the row */
  x: number;
  z: number;
  /** row length along x */
  length: number;
  levels: number;
  /** tote slots per level */
  slotsPerLevel: number;
}

export const RACK_ROWS: RackRow[] = [
  { id: 'A1', block: 'A', x: -26, z: -24.5, length: 24, levels: 6, slotsPerLevel: 24 },
  { id: 'A2', block: 'A', x: -26, z: -19.0, length: 24, levels: 6, slotsPerLevel: 24 },
  { id: 'A3', block: 'A', x: -26, z: -13.5, length: 24, levels: 6, slotsPerLevel: 24 },
  { id: 'A4', block: 'A', x: -26, z: -8.0, length: 24, levels: 6, slotsPerLevel: 24 },
  { id: 'B1', block: 'B', x: 4, z: -24.5, length: 24, levels: 6, slotsPerLevel: 24 },
  { id: 'B2', block: 'B', x: 4, z: -19.0, length: 24, levels: 6, slotsPerLevel: 24 },
  { id: 'B3', block: 'B', x: 4, z: -13.5, length: 24, levels: 6, slotsPerLevel: 24 },
  { id: 'B4', block: 'B', x: 4, z: -8.0, length: 24, levels: 6, slotsPerLevel: 24 },
];

/** 6 high-bay shelf levels (top of each shelf beam in metres). */
export const LEVELS = [0.75, 2.05, 3.35, 4.65, 5.95, 7.25];
export const RACK_HEIGHT = 8.4;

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

export const ACR_AISLES: AcrAisle[] = [
  { id: 'aisle-a1', block: 'A', z: -21.75, xMin: -36.8, xMax: -15.2, transferX: -40.2, northRow: 'A1', southRow: 'A2' },
  { id: 'aisle-a2', block: 'A', z: -16.25, xMin: -36.8, xMax: -15.2, transferX: -40.2, northRow: 'A2', southRow: 'A3' },
  { id: 'aisle-a3', block: 'A', z: -10.75, xMin: -36.8, xMax: -15.2, transferX: -40.2, northRow: 'A3', southRow: 'A4' },
  { id: 'aisle-b1', block: 'B', z: -21.75, xMin: -6.8, xMax: 14.8, transferX: 18.2, northRow: 'B1', southRow: 'B2' },
  { id: 'aisle-b2', block: 'B', z: -16.25, xMin: -6.8, xMax: 14.8, transferX: 18.2, northRow: 'B2', southRow: 'B3' },
  { id: 'aisle-b3', block: 'B', z: -10.75, xMin: -6.8, xMax: 14.8, transferX: 18.2, northRow: 'B3', southRow: 'B4' },
];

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
  /** base parcels processed per minute (simulated) */
  rate: number;
  /** base parcels waiting at the station (simulated) */
  queue: number;
}

export const STATIONS: Station[] = [
  {
    id: 'WS1',
    kind: 'loader',
    name: 'Inbound Station',
    nameVi: 'Trạm Loader Đa Thùng',
    descEn: 'Automated multi-tote vertical loader/unloader with safety fencing',
    descVi: 'Tháp nạp/xả đa thùng tự động cho ACR kèm hàng rào an toàn',
    x: -34,
    z: 19,
    rate: 68,
    queue: 8,
  },
  {
    id: 'WS3',
    kind: 'u-pick',
    name: 'U-Shaped Picking Station',
    nameVi: 'Trạm Chọn Hàng Chữ U',
    descEn: 'Ergonomic Goods-to-Person U-conveyor with Pick-to-Light & Put-Wall',
    descVi: 'Băng chuyền chữ U Goods-to-Person tích hợp đèn Pick-to-Light',
    x: -10,
    z: 24,
    rate: 84,
    queue: 11,
  },
  {
    id: 'WS2',
    kind: 'loop-out',
    name: 'Outbound Station',
    nameVi: 'Trạm Xuất Hàng Loop Conveyor',
    descEn: 'High-volume loop conveyor with vision scanner & SimReady robotic arm',
    descVi: 'Băng chuyền vòng khép kín công suất cao & cánh tay robot đóng gói',
    x: 16,
    z: 24,
    rate: 96,
    queue: 14,
  },
  {
    id: 'WS4',
    kind: 'pallet',
    name: 'Pallet Staging Zone',
    nameVi: 'Khu Trung Chuyển Pallet',
    descEn: 'Inbound/outbound dock pallet staging served by autonomous forklifts',
    descVi: 'Đệm tập kết pallet xuất/nhập phục vụ bởi xe nâng tự hành SimReady',
    x: 32,
    z: -5,
    rate: 32,
    queue: 5,
  },
];

/** Conveyor loops: feeder near WS1, U-shaped near WS3, rectangular loop near WS2. */
export interface Conveyor {
  id: string;
  name: string;
  /** closed loop, y is ignored (belts sit at y=0.85) */
  points: Array<[number, number]>;
}

export const CONVEYORS: Conveyor[] = [
  {
    id: 'CV-IN',
    name: 'Inbound Roller Line',
    points: [
      [-40, 16.5],
      [-26, 16.5],
      [-26, 18.2],
      [-40, 18.2],
    ],
  },
  {
    id: 'CV-U',
    name: 'U-shaped Conveyor',
    points: [
      [-18, 17.5],
      [-2, 17.5],
      [-2, 22.0],
      [-14, 22.0],
      [-14, 19.6],
      [-18, 19.6],
    ],
  },
  {
    id: 'CV-L',
    name: 'Loop Conveyor',
    points: [
      [7, 17.5],
      [25, 17.5],
      [25, 22.0],
      [7, 22.0],
    ],
  },
];

export const DOCK_DOORS = [-20, -10, 0, 10, 20];

export const CHARGERS: Array<{ id: string; x: number; z: number }> = [
  { id: 'CHG-1', x: 38, z: 28 },
  { id: 'CHG-2', x: 44, z: 28 },
];

export const ACR_CHARGERS: Array<{ id: string; x: number; z: number }> = [
  { id: 'ACR-CHG-1', x: -44.5, z: -26 },
  { id: 'ACR-CHG-2', x: 22.5, z: -26 },
];

/** One-way floor AMR shuttle loops (rounded rectangles, clockwise, collision-free). */
export interface Loop {
  id: string;
  name: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  corner: number;
}

export const LOOPS: Loop[] = [
  { id: 'loop-a', name: 'West Loader-to-Picking Loop', x0: -43, z0: -2.5, x1: -6, z1: 12.5, corner: 2.8 },
  { id: 'loop-b', name: 'East Buffer-to-Outbound Loop', x0: 0, z0: -2.5, x1: 26, z1: 12.5, corner: 2.8 },
];

export interface ForkliftLane {
  id: string;
  name: string;
  z: number;
  xStaging: number;
  xDock: number;
}

export const FORKLIFT_LANES: ForkliftLane[] = [
  { id: 'dock-north', name: 'North Dock Lane', z: -15, xStaging: 31, xDock: 45.2 },
  { id: 'dock-south', name: 'South Dock Lane', z: 5, xStaging: 31, xDock: 45.2 },
];

export interface CameraPreset {
  name: string;
  pos: [number, number, number];
  target: [number, number, number];
}

export const PRESETS: CameraPreset[] = [
  // Lower, more eye-level framing than the old high overview (v1.2 realism):
  // the tall 8.4 m racks still fit, and the floor reads at human scale.
  { name: 'Overview', pos: [40, 30, 48], target: [-2, 0, -4] },
  { name: 'Front', pos: [0, 5, 42], target: [0, 2.5, -6] },
  { name: 'Left', pos: [-46, 8, 2], target: [-4, 2.5, -6] },
  { name: 'Right', pos: [46, 8, 2], target: [8, 2.5, -6] },
  { name: 'Back', pos: [0, 8, -44], target: [0, 2.5, 0] },
];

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
    pos: [-16, 12, 6],
    target: [-26, 4.5, -16.25],
    select: { type: 'robot', id: 'ACR-02' },
  },
  {
    id: 'zone-loader',
    name: 'Loader',
    labelEn: 'Loader',
    labelVi: 'Trạm Loader',
    pos: [-24, 9, 34],
    target: [-34, 2.2, 19],
    select: { type: 'station', id: 'WS1' },
  },
  {
    id: 'zone-upick',
    name: 'U-Pick',
    labelEn: 'U-Pick',
    labelVi: 'Trạm Chữ U',
    pos: [-10, 9.5, 37],
    target: [-10, 1.8, 22],
    select: { type: 'station', id: 'WS3' },
  },
  {
    id: 'zone-loop',
    name: 'Outbound Arm',
    labelEn: 'Outbound Arm',
    labelVi: 'Cánh tay Xuất',
    pos: [18, 9.5, 37],
    target: [16, 1.8, 22],
    select: { type: 'station', id: 'WS2' },
  },
  {
    id: 'zone-dock',
    name: 'Dock Forklifts',
    labelEn: 'Dock',
    labelVi: 'Cửa Dock',
    pos: [22, 11, 22],
    target: [39, 2.2, -5],
    select: { type: 'robot', id: 'FLT-01' },
  },
];

export interface Hotspot {
  id: string;
  label: string;
  labelVi: string;
  pos: [number, number, number];
  /** attach to a robot instead of a fixed point */
  robotId?: string;
  robotY?: number;
  /** clicking the pill opens this entity's side panel */
  select?: { type: 'robot' | 'rack' | 'station'; id: string };
}

export const HOTSPOTS: Hotspot[] = [
  { id: 'hs-rack-a', label: 'Rack Block A', labelVi: 'Khối Kệ A · 6 tầng', pos: [-28, 10.4, -24.5], select: { type: 'rack', id: 'A1' } },
  { id: 'hs-rack-b', label: 'Rack Block B', labelVi: 'Khối Kệ B · 6 tầng', pos: [6, 10.4, -24.5], select: { type: 'rack', id: 'B1' } },
  { id: 'hs-ws1', label: 'Inbound Station', labelVi: 'Trạm Loader Nhập', pos: [-34, 5.2, 19], select: { type: 'station', id: 'WS1' } },
  { id: 'hs-ws3', label: 'U-Shaped Picking', labelVi: 'Trạm Chọn Chữ U', pos: [-10, 4.2, 24], select: { type: 'station', id: 'WS3' } },
  { id: 'hs-ws2', label: 'Outbound Station', labelVi: 'Trạm Xuất Loop & Arm', pos: [16, 4.2, 24], select: { type: 'station', id: 'WS2' } },
  { id: 'hs-dock', label: 'Loading Dock · 5 Bays', labelVi: 'Khu Dock · 5 Cửa Xuất', pos: [41, 6.8, -5], select: { type: 'station', id: 'WS4' } },
  { id: 'hs-chg', label: 'Smart Charging', labelVi: 'Trạm Sạc Tự Động', pos: [41, 2.5, 28] },
  { id: 'hs-acr', label: 'ACR Telescopic Fleet', labelVi: 'Đội Robot ACR 8m', pos: [0, 5.0, 0], robotId: 'ACR-06', robotY: 5.0, select: { type: 'robot', id: 'ACR-06' } },
  { id: 'hs-amr', label: 'AMR Shuttle Fleet', labelVi: 'Đội AMR Trung Chuyển', pos: [0, 1.8, 0], robotId: 'AMR-01', robotY: 1.8, select: { type: 'robot', id: 'AMR-01' } },
];

/** Guided tour stops ("Video Guide"): camera flight + bilingual caption. */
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
    nameVi: 'Toàn cảnh nhà kho',
    caption: 'End-to-end automated ASRS floor: 6-level high-bay racks, 12 autonomous robots, conveyors, and 5 dock bays.',
    captionVi: 'Toàn cảnh kho tự động ASRS khép kín: kệ cao 6 tầng, 12 robot tự hành, băng chuyền và 5 cửa xuất nhập.',
    pos: [40, 30, 48],
    target: [-2, 0, -4],
  },
  {
    name: 'High-Bay ACR Storage',
    nameVi: 'Kệ cao & Robot ACR 8m',
    caption: 'Six telescopic ACRs glide down narrow aisles, elevating up to 7.3 m to pick and buffer multi-tote batches.',
    captionVi: '6 Robot ACR trụ cao di chuyển trong lối đi hẹp, nâng cụm gắp tới 7,3m lấy thùng xếp vào 4 khay đệm.',
    pos: [-14, 11.5, 6],
    target: [-26, 4.5, -16.25],
  },
  {
    name: 'Automated Inbound Loader',
    nameVi: 'Trạm Loader nạp/xả tự động',
    caption: 'Vertical multi-tote loader separates operators and robots while feeding inbound totes onto rollers.',
    captionVi: 'Tháp Loader tự động tách biệt vùng an toàn giữa người và robot, cấp thùng liên tục lên băng tải.',
    pos: [-23, 9.5, 34],
    target: [-34, 2.4, 19],
  },
  {
    name: 'U-Shaped Goods-to-Person',
    nameVi: 'Trạm chọn hàng chữ U',
    caption: 'Ergonomic U-shaped conveyor with Pick-to-Light indicators and a 12-slot put-wall for B2B & B2C fulfillment.',
    captionVi: 'Băng chuyền chữ U kết hợp đèn Pick-to-Light và tường chia chọn 12 ô phục vụ đơn B2B & B2C.',
    pos: [-10, 9.5, 38],
    target: [-10, 1.8, 22],
  },
  {
    name: 'Loop Conveyor & Robotic Arm',
    nameVi: 'Loop Conveyor & Cánh tay Robot',
    caption: 'High-throughput loop conveyor paired with an overhead scanner and a SimReady robotic arm packing cell.',
    captionVi: 'Băng chuyền vòng khép kín tốc độ cao kết hợp cổng quét mã và cánh tay robot SimReady đóng gói.',
    pos: [18, 9.5, 38],
    target: [16, 1.8, 22],
  },
  {
    name: 'Dock & Autonomous Forklifts',
    nameVi: 'Cửa Dock & Xe nâng tự hành',
    caption: 'Two SimReady autonomous forklifts shuttle palletized cargo between staging lanes and five freight bays.',
    captionVi: '2 xe nâng tự hành SimReady vận chuyển pallet hàng hóa giữa bãi tập kết và 5 cửa xe tải.',
    pos: [22, 10.5, 20],
    target: [38, 2.0, -5],
  },
];
