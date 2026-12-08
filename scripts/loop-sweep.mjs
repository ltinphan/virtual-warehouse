// Throwaway sweep: test candidate AMR loop geometry against the rack uprights
// (and ACR aisle clearance) using the engine's exact curve math. Run with:
//   node scripts/loop-sweep.mjs   (from the repo root)
// Candidates are listed in CANDIDATES below; the script reports, per candidate
// and per AMR footprint (latent 0.742 m / kit 0.800 m wide), the worst
// penetration and the minimum clearance, so a fix can be chosen by measurement.
import * as THREE from 'three';
import { BROADPHASE_CUTOFF_M, buildObstacles, obbAabbDepth, yOverlaps, loopCurvePoints } from './collision-check.mjs';

const LAYOUT = JSON.parse(
  (await import('node:fs')).readFileSync('./src/sim/generated-layout.json', 'utf8'),
);
const obstacles = buildObstacles();

function buildCurve(loop) {
  const pts = loopCurvePoints(loop).map(([x, z]) => new THREE.Vector3(x, 0, z));
  return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.1);
}

function sweepLoop(name, loop) {
  const curve = buildCurve(loop);
  const results = [];
  for (const [label, halfW, halfL] of [['latent', 0.371, 0.508], ['kit', 0.4, 0.48]]) {
    let worst = { depth: 0 };
    let minClear = Infinity;
    let minClearAt = null;
    const N = 4000;
    for (let i = 0; i < N; i++) {
      const u = i / N;
      const p = curve.getPointAt(u);
      const tan = curve.getTangentAt(u);
      const heading = Math.atan2(tan.x, tan.z);
      for (const o of obstacles) {
        if (!yOverlaps(0, 0.565, o.y0, o.y1)) continue;
        if (Math.abs(o.cx - p.x) > BROADPHASE_CUTOFF_M || Math.abs(o.cz - p.z) > BROADPHASE_CUTOFF_M) continue;
        const depth = obbAabbDepth(p.x, p.z, heading, halfW, halfL, o);
        if (depth > 0 && depth > worst.depth) {
          worst = { depth, u: +u.toFixed(4), x: +p.x.toFixed(2), z: +p.z.toFixed(2), obstacle: o.id, kind: o.kind };
        }
      }
    }
    // Second pass: minimum clearance to the nearest upright (conservative
    // lower bound: max over SAT axes of the axis separation; the true gap
    // is >= this value).
    for (let i = 0; i < N; i++) {
      const u = i / N;
      const p = curve.getPointAt(u);
      const tan = curve.getTangentAt(u);
      const heading = Math.atan2(tan.x, tan.z);
      const cos = Math.cos(heading);
      const sin = Math.sin(heading);
      for (const o of obstacles) {
        if (o.kind !== 'rack-upright') continue;
        if (Math.abs(o.cx - p.x) > BROADPHASE_CUTOFF_M || Math.abs(o.cz - p.z) > BROADPHASE_CUTOFF_M) continue;
        // Separation exists iff any axis gives a positive gap; the largest
        // such gap is a conservative lower bound on the true clearance.
        const axes = [[cos, -sin], [sin, cos], [1, 0], [0, 1]];
        let sep = -Infinity;
        for (const [ax, az] of axes) {
          const rR = halfW * Math.abs(ax * cos + az * -sin) + halfL * Math.abs(ax * sin + az * cos);
          const rO = o.hx * Math.abs(ax) + o.hz * Math.abs(az);
          const dist = Math.abs((o.cx - p.x) * ax + (o.cz - p.z) * az);
          sep = Math.max(sep, dist - rR - rO);
        }
        if (sep < minClear) {
          minClear = sep;
          minClearAt = { u: +u.toFixed(4), x: +p.x.toFixed(2), z: +p.z.toFixed(2), obstacle: o.id };
        }
      }
    }
    results.push({ footprint: label, worst, minClear: +minClear.toFixed(3), minClearAt });
  }
  // ACR aisle clearance: min distance from the loop path to each ACR aisle
  // centreline while inside that aisle's x-range (ACR half-width 0.56 + AMR 0.371).
  const aisleClear = [];
  for (const aisle of LAYOUT.acrAisles) {
    let minD = Infinity;
    for (let i = 0; i < 4000; i++) {
      const p = curve.getPointAt(i / 4000);
      if (p.x < aisle.xMin - 1 || p.x > aisle.xMax + 1) continue;
      minD = Math.min(minD, Math.abs(p.z - aisle.z));
    }
    aisleClear.push({ aisle: aisle.id, minDistToCentreline: minD === Infinity ? null : +minD.toFixed(2), need: 0.931 });
  }
  console.log(`\n== ${name} ==`);
  console.log(`  loop x0=${loop.x0} z0=${loop.z0} x1=${loop.x1} z1=${loop.z1} corner=${loop.corner}`);
  for (const r of results) {
    console.log(`  ${r.footprint}: worst penetration ${r.worst.depth > 0 ? r.worst.depth.toFixed(3) + ' m ' + JSON.stringify(r.worst) : 'none'}; min upright clearance ${r.minClear} m ${JSON.stringify(r.minClearAt)}`);
  }
  console.log(`  ACR aisles: ${JSON.stringify(aisleClear)}`);
}

// Baseline = the pre-fix layout (z0 -18.0, corner 2.6, loop-a x0 -33.5,
// loop-b x0 -2.0). The committed layout now carries the fix; the old values
// are hardcoded here so the sweep still shows what was wrong.
const baseA = { id: 'loop-a', x0: -33.5, z0: -18.0, x1: -10.0, z1: 13.0, corner: 2.6 };
const baseB = { id: 'loop-b', x0: -2.0, z0: -18.0, x1: 21.5, z1: 13.0, corner: 2.6 };
const CANDIDATES = [
  // Baseline (pre-fix, 2026-12-07): z0 -18.0 drove AMRs through the A2/B2
  // upright lines and the row end protectors; loop-b x0 -2.0 ran dead-centre
  // through the B-row uprights.
  ['OLD loop-a (pre-fix)', { ...baseA }],
  ['OLD loop-b (pre-fix)', { ...baseB }],
  // Fix (merged layout): north edge north of the racks (z0 -24.0), west edge
  // midway between upright lines (loop-a x0 -33.0, loop-b x0 -1.0), tight
  // 1.6 m corners. Verified min upright clearance 0.32 m, no penetration.
  ['NEW loop-a', { ...baseA, z0: -24.0, x0: -33.0, corner: 1.6 }],
  ['NEW loop-b', { ...baseB, z0: -24.0, x0: -1.0, corner: 1.6 }],
];
for (const [name, loop] of CANDIDATES) sweepLoop(name, loop);
