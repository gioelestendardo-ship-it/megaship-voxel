// Ripresa del trailer.
//   node trailer/gira.mjs urti                 controllo collisioni di tutte le inquadrature
//   node trailer/gira.mjs provini [id ...]     3 fotogrammi per inquadratura + foglio provini
//   node trailer/gira.mjs istanti t1 t2 ...   fotogrammi a tempi scelti -> lavoro/istanti.jpg
//   node trailer/gira.mjs video <ffmpeg.exe>   1080p 60 fps deterministico, a blocchi di circa 10 s:
//                                              rifa solo quelli cambiati e li unisce senza ricodifica
//   node trailer/gira.mjs video <ffmpeg.exe> 4 5 | tutto   forza il rifacimento di alcuni blocchi o di tutti
//   node trailer/gira.mjs blocchi              elenco dei blocchi e di cosa verrebbe rifatto
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { writeFileSync, mkdirSync, readFileSync, readdirSync, existsSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const work = path.join(here, 'lavoro');
mkdirSync(path.join(work, 'provini'), { recursive: true });
const [mode = 'provini', ...rest] = process.argv.slice(2);
const SAMPLES = Number(process.env.CAMPIONI || 6);
const ENCODE = ['-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-r', '60'];
const blocksDir = path.join(work, 'blocchi');
const manifestFile = path.join(blocksDir, 'blocchi.json');

/** Confini dei blocchi: lo stacco piu vicino ogni 10 s; senza stacchi vicini il piano sequenza si spezza li. */
function planBlocks(shots, fps) {
  const first = (t) => Math.ceil((t - 1e-6 - 1e-5) * fps); // primo fotogramma dell'inquadratura che inizia a t
  const end = shots[shots.length - 1].to;
  const edges = [0];
  for (let last = 0; end - last > 12.5;) {
    const target = last + 10;
    const near = shots.map((s) => s.from).filter((t) => Math.abs(t - target) <= 2).sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0];
    last = near ?? target;
    edges.push(last);
  }
  edges.push(end);
  return edges.slice(1).map((to, n) => ({ n: n + 1, a: first(edges[n]), b: to === end ? Math.round(end * fps) : first(to), from: edges[n], to }));
}

