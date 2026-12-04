// Collaudo automatico: misure in scala, cubi staccati, comandi, schermo stretto, fotogrammi al secondo.
// Uso: node tools/verify.mjs            (scheda dedicata)
//      GPU=integrata node tools/verify.mjs
import { chromium } from 'playwright-core';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = pathToFileURL(path.resolve(root, '..', 'Astronave Voxel.html')).href;
const integrated = process.env.GPU === 'integrata';
const args = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', integrated ? '--force_low_power_gpu' : '--force_high_performance_gpu'];
const browser = await chromium.launch({ channel: 'msedge', headless: true, args });
let failures = 0;
const check = (ok, text) => { if (!ok) failures++; console.log(`${ok ? 'OK ' : 'NO '} ${text}`); };

async function open(viewport, scale = 1) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale, offline: true });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const requests = [];
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) requests.push(r.url()); });
  await page.goto(url);
  await page.waitForFunction(() => window.__app?.ready, null, { timeout: 120000 });
  return { page, context, errors, requests };
}

// conta i fotogrammi realmente disegnati: l'app ha un tetto a 60 e salta le chiamate in eccesso
const fpsOver = (page, ms) => page.evaluate((d) => new Promise((done) => {
  const f0 = window.__app.state.frame; const t0 = performance.now();
  const tick = (t) => { if (t - t0 < d) requestAnimationFrame(tick); else done(((window.__app.state.frame - f0) * 1000) / (t - t0)); };
  requestAnimationFrame(tick);
}), ms);

