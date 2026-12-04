// Fotogrammi al secondo reali (ciclo requestAnimationFrame) per ogni vista, con scomposizione dei costi.
import { chromium } from 'playwright-core';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gpu = process.env.GPU === 'integrata' ? '--force_low_power_gpu' : '--force_high_performance_gpu';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', gpu] });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(pathToFileURL(path.resolve(root, '..', 'Astronave Voxel.html')).href);
  await page.waitForFunction(() => window.__app?.ready, null, { timeout: 120000 });
  console.log((await page.evaluate(() => window.__app.stats())).gpu);
  console.log(JSON.stringify(await page.evaluate(() => window.__app.world.timings)));
  for (const view of ['globale', 'confronto', 'anelli', 'motori', 'starship']) {
    await page.evaluate((v) => { window.__app.resume(); window.__app.rig.goto(v, true); }, view);
    await page.waitForTimeout(7000);
    const live = await page.evaluate(() => window.__app.stats());
    const cost = await page.evaluate(() => {
      const app = window.__app, r = app.three;
      r.info.autoReset = false;
      app.state.paused = true;
      app.renderAt(app.state.elapsed);
      app.bench(10);
      const still = app.bench(30);
      app.state.paused = false;
      const spin = app.bench(30);
      app.state.paused = true;
      r.info.reset();
      app.bench(1);
      const calls = r.info.render.calls, tris = r.info.render.triangles;
      app.state.paused = false;
      r.info.autoReset = true;
      return { still, spin, calls, tris };
    });
    console.log(`${view}: ${live.fps} fps dal vivo (densita ${live.ratio}) · fermo ${cost.still.toFixed(1)} ms · in rotazione ${cost.spin.toFixed(1)} ms · ${cost.calls} draw call · ${(cost.tris / 1e6).toFixed(2)} M triangoli`);
  }
} finally {
  await browser.close();
}
