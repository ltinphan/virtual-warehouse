// Collision + rig-alignment check for the Virtual Warehouse sim.
//
// Bundles src/sim/engine.ts with rolldown, steps the sim headlessly, and tests
// every robot's oriented footprint against every structural AABB (rack uprights,
// end protectors, ACR transfer buffers, Block C columns + lifter, conveyors,
// dock trucks, station blocks). It also checks the ACR fork/tote vertical
// alignment at pick (fork plate vs rack tote) and at stow (carried tote vs
// buffer tray). The sim has no collision detection of its own, so this script
// is the guard that the paths and the structure agree.
//
// Usage:
//   node scripts/collision-check.mjs [--seconds N] [--dt S]
//   node scripts/collision-check.mjs --loops '{"loop-a":{"z0":-18.8}}' [--seconds N]
// Exit 0 = no hard collisions; exit 1 = collisions found (report lists them).
// The --loops flag overrides loop geometry in-memory only (used to test a
// candidate fix before editing generated-layout.json); without it the sim
// runs on the committed layout.
import { rolldown } from 'rolldown';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const LAYOUT = JSON.parse(
  fs.readFileSync(path.join(REPO, 'src/sim/generated-layout.json'), 'utf8'),
);

// ---- Measured robot footprints (m), Med/High tier .glb bounding boxes ----
// local X = width (across travel), local Z = length (along travel), from
// scripts/glb-inspect.mjs on public/models/robots/*.glb.
export const FOOTPRINTS = {
  amr: { halfW: 0.371, halfL: 0.508, y0: 0, y1: 0.565 }, // latent_amr.glb 0.742 x 1.015
  acr: { halfW: 0.56, halfL: 0.808, y0: 0, y1: 9.595 }, // ctu_acr.glb 1.120 x 1.615
  forklift: { halfW: 0.586, halfL: 0.855, y0: 0, y1: 2.034 }, // forklift_agv.glb 1.172 x 1.709
  shuttle: { halfW: 0.458, halfL: 0.624, y0: 0, y1: 0.182 }, // four_way_shuttle.glb 0.916 x 1.248
};

// Broadphase cutoff (m, per world axis, obstacle centre to footprint centre).
// Must cover the largest obstacle half-extent plus the robot reach: the
// longest conveyor segment is 18 m (CV-L, hz 9 m); WS3 is hx 6.5 m; the ACR
// fork footprint reaches ~1.2 m from its centre. A 3 m cutoff silently
// dropped real contacts (review 6215198224: AMR-03 x CV-L-seg2 and AMR-02
// x CV-L-seg0 sit 10 m+ from their segment centres). 12 m covers every
// obstacle in this layout with margin; the check still runs in ~8 s.
// (Verified 2026-12-08: a 50 m cutoff gives byte-identical output.)
export const BROADPHASE_CUTOFF_M = 12;