try {
  const { page, errors, requests } = await open({ width: 1920, height: 1080 });
  const gpu = await page.evaluate(() => window.__app.stats().gpu);
  console.log(`GPU: ${gpu}`);

  console.log('  fotogrammi al secondo (pagina appena aperta)');
  await page.click('#presets button[data-view="globale"]');
  await page.waitForTimeout(6000);
  for (const view of ['globale', 'anelli', 'motori']) {
    await page.click(`#presets button[data-view="${view}"]`);
    await page.waitForTimeout(5000);
    const fps = await fpsOver(page, 4000);
    const ratio = await page.evaluate(() => window.__app.stats().ratio);
    check(fps >= (integrated ? 30 : 55), `${view} 1920x1080: ${fps.toFixed(0)} fps (densita pixel ${ratio.toFixed(2)})`);
  }

  if (!integrated) {
    const spin = async () => page.evaluate(() => window.__app.world.root.children.filter((g) => g.name.startsWith('ring')).map((g) => g.rotation.x));
    const a = await spin(); await page.waitForTimeout(1500); const b = await spin();
    check((b[0] - a[0]) > 0.05 && (b[1] - a[1]) < -0.05, `anelli contro-rotanti (${(b[0] - a[0]).toFixed(3)} / ${(b[1] - a[1]).toFixed(3)} rad)`);
    await page.click('#toggle-spin');
    const c = await spin(); await page.waitForTimeout(800); const d = await spin();
    check(Math.abs(d[0] - c[0]) < 1e-9, 'pausa rotazione ferma gli anelli');
    await page.click('#toggle-spin');

    await page.click('#toggle-labels');
    check(await page.evaluate(() => getComputedStyle(document.getElementById('labels')).display === 'none'), 'etichette nascoste dal pulsante');
    await page.click('#toggle-labels');

    for (const view of ['confronto', 'anelli', 'motori', 'starship', 'globale']) {
      await page.click(`#presets button[data-view="${view}"]`);
      await page.waitForTimeout(2600);
      const r = await page.evaluate(() => ({ flying: window.__app.rig.flying, d: window.__app.camera.position.distanceTo(window.__app.controls.target), titles: [...document.querySelectorAll('.tag.show strong')].map((e) => e.textContent) }));
      check(!r.flying && r.d > 0, `preset ${view}: distanza ${r.d.toFixed(0)}, ${r.titles.length} etichette`);
      if (view === 'globale' || view === 'confronto') check(['Burj', 'Eiffel', 'Starship'].every((k) => r.titles.some((t) => t.includes(k))), `${view}: etichette Burj, Eiffel e Starship visibili`);
      await page.screenshot({ path: path.join(root, 'shots', `clic-${view}.png`) });
      const overlap = await page.evaluate(() => {
        const r = [...document.querySelectorAll('.tag.show .box')].map((e) => e.getBoundingClientRect());
        let n = 0;
        for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (r[i].left < r[j].right && r[i].right > r[j].left && r[i].top < r[j].bottom && r[i].bottom > r[j].top) n++;
        return n;
      });
      check(overlap === 0, `preset ${view}: ${overlap} etichette sovrapposte`);
    }

    // zoom con la rotella e trascinamento
    const before = await page.evaluate(() => window.__app.camera.position.distanceTo(window.__app.controls.target));
    await page.mouse.move(1215, 940);
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -240); await page.waitForTimeout(120); }
    await page.waitForTimeout(900);
    const after = await page.evaluate(() => window.__app.camera.position.distanceTo(window.__app.controls.target));
    check(after < before * 0.7, `zoom con rotella ${before.toFixed(0)} -> ${after.toFixed(0)}`);

    // scorrimento verso destra: Maiusc + rotella e freccia
    const targetX = () => page.evaluate(() => window.__app.controls.target.x);
    await page.click('#presets button[data-view="globale"]');
    await page.waitForTimeout(2600);
    const x0 = await targetX();
    await page.mouse.move(1215, 940);
    await page.keyboard.down('Shift');
    for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(100); }
    await page.keyboard.up('Shift');
    await page.waitForTimeout(700);
    const x1 = await targetX();
    check(x1 > x0 + 50, `Maiusc + rotella scorre a destra (${x0.toFixed(0)} -> ${x1.toFixed(0)})`);
    for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(60); }
    await page.waitForTimeout(700);
    const x2 = await targetX();
    check(x2 > x1 + 20, `freccia destra scorre a destra (${x1.toFixed(0)} -> ${x2.toFixed(0)})`);
  }

  console.log('  fotogrammi dopo aver usato i comandi');
  if (!integrated) {
    await page.click('#presets button[data-view="globale"]');
    await page.waitForTimeout(6000);
    const again = await fpsOver(page, 4000);
    check(again >= 55, `globale dopo l'uso: ${again.toFixed(0)} fps`);

    const m = await page.evaluate(() => {
      const { parts, ship } = window.__app.world;
      const size = (b) => ({ x: b.max.x - b.min.x, y: b.max.y - b.min.y });
      // componenti connesse (26 vicini) di ogni modello voxel
      const components = (name) => {
        const list = parts[name].model.components();
        return { count: list.length, loose: list.slice(1, 8) };
      };
      return {
        length: size(ship).x,
        voxel: parts.hull.model.size * 10,
        burj: size(parts.burj.box).y,
        eiffel: size(parts.eiffel.box).y,
        starship: size(parts.starship.box).y,
        order: [ship.max.x, parts.burj.box.min.x, parts.burj.box.max.x, parts.eiffel.box.min.x, parts.eiffel.box.max.x, parts.starship.box.min.x],
        ground: ['burj', 'eiffel', 'starship'].map((n) => parts[n].box.min.y),
        top: parts.datum.box.max.y,
        ship: components('hull'),
        ringA: components('ring0'),
        ringB: components('ring1'),
        burjParts: components('burj'),
        eiffelParts: components('eiffel'),
        starshipParts: components('starship'),
        datumParts: components('datum'),
      };
    });
    check(Math.abs(m.length - 365) < 1e-6, `lunghezza nave ${m.length * 10} m = ${(m.length * 10) / m.voxel} voxel`);
    check(Math.abs(m.voxel - 2.5) < 1e-9, `lato del voxel ${m.voxel} m`);
    check(Math.abs(m.burj - 82.75) < 1e-6, `Burj Khalifa ${m.burj * 10} m (reale 828 m)`);
    check(Math.abs(m.eiffel - 33) < 1e-6, `Torre Eiffel ${m.eiffel * 10} m (reale 330 m)`);
    check(Math.abs(m.starship - 15) < 1e-6, `Starship su rampa ${(m.starship * 10).toFixed(1)} m`);
    check(m.order.every((v, i) => !i || v > m.order[i - 1]), `fila verso destra: nave, Burj, Eiffel, Starship (${m.order.map((v) => v.toFixed(0)).join(' < ')})`);
    check(m.ground.every((y) => Math.abs(y - m.top) < 1e-6), `stesso terreno per i tre paragoni (y = ${m.ground.join(', ')})`);
    for (const key of ['ship', 'ringA', 'ringB', 'burjParts', 'eiffelParts', 'starshipParts', 'datumParts'])
      check(m[key].count === 1, `${key}: ${m[key].count} blocco/i connesso/i ${m[key].count > 1 ? JSON.stringify(m[key].loose) : ''}`);

  }
  check(errors.length === 0, `console: ${errors.length} errori/avvisi ${errors.slice(0, 3).join(' | ')}`);
  check(requests.length === 0, `richieste di rete: ${requests.length} (pagina provata offline)`);

  await page.close(); // altrimenti le due scene si contendono la scheda e la misura successiva e falsa
  const hi = await open({ width: 1536, height: 864 }, 1.25);
  await hi.page.waitForTimeout(14000);
  const hiFps = await fpsOver(hi.page, 4000);
  console.log(`    schermo 1536x864 al 125%: ${hiFps.toFixed(0)} fps (densita pixel ${await hi.page.evaluate(() => window.__app.stats().ratio.toFixed(2))})`);
  await hi.context.close();

  if (!integrated) {
    const phone = await open({ width: 390, height: 844 }, 2);
    await phone.page.waitForTimeout(2500);
    await phone.page.screenshot({ path: path.join(root, 'shots', 'telefono.png') });
    const fits = await phone.page.evaluate(() => ['title', 'toggles', 'presets'].every((id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
    check(fits && phone.errors.length === 0, 'telefono 390px: pannelli dentro lo schermo, 0 errori');
    await phone.context.close();
  }
} finally {
  await browser.close();
}
console.log(failures ? `${failures} controlli falliti` : 'TUTTI I CONTROLLI SUPERATI');
process.exitCode = failures ? 1 : 0;
