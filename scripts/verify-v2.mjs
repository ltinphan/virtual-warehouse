/**
 * Virtual Warehouse v2.0 end-to-end verification + visual screenshot suite:
 *  - Phase A (?quality=high): verifies all 4 NVIDIA SimReady .glb models decode
 *    cleanly with 0 errors and captures high-detail showroom screenshots.
 *  - Phase B (?quality=low): runs fast interactive click assertions across
 *    racks, 3-tier fleet, Follow Camera, 2D Minimap, Peak Wave, Sim Speed,
 *    EN/VI localization, Zone quick-jumps, and 6-stop Video Guide.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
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
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1360, height: 840 } });
  const errors = [];
  const t0 = Date.now();
  page.on('pageerror', (e) => errors.push(`+${((Date.now() - t0) / 1000).toFixed(1)}s pageerror: ${e}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`+${((Date.now() - t0) / 1000).toFixed(1)}s console: ${m.text()}`);
  });

  const panelHeading = () =>
    page.locator('.vw-panel h2').innerText().catch(() => '(no panel)');
  const closePanel = async () => {
    await page.locator('.vw-panel .close').click().catch(() => {});
    await page.waitForTimeout(300);
  };

  // --- Phase A: High-Detail SimReady GLB Decode & Visual Captures ---
  await page.goto(`${BASE}/?quality=high`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__vwFirstFrameMs !== undefined, null, { timeout: 30000 });
  // 180 s, not 15 s: at ?quality=high under SwiftShader the KTX2/meshopt
  // decode of the larger GLBs (robot_arm, small_amr) is slow but
  // error-free — runs have needed anywhere from ~40 s to over 60 s for
  // all 4, with the biggest model last. Real GPUs do this in seconds.
  await page
    .waitForFunction(
      () => (window.__vwSimReadyLoaded?.length ?? 0) >= 4 || (window.__vwSimReadyErrors?.length ?? 0) > 0,
      null,
      { timeout: 180000 },
    )
    .catch(() => {});
  await page.waitForTimeout(1200);

  const bodyText = await page.locator('body').innerText();
  const docTitle = await page.title();
  const hasForbiddenBrand = /next robotics|findw/i.test(`${docTitle}\n${bodyText}`);
  check('zero Next Robotics / FindW branding in title & DOM', !hasForbiddenBrand, docTitle);

  const simReadyStatus = await page.evaluate(() => ({
    loaded: window.__vwSimReadyLoaded || [],
    errors: window.__vwSimReadyErrors || [],
  }));
  check(
    'all 4 NVIDIA SimReady .glb models decoded & mounted',
    simReadyStatus.loaded.length === 4 && simReadyStatus.errors.length === 0,
    JSON.stringify(simReadyStatus),
  );
  await page.screenshot({ path: join(__dirname, 'shot-v2-overview.png'), timeout: 120000 });

  // Capture close-up high-detail SimReady shots via deep-link + zone view
  await page.goto(`${BASE}/?quality=medium&select=ACR-02`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__vwFirstFrameMs !== undefined, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('.vw-bottombar button')).find(
      (b) => b.textContent?.trim() === 'ACR Racks',
    );
    if (btn) btn.click();
  });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: join(__dirname, 'shot-v2-acr-racks.png'), timeout: 120000 });

  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('.vw-bottombar button')).find(
      (b) => b.textContent?.trim() === 'Dock',
    );
    if (btn) btn.click();
  });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: join(__dirname, 'shot-v2-dock-forklift.png'), timeout: 120000 });

  // --- Phase B: Fast Interactive Verification (?quality=low for smooth SwiftShader FPS) ---
  await page.goto(`${BASE}/?quality=low`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__vwFirstFrameMs !== undefined, null, { timeout: 30000 });
  await page.waitForTimeout(800);

  const fleetCounts = await page.evaluate(() => {
    const r = window.__vwRobots || [];
    return {
      total: r.length,
      acr: r.filter((x) => x.kind === 'acr').length,
      amr: r.filter((x) => x.kind === 'amr').length,
      flt: r.filter((x) => x.kind === 'forklift').length,
    };
  });
  check(
    '3-tier 12-unit fleet active (6 ACR + 4 AMR + 2 Forklift)',
    fleetCounts.total === 12 && fleetCounts.acr === 6 && fleetCounts.amr === 4 && fleetCounts.flt === 2,
    JSON.stringify(fleetCounts),
  );

  // Label pill click opens 6-level high-bay Rack A1 panel
  await page.getByText('Rack Block A', { exact: true }).click();
  await page.waitForTimeout(500);
  let heading = await panelHeading();
  const panelBody = await page.locator('.vw-panel').innerText();
  check(
    'label click "Rack Block A" opens 6-level Rack A1 panel',
    heading.includes('Rack A1') && panelBody.includes('6 (8.4 m)'),
    heading,
  );
  await closePanel();

  // Zone quick-jumps + Follow camera toggle
  await page.locator('.vw-bottombar').getByRole('button', { name: 'ACR Racks', exact: true }).click();
  await page.waitForTimeout(700);
  heading = await panelHeading();
  check('Zone "ACR Racks" focuses ACR-02 panel', heading.includes('ACR-02'), heading);

  await page.locator('#vw-follow-robot-btn').click();
  await page.waitForTimeout(300);
  const followText = await page.locator('#vw-follow-robot-btn').innerText();
  check('Follow camera toggles on', followText.includes('Following'), followText);
  await page.locator('#vw-follow-robot-btn').click();
  await closePanel();

  await page.locator('.vw-bottombar').getByRole('button', { name: 'U-Pick', exact: true }).click();
  await page.waitForTimeout(700);
  heading = await panelHeading();
  check('Zone "U-Pick" opens U-Shaped Picking Station', heading.includes('U-Shaped Picking Station'), heading);
  await closePanel();

  await page.locator('.vw-bottombar').getByRole('button', { name: 'Outbound Arm', exact: true }).click();
  await page.waitForTimeout(700);
  heading = await panelHeading();
  check('Zone "Outbound Arm" opens Outbound Station', heading.includes('Outbound Station'), heading);
  await closePanel();

  await page.locator('.vw-bottombar').getByRole('button', { name: 'Dock', exact: true }).click();
  await page.waitForTimeout(700);
  heading = await panelHeading();
  check('Zone "Dock" focuses Autonomous Forklift FLT-01', heading.includes('FLT-01'), heading);
  await closePanel();

  // Interactive 2D Minimap click + collapse/expand
  // The marker rides the live sim (position updates every tick), so it is
  // never "stable" for Playwright's default actionability check — force
  // the click; the handler still fires on the marker element.
  await page.locator('.vw-minimap-svg [data-robot-id="AMR-02"]').click({ force: true });
  await page.waitForTimeout(400);
  heading = await panelHeading();
  check('2D Minimap marker click selects AMR-02', heading.includes('AMR-02'), heading);
  await closePanel();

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

  await page.getByRole('button', { name: 'Speed 2×' }).click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Speed 1×' }).click();

  // Bilingual EN | VI switcher
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await page.waitForTimeout(900);
  await page.locator('#vw-lang-vi').click();
  await page.waitForTimeout(350);
  const h1Vi = await page.locator('.vw-brand h1').innerText();
  check('Language toggle VI translates header & UI', h1Vi.includes('Kho Tự Động 3D'), h1Vi);
  await page.screenshot({ path: join(__dirname, 'shot-v2-vi-mode.png'), timeout: 120000 });
  await page.locator('#vw-lang-en').click();
  await page.waitForTimeout(250);

  // 6-Stop Guided Tour
  const tourBtn = (name) => page.locator('.vw-bottombar').getByRole('button', { name, exact: true });
  await tourBtn('Video Guide').click();
  await page.waitForTimeout(400);
  let tourTitle = await page.locator('.vw-tour-title').innerText();
  check('Guided tour starts at 1 / 6', tourTitle.includes('1 / 6'), tourTitle);
  await page.locator('.vw-tour-dots button').nth(5).click();
  await page.waitForTimeout(400);
  tourTitle = await page.locator('.vw-tour-title').innerText();
  check('Guided tour jumps to stop 6 / 6', tourTitle.includes('6 / 6'), tourTitle);
  await tourBtn('Stop tour').click();
  await page.waitForTimeout(250);

  check('zero page/console errors', errors.length === 0, errors.join(' | '));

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