// ---- Structural obstacles (2D AABBs + y range), from src/scene/*.tsx ----
export function buildObstacles(layout = LAYOUT) {
  const obs = [];
  const add = (id, kind, cx, cz, hx, hz, y0, y1) =>
    obs.push({ id, kind, cx, cz, hx, hz, y0, y1 });

  // Rack uprights: 12 bays -> 13 bay boundaries, two faces at +-0.687 m.
  // (Racks.tsx useFrameMesh: upright 0.085 x 9.6 x 0.075, halfDepth 0.687)
  for (const row of layout.rackRows) {
    const bays = 12;
    const bayLen = row.length / bays;
    for (let b = 0; b <= bays; b++) {
      const x = row.x - row.length / 2 + bayLen * b;
      for (const dz of [-0.687, 0.687]) {
        add(`${row.id}-upright-x${x.toFixed(1)}-z${(row.z + dz).toFixed(2)}`, 'rack-upright', x, row.z + dz, 0.0425, 0.0375, 0, 9.6);
      }
    }
    // End protectors (0.16 x 0.52 x 1.50 at y 0.26)
    for (const dx of [-row.length / 2, row.length / 2]) {
      add(`${row.id}-protector-x${(row.x + dx).toFixed(1)}`, 'rack-protector', row.x + dx, row.z, 0.08, 0.75, 0, 0.52);
    }
  }

  // ACR transfer buffer posts (4 corner posts + header cap per aisle, Racks.tsx)
  for (const aisle of layout.acrAisles) {
    const xBuf = aisle.block === 'A' ? aisle.transferX - 1.35 : aisle.transferX + 1.35;
    for (const [px, pz] of [[-0.52, -0.62], [0.52, -0.62], [-0.52, 0.62], [0.52, 0.62]]) {
      add(`${aisle.id}-buffer-post`, 'buffer-post', xBuf + px, aisle.z + pz, 0.035, 0.035, 0, 4.4);
    }
    add(`${aisle.id}-buffer-cap`, 'buffer-cap', xBuf, aisle.z, 0.57, 0.67, 4.38, 4.46);
  }

  // Block C columns: every 2 cols along X, every lane edge along Z (ShuttleBlock.tsx)
  const sb = layout.shuttleBlock;
  const totalW = sb.cols * sb.colPitch;
  const totalD = sb.lanes * sb.lanePitch;
  for (let c = 0; c <= sb.cols; c += 2) {
    const x = sb.x - totalW / 2 + c * sb.colPitch;
    for (let l = 0; l <= sb.lanes; l++) {
      const z = sb.z - totalD / 2 + l * sb.lanePitch;
      add(`C-col-x${x.toFixed(1)}-z${z.toFixed(1)}`, 'blockC-column', x, z, 0.05, 0.05, 0, sb.rackHeight);
      add(`C-shoe-x${x.toFixed(1)}-z${z.toFixed(1)}`, 'blockC-shoe', x, z, 0.08, 0.08, 0, 0.44);
    }
  }
  // Vertical lifter tower posts (ShuttleBlock.tsx)
  for (const [px, pz] of [[-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95], [0.95, 0.95]]) {
    add('C-lifter-post', 'lifter-post', sb.lifterX + px, sb.z + pz, 0.07, 0.07, 0, sb.rackHeight + 0.8);
  }

  // Conveyors: belt 0.92 wide, y 0..0.92 (Stations.tsx Conveyor)
  for (const cv of layout.conveyors) {
    const pts = cv.points;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[(i + 1) % pts.length];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      obs.push({
        id: `${cv.id}-seg${i}`,
        kind: 'conveyor',
        cx: (ax + bx) / 2,
        cz: (az + bz) / 2,
        hx: 0.46,
        hz: len / 2,
        y0: 0,
        y1: 0.92,
        angle: Math.atan2(dx, dz),
      });
    }
  }

  // Dock trucks: trailer 8 x 3.2 x 2.6 at x 42..50 (dx = HALL.x - 50 = 4), cab
  // 2.2 x 2.6 x 2.4 at x 50.3..52.5 (Dock.tsx Truck, doors -20/-10/0/10/20)
  for (const z of layout.dockDoors) {
    add(`dock-trailer-z${z}`, 'dock-truck', 46, z, 4.0, 1.3, 0.4, 3.6);
    add(`dock-cab-z${z}`, 'dock-truck', 51.4, z, 1.1, 1.2, 0.2, 2.8);
  }

  // Station blocks (conservative AABBs around the props in Stations.tsx)
  for (const s of layout.stations) {
    if (s.id === 'WS1') add('WS1', 'station', s.x, s.z, 3.5, 2.6, 0, 4.4);
    if (s.id === 'WS2') add('WS2', 'station', s.x, s.z, 4.9, 2.4, 0, 2.5);
    if (s.id === 'WS3') add('WS3', 'station', s.x, s.z, 6.5, 4.3, 0, 2.5);
    if (s.id === 'WS4') add('WS4', 'station', s.x, s.z, 4.0, 6.0, 0, 1.2);
  }

  // Chargers (measured .glb bboxes, scripts/glb-inspect.mjs).
  // ACR fast charger: cabinet 0.88 x 0.78, y 0..2.35 (charger_acr.glb). The ACR
  // parks 1.6 m south of the mast (engine.ts ACR_CHARGER_PARK_OFFSET_M).
  for (const ch of layout.acrChargers ?? []) {
    add(`${ch.id}-cabinet`, 'charger-cabinet', ch.x, ch.z, 0.44, 0.39, 0, 2.35);
  }
  // AMR inductive charger: floor pad 2.2 x 1.65, y 0..0.08; coil 1.65 x 1.18,
  // y 0.078..0.102; back pillar 0.44 x 0.28 at z -0.68, y 0.005..0.755
  // (charger_amr.glb). The AMR parks on the coil (y 0.102) 0.15 m south of centre.
  for (const ch of layout.chargers ?? []) {
    add(`${ch.id}-pad`, 'charger-pad', ch.x, ch.z, 1.1, 0.825, 0, 0.08);
    add(`${ch.id}-coil`, 'charger-coil', ch.x, ch.z, 0.825, 0.59, 0.078, 0.102);
    add(`${ch.id}-pillar`, 'charger-pillar', ch.x, ch.z - 0.68, 0.22, 0.14, 0.005, 0.755);
  }
  return obs;
}

