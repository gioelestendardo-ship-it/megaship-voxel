// Regia del trailer: 60 s montati sui battiti di "The Climb" (Scott Buckley, circa 120 BPM), dal secondo 180,231 del brano.
import * as THREE from 'three';

export const FPS = 60;
export const DURATION = 60;

const V = (a) => new THREE.Vector3(...a);
const lerp = (a, b, u) => a + (b - a) * u;
const smooth = (u) => u * u * (3 - 2 * u);
// MOTIVAZIONE: si campiona solo la fascia centrale della curva, cosi ogni inquadratura entra ed esce in movimento
export const flow = (u) => (smooth(0.14 + 0.72 * u) - smooth(0.14)) / (smooth(0.86) - smooth(0.14));
export const ramp = (u) => 0.45 * u + 0.55 * u * u * u;
export const rush = (u) => 1 - Math.pow(1 - u * 0.8, 2.2);

/** Percorso morbido attraverso piu punti. */
function path(points) {
  if (points.length === 2) { const a = V(points[0]), b = V(points[1]); return (s, out) => out.copy(a).lerp(b, s); }
  const curve = new THREE.CatmullRomCurve3(points.map(V), false, 'centripetal');
  return (s, out) => curve.getPoint(Math.min(1, Math.max(0, s)), out);
}

/** Inquadratura: p = posizioni, l = punti guardati, f = [fov iniziale, finale], r = rollio in radianti. */
function shot(id, from, to, def) {
  const p = path(def.p), l = path(def.l);
  const f = def.f || [40, 40], r = def.r || [0, 0], ease = def.ease || flow;
  return {
    id, from, to, note: def.note, act: def.act, refs: !!def.refs, labels: def.labels, launch: def.launch, fade: def.fade,
    shadow: def.shadow,
    pose(u, out) {
      const s = ease(u);
      p(s, out.position);
      l(s, out.target);
      out.fov = lerp(f[0], f[1], s);
      out.roll = lerp(r[0], r[1], s);
    },
  };
}

const card = (id, from, to, lines, act, extra = {}) => ({ id, from, to, card: lines, act, ...extra });

/** Volo a vite dentro i due anelli, fra la dorsale e il bordo abitato. */
export const CORK = { phase: 0.25, turns: 2.3 };
function corkscrew(id, from, to) {
  return {
    id, from, to, act: 'II', note: 'volo a vite attraverso gli anelli',
    shadow: [[30, 0, 0], 260],
    pose(u, out) {
      const s = 0.55 * u + 0.45 * u * u;
      const x = lerp(-52, 122, s);
      const radius = 34 + 15 * smooth(Math.min(1, Math.max(0, (x - 82) / 40)));
      const a = CORK.phase + s * CORK.turns;
      out.position.set(x, Math.cos(a) * radius, Math.sin(a) * radius);
      const ahead = a + 0.5;
      out.target.set(x + 62, Math.cos(ahead) * 9, Math.sin(ahead) * 9);
      out.fov = lerp(64, 84, s);
      out.up = [Math.cos(a + 0.25), Math.sin(a + 0.25), 0];
      out.roll = 0;
    },
  };
}