/** Impronta del codice che vale per tutto il video: mondo, luci, colore, scritte, parametri di ripresa. */
function globalHash() {
  const files = ['trailer/pagina.js'];
  const walk = (dir) => readdirSync(path.join(root, dir), { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : files.push(`${dir}/${e.name}`)));
  walk('src');
  const h = createHash('sha1').update(JSON.stringify([SAMPLES, ENCODE]));
  for (const f of files.sort()) h.update(f).update(readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n'));
  return h.digest('hex');
}

const bundle = await build({ absWorkingDir: root, entryPoints: ['trailer/pagina.js'], bundle: true, format: 'iife', write: false });
const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000"><canvas id="out"></canvas><script>${bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script>`;
const page_ = path.join(work, 'pagina.html');
writeFileSync(page_, html);

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(page_).href);
  await page.waitForFunction(() => window.trailer || window.trailerError, null, { timeout: 180000 });
  const failed = await page.evaluate(() => window.trailerError);
  if (failed) throw new Error(failed);
  const shots = await page.evaluate(() => window.trailer.shots.map(({ id, from, to, act, note, card }) => ({ id, from, to, act: act, note: note || card.join(' ') })));
  const frameData = (t, samples, quality) => page.evaluate(([t, s, q]) => { window.trailer.renderAt(t, s); return window.trailer.canvas.toDataURL('image/jpeg', q).slice(23); }, [t, samples, quality]);

  if (mode === 'urti' || mode === 'provini') {
    const result = await page.evaluate(() => window.trailer.shots.filter((s) => !s.card).map((s) => window.trailer.collisions(s)));
    const bad = result.filter((r) => r.hits);
    console.log(bad.length ? bad.map((r) => `URTO ${r.id}: ${r.hits} campioni (${r.where.join(', ')})`).join('\n') : `urti: 0 su ${result.length} inquadrature`);
  }

  if (mode === 'provini') {
    await page.evaluate(() => window.trailer.resize(640, 360));
    const rows = [];
    for (const s of shots) {
      if (rest.length && !rest.some((r) => s.id.startsWith(r))) continue;
      const images = [];
      for (const [n, u] of [0.06, 0.5, 0.94].entries()) {
        const data = await frameData(s.from + (s.to - s.from) * u, 3, 0.9);
        writeFileSync(path.join(work, 'provini', `${s.id}-${n}.jpg`), Buffer.from(data, 'base64'));
        images.push(data);
      }
      rows.push({ s, images });
    }
    // foglio provini: un riquadro per inquadratura (fotogramma centrale), con tempo e intenzione
    const all = shots.map((s) => ({ s, img: readFileSync(path.join(work, 'provini', `${s.id}-1.jpg`)).toString('base64') }));
    const sheet = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await sheet.setContent(`<body style="margin:0;background:#0b0d12;color:#dfe7f3;font:13px Segoe UI;display:grid;grid-template-columns:repeat(4,400px)">${all.map(({ s, img }) => `<figure style="margin:0;padding:4px"><img style="width:392px;display:block" src="data:image/jpeg;base64,${img}"><figcaption style="height:36px;overflow:hidden"><b>${s.id}</b> · ${s.from.toFixed(1)}-${s.to.toFixed(1)} s<br>${s.note}</figcaption></figure>`).join('')}</body>`);
    await sheet.screenshot({ path: path.join(work, 'provini.jpg'), fullPage: true, type: 'jpeg', quality: 88 });
    console.log(`provini: ${rows.length} inquadrature -> trailer/lavoro/provini.jpg`);
  }

  if (mode === 'istanti') {
    await page.evaluate(() => window.trailer.resize(640, 360));
    const cells = [];
    for (const t of rest.map(Number)) cells.push({ t, img: await frameData(t, 3, 0.9) });
    const sheet = await browser.newPage({ viewport: { width: 1600, height: 400 } });
    await sheet.setContent(`<body style="margin:0;background:#0b0d12;color:#dfe7f3;font:13px Segoe UI;display:grid;grid-template-columns:repeat(4,400px)">${cells.map(({ t, img }) => `<figure style="margin:0;padding:4px"><img style="width:392px;display:block" src="data:image/jpeg;base64,${img}"><figcaption>${t.toFixed(2)} s</figcaption></figure>`).join('')}</body>`);
    await sheet.screenshot({ path: path.join(work, 'istanti.jpg'), fullPage: true, type: 'jpeg', quality: 88 });
    console.log('istanti -> trailer/lavoro/istanti.jpg');
  }

  if (mode === 'video' || mode === 'blocchi') {
    const ffmpeg = rest[0];
    const forced = rest.slice(1);
    mkdirSync(blocksDir, { recursive: true });
    const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {};
    const described = await page.evaluate(() => window.trailer.shots.map((s) => ({ id: s.id, from: s.from, to: s.to, data: window.trailer.describe(s) })));
    const base = globalHash();
    const blocks = planBlocks(described, 60).map((b) => {
      const inside = described.filter((s) => s.from < b.to - 1e-6 && s.to > b.from + 1e-6);
      const file = `blocco_${String(b.n).padStart(2, '0')}.mp4`;
      const hash = createHash('sha1').update(JSON.stringify([base, b.a, b.b, inside.map((s) => s.data)])).digest('hex');
      const redo = forced.includes('tutto') || forced.includes(String(b.n)) || manifest[file]?.hash !== hash || !existsSync(path.join(blocksDir, file));
      return { ...b, file, hash, redo, shots: inside.map((s) => s.id) };
    });
    for (const b of blocks) console.log(`blocco ${b.n}: ${b.from.toFixed(2)}-${b.to.toFixed(2)} s · fotogrammi ${b.a}-${b.b - 1} · ${b.shots.join(', ')} · ${b.redo ? 'DA RIFARE' : 'invariato'}`);

    if (mode === 'video') {
      await page.evaluate(() => window.trailer.resize(1920, 1080));
      const run = async (args, feed) => {
        const proc = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: [feed ? 'pipe' : 'ignore', 'inherit', 'inherit'] });
        const closed = once(proc, 'close');
        if (feed) { await feed(proc.stdin); proc.stdin.end(); }
        const [code] = await closed;
        if (code) throw new Error(`ffmpeg uscito con ${code}`);
      };
      const t0 = Date.now();
      for (const b of blocks.filter((x) => x.redo)) {
        const partial = path.join(blocksDir, `parziale_${b.file}`);
        await run(['-f', 'image2pipe', '-framerate', '60', '-c:v', 'mjpeg', '-i', 'pipe:0', ...ENCODE, partial], async (stdin) => {
          for (let f = b.a; f < b.b; f++) {
            const data = await frameData(f / 60 + 1e-5, SAMPLES, 0.96);
            if (!stdin.write(Buffer.from(data, 'base64'))) await once(stdin, 'drain');
          }
        });
        // il blocco vale solo se finito: un'interruzione non lascia un file a meta spacciato per buono
        renameSync(partial, path.join(blocksDir, b.file));
        manifest[b.file] = { hash: b.hash, fotogrammi: [b.a, b.b - 1], inquadrature: b.shots };
        writeFileSync(manifestFile, JSON.stringify(manifest, null, 1));
        console.log(`blocco ${b.n} fatto · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      }
      const list = path.join(blocksDir, 'elenco.txt');
      writeFileSync(list, blocks.map((b) => `file '${b.file}'`).join('\n'));
      const output = path.join(work, 'video_muto.mp4');
      await run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', output]);
      console.log(`video: ${output} (${blocks.filter((b) => b.redo).length} blocchi rifatti su ${blocks.length})`);
    }
  }
  console.log(errors.length ? errors.slice(0, 6).join('\n') : 'console: 0 errori');
} finally {
  await browser.close();
}