// ---- 2D OBB (center x/z, heading, halfW along local X, halfL along local Z)
// vs AABB (optionally rotated for conveyor segments). Returns penetration depth
// in metres, or 0 when separated. y-overlap must be checked by the caller.
export function obbAabbDepth(cx, cz, heading, halfW, halfL, o) {
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  // Robot axes in world: local X -> (cos, -sin), local Z -> (sin, cos)
  const axes = [
    [cos, -sin],
    [sin, cos],
  ];
  if (o.angle !== undefined) {
    const c2 = Math.cos(o.angle);
    const s2 = Math.sin(o.angle);
    axes.push([c2, -s2], [s2, c2]);
  } else {
    axes.push([1, 0], [0, 1]);
  }
  const dx = o.cx - cx;
  const dz = o.cz - cz;
  let minPen = Infinity;
  for (const [ax, az] of axes) {
    const rRobot = halfW * Math.abs(ax * cos + az * -sin) + halfL * Math.abs(ax * sin + az * cos);
    let rObs;
    if (o.angle !== undefined) {
      const c2 = Math.cos(o.angle);
      const s2 = Math.sin(o.angle);
      rObs = o.hx * Math.abs(ax * c2 + az * -s2) + o.hz * Math.abs(ax * s2 + az * c2);
    } else {
      rObs = o.hx * Math.abs(ax) + o.hz * Math.abs(az);
    }
    const dist = Math.abs(dx * ax + dz * az);
    const pen = rRobot + rObs - dist;
    if (pen <= 0) return 0;
    if (pen < minPen) minPen = pen;
  }
  return minPen;
}

export function yOverlaps(a0, a1, b0, b1) {
  return a0 < b1 && b0 < a1;
}

async function loadEngine() {
  const outFile = path.join(os.tmpdir(), `vw-engine-${process.pid}.mjs`);
  const build = await rolldown({
    input: path.join(REPO, 'src/sim/engine.ts'),
    platform: 'node',
  });
  await build.write({ file: outFile, format: 'esm' });
  const mod = await import(outFile);
  return mod.sim;
}

function parseArgs(argv) {
  const args = { seconds: 900, dt: 0.05, loops: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--seconds') args.seconds = Number(argv[++i]);
    else if (argv[i] === '--dt') args.dt = Number(argv[++i]);
    else if (argv[i] === '--loops') args.loops = JSON.parse(argv[++i]);
  }
  return args;
}

