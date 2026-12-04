// Verifica in Edge headless sulla GPU reale: errori di console, screenshot, tempo per fotogramma.
// Uso: node tools/shots.mjs <prefisso> [vista ...]   vista = nome preset oppure "px,py,pz@tx,ty,tz"
import { chromium } from 'playwright-core';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(root, '..', 'Astronave Voxel.html');
const dir = path.join(root, 'shots');
mkdirSync(dir, { recursive: true });
const [prefix = 'shot', ...views] = process.argv.slice(2);
const width = Number(process.env.W || 1920);
const height = Number(process.env.H || 1080);

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'],
});
try {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  const t0 = Date.now();
  await page.goto(pathToFileURL(output).href);
  await page.waitForFunction(() => window.__app?.ready, null, { timeout: 90000 });
  console.log(`caricamento ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await page.evaluate(() => { window.__app.setQuality(1); document.getElementById('loading')?.remove(); });
  for (const [i, view] of (views.length ? views : ['globale']).entries()) {
    const label = view.includes('@') ? `v${i}` : view;
    await page.evaluate((v) => {
      const app = window.__app;
      if (v.includes('@')) {
        const [p, t] = v.split('@').map((s) => s.split(',').map(Number));
        app.view(p, t);
      } else app.rig.goto(v, true);
      app.renderAt(6);
    }, view);
    await page.waitForTimeout(150);
    await page.evaluate(() => window.__app.renderAt(6));
    await page.screenshot({ path: path.join(dir, `${prefix}-${label}.png`) });
    if (process.env.NOBENCH) continue;
    const ms = await page.evaluate(() => window.__app.bench(40));
    console.log(`${label}: ${ms.toFixed(1)} ms/fotogramma (sincrono, ${width}x${height})`);
  }
  console.log(JSON.stringify(await page.evaluate(() => window.__app.stats())));
  console.log(errors.length ? errors.slice(0, 12).join('\n') : 'console: 0 errori, 0 avvisi');
} finally {
  await browser.close();
}
