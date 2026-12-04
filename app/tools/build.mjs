// Unisce i moduli in un unico HTML autonomo, apribile con doppio clic e senza rete.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (...p) => path.join(root, 'src', ...p);
export const OUTPUT = path.resolve(root, '..', 'Astronave Voxel.html');

const result = await build({
  absWorkingDir: root,
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  write: false,
  legalComments: 'inline',
});
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const hud = existsSync(src('ui', 'hud.html')) ? readFileSync(src('ui', 'hud.html'), 'utf8') : '';
const html = readFileSync(src('index.html'), 'utf8')
  .replace('/*STYLE*/', () => readFileSync(src('ui', 'style.css'), 'utf8'))
  .replace('<!--HUD-->', () => hud)
  .replace('/*SCRIPT*/', () => script);
writeFileSync(OUTPUT, html);
console.log(`OK ${path.basename(OUTPUT)} (${(html.length / 1024).toFixed(0)} KB)`);
