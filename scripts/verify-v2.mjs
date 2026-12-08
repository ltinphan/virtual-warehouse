/**
 * End-to-End Verification Suite for the 1:1 CAD + Blender + Web ASRS Digital Twin:
 *  - Phase A (?quality=high): verifies all 7 Blender .glb kit modules AND
 *    NVIDIA SimReady .glb models decode cleanly with 0 errors, verifies zero
 *    forbidden vendor branding, and captures high-detail showroom screenshots.
 *  - Phase B (?quality=low): verifies 8-level high-bay rack panels, 3-tier
 *    12-robot fleet, camera position preservation across quality switches,
 *    Follow Camera, 2D ESS Minimap, Peak Wave, EN/VI localization, and 6-stop Video Guide.
 *  - Phase C (headless, no browser): runs scripts/collision-check.mjs (900 s
 *    sim) as check 26 — 0 hard collisions, bounded divert contacts, fork/tray/
 *    pod clearances — so a future Blender re-sync that reverts the AMR loop
 *    fix fails this suite instead of shipping silently.
 */
import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const __dirname = dirname(fileURLToPath(import.meta.url));
const appDir = join(__dirname, '..');
const PORT = 4176;
const BASE = `http://localhost:${PORT}`;

function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      fetch(url)
        .then((r) => (r.ok ? resolve() : setTimeout(tick, 300)))
        .catch(() => {
          if (Date.now() - start > timeoutMs) reject(new Error('server did not start'));
          else setTimeout(tick, 300);
        });
    };
    tick();
  });
}

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
  cwd: appDir,
  stdio: 'ignore',
  detached: true,
});