/** Piano sequenza a tappe: [secondo, punto guardato, azimut, elevazione, distanza, fov]. */
function keyed(id, from, to, def) {
  const times = def.keys.map((k) => k[0]);
  // MOTIVAZIONE: la distanza si interpola in scala logaritmica, cosi l'allontanamento si percepisce a velocita costante
  const rows = def.keys.map(([, t, az, el, d, fov, roll = 0]) => [...t, az, el, Math.log(d), fov, roll]);
  const n = times.length;
  const channels = rows[0].map((_, c) => {
    const v = rows.map((r) => r[c]);
    const slope = v.slice(1).map((x, i) => (x - v[i]) / (times[i + 1] - times[i]));
    // tangenti monotone (nessun rimbalzo) e velocita non nulla agli estremi: l'inquadratura entra ed esce in movimento
    const m = v.map((_, i) => {
      if (i === 0) return slope[0] * def.soft[0];
      if (i === n - 1) return slope[n - 2] * def.soft[1];
      const a = slope[i - 1], b = slope[i];
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    });
    return (t) => {
      let i = 0;
      while (i < n - 2 && t > times[i + 1]) i++;
      const h = times[i + 1] - times[i], u = Math.min(1, Math.max(0, (t - times[i]) / h)), u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * v[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * v[i + 1] + (u3 - u2) * h * m[i + 1];
    };
  });
  return {
    id, from, to, act: def.act, note: def.note, refs: !!def.refs, labels: def.labels, shadow: def.shadow,
    pose(u, out) {
      const t = u * times[n - 1];
      const [x, y, z, az, el, ld, fov, roll] = channels.map((f) => f(t));
      const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, d = Math.exp(ld);
      out.target.set(x, y, z);
      out.position.set(x + d * Math.cos(e) * Math.sin(a), y + d * Math.sin(e), z + d * Math.cos(e) * Math.cos(a));
      out.fov = fov;
      out.roll = roll;
    },
  };
}

export const SHOTS = [
  // ---------------- apertura: un solo respiro, dal particolare nello spazio a una parte della nave
  keyed('01-risveglio', 0, 8.45, { act: 'hook', note: 'una piccola antenna nel vuoto, poi ci si allontana', soft: [0.55, 0.7], shadow: [[128, 20, 0], 70],
    keys: [
      [0, [126.2, 38.4, 0], 3, -9, 15, 34],
      [2.8, [126.8, 37.6, 0], 9, -7, 19, 34],
      [5.6, [128, 31, 0], 19, 0, 40, 37],
      [8.45, [117, 20, 0], 24, 7, 98, 42],
    ] }),
  card('02-card', 8.45, 10.98, ['TWO HUNDRED YEARS FROM NOW'], 'I'),
  // ---------------- atto I
  shot('03-sotto-anello', 10.98, 13.98, { act: 'I', note: 'dal basso: l anello ruota sopra la testa', p: [[104, -80, 44], [86, -72, 31]], l: [[68, -40, 0], [62, -30, -6]], f: [50, 46], r: [-0.05, 0.02] }),
  shot('04-finestre', 13.98, 16.5, { act: 'I', note: 'migliaia di finestre lungo l anello', p: [[122, 62, 62], [96, 82, 24]], l: [[70, 42, 0], [66, 44, -12]], f: [42, 40] }),
  shot('05-radiatori', 16.5, 19.47, { act: 'I', note: 'planata sui radiatori incandescenti', p: [[-60, 23, 78], [-120, 15, 60]], l: [[-94, 0, 34], [-152, -2, 18]], f: [46, 50], r: [0.06, -0.03] }),
  // ---------------- atto II
  shot('06-raggio', 19.47, 21.9, { act: 'II', note: 'dentro l anello, lungo i raggi con ascensore', p: [[38, 17, 25], [17, 26, 28]], l: [[-8, 30, 30], [-10, 37, 37]], f: [52, 50] }),
  shot('07-dorsale', 21.9, 24.52, { act: 'II', note: 'radente alla dorsale a tralicci', p: [[-136, 8.4, 8.4], [-90, 8, 8]], l: [[-107, 3, 3], [-57, 2, 2]], f: [58, 64], ease: ramp }),
  corkscrew('08-vite', 24.52, 29.9),
  card('09-card', 29.9, 31.9, ['HOW BIG IS BIG?'], 'II'),
  // ---------------- climax: la scala cresce a tappe, poi si scorre la nave fino al tre quarti di poppa
  keyed('10-maestoso', 31.9, 55.39, { act: 'III', refs: true, labels: true, soft: [0.8, 0.7], shadow: [[40, -10, 0], 270],
    note: 'Starship, Eiffel, Burj, la prua, poi di fianco fino al tre quarti di poppa',
    keys: [
      [0, [266.5, -57.8, 0], 20, -3, 33, 30], // Starship da sola
      [2.9, [266, -57.6, 0], 18.5, -3, 36, 30],
      [4.4, [256.5, -47, 0], 16, -3, 76, 31], // con la Torre Eiffel
      [6.8, [255.5, -46, 0], 14.5, -3, 82, 31],
      [8.4, [240, -23, 0], 11, -3, 174, 34], // con il Burj Khalifa
      [10.8, [237, -22, 0], 9, -3, 184, 34],
      [12.6, [203, -13, 0], 2, -5, 200, 37], // lo scudo di prua supera tutto
      [14.0, [186, -9, 0], -3, -6, 195, 38],
      [16.0, [82, -2, 0], -24, -6, 160, 46],
      [17.8, [-28, -2, 0], -35, 0, 168, 52],
      [19.4, [-72, 0, 0], -50, 13, 180, 55, -0.1],
      [20.4, [-76, 0, 0], -55.5, 18, 178, 56, -0.17], // picco: motori a sinistra, nave in diagonale
      [23.49, [-70, 0, 0], -58.5, 20, 202, 57, -0.19],
    ] }),
  // ---------------- titolo
  card('11-titolo', 55.39, 60, ['MEGASHIP'], 'titolo', { title: true, sub: '3,650 METERS  ·  16.9 MILLION VOXELS', disclaimer: true }),
];

// stacchi sui battiti reali di "The Climb", a partire dal secondo MUSIC_START del brano
export const MUSIC_START = 180.231;

export const shotAt = (t) => SHOTS.find((s) => t >= s.from - 1e-6 && t < s.to - 1e-6) || SHOTS[SHOTS.length - 1];
