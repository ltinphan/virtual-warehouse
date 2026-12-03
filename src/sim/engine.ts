/**
 * Simulation: 8 AMRs on one-way closed loops (discrete 100 ms tick).
 * Runs outside React — the 3D components read this mutable state in useFrame
 * and move meshes directly, so the tick never triggers a React render.
 */
import * as THREE from 'three';
import { CHARGERS, LOOPS, type Loop } from './layout';

export type RobotMode = 'route' | 'toCharger' | 'charging' | 'toRoute';

export interface RobotState {
  id: string;
  loopId: string;
  /** 0..1 along the loop curve */
  u: number;
  speed: number;
  battery: number;
  mode: RobotMode;
  pos: THREE.Vector3;
  /** heading in radians (rotation.y) */
  heading: number;
  task: string;
  taskUntil: number;
  /** diversion animation */
  from: THREE.Vector3;
  to: THREE.Vector3;
  divertT: number;
  divertDur: number;
  resumeU: number;
  chargerIndex: number;
}

const TASKS = [
  'Delivering totes to Outbound',
  'Picking at Rack B2',
  'Restocking Rack A1',
  'Returning to dock',
  'Delivering totes to Packing',
];

/** Rounded-rectangle closed curve (smooth corners, one-way). */
function roundedRectCurve(loop: Loop, y: number): THREE.CatmullRomCurve3 {
  const { x0, z0, x1, z1, corner: r } = loop;
  const pts: THREE.Vector3[] = [];
  const corners: Array<[number, number, number, number]> = [
    // [cx, cz, startAngle, endAngle] — arc centres, angles in the x/z plane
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

export interface Sim {
  robots: RobotState[];
  curves: Map<string, THREE.CatmullRomCurve3>;
  lengths: Map<string, number>;
  tick: (dt: number, now: number) => void;
}

function pickTask(robot: RobotState, now: number): string {
  if (robot.mode === 'charging') return 'Charging at dock';
  if (robot.mode === 'toCharger') return 'Heading to charger';
  if (robot.mode === 'toRoute') return 'Returning to route';
  if (now > robot.taskUntil) {
    const idx = Math.floor(now / 20000) % TASKS.length;
    robot.task = TASKS[(idx + Number(robot.id.slice(-1))) % TASKS.length];
    robot.taskUntil = now + 20000;
  }
  return robot.task;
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
  const perLoop: Record<string, number> = { 'loop-a': 2, 'loop-b': 2, 'loop-c': 2, 'loop-d': 2 };
  let n = 0;
  for (const loop of LOOPS) {
    const count = perLoop[loop.id] ?? 2;
    for (let i = 0; i < count; i++) {
      n++;
      const u = (i + 0.5) / count;
      const curve = curves.get(loop.id)!;
      const pos = curve.getPointAt(u);
      const tan = curve.getTangentAt(u);
      robots.push({
        id: `AMR-${String(n).padStart(2, '0')}`,
        loopId: loop.id,
        u,
        speed: 1.1 + (n % 3) * 0.15,
        battery: 55 + ((n * 37) % 45),
        mode: 'route',
        pos: pos.clone(),
        heading: Math.atan2(tan.x, tan.z),
        task: TASKS[n % TASKS.length],
        taskUntil: 0,
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        divertT: 0,
        divertDur: 1,
        resumeU: u,
        chargerIndex: n % CHARGERS.length,
      });
    }
  }

  function tick(dt: number, now: number): void {
    for (const r of robots) {
      const curve = curves.get(r.loopId)!;
      const len = lengths.get(r.loopId)!;
      if (r.mode === 'route') {
        r.u = (r.u + (r.speed * dt) / len) % 1;
        const p = curve.getPointAt(r.u);
        const tan = curve.getTangentAt(r.u);
        r.pos.copy(p);
        r.heading = Math.atan2(tan.x, tan.z);
        r.battery = Math.max(0, r.battery - 0.012 * (dt * 10));
        if (r.battery < 25) {
          // Divert to the charger pad.
          r.mode = 'toCharger';
          r.resumeU = r.u;
          r.from.copy(r.pos);
          const ch = CHARGERS[r.chargerIndex];
          r.to.set(ch.x, 0, ch.z);
          r.divertDur = Math.max(1, r.from.distanceTo(r.to) / 1.2);
          r.divertT = 0;
        }
      } else if (r.mode === 'toCharger' || r.mode === 'toRoute') {
        r.divertT += dt;
        const k = Math.min(1, r.divertT / r.divertDur);
        r.pos.lerpVectors(r.from, r.to, k);
        const dir = new THREE.Vector3().subVectors(r.to, r.from);
        if (dir.lengthSq() > 0.001) r.heading = Math.atan2(dir.x, dir.z);
        if (k >= 1) {
          if (r.mode === 'toCharger') {
            r.mode = 'charging';
          } else {
            r.mode = 'route';
            r.u = r.resumeU;
          }
        }
      } else if (r.mode === 'charging') {
        r.battery = Math.min(100, r.battery + 0.8 * (dt * 10));
        if (r.battery >= 95) {
          r.mode = 'toRoute';
          r.from.copy(r.pos);
          r.to.copy(curve.getPointAt(r.resumeU));
          r.divertDur = Math.max(1, r.from.distanceTo(r.to) / 1.2);
          r.divertT = 0;
        }
      }
      r.task = pickTask(r, now);
    }
  }

  return { robots, curves, lengths, tick };
}

export const sim = createSim();

/** Wall-clock (performance.now) when the sim module loaded — robot uptime base. */
const simStartedAt = performance.now();

/** Seconds since the sim started (for the robot panel's uptime row). */
export function getUptimeSeconds(): number {
  return (performance.now() - simStartedAt) / 1000;
}

let timer: ReturnType<typeof setInterval> | null = null;

/** Start the 100 ms simulation tick (idempotent). */
export function startSim(): void {
  if (timer) return;
  timer = setInterval(() => sim.tick(0.1, performance.now()), 100);
}

/** Find a robot by id. */
export function getRobot(id: string): RobotState | undefined {
  return sim.robots.find((r) => r.id === id);
}