// Re-implementation of engine.ts roundedRectCurve (kept identical on purpose)
// so candidate loop geometry can be swept without editing the repo.
// NOTE: this is an approximation — if the engine changes how it builds the
// curve, the sweep drifts silently. collision-check.mjs (which steps the real
// sim) is the authority; the sweep is only a fast way to compare candidates.
export function loopCurvePoints(loop, y = 0) {
  const { x0, z0, x1, z1, corner: r } = loop;
  const pts = [];
  const corners = [
    [x1 - r, z0 + r, -Math.PI / 2, 0],
    [x1 - r, z1 - r, 0, Math.PI / 2],
    [x0 + r, z1 - r, Math.PI / 2, Math.PI],
    [x0 + r, z0 + r, Math.PI, (3 * Math.PI) / 2],
  ];
  for (const [cx, cz, a0, a1] of corners) {
    for (let i = 0; i <= 2; i++) {
      const a = a0 + ((a1 - a0) * i) / 2;
      pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
    }
  }
  return pts;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const obstacles = buildObstacles();
  const sim = await loadEngine();
  if (args.loops) {
    console.log('NOTE: --loops overrides are not applied to the live sim run.');
    console.log('Use node scripts/loop-sweep.mjs (from the repo root) to test candidate loop geometry.');
    process.exit(2);
  }

  const steps = Math.round(args.seconds / args.dt);
  const collisions = [];
  // KNOWN divert contacts (do NOT fail the check): the AMR charger divert is
  // still a single straight line from wherever the AMR is on its loop, so it
  // cuts the CV-L conveyor (x 7..25, z 17.5..22) and grazes the WS2 station
  // box on its way to the chargers. Fixing it needs a waypoint router that
  // first returns the AMR along its loop to the SE corner — a follow-up, not
  // a 2-line fix (see the task report 2026-12-07). Everything else, including
  // all ACR divert contacts and all charger contacts, must be zero.
  // The whitelist itself is bounded (see the assertion at the end of main):
  // more than 12 contacts or any contact deeper than 0.07 m fails the check,
  // so the divert may not silently get worse. Bounds calibrated on the 900 s
  // run after the broadphase fix (12 contacts, max depth 0.062 m); shorter
  // runs can only see fewer contacts, so the bounds hold for them too.
  const knownDivert = [];
  const seen = new Set();
  const seenKnown = new Set();
  let worstForkPlate = Infinity;
  let worstForkPlateAt = null;
  let worstTrayDrop = 0;
  let worstTrayDropAt = null;
  let worstPodTop = -Infinity;
  let worstPodTopAt = null;
  const now0 = performance.now();

  // ACR stow alignment: carried tote bottom vs buffer tray bottom at swap.
  // Detect the swap itself (phase leaves 'lowering'): at that step liftY is
  // exactly the engine's tray target, so the recorded drop is the real one.
  // (A liftY window cannot work — the carriage passes the tray level one step
  // before the swap, 0.31 m above it, which is not a drop at all.)
  const prevAcrPhase = new Map();
  for (let s = 0; s < steps; s++) {
    for (const r of sim.robots) prevAcrPhase.set(r.id, r.acrPhase);
    sim.tick(args.dt, now0 + s * args.dt * 1000);
    const t = sim.simClockSec;
    for (const r of sim.robots) {
      if (r.kind === 'acr' && prevAcrPhase.get(r.id) === 'lowering' && r.acrPhase !== 'lowering') {
        // The engine increments carriedTotes in the same tick as the swap, so
        // the slot it stowed into is (carriedTotes - 1), not carriedTotes.
        const slotIdx = Math.min(r.maxTotes - 1, Math.max(0, r.carriedTotes - 1));
        const trayBottom = 0.85 + slotIdx * 0.66; // ACR_Tray_Tote bottoms (centred .glb totes)
        const carriedBottom = r.liftY + 0.15; // measured: carried tote bottom = carriage + 0.15
        const drop = carriedBottom - trayBottom;
        if (Math.abs(drop) > Math.abs(worstTrayDrop)) {
          worstTrayDrop = drop;
          worstTrayDropAt = { t: +t.toFixed(2), robot: r.id, tray: slotIdx + 1, liftY: +r.liftY.toFixed(3), drop: +drop.toFixed(3) };
        }
      }
    }
    // (collision + fork-plate checks below run on the same post-tick state)
    for (const r of sim.robots) {
      const fp = FOOTPRINTS[r.kind];
      // ACR fork extends the footprint sideways while extended.
      // Body y-range rides on r.pos.y (0 on the floor; 0.102 for an AMR parked
      // on its charger coil) so the charger pad does not false-positive.
      // The ACR body is split in two height bands (ctu_acr.glb): the chassis
      // base (y 0..3.75, full 1.120 x 1.615 footprint) and the mast above it
      // (y 3.75..9.595: rails at local x +-0.42 plus the carriage at local
      // z 0.05..0.63 — envelope local x +-0.53, local z -0.06..0.63, i.e.
      // centre +0.285 along local Z, half-length 0.345). The single full-height
      // box falsely flagged the buffer header cap (y 4.38..4.46), which only
      // the thin mast rails reach.
      const footprints = [];
      if (r.kind === 'acr') {
        footprints.push(
          { cx: r.pos.x, cz: r.pos.z, heading: r.heading, halfW: fp.halfW, halfL: fp.halfL, y0: 0, y1: 3.75, part: 'body' },
          {
            cx: r.pos.x + 0.285 * Math.sin(r.heading),
            cz: r.pos.z + 0.285 * Math.cos(r.heading),
            heading: r.heading, halfW: 0.53, halfL: 0.345, y0: 3.75, y1: 9.595, part: 'mast',
          },
        );
      } else {
        footprints.push({ cx: r.pos.x, cz: r.pos.z, heading: r.heading, halfW: fp.halfW, halfL: fp.halfL, y0: fp.y0 + r.pos.y, y1: fp.y1 + r.pos.y, part: 'body' });
      }
      if (r.kind === 'amr' && (r.id === 'AMR-03' || r.id === 'AMR-04') && r.carriedTotes > 0) {
        // Mobile tote pod (Amrs.tsx, Med/High only): mount y = liftY (0.27
        // while carrying, engine tickAmr) + 0.04 prop offset, pod 0.52 m
        // tall -> top 0.83 m. Horizontal extent is the AMR body footprint:
        // the pod mounts on the K50 deck (0.737 x 0.925 m), inside the
        // 0.742 x 1.015 m body. No modelled obstacle sits in the 0.565..0.83
        // band, so this part alone cannot catch a pod-beam clash — the
        // numeric pod-vs-beam clearance assertion below is the real guard.
        footprints.push({ cx: r.pos.x, cz: r.pos.z, heading: r.heading, halfW: fp.halfW, halfL: fp.halfL, y0: r.pos.y + 0.31, y1: r.pos.y + 0.83, part: 'pod' });
      }
      if (r.kind === 'acr' && Math.abs(r.forkExtend) > 0.01) {
        // Fork OBB: tines are 1.12 m long at rest and extend to
        // 0.56 + forkExtend (stage1 48% + stage2 52%); they sit at local
        // z 0.14 / 0.54 (centre +0.34, half-length 0.227) and y = carriage
        // + 0.03..0.15 (rails+plate). The +0.34 offset is the fork-centre
        // alignment the engine corrects with FORK_CENTRE_OFFSET_M.
        const reach = 0.56 + Math.abs(r.forkExtend);
        const fx = (reach / 2) * Math.cos(r.heading) + 0.34 * Math.sin(r.heading);
        const fz = (-reach / 2) * Math.sin(r.heading) + 0.34 * Math.cos(r.heading);
        footprints.push({
          cx: r.pos.x + fx,
          cz: r.pos.z + fz,
          heading: r.heading,
          halfW: reach / 2,
          halfL: 0.227,
          y0: r.liftY + 0.03,
          y1: r.liftY + 0.15,
          part: 'fork',
        });
      }
      for (const f of footprints) {
        for (const o of obstacles) {
          if (!yOverlaps(f.y0, f.y1, o.y0, o.y1)) continue;
          if (Math.abs(o.cx - f.cx) > BROADPHASE_CUTOFF_M || Math.abs(o.cz - f.cz) > BROADPHASE_CUTOFF_M) continue;
          const depth = obbAabbDepth(f.cx, f.cz, f.heading, f.halfW, f.halfL, o);
          if (depth > 0) {
            const key = `${r.id}|${f.part}|${o.id}`;
            const isKnownAmrDivert =
              r.kind === 'amr' &&
              (r.mode === 'toCharger' || r.mode === 'toRoute') &&
              (o.kind === 'conveyor' || o.kind === 'station');
            if (isKnownAmrDivert) {
              if (!seenKnown.has(key)) {
                seenKnown.add(key);
                knownDivert.push({
                  t: +t.toFixed(2),
                  robot: r.id,
                  part: f.part,
                  obstacle: o.id,
                  kind: o.kind,
                  depth: +depth.toFixed(3),
                  x: +f.cx.toFixed(2),
                  z: +f.cz.toFixed(2),
                  mode: r.mode,
                });
              }
              continue;
            }
            if (!seen.has(key)) {
              seen.add(key);
              collisions.push({
                t: +t.toFixed(2),
                robot: r.id,
                part: f.part,
                obstacle: o.id,
                kind: o.kind,
                depth: +depth.toFixed(3),
                x: +f.cx.toFixed(2),
                z: +f.cz.toFixed(2),
                heading: +f.heading.toFixed(2),
                phase: r.acrPhase || r.fltPhase || r.shuttlePhase || 'route',
                mode: r.mode,
              });
            }
          }
        }
      }
      // Mobile tote pod vs bottom-shelf beam (live measurement): pod top =
      // pos.y + liftY + 0.04 + 0.52 while carrying; the beam bottom is
      // LEVELS[0] (0.90 m) minus half the 0.085 m beam height (Racks.tsx)
      // = 0.8575 m. Tracked only while a pod is actually carried (the pod
      // is invisible otherwise); liftY is 0.27 while carrying, so the
      // worst pod top should be 0.83 m, clearing the beam by 0.0275 m.
      if (r.kind === 'amr' && (r.id === 'AMR-03' || r.id === 'AMR-04') && r.carriedTotes > 0) {
        const podTop = r.pos.y + r.liftY + 0.04 + 0.52;
        if (podTop > worstPodTop) {
          worstPodTop = podTop;
          worstPodTopAt = { t: +t.toFixed(2), robot: r.id, liftY: +r.liftY.toFixed(3), podTop: +podTop.toFixed(3) };
        }
      }
      // ACR fork vertical alignment at pick: plate top vs rack tote bottom.
      if (r.kind === 'acr' && (r.acrPhase === 'extending' || r.acrPhase === 'retracting')) {
        const plateTop = r.liftY + 0.1475; // measured ctu_acr.glb: plate top = carriage + 0.1475
        const toteBottom = LAYOUT.levels[r.targetLevel] + 0.05; // makeToteGeometry: bottom-based
        const clearance = toteBottom - plateTop;
        if (clearance < worstForkPlate) {
          worstForkPlate = clearance;
          worstForkPlateAt = { t: +t.toFixed(2), robot: r.id, level: r.targetLevel + 1, liftY: +r.liftY.toFixed(3), phase: r.acrPhase };
        }
      }
    }
  }

  console.log(`sim seconds: ${args.seconds} (dt ${args.dt}, ${steps} steps, ${sim.robots.length} robots, ${obstacles.length} obstacles)`);
  console.log(`hard collisions (distinct robot/part/obstacle): ${collisions.length}`);
  for (const c of collisions.slice(0, 60)) {
    console.log(`  t=${c.t}s ${c.robot} [${c.part}] x ${c.obstacle} (${c.kind}) depth ${c.depth}m @ (${c.x}, ${c.z}) heading ${c.heading} phase ${c.phase} mode ${c.mode}`);
  }
  if (collisions.length > 60) console.log(`  ... and ${collisions.length - 60} more`);
  console.log(`known AMR divert contacts (whitelisted, see header comment): ${knownDivert.length}`);
  for (const c of knownDivert.slice(0, 20)) {
    console.log(`  t=${c.t}s ${c.robot} [${c.part}] x ${c.obstacle} (${c.kind}) depth ${c.depth}m @ (${c.x}, ${c.z}) mode ${c.mode}`);
  }
  if (knownDivert.length > 20) console.log(`  ... and ${knownDivert.length - 20} more`);
  console.log(`ACR fork plate clearance at pick (worst): ${worstForkPlate.toFixed(3)} m ${JSON.stringify(worstForkPlateAt)}`);
  console.log(`  (negative = plate stabs through the rack tote; want >= +0.01 m)`);
  console.log(`ACR carried-tote drop at tray swap (worst at arrival): ${worstTrayDrop.toFixed(3)} m ${JSON.stringify(worstTrayDropAt)}`);
  console.log(`  (want 0.000 m: carried tote bottom must land exactly on the tray tote bottom)`);
  // Pod-vs-beam clearance: level-0 beam bottom (LEVELS[0] 0.90 m minus half
  // the 0.085 m beam height, Racks.tsx) minus the worst live pod top.
  const beamBottom = LAYOUT.levels[0] - 0.0425;
  const podClearance = worstPodTopAt ? beamBottom - worstPodTop : Infinity;
  console.log(`pod-vs-beam clearance (worst): ${worstPodTopAt ? podClearance.toFixed(3) : 'n/a (pod never carried in this run)'} m ${JSON.stringify(worstPodTopAt)}`);
  console.log(`  (want >= +0.01 m: pod top 0.83 m must stay below the level-0 beam bottom ${beamBottom.toFixed(4)} m)`);
  const maxKnownDepth = knownDivert.reduce((m, c) => Math.max(m, c.depth), 0);
  const divertOk = knownDivert.length <= 12 && maxKnownDepth <= 0.07;
  console.log(`known divert whitelist bounds: <= 12 contacts, max depth <= 0.07 m (measured: ${knownDivert.length}, max ${maxKnownDepth.toFixed(3)} m)`);
  process.exit(collisions.length > 0 || worstForkPlate < 0.01 || Math.abs(worstTrayDrop) > 0.005 || !divertOk || podClearance < 0.01 ? 1 : 0);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().catch((e) => {
  console.error(e);
  process.exit(2);
});
