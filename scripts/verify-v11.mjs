/**
 * v1.1 click verification (Playwright, same setup as measure.mjs):
 *  - serves the production build (vite preview on :4175)
 *  - tests ALL THREE ways to open an info panel with real clicks:
 *    (1) hotspot label pill click, (2) robot geometry click (bigger hit box),
 *    (3) rack geometry click (projected screen coords)
 *  - label toggle, preset buttons, guided tour (start/next/prev/auto/dot/stop),
 *    deep-links, Esc to close
 *  - prints PASS/FAIL per check, exits 1 if any check fails
 *
 * Run: node scripts/verify-v11.mjs   (builds first: npm run build)
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const __dirname = dirname(fileURLToPath(import.meta.url));
const appDir = join(__dirname, '..');
const PORT = 4175;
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  // Slow-environment harness: first frame ~23 s, pill click ~35 s on
  // SwiftShader — keep every default action timeout at 120 s.
  page.setDefaultTimeout(120000);
  const errors = [];
  const t0 = Date.now();
  page.on('pageerror', (e) => errors.push(`+${((Date.now() - t0) / 1000).toFixed(1)}s pageerror: ${e}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`+${((Date.now() - t0) / 1000).toFixed(1)}s console: ${m.text()}`);
  });
  // The bottom bar's tour button ("Video Guide" / "Stop tour") — the tour
  // bar's ✕ exit shares the accessible name "Stop tour", so scope to the bar.
  const tourButton = (name) =>
    page.locator('.vw-bottombar').getByRole('button', { name, exact: true });

  const panelHeading = () =>
    page.locator('.vw-panel h2').innerText().catch(() => '(no panel)');
  const closePanel = async () => {
    await page.locator('.vw-panel .close').click().catch(() => {});
    await page.waitForTimeout(400);
  };

  await page.goto(`${BASE}/?quality=low`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__vwFirstFrameMs !== undefined, null, { timeout: 60000 });
  await page.waitForTimeout(1500);

  // Freeze the sim for the geometry-click tests (tests 1–3): robots keep
  // moving otherwise, so a click aimed at a rack face can land on an ACR
  // that drove into the aisle. Resume 1× after test 3.
  await page.getByRole('button', { name: 'Speed ⏸', exact: true }).click();
  await page.waitForTimeout(300);

  // --- 1. Label pill click opens the rack panel (the live-demo failure) ---
  await page.getByText('Rack Block A', { exact: true }).click();
  await page.waitForTimeout(800);
  let heading = await panelHeading();
  check('label click "Rack Block A" opens Rack A1 panel', heading.includes('Rack A1'), heading);
  await page.screenshot({ path: join(__dirname, 'shot-v11-panel-label.png'), timeout: 120000 });
  await closePanel();
  check('panel closes via × button', (await page.locator('.vw-panel').count()) === 0);

  // --- 2. Robot geometry click opens the robot panel (bigger hit box) ---
  // Prefer a non-ACR robot: a 9.6 m ACR mast occludes the rack rows behind
  // it and its own tall hitbox steals nearby clicks.
  const robots = await page.evaluate(() => window.__vwRobots || []);
  const visible = robots.filter((r) => r.z < 1 && r.x > 60 && r.x < 1220 && r.y > 110 && r.y < 740);
  const nonAcr = visible.filter((r) => r.kind !== 'acr');
  if (visible.length === 0) {
    check('robot geometry click opens robot panel', false, 'no robot on screen');
  } else {
    const target = nonAcr[0] ?? visible[0];
    await page.mouse.click(target.x, target.y);
    await page.waitForTimeout(800);
    heading = await panelHeading();
    check(
      'robot geometry click opens robot panel',
      heading.includes(target.id),
      `${heading} (clicked ${target.id} at ${Math.round(target.x)},${Math.round(target.y)})`,
    );
    await page.screenshot({ path: join(__dirname, 'shot-v11-panel-robot-click.png'), timeout: 120000 });
    await closePanel();
  }

  // --- 3. Rack geometry click opens the rack panel ---
  // Aim at the Rack A1 row centre (y=9.2, z=-22.2) from three x positions
  // and click the one with max screen clearance from any (frozen) robot —
  // a single mid-aisle point is racy because an ACR in that aisle steals
  // the click. All three candidates sit on the A1 hitbox (x -38..-14).
  // NOTE: do NOT aim south of the rack (e.g. z=-25.0): from the Overview
  // camera [48,42,56] the ray to such a point is still above the 9.6 m
  // rack top when it crosses the rack plane, so it sails over the hitbox
  // and opens no panel (verified by the 17/18 run that tried it).
  const pt = await page.evaluate(() => {
    if (!window.__vwProject || !window.__vwRobots) return null;
    const candidates = [-36, -26, -16].map((x) => ({
      x,
      p: window.__vwProject(x, 9.2, -22.2),
    }));
    let best = null;
    let bestClear = -1;
    for (const c of candidates) {
      let clear = Infinity;
      for (const r of window.__vwRobots) {
        clear = Math.min(clear, Math.hypot(c.p[0] - r.x, c.p[1] - r.y));
      }
      if (clear > bestClear) {
        bestClear = clear;
        best = c;
      }
    }
    return best ? [best.p[0], best.p[1], best.x, Math.round(bestClear)] : null;
  });
  if (!pt) {
    check('rack geometry click opens rack panel', false, 'no __vwProject hook');
  } else {
    await page.mouse.click(pt[0], pt[1]);
    await page.waitForTimeout(800);
    heading = await panelHeading();
    check(
      'rack geometry click opens Rack A1 panel',
      heading.includes('Rack A1'),
      `${heading} (clicked ${Math.round(pt[0])},${Math.round(pt[1])} via x=${pt[2]} clearance=${pt[3]}px)`,
    );
    await closePanel();
  }

  // Resume the sim now that the geometry-click tests are done.
  await page.getByRole('button', { name: 'Speed 1×', exact: true }).click();
  await page.waitForTimeout(300);

  // --- 4. Label pill click opens the station panel ---
  await page.getByText('Inbound Station', { exact: true }).click();
  await page.waitForTimeout(800);
  heading = await panelHeading();
  check(
    'label click "Inbound Station" opens station panel',
    heading.includes('Inbound Station'),
    heading,
  );
  await closePanel();

  // --- 5. Label toggle hides/shows pills (pills stay mounted, hidden by CSS) ---
  const pillTexts = () => page.locator('.vw-pill').allInnerTexts();
  const pillsBefore = await page.locator('.vw-pill:visible').count();
  const textsBefore = await pillTexts();
  await page.getByRole('button', { name: 'Label', exact: true }).click();
  await page.waitForTimeout(600);
  const pillsOff = await page.locator('.vw-pill:visible').count();
  await page.getByRole('button', { name: 'Label', exact: true }).click();
  await page.waitForTimeout(600);
  const pillsOn = await page.locator('.vw-pill:visible').count();
  check(
    'Label toggle hides/shows pills',
    pillsBefore === 10 && pillsOff === 0 && pillsOn === 10,
    `before=${pillsBefore} [${textsBefore.join(' | ')}] off=${pillsOff} on=${pillsOn}`,
  );

  // --- 6. Preset buttons ---
  for (const name of ['Overview', 'Front', 'Left', 'Right', 'Back']) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.waitForTimeout(1600);
  }
  check('all 5 preset buttons click without error', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: join(__dirname, 'shot-v11-front.png'), timeout: 120000 });

  // --- 7. Guided tour, manual nav: auto-advance DISABLED via ?tourManual=1 ---
  await page.goto(`${BASE}/?quality=low&tourManual=1`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForFunction(() => window.__vwFirstFrameMs !== undefined, null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await tourButton('Video Guide').click();
  await page.waitForTimeout(800);
  let tour = await page.locator('.vw-tour-title').innerText().catch(() => '(none)');
  check('tour starts at stop 1/7', tour.includes('1 / 7'), tour);
  await page.getByRole('button', { name: 'Next stop' }).click();
  await page.waitForTimeout(800);
  tour = await page.locator('.vw-tour-title').innerText().catch(() => '(none)');
  check('tour Next goes to stop 2/7', tour.includes('2 / 7'), tour);
  await page.screenshot({ path: join(__dirname, 'shot-v11-tour.png'), timeout: 120000 });
  await page.getByRole('button', { name: 'Previous stop' }).click();
  await page.waitForTimeout(800);
  tour = await page.locator('.vw-tour-title').innerText().catch(() => '(none)');
  check('tour Previous returns to stop 1/7', tour.includes('1 / 7'), tour);
  await tourButton('Stop tour').click();
  await page.waitForTimeout(500);
  check('tour stops via Stop tour button', (await page.locator('.vw-tour').count()) === 0);
  await tourButton('Video Guide').click();
  await page.waitForTimeout(800);
  await page.locator('.vw-tour-dots button').nth(6).click();
  await page.waitForTimeout(800);
  tour = await page.locator('.vw-tour-title').innerText().catch(() => '(none)');
  check('tour dot jumps to stop 7/7', tour.includes('7 / 7'), tour);
  await tourButton('Stop tour').click();
  await page.waitForTimeout(400);

  // --- 7b. Guided tour, auto-advance: timer ON (plain ?quality=low) ---
  await page.goto(`${BASE}/?quality=low`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__vwFirstFrameMs !== undefined, null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await tourButton('Video Guide').click();
  await page.waitForTimeout(800);
  tour = await page.locator('.vw-tour-title').innerText().catch(() => '(none)');
  check('tour auto-advance starts at stop 1/7', tour.includes('1 / 7'), tour);
  await page.waitForTimeout(6500);
  tour = await page.locator('.vw-tour-title').innerText().catch(() => '(none)');
  check('tour auto-advances after 6 s', tour.includes('2 / 7'), tour);
  await tourButton('Stop tour').click();
  await page.waitForTimeout(400);

  // --- 8. Deep links ---
  for (const [sel, expect] of [
    ['station:WS2', 'Outbound Station'],
    ['AMR-03', 'AMR-03'],
    ['rack:B2', 'Rack B2'],
  ]) {
    await page.goto(`${BASE}/?quality=low&select=${encodeURIComponent(sel)}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForFunction(() => window.__vwFirstFrameMs !== undefined, null, { timeout: 60000 });
    await page.waitForTimeout(1200);
    heading = await panelHeading();
    check(`deep-link ?select=${sel} opens panel`, heading.includes(expect), heading);
  }

  // --- 9. Esc closes the panel ---
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  check('Esc closes panel', (await page.locator('.vw-panel').count()) === 0);

  console.log('pageerrors/console errors:', JSON.stringify(errors));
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
