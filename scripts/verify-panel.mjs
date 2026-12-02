/**
 * One-off check: does the info panel render for a robot and a rack?
 * Serves the production build, loads ?select=AMR-01 and ?select=rack:A1,
 * screenshots each panel and prints the panel text.
 * Run: node scripts/verify-panel.mjs
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const __dirname = dirname(fileURLToPath(import.meta.url));
const appDir = join(__dirname, '..');
const PORT = 4174;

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
  // Detached so the finally block can kill the whole process group.
  detached: true,
});

try {
  await waitForServer(`http://localhost:${PORT}/`);
  const executablePath = `${process.env.HOME}/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome`;
  const browser = await chromium.launch({
    executablePath,
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  for (const [sel, shot] of [
    ['AMR-01', 'shot-panel-robot.png'],
    ['rack:A1', 'shot-panel-rack.png'],
  ]) {
    await page.goto(`http://localhost:${PORT}/?quality=low&select=${encodeURIComponent(sel)}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForFunction(() => window.__vwFirstFrameMs !== undefined, null, { timeout: 30000 });
    await page.waitForTimeout(2500);
    const panel = await page.locator('.vw-panel').innerText().catch(() => '(no panel)');
    console.log(`--- select=${sel} ---`);
    console.log(panel);
    await page.screenshot({ path: join(__dirname, shot) });
  }
  console.log('pageerrors:', JSON.stringify(errors));
  await browser.close();
} finally {
  try {
    process.kill(-preview.pid, 'SIGTERM');
  } catch {
    preview.kill('SIGTERM');
  }
}
