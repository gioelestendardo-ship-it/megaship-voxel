// Interfaccia: preset, interruttori, etichette con misure che non si sovrappongono e linee di quota.
import * as THREE from 'three';
import { PRESETS } from './camera.js';
import { RING } from '../ship/rings.js';
import { NOZZLES } from '../ship/aft.js';
import { BASE_Y, BURJ, EIFFEL, STARSHIP, CUBE } from '../scale/references.js';
import { METERS, VOXEL, RING_X, SPIN } from '../world.js';

const number = (v, digits = 0) => v.toLocaleString('it-IT', { maximumFractionDigits: digits, useGrouping: 'always' });
const meters = (units) => (units * METERS >= 1000 ? `${number((units * METERS) / 1000, 2)} km` : `${number(units * METERS)} m`);

function definitions(world) {
  const length = Math.round(world.ship.max.x - world.ship.min.x);
  const span = world.ship.max.z - world.ship.min.z;
  const ring = `Ø ${meters(RING.rOut * 2 + 1)} · ${number((SPIN * 60) / (Math.PI * 2), 2)} giri/min = 1 g`;
  const starshipTop = BASE_Y + STARSHIP.height * STARSHIP.micro;
  return {
    length,
    labels: [
      { at: [BURJ.x, BASE_Y + BURJ.height, 0], title: 'Burj Khalifa · 828 m', sub: `${number(BURJ.height * 4)} voxel di altezza`, key: true, rank: 1 },
      { at: [STARSHIP.x, starshipTop, 0], title: 'SpaceX Starship su rampa · 150 m', sub: `razzo ${number((STARSHIP.height - STARSHIP.mount))} m + rampa ${STARSHIP.mount} m`, key: true, rank: 0 },
      { at: [-62, 70, 0], title: `Astronave · ${number(length * METERS)} m`, sub: `${number((length * METERS) / VOXEL)} voxel da prua a poppa`, key: true, rank: 2 },
      { at: [EIFFEL.x, BASE_Y + EIFFEL.height, 0], title: 'Torre Eiffel · 330 m', sub: `${number(EIFFEL.height * 4)} voxel di altezza`, key: true, rank: 2.5 },
      { at: [RING_X[0], -59, 0], title: 'Anello abitativo A', sub: ring, down: true, rank: 3 },
      { at: [RING_X[1], -59, 0], title: 'Anello abitativo B · contro-rotante', sub: ring, down: true, rank: 4 },
      { at: [176, 40, 0], title: 'Scudo anti-micrometeoriti', sub: `3 strati · larghezza ${meters(85)}`, rank: 5 },
      { at: [-112, 0, 82], title: 'Radiatori termici', sub: `apertura ${meters(span)}`, down: true, rank: 6 },
      { at: [-181, 36, 0], title: `Motori a fusione × ${NOZZLES.length}`, sub: `ugello centrale Ø ${meters(NOZZLES[0].exit * 2 + 1)}`, rank: 7 },
      { at: [34, 20, 0], title: 'Moduli cargo', sub: 'container da 80 × 40 × 42 m', rank: 8, far: 480 },
      { at: [-47, 25, 0], title: 'Serbatoi di propellente', sub: `4 cilindri · Ø ${meters(21)}`, rank: 9, far: 480 },
      { at: [143, -17, 0], title: 'Modulo di comando', sub: 'ponte, sensori, antenna', down: true, rank: 10, far: 420 },
      { at: [112, 22, 0], title: 'Serbatoi sferici', sub: `8 sfere · Ø ${meters(17)}`, rank: 11, far: 420 },
      { at: [88, -15, 0], title: 'Nodo di attracco', sub: '4 portelli', down: true, rank: 12, far: 330 },
      { at: [CUBE.x + 0.12, BASE_Y + 0.25, 0.12], title: '1 voxel nave = 2,5 m', sub: 'il cubetto verde', rank: 13, far: 90 },
      { at: [-182.5, BASE_Y - 2, 0], title: 'Linea di scala', sub: 'segmenti da 100 m · piloni ogni 500 m', down: true, rank: 14 },
    ],
  };
}

function dimensionLines() {
  const points = [];
  const segment = (a, b) => points.push(new THREE.Vector3(...a), new THREE.Vector3(...b));
  // lunghezza della nave
  segment([-182.5, 70, 0], [182.5, 70, 0]);
  for (const x of [-182.5, 182.5]) segment([x, 60, 0], [x, 74, 0]);
  // quote verticali dei tre paragoni, dallo stesso terreno
  const height = (x, off, tall) => {
    const lx = x - off;
    segment([lx, BASE_Y, 0], [lx, BASE_Y + tall, 0]);
    for (const y of [BASE_Y, BASE_Y + tall]) segment([lx - off * 0.16, y, 0], [x, y, 0]);
  };
  height(BURJ.x, 12, BURJ.height);
  height(EIFFEL.x, 8, EIFFEL.height);
  height(STARSHIP.x, 2.4, STARSHIP.height * STARSHIP.micro);
  const lines = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: 0x5fcdf5, transparent: true, opacity: 0.7 }),
  );
  lines.frustumCulled = false;
  return lines;
}

