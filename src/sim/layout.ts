/**
 * Warehouse layout constants (metres). All geometry is procedural and
 * original — dimensions follow the HAI concept (two rack blocks, dock with
 * trucks, workstation row at the front) without copying any of its assets.
 */

export const HALL = { x: 50, z: 32, wallH: 9 };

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
  { id: 'A1', block: 'A', x: -27, z: -19.5, length: 26, levels: 4, slotsPerLevel: 24 },
  { id: 'A2', block: 'A', x: -27, z: -14, length: 26, levels: 4, slotsPerLevel: 24 },
  { id: 'A3', block: 'A', x: -27, z: -8.5, length: 26, levels: 4, slotsPerLevel: 24 },
  { id: 'B1', block: 'B', x: 3, z: -19.5, length: 26, levels: 4, slotsPerLevel: 24 },
  { id: 'B2', block: 'B', x: 3, z: -14, length: 26, levels: 4, slotsPerLevel: 24 },
  { id: 'B3', block: 'B', x: 3, z: -8.5, length: 26, levels: 4, slotsPerLevel: 24 },
];

/** Shelf level heights (top of each shelf). */
export const LEVELS = [0.7, 2.3, 3.9, 5.5];
export const RACK_HEIGHT = 6.6;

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

export interface Station {
  id: string;
  name: string;
  x: number;
  z: number;
  /** base parcels processed per minute (simulated) */
  rate: number;
  /** base parcels waiting at the station (simulated) */
  queue: number;
}

export const STATIONS: Station[] = [
  { id: 'WS1', name: 'Inbound Station', x: -30, z: 24, rate: 42, queue: 6 },
  { id: 'WS2', name: 'Outbound Station', x: 0, z: 24, rate: 58, queue: 9 },
  { id: 'WS3', name: 'Packing Station', x: 30, z: 24, rate: 35, queue: 4 },
];

/** Conveyor loops: U-shaped near WS1, rectangular loop near WS2. */
export interface Conveyor {
  id: string;
  name: string;
  /** closed loop, y is ignored (belts sit at y=0.9) */
  points: Array<[number, number]>;
}

export const CONVEYORS: Conveyor[] = [
  {
    id: 'CV-U',
    name: 'U-shaped Conveyor',
    points: [
      [-40, 17],
      [-24, 17],
      [-24, 21],
      [-36, 21],
      [-36, 19],
      [-40, 19],
    ],
  },
  {
    id: 'CV-L',
    name: 'Loop Conveyor',
    points: [
      [-9, 17],
      [9, 17],
      [9, 21],
      [-9, 21],
    ],
  },
];

export const DOCK_DOORS = [-20, -10, 0, 10, 20];

export const CHARGERS: Array<{ id: string; x: number; z: number }> = [
  { id: 'CHG-1', x: 40, z: 26 },
  { id: 'CHG-2', x: 45, z: 26 },
];

/** One-way robot loops (rounded rectangles, clockwise). */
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
  { id: 'loop-a', name: 'Rack A loop', x0: -46, z0: -24, x1: -8, z1: -4, corner: 3 },
  { id: 'loop-b', name: 'Rack B loop', x0: -16, z0: -24, x1: 22, z1: -4, corner: 3 },
  { id: 'loop-c', name: 'Dock loop', x0: 30, z0: -24, x1: 46, z1: 22, corner: 3 },
  { id: 'loop-d', name: 'Front loop', x0: -46, z0: 10, x1: 46, z1: 27, corner: 3 },
];

export interface CameraPreset {
  name: string;
  pos: [number, number, number];
  target: [number, number, number];
}

export const PRESETS: CameraPreset[] = [
  { name: 'Overview', pos: [46, 42, 54], target: [-2, 0, -4] },
  { name: 'Front', pos: [0, 7, 44], target: [0, 3, -6] },
  { name: 'Left', pos: [-46, 12, 2], target: [-4, 3, -6] },
  { name: 'Right', pos: [46, 12, 2], target: [8, 3, -6] },
  { name: 'Back', pos: [0, 10, -44], target: [0, 3, 0] },
];

export interface Hotspot {
  id: string;
  label: string;
  pos: [number, number, number];
  /** attach to a robot instead of a fixed point */
  robotId?: string;
  /** clicking the pill opens this entity's side panel */
  select?: { type: 'robot' | 'rack' | 'station'; id: string };
}

export const HOTSPOTS: Hotspot[] = [
  { id: 'hs-rack-a', label: 'Rack Block A', pos: [-27, 8.2, -14], select: { type: 'rack', id: 'A1' } },
  { id: 'hs-rack-b', label: 'Rack Block B', pos: [3, 8.2, -14], select: { type: 'rack', id: 'B1' } },
  { id: 'hs-dock', label: 'Loading Dock · 5 trucks', pos: [42, 6.5, 0] },
  { id: 'hs-ws1', label: 'Inbound Station', pos: [-30, 3.4, 24], select: { type: 'station', id: 'WS1' } },
  { id: 'hs-cv', label: 'Loop Conveyor', pos: [0, 2.6, 19] },
  { id: 'hs-chg', label: 'Charging', pos: [42.5, 2.2, 26] },
  { id: 'hs-amr', label: 'Next AMR Fleet', pos: [0, 1.6, 0], robotId: 'AMR-01', select: { type: 'robot', id: 'AMR-01' } },
];

/** Guided tour stops (our own "Video Guide"): camera flight + one-line caption. */
export interface TourStop {
  name: string;
  caption: string;
  pos: [number, number, number];
  target: [number, number, number];
}

export const TOUR_STOPS: TourStop[] = [
  {
    name: 'Overview',
    caption: 'The full floor at a glance — racks, dock and workstations in one view.',
    pos: [46, 42, 54],
    target: [-2, 0, -4],
  },
  {
    name: 'Rack blocks',
    caption: 'Two rack blocks, 6 rows × 4 levels — about 1,200 totes, all instanced.',
    pos: [-10, 16, 28],
    target: [-12, 3, -14],
  },
  {
    name: 'Loading dock',
    caption: 'Five dock doors with Next Robotics trucks loading and unloading.',
    pos: [16, 10, 28],
    target: [42, 3, -2],
  },
  {
    name: 'Workstations',
    caption: 'Inbound, outbound and packing stations on U-shaped and loop conveyors.',
    pos: [-2, 9, 42],
    target: [-6, 1.5, 21],
  },
  {
    name: 'AMR fleet',
    caption: 'Eight AMRs on one-way loops — they never cross, and drive themselves to charge.',
    pos: [12, 5, 16],
    target: [0, 0.8, 6],
  },
];
