/**
 * Headless performance measurement:
 *  - serves the production build (vite preview on :4173)
 *  - loads the page in headless Chromium, waits for first frame
 *  - samples FPS / draw calls / triangles for ~10 s
 *  - screenshots the overview + the Front preset
 *  - prints JSON + writes scripts/measure-result.json
 *
 * Run: npm run measure   (runs `npm run build` first)
 */
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const __dirname = dirname(fileURLToPath(import.meta.url));
const appDir = join(__dirname, '..');
const PORT = 4173;
// MEASURE_QUALITY=low|medium|high and MEASURE_VP=WxH (e.g. 800x500) let the
// same script measure each tier; default is High at 1280x800.
const QUALITY = process.env.MEASURE_QUALITY || 'high';
const [VP_W, VP_H] = (process.env.MEASURE_VP || '1280x800').split('x').map(Number);
const URL = `http://localhost:${PORT}/?quality=${QUALITY}`;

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

const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
  cwd: appDir,
  stdio: 'ignore',
  // Detached so the finally block can kill the whole process group: killing
  // the npx wrapper alone leaves the vite child listening (stray :4173).
  detached: true,
});

const errors = [];
let result;
try {
  await waitForServer(URL);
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
  const page = await browser.newPage({ viewport: { width: VP_W, height: VP_H } });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));

  const t0 = Date.now();
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  // Wait for the first rendered frame.
  await page.waitForFunction(() => window.__vwFirstFrameMs !== undefined, null, { timeout: 30000 });
  const firstFrameMs = await page.evaluate(() => window.__vwFirstFrameMs);
  const loadMs = Date.now() - t0;

  // Let the scene settle, then sample stats for 10 s.
  await page.waitForTimeout(3000);
  const samples = [];
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(1000);
    const s = await page.evaluate(() => window.__vwStats);
    if (s) samples.push(s);
  }
  const fps = samples.map((s) => s.fps);
  const calls = samples.map((s) => s.calls);
  const tris = samples.map((s) => s.triangles);
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

  await page.screenshot({ path: join(__dirname, `shot-overview-${QUALITY}.png`) });
  await page.getByRole('button', { name: 'Front', exact: true }).click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(__dirname, `shot-front-${QUALITY}.png`) });

  result = {
    quality: QUALITY,
    viewport: `${VP_W}x${VP_H}`,
    firstFrameMs: Math.round(firstFrameMs),
    loadMs,
    fpsAvg: Math.round(avg(fps)),
    fpsMin: Math.min(...fps),
    fpsMax: Math.max(...fps),
    drawCallsAvg: Math.round(avg(calls)),
    trianglesAvg: Math.round(avg(tris)),
    samples: samples.length,
    consoleErrors: errors,
  };
  await browser.close();
} finally {
  try {
    process.kill(-preview.pid, 'SIGTERM');
  } catch {
    preview.kill('SIGTERM');
  }
}

console.log(JSON.stringify(result, null, 2));
writeFileSync(join(__dirname, `measure-result-${QUALITY}.json`), JSON.stringify(result, null, 2));