export function createHud({ scene, camera, rig, state, world }) {
  const $ = (id) => document.getElementById(id);
  const layer = $('labels');
  const { labels, length } = definitions(world);
  $('ship-length').textContent = `${number(length * METERS)} m`;

  const tags = labels
    .sort((a, b) => a.rank - b.rank)
    .map((d) => {
      const el = document.createElement('div');
      el.className = d.key ? 'tag key' : 'tag';
      el.innerHTML = '<span class="stem"></span><span class="dot"></span><div class="box"><strong></strong><small></small></div>';
      el.querySelector('strong').textContent = d.title;
      el.querySelector('small').textContent = d.sub;
      layer.append(el);
      return { ...d, el, box: el.querySelector('.box'), stem: el.querySelector('.stem'), point: new THREE.Vector3(...d.at), w: 0, h: 0 };
    });

  const lines = dimensionLines();
  scene.add(lines);

  const nav = $('presets');
  const buttons = Object.entries(PRESETS).map(([name, preset]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.view = name;
    b.textContent = preset.label;
    b.addEventListener('click', () => { rig.goto(name); mark(name); });
    nav.append(b);
    return b;
  });
  const mark = (name) => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === name)));
  mark(rig.active);

  let visible = true;
  function setLabels(on) {
    visible = on;
    $('toggle-labels').setAttribute('aria-pressed', String(on));
    layer.classList.toggle('off', !on);
    lines.visible = on;
    if (on) measure();
  }
  function setPaused(on) {
    state.paused = on;
    const b = $('toggle-spin');
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? 'Riprendi rotazione' : 'Pausa rotazione';
  }
  $('toggle-labels').addEventListener('click', () => setLabels(!visible));
  $('toggle-spin').addEventListener('click', () => setPaused(!state.paused));

  let obstacles = [];
  function measure() {
    for (const t of tags) { t.w = t.box.offsetWidth; t.h = t.box.offsetHeight; }
    obstacles = ['title', 'toggles', 'presets'].map((id) => $(id).getBoundingClientRect());
  }
  measure();
  addEventListener('resize', measure);
  document.fonts?.ready.then(measure);

  const overlaps = (a, list) => list.some((b) => a.left < b.right + 4 && a.right > b.left - 4 && a.top < b.bottom + 4 && a.bottom > b.top - 4);
  const v = new THREE.Vector3();
  let lastStats = 0;

  function update(now) {
    if (now - lastStats > 500) {
      lastStats = now;
      const s = world.stats();
      $('stats').textContent = `${number(s.voxels / 1e6, 1)} milioni di voxel · ${number(s.quads)} facce · ${Math.round(state.fps)} fps`;
    }
    if (!visible) return;
    camera.updateMatrixWorld();
    const W = innerWidth;
    const H = innerHeight;
    const placed = [...obstacles];
    for (const t of tags) {
      v.copy(t.point).project(camera);
      const x = (v.x * 0.5 + 0.5) * W;
      const y = (-v.y * 0.5 + 0.5) * H;
      let spot = null;
      if (v.z < 1 && x > 0 && x < W && y > 0 && y < H && (!t.far || camera.position.distanceTo(t.point) < t.far)) {
        const dx = Math.min(Math.max(-t.w / 2, 6 - x), W - 6 - t.w - x);
        const first = t.down ? 1 : -1;
        for (const [side, reach] of [[first, 26], [-first, 26], [first, 70], [-first, 70], [first, 116]]) {
          const dy = side < 0 ? -reach - t.h : reach;
          const rect = { left: x + dx, right: x + dx + t.w, top: y + dy, bottom: y + dy + t.h };
          if (rect.top < 4 || rect.bottom > H - 4 || overlaps(rect, placed)) continue;
          spot = { dx, dy, side, reach, rect };
          break;
        }
      }
      t.el.classList.toggle('show', !!spot);
      if (!spot) continue;
      placed.push(spot.rect);
      t.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      t.box.style.transform = `translate3d(${spot.dx.toFixed(1)}px, ${spot.dy}px, 0)`;
      t.stem.style.transform = `scaleY(${(spot.side * spot.reach) / 100})`;
    }
  }

  return { update, setLabels, setPaused, measure, clearActive: () => mark(null), length };
}
