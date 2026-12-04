/**
 * v1.2 screenshots (Playwright, same setup as measure.mjs):
 *  - serves the production build (vite preview on :4176)
 *  - overview, dock/trucks close-up, rack close-up (via __vwFlyTo)
 *  - writes scripts/shot-v12-overview.png, shot-v12-dock.png,
 *    shot-v12-racks.png
 *
 * Run: node scripts/shot-v12.mjs   (builds first: npm run build)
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
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await page.goto(`${BASE}/?quality=high`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__vwFirstFrameMs !== undefined, null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(__dirname, 'shot-v12-overview.png') });

  // Dock / trucks close-up: low eye-level view from the apron.
  await page.evaluate(() => window.__vwFlyTo([22, 4.5, 14], [44, 2.5, -2]));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(__dirname, 'shot-v12-dock.png') });

  // Rack close-up: eye-level down the aisle between rows A2/A3.
  await page.evaluate(() => window.__vwFlyTo([-40, 3.5, -5.5], [-14, 3, -14]));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(__dirname, 'shot-v12-racks.png') });

  console.log('console/page errors:', JSON.stringify(errors));
  await browser.close();
} finally {
  try {
    process.kill(-preview.pid, 'SIGTERM');
  } catch {
    preview.kill('SIGTERM');
  }
}