try {
  await waitForServer(`${BASE}/`);
  const executablePath = [
    process.env.CHROMIUM_PATH,
    '/opt/ms-playwright/chromium-1255/chrome-linux64/chrome',
    '/usr/bin/google-chrome',
    `${process.env.HOME}/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome`,
  ]
    .filter(Boolean)
    .find((p) => existsSync(p));

  const browser = await chromium.launch({
    executablePath,
    args:
      process.platform === 'linux'
        ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']
        : [],
  });
  const errors = [];
  const t0 = Date.now();
  const attachErrorListeners = (p) => {
    p.on('pageerror', (e) => errors.push(`+${((Date.now() - t0) / 1000).toFixed(1)}s pageerror: ${e}`));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(`+${((Date.now() - t0) / 1000).toFixed(1)}s console: ${m.text()}`);
    });
  };
  let page = await browser.newPage({ viewport: { width: 1360, height: 840 } });
  // Slow-environment harness: first frame ~23 s, SimReady decode ~115 s,
  // screenshots ~43 s on SwiftShader — keep every default action timeout at 120 s.
  page.setDefaultTimeout(120000);
  attachErrorListeners(page);

  const panelHeading = () =>
    page.locator('.vw-panel h2').innerText().catch(() => '(no panel)');
  const closePanel = async () => {
    await page.locator('.vw-panel .close').click().catch(() => {});
    await page.waitForTimeout(300);
  };

  // --- Phase A (?quality=high): Verify all Blender kits + 4 sculpted robots + 3 Gazebo Fuel + 24 SimReady .glb assets ---
  await page.goto(`${BASE}/?quality=high`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__vwFirstFrameMs !== undefined, null, { timeout: 60000 });
  await page
    .waitForFunction(
      () =>
        ((window.__vwBlenderKitLoaded?.length ?? 0) >= 5 &&
          (window.__vwRobotsLoaded?.length ?? 0) >= 4 &&
          (window.__vwFuelLoaded?.length ?? 0) >= 3 &&
          (window.__vwSimReadyLoaded?.length ?? 0) >= 24) ||
        (window.__vwSimReadyErrors?.length ?? 0) > 0,
      null,
      { timeout: 180000 },
    )
    .catch(() => {});
  await page.waitForTimeout(1200);

  const brandRegex = /next robotics|findw|haiport|haipick|hai robotics|syncdot/i;
  const bodyText = await page.locator('body').innerText();
  const docTitle = await page.title();
  const layoutJsonText = readFileSync(join(appDir, 'src/sim/generated-layout.json'), 'utf8');
  const hasForbiddenBrand = brandRegex.test(`${docTitle}\n${bodyText}\n${layoutJsonText}`);
  check(
    'zero vendor branding (Next Robotics / FindW / HaiPort / HaiPick / HAI / SYNCDOT) in DOM & layout JSON',
    !hasForbiddenBrand,
    docTitle,
  );

  const assetStatus = await page.evaluate(() => ({
    kit: window.__vwBlenderKitLoaded || [],
    robots: window.__vwRobotsLoaded || [],
    fuel: window.__vwFuelLoaded || [],
    simReady: window.__vwSimReadyLoaded || [],
    errors: window.__vwSimReadyErrors || [],
  }));
  check(
    'all 5 Blender kits + 4 sculpted robots + 3 Gazebo Fuel + 24 SimReady .glb models decoded cleanly',
    assetStatus.kit.length >= 5 &&
      assetStatus.robots.length === 4 &&
      assetStatus.fuel.length === 3 &&
      assetStatus.simReady.length === 24 &&
      assetStatus.errors.length === 0,
    `kit=${assetStatus.kit.length} robots=${assetStatus.robots.length} fuel=${assetStatus.fuel.length} simReady=${assetStatus.simReady.length} errors=${assetStatus.errors.length}`,
  );
  await page.screenshot({ path: join(__dirname, 'shot-v3-overview.png'), timeout: 120000 });

  // Capture close-up high-detail shot of Block C 4-Way Shuttle + Vertical Lifter
  await page.evaluate(() => window.__vwFlyTo && window.__vwFlyTo([14.5, 8.0, -24.2], [-6, 2.8, -28.8]));
  await page.waitForTimeout(1600);
  await page.screenshot({ path: join(__dirname, 'shot-v3-shuttle-block.png'), timeout: 120000 });

  // Verify quality switches (High -> Med -> Low) preserve camera position without remounting Canvas
  const camBefore = await page.evaluate(() => window.__vwCameraPos && window.__vwCameraPos());
  await page.getByRole('button', { name: 'Med', exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Low', exact: true }).click();
  await page.waitForTimeout(400);
  const camAfter = await page.evaluate(() => window.__vwCameraPos && window.__vwCameraPos());
  const camMoved =
    !camBefore || !camAfter
      ? 999
      : Math.hypot(camBefore[0] - camAfter[0], camBefore[1] - camAfter[1], camBefore[2] - camAfter[2]);
  check('switching quality preserves camera position (<0.5 m drift)', camMoved < 0.5, `drift=${camMoved.toFixed(3)}m`);

  // --- Phase B (?quality=low): Fast Interactive Suite on fresh page (releases Phase A KTX2 GPU buffers) ---
  await page.close();
  page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
  page.setDefaultTimeout(120000);
  attachErrorListeners(page);
  await page.goto(`${BASE}/?quality=low&tourManual=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__vwFirstFrameMs !== undefined, null, { timeout: 60000 });
  await page.waitForTimeout(800);

  const fleetCounts = await page.evaluate(() => {
    const r = window.__vwRobots || [];
    return {
      total: r.length,
      acr: r.filter((x) => x.kind === 'acr').length,
      amr: r.filter((x) => x.kind === 'amr').length,
      flt: r.filter((x) => x.kind === 'forklift').length,
      shl: r.filter((x) => x.kind === 'shuttle').length,
    };
  });
  check(
    '4-tier 14-unit fleet active (6 ACR + 4 Latent AMR + 2 Forklift AGV + 2 4-Way Shuttle)',
    fleetCounts.total === 14 &&
      fleetCounts.acr === 6 &&
      fleetCounts.amr === 4 &&
      fleetCounts.flt === 2 &&
      fleetCounts.shl === 2,
    JSON.stringify(fleetCounts),
  );

  // Storage KPI must exclude Block C's reserved X cross-aisle: 1,536 rack bays + 192 pallet slots
  const kpiText = await page.locator('.vw-kpi-strip').innerText().catch(() => '');
  check('Storage KPI = 1,728 bays (Block C cross-aisle excluded)', kpiText.includes('1,728 bays'), kpiText.replace(/\s+/g, ' ').slice(0, 120));

  // Verify 2x substepped simulation clock, ACR 1.70 m fork reach, and 4-Way Shuttle orthogonal X/Z travel
  const physicsChecks = await page.evaluate(() => {
    const s = window.__vwSim;
    if (!s) return { okClock: false, clockDelta: 0, okReach: false, maxForkReachM: 0, okShuttle: false, shuttleDelta: 0 };
    const tBefore = s.simClockSec;
    s.tick(0.42, performance.now()); // simulates 210 ms frame at 2x speed (> 250 ms old clamp)
    const clockDelta = s.simClockSec - tBefore;
    const shl0 = s.robots.find((r) => r.id === 'SHL-01');
    const sx0 = shl0 ? shl0.pos.x : 0;
    const sz0 = shl0 ? shl0.pos.z : 0;
    // Advance 300 simulated seconds (6000 × 50 ms substeps) to verify ACR fork reach AND
    // confirm both 4-Way Shuttles continuously complete Vertical Lifter transfers without stalling
    let maxForkReachM = 0;
    let maxShuttleMove = 0;
    const shl1 = s.robots.find((r) => r.id === 'SHL-02');
    const p0Before = shl0 ? shl0.pickCounter : 0;
    const p1Before = shl1 ? shl1.pickCounter : 0;
    for (let k = 0; k < 6000; k++) {
      s.tick(0.05, performance.now());
      for (const r of s.robots) {
        if (r.kind === 'acr') maxForkReachM = Math.max(maxForkReachM, Math.abs(r.forkExtend));
      }
      if (shl0) {
        maxShuttleMove = Math.max(maxShuttleMove, Math.hypot(shl0.pos.x - sx0, shl0.pos.z - sz0));
      }
    }
    const shl0Transfers = shl0 ? shl0.pickCounter - p0Before : 0;
    const shl1Transfers = shl1 ? shl1.pickCounter - p1Before : 0;
    return {
      okClock: Math.abs(clockDelta - 0.42) < 1e-4,
      clockDelta: Number(clockDelta.toFixed(4)),
      okReach: maxForkReachM >= 1.62 && maxForkReachM <= 1.85,
      maxForkReachM: Number(maxForkReachM.toFixed(3)),
      okShuttle: maxShuttleMove > 1.5 && shl0Transfers >= 5 && shl1Transfers >= 5,
      shuttleDelta: `${maxShuttleMove.toFixed(2)}m (SHL-01:+${shl0Transfers}, SHL-02:+${shl1Transfers} transfers / 300s)`,
    };
  });
  check(
    'substepped sim.tick preserves full 2x scaled delta (>250 ms)',
    physicsChecks.okClock,
    `delta=${physicsChecks.clockDelta}s (expected 0.42s)`,
  );
  check(
    'ACR 2-stage telescopic fork reaches 1.70 m narrow-aisle rack row center',
    physicsChecks.okReach,
    `maxForkReach=${physicsChecks.maxForkReachM}m`,
  );
  check(
    '4-Way Pallet Shuttles navigate X/Z rails & arbitrate Vertical Lifter without deadlock (300 s)',
    physicsChecks.okShuttle,
    physicsChecks.shuttleDelta,
  );

  // Label pill click opens 8-level high-bay Rack A1 panel
  await page.getByText('Rack Block A', { exact: true }).click();
  await page.waitForTimeout(500);
  let heading = await panelHeading();
  const panelBody = await page.locator('.vw-panel').innerText();
  check(
    'label click "Rack Block A" opens 8-level (9.6 m) Rack A1 panel',
    heading.includes('Rack A1') && panelBody.includes('8 (9.6 m)'),
    heading,
  );
  await closePanel();

  // Zone quick-jumps
  await page.locator('.vw-bottombar').getByRole('button', { name: 'ACR Racks', exact: true }).click();
  await page.waitForTimeout(1300);
  heading = await panelHeading();
  check('Zone "ACR Racks" focuses ACR-02 panel', heading.includes('ACR-02'), heading);

  await page.locator('#vw-follow-robot-btn').click();
  await page.waitForTimeout(300);
  const followText = await page.locator('#vw-follow-robot-btn').innerText();
  check('Follow camera toggles on', followText.includes('Following'), followText);
  await page.locator('#vw-follow-robot-btn').click();
  await closePanel();

  await page.locator('.vw-bottombar').getByRole('button', { name: 'Multi-Tote Loader', exact: true }).click();
  await page.waitForTimeout(600);
  heading = await panelHeading();
  check('Zone "Multi-Tote Loader" opens Inbound Station', heading.includes('Inbound Station'), heading);
  await closePanel();

  await page.locator('.vw-bottombar').getByRole('button', { name: 'U-Pick', exact: true }).click();
  await page.waitForTimeout(600);
  heading = await panelHeading();
  check('Zone "U-Pick" opens U-Shaped Picking Station', heading.includes('U-Shaped Picking Station'), heading);
  await closePanel();

  await page.locator('.vw-bottombar').getByRole('button', { name: 'Outbound Arm', exact: true }).click();
  await page.waitForTimeout(600);
  heading = await panelHeading();
  check('Zone "Outbound Arm" opens Outbound Station', heading.includes('Outbound Station'), heading);
  await closePanel();

  await page.locator('.vw-bottombar').getByRole('button', { name: '4-Way Shuttle', exact: true }).click();
  await page.waitForTimeout(600);
  heading = await panelHeading();
  check('Zone "4-Way Shuttle" focuses SHL-01 panel', heading.includes('SHL-01'), heading);
  await closePanel();

  // Direct 3D click on a visible shuttle through the Block C (WS5) hitbox must open robot telemetry
  await page.getByRole('button', { name: 'Speed ⏸', exact: true }).click();
  await page.evaluate(() => window.__vwFlyTo && window.__vwFlyTo([14.5, 8.0, -24.2], [-6, 2.8, -28.8]));
  await page.waitForTimeout(1800);
  const shuttleTarget = await page.evaluate(() => {
    const shuttles = (window.__vwRobots || []).filter((r) => r.kind === 'shuttle' && r.z < 1);
    for (const s of shuttles) {
      const el = document.elementFromPoint(s.x, s.y);
      if (el && el.tagName === 'CANVAS') return s;
    }
    return null;
  });
  if (shuttleTarget) {
    await page.mouse.click(shuttleTarget.x, shuttleTarget.y);
    await page.waitForTimeout(500);
  }
  heading = await panelHeading();
  check(
    'clicking a visible shuttle through Block C hitbox opens robot telemetry (not WS5)',
    !!shuttleTarget && heading.includes(shuttleTarget.id),
    shuttleTarget ? `${shuttleTarget.id} → ${heading}` : 'no unobstructed shuttle on screen',
  );
  await closePanel();
  await page.getByRole('button', { name: 'Speed 1×', exact: true }).click();

  await page.locator('.vw-bottombar').getByRole('button', { name: 'Dock', exact: true }).click();
  await page.waitForTimeout(600);
  heading = await panelHeading();
  check('Zone "Dock" focuses Autonomous Forklift FLT-01', heading.includes('FLT-01'), heading);
  await closePanel();

  // Pause sim speed via ⏸ so live SVG marker is stationary for Playwright click, then resume 1×
  await page.getByRole('button', { name: 'Speed ⏸', exact: true }).click();
  await page.waitForTimeout(250);
  await page.locator('.vw-minimap-svg [data-robot-id="AMR-02"]').click();
  await page.waitForTimeout(400);
  heading = await panelHeading();
  check('2D Minimap marker click selects AMR-02', heading.includes('AMR-02'), heading);
  await closePanel();
  await page.getByRole('button', { name: 'Speed 1×', exact: true }).click();
  await page.waitForTimeout(200);

  await page.locator('#vw-minimap-toggle').click();
  await page.waitForTimeout(250);
  check('Minimap collapses cleanly', (await page.locator('.vw-minimap').count()) === 0);
  await page.locator('#vw-minimap-open').click();
  await page.waitForTimeout(250);
  check('Minimap re-opens cleanly', (await page.locator('.vw-minimap').count()) === 1);

  // Peak Wave dispatch & Sim Speed controls
  await page.locator('#vw-peak-wave-btn').click();
  await page.waitForTimeout(300);
  const waveBtnText = await page.locator('#vw-peak-wave-btn').innerText();
  check('Peak Wave dispatch activates wave boost', waveBtnText.includes('Wave Active'), waveBtnText);

  // Bilingual EN | VI switcher (also re-check VI DOM for zero forbidden branding)
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await page.waitForTimeout(800);
  await page.locator('#vw-lang-vi').click();
  await page.waitForTimeout(350);
  const h1Vi = await page.locator('.vw-brand h1').innerText();
  const bodyVi = await page.locator('body').innerText();
  check('Language toggle VI translates header & UI (zero vendor brand)', h1Vi.includes('Kho Tự Động 3D') && !brandRegex.test(bodyVi), h1Vi);
  await page.locator('#vw-lang-en').click();
  await page.waitForTimeout(250);

  // 7-Stop Guided Tour
  const tourBtn = (name) => page.locator('.vw-bottombar').getByRole('button', { name, exact: true });
  await tourBtn('Video Guide').click();
  await page.waitForTimeout(400);
  let tourTitle = await page.locator('.vw-tour-title').innerText();
  check('Guided tour starts at 1 / 7', tourTitle.includes('1 / 7'), tourTitle);
  await page.locator('.vw-tour-dots button').nth(6).click();
  await page.waitForTimeout(400);
  tourTitle = await page.locator('.vw-tour-title').innerText();
  check('Guided tour jumps to stop 7 / 7', tourTitle.includes('7 / 7'), tourTitle);
  await tourBtn('Stop tour').click();
  await page.waitForTimeout(250);

  check('zero page/console errors', errors.length === 0, errors.join(' | '));

  // --- Phase C: headless sim collision guard (scripts/collision-check.mjs) ---
  // Steps the real sim 900 s and checks every robot footprint against the
  // structure. Wired in so a future Blender re-sync that reverts the AMR
  // loop fix (or any path/structure drift) fails this suite instead of
  // shipping silently. Runs in a few seconds; the guard's own exit code
  // decides, and the parsed numbers are reported in the check detail.
  const cc = await new Promise((resolve) => {
    execFile('node', [join(__dirname, 'collision-check.mjs')], { cwd: appDir, timeout: 300000 }, (err, stdout, stderr) => {
      resolve({ code: err ? err.code : 0, out: `${stdout}\n${stderr}` });
    });
  });
  const ccHard = /hard collisions \(distinct robot\/part\/obstacle\): (\d+)/.exec(cc.out);
  const ccDivert = /known AMR divert contacts \(whitelisted, see header comment\): (\d+)/.exec(cc.out);
  const ccFork = /fork plate clearance at pick \(worst\): (-?[\d.]+) m/.exec(cc.out);
  const ccDrop = /carried-tote drop at tray swap \(worst at arrival\): (-?[\d.]+) m/.exec(cc.out);
  const ccPod = /pod-vs-beam clearance \(worst\): (-?[\d.]+) m/.exec(cc.out);
  const ccOk =
    cc.code === 0 &&
    !!ccHard && Number(ccHard[1]) === 0 &&
    !!ccDivert && !!ccFork && !!ccDrop && !!ccPod;
  check(
    'collision-check: 0 hard collisions, bounded divert contacts, fork/tray/pod clearances hold (900 s sim)',
    ccOk,
    ccOk
      ? `hard=${ccHard[1]} divert=${ccDivert[1]} fork=+${ccFork[1]}m drop=${ccDrop[1]}m pod=+${ccPod[1]}m`
      : `exit=${cc.code} — ${cc.out.trim().split('\n').slice(0, 4).join(' | ')}`,
  );

  const failed = checks.filter((c) => !c.ok);
  console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
  await browser.close();
  if (failed.length) process.exitCode = 1;
} finally {
  try {
    process.kill(-preview.pid, 'SIGTERM');
  } catch {
    preview.kill('SIGTERM');
  }
}
