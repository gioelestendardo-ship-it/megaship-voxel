// Paragoni di scala 1:1, in fila a destra della prua: Burj Khalifa, Torre Eiffel, Starship sulla rampa.
import { C, hash } from '../palette.js';
import { VoxelModel, style } from '../voxel/model.js';
import { S, mod, oct } from '../ship/shapes.js';

export const BASE_Y = -66; // quota del terreno comune: sotto il punto piu basso della nave
export const BURJ = { x: 215, height: 82.75 }; // 828 m
export const EIFFEL = { x: 243, height: 33 }; // 330 m
export const STARSHIP = { x: 265, height: 150, micro: 0.1, mount: 26 }; // 150 m: rampa 26 + razzo 124
export const CUBE = { x: 267.8 };
export const DATUM = { x0: -182.5, x1: 276 };

export function buildBurj() {
  const m = new VoxelModel();
  const glass = style('glass', C.glass), deep = style('glass', C.glassDeep);
  const silver = style('steel', C.silver), steel = style('steel', C.steelDark);
  const wings = [0, 1, 2].map((i) => {
    const a = Math.PI / 2 + (i * Math.PI * 2) / 3;
    return [Math.cos(a), Math.sin(a)];
  });
  const reach = (i, h) => (h >= 64 ? 0 : Math.max(2.2, 9.2 - 0.95 * Math.floor((h + i * 3.1 + 2) / 9.3)));
  const core = (h) => (h < 66 ? 2.6 : h < 71 ? 1.8 : h < 75 ? 1.1 : h < 79 ? 0.6 : 0.26);

  /** Ala (0..2) o nucleo (3) che contiene il punto, altrimenti -1. */
  function part(x, z, h) {
    if (h > 82.5) return -1;
    if (Math.hypot(x, z) <= core(h)) return 3;
    for (let i = 0; i < 3; i++) {
      const L = reach(i, h);
      if (!L) continue;
      const [ux, uz] = wings[i];
      const along = x * ux + z * uz;
      if (along < 0 || along > L) continue;
      const across = Math.abs(x * uz - z * ux);
      const w = (h < 30 ? 1.55 : h < 52 ? 1.35 : 1.15) + (mod(along, 1.5) < 0.75 ? 0.2 : 0); // scanalature
      if (along <= L - w ? across <= w : Math.hypot(along - (L - w), across) <= w) return i;
    }
    return -1;
  }

  const E = m.res;
  for (let j = 0; j < 82.5 * E; j++) {
    const h = m.at(j);
    for (let i = -40; i < 40; i++)
      for (let k = -40; k < 40; k++) {
        const x = m.at(i), z = m.at(k);
        const p = part(x, z, h);
        if (p < 0) continue;
        const roof = part(x, z, h + 0.25) < 0;
        const wall = part(x + 0.25, z, h) < 0 || part(x - 0.25, z, h) < 0 || part(x, z + 0.25, h) < 0 || part(x, z - 0.25, h) < 0;
        if (!roof && !wall) { m.put(i, j, k, m.core); continue; }
        let s;
        if (h > 75) s = mod(j, 4) === 0 ? steel : silver;
        else if (roof && !wall) s = mod(i + k, 5) === 0 ? S.slate : S.light;
        else if ([16, 30, 43, 55, 66].some((f) => Math.abs(h - f) < 0.5)) s = mod(i + k, 2) ? S.steel : S.dark;
        else {
          const u = p < 3 ? Math.floor((x * wings[p][0] + z * wings[p][1]) * E) : i + k;
          if (mod(u, 4) === 0) s = silver; // montanti
          else if (mod(j, 2) === 0) s = mod(j, 8) === 0 ? silver : steel; // solai
          else if (hash(u >> 1, j >> 1, p * 7 + Math.sign(i), 31) > 0.9) s = S.winWarm;
          else s = hash(u >> 2, j >> 3, p, 32) > 0.5 ? glass : deep;
        }
        m.put(i, j, k, s);
      }
  }
  // basamento e antenna sommitale
  for (const [ux, uz] of wings) for (let d = 2; d < 9.5; d += 0.25) m.box(ux * d - 0.8, ux * d + 0.8, 0, 1.25, uz * d - 0.8, uz * d + 0.8, (x, y, z, i, j) => (j === 4 ? S.light : mod(i, 3) === 0 ? silver : S.winWarm));
  for (const h of [66, 71, 75, 79]) m.box(-0.5, 0.5, h - 0.25, h, -0.5, 0.5, S.dark);
  m.box(-0.25, 0.25, 82.5, 82.75, -0.25, 0.25, S.beaconRed);
  return m;
}

/** Traliccio in ferro a voxel da 1,25 m: quattro pilastri curvi, archi, tre piani e antenna. */
export function buildEiffel() {
  const m = new VoxelModel({ res: 8 });
  const iron = style('hull', C.iron), dim = style('hull', C.ironDark);
  const table = [[0, 6.25], [2.8, 4.7], [5.7, 3.55], [8.5, 2.65], [11.5, 2], [15, 1.5], [19, 1.15], [23, 0.95], [27.6, 0.8], [30, 0.5]];
  const lerp = (t, h) => {
    let n = 0;
    while (n < t.length - 2 && h > t[n + 1][0]) n++;
    const [a, va] = t[n], [b, vb] = t[n + 1];
    return va + (vb - va) * Math.min(1, Math.max(0, (h - a) / (b - a)));
  };
  const half = (h) => lerp(table, h);
  const leg = (h) => lerp([[0, 2.5], [5.7, 1.6], [11.5, 1]], h);

  /** Tubo a traliccio: corners(h) restituisce i quattro spigoli [x, z] alla quota h. */
  function lattice(y0, y1, step, corners) {
    const n = Math.max(1, Math.round((y1 - y0) / step));
    for (let s = 0; s < n; s++) {
      const a = y0 + ((y1 - y0) * s) / n, b = y0 + ((y1 - y0) * (s + 1)) / n;
      const mid = (a + b) / 2;
      const p = corners(a), q = corners(b), c = corners(mid);
      for (let e = 0; e < 4; e++) {
        const f = (e + 1) % 4;
        m.beam([p[e][0], a, p[e][1]], [c[e][0], mid, c[e][1]], 0.25, iron);
        m.beam([c[e][0], mid, c[e][1]], [q[e][0], b, q[e][1]], 0.25, iron);
        m.beam([p[e][0], a, p[e][1]], [p[f][0], a, p[f][1]], 0.125, dim);
        m.beam([p[e][0], a, p[e][1]], [q[f][0], b, q[f][1]], 0.125, dim);
        m.beam([p[f][0], a, p[f][1]], [q[e][0], b, q[e][1]], 0.125, dim);
      }
    }
  }
  const square = (sx, sz) => (h) => {
    const o = half(h) - 0.12, i = o - leg(h) + 0.12;
    return [[sx * o, sz * o], [sx * i, sz * o], [sx * i, sz * i], [sx * o, sz * i]];
  };
  const shaft = (h) => {
    const o = half(h) - 0.12;
    return [[o, o], [-o, o], [-o, -o], [o, -o]];
  };
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      lattice(0.25, 5.7, 0.95, square(sx, sz));
      lattice(5.7, 11.5, 0.97, square(sx, sz));
      m.box(sx * 5 - 1.4, sx * 5 + 1.4, 0, 0.5, sz * 5 - 1.4, sz * 5 + 1.4, (x, y) => (y > 0.25 ? S.light : S.gray));
    }
  lattice(11.5, 19, 1.07, shaft);
  lattice(19, 27.6, 0.86, shaft);
  lattice(27.6, 30, 0.8, shaft);

  // i quattro grandi archi alla base, con i montanti fino al primo piano
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const at = (u, y) => {
      const d = half(y) - 0.25;
      return ax ? [ax * d, y, u] : [u, y, az * d];
    };
    for (const [span, top, w] of [[3.8, 4.35, 0.25], [3.45, 3.9, 0.125]]) {
      let prev = null;
      for (let n = 0; n <= 40; n++) {
        const t = -Math.cos((n / 40) * Math.PI);
        const p = at(t * span, 0.35 + (top - 0.35) * Math.sqrt(Math.max(0, 1 - t * t)));
        if (prev) m.beam(prev, p, w, iron);
        prev = p;
      }
    }
    for (let u = -3; u <= 3.01; u += 0.5) {
      const y = 0.35 + 4 * Math.sqrt(1 - (u / 3.8) ** 2);
      m.beam(at(u, y), at(u, 5.6), 0.125, dim);
    }
    m.beam(at(-3.2, 5), at(3.2, 5), 0.125, iron);
  }

  function deck(y, size, hole, high = 0.375) {
    m.box(-size, size, y - 0.125, y - 0.125 + high, -size, size, (x, py, z, i, j, k) => {
      const edge = Math.max(Math.abs(x), Math.abs(z));
      if (edge < hole) return null;
      if (edge > size - 0.15) return mod(i + k, 3) === 0 && py < y + 0.125 ? S.winWarm : iron;
      return py > y + 0.05 ? (edge > size - 0.7 ? dim : null) : dim;
    });
    for (let u = -size + 0.06; u <= size; u += 0.5)
      for (const [x, z] of [[u, size - 0.06], [u, -size + 0.06], [size - 0.06, u], [-size + 0.06, u]]) m.beam([x, y + 0.2, z], [x, y + 0.55, z], 0.125, iron);
    for (const s of [-1, 1]) {
      m.beam([-size, y + 0.55, s * (size - 0.06)], [size, y + 0.55, s * (size - 0.06)], 0.125, iron);
      m.beam([s * (size - 0.06), y + 0.55, -size], [s * (size - 0.06), y + 0.55, size], 0.125, iron);
    }
  }
  deck(5.7, 3.85, 1.85, 0.5);
  deck(11.5, 2.3, 0.4, 0.5);
  deck(27.6, 1.05, 0, 0.25);
  // padiglioni sui piani
  for (const [y, d] of [[5.95, 2.6], [11.75, 1.2]])
    for (const [x, z] of [[d, 0], [-d, 0], [0, d], [0, -d]]) m.box(x - 0.55, x + 0.55, y, y + 0.625, z - 0.55, z + 0.55, (a, b, c, i, j, k) => (b > y + 0.45 ? dim : mod(i + k, 2) ? S.winWarm : iron));
  // cabina sommitale, lanterna e antenna
  m.box(-0.625, 0.625, 27.75, 29, -0.625, 0.625, (x, y, z, i, j, k) => (y > 28.8 ? dim : Math.max(Math.abs(x), Math.abs(z)) < 0.45 ? m.core : y > 28.2 && y < 28.6 && mod(i + k, 2) === 0 ? S.winWarm : iron));
  m.box(-0.5, 0.5, 30, 30.25, -0.5, 0.5, dim);
  m.box(-0.25, 0.25, 30.25, 30.75, -0.25, 0.25, (x, y) => (y < 30.5 ? S.winWarm : S.beaconWhite));
  m.box(-0.125, 0.125, 30.75, 32.75, -0.125, 0.125, (x, y, z, i, j) => (mod(j, 5) === 0 ? S.light : iron));
  for (const y of [31.4, 32.1]) m.beam([-0.4, y, 0], [0.4, y, 0], 0.125, iron);
  m.box(-0.125, 0.125, 32.75, 33, -0.125, 0.125, S.beaconRed);
  return m;
}

/** Costruita in metri (voxel da 25 cm): rampa di lancio 26 m + Super Heavy + Starship = 150 m. */
export function buildStarship() {
  const m = new VoxelModel({ res: 4, unit: STARSHIP.micro });
  const E = m.res;
  const steel = style('steel', C.steel), weld = style('steel', C.steelDark), shine = style('steel', C.silver);
  const tile = style('metal', C.tile), tileLit = style('hull', C.tile), seam = style('hull', C.tileEdge);
  const R = 4.5;

  /** Corpo di rivoluzione verticale: buccia dipinta, interno pieno. */
  function column(y0, y1, radius, paint) {
    for (let j = m.lo(y0), je = m.hi(y1); j <= je; j++) {
      const y = m.at(j);
      const r = radius(y);
      const inner = Math.min(r, radius(Math.min(y1, y + 0.6))) - 0.6;
      for (let i = m.lo(-r), ie = m.hi(r); i <= ie; i++)
        for (let k = m.lo(-r), ke = m.hi(r); k <= ke; k++) {
          const x = m.at(i), z = m.at(k);
          const d = Math.hypot(x, z);
          if (d > r) continue;
          m.put(i, j, k, d < inner ? m.core : paint(x, y, z, Math.round((Math.atan2(z, x) + Math.PI) * R * E), j));
        }
    }
  }
  const around = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];

  // rampa: sei gambe controventate e tavola di lancio ottagonale con il foro centrale
  for (let n = 0; n < 6; n++) {
    const a = (n / 6) * Math.PI * 2 + Math.PI / 6;
    const b = a + Math.PI / 3;
    m.beam(around(a, 8.4, 1), around(a, 8, 20.5), 2.25, (x, y, z, i, j) => (mod(j, 17) === 0 ? S.dark : y < 3 ? S.orange : S.gray));
    m.box(around(a, 8.4, 0)[0] - 1.9, around(a, 8.4, 0)[0] + 1.9, 0, 1.25, around(a, 8.4, 0)[2] - 1.9, around(a, 8.4, 0)[2] + 1.9, S.slate);
    m.beam(around(a, 8.2, 8), around(b, 8.2, 8), 0.75, S.steel);
    m.beam(around(a, 8.2, 8), around(b, 8, 20), 0.5, S.iron);
    m.beam(around(b, 8.2, 8), around(a, 8, 20), 0.5, S.iron);
    m.beam(around(a + 0.2, 8.6, 0.5), around(a + 0.2, 8.6, 21), 0.5, n % 2 ? S.bright : S.orange);
    m.beam(around(a + 0.2, 8.6, 14), around(a, 8, 14), 0.5, S.dark);
  }
  m.box(-10.5, 10.5, 20, 26, -10.5, 10.5, (x, y, z, i, j, k) => {
    const o = oct(x, z);
    const d = Math.hypot(x, z);
    if (o > 10.4 || d < 5.5) return null;
    if (y > 25.5) return o > 9.6 ? (mod(i + k, 8) < 4 ? S.orange : S.black) : d < 6.4 ? S.dark : mod(i, 9) === 0 || mod(k, 9) === 0 ? S.slate : S.gray;
    if (o < 9.6 && d > 6.1) return m.core;
    if (d <= 6.1) return mod(j, 6) === 0 ? S.black : S.iron;
    if (y > 23.4 && y < 24.4) return mod(i + k, 7) < 2 ? S.winWarm : S.dark;
    return mod(j, 7) === 0 || mod(i + k, 19) === 0 ? S.slate : S.gray;
  });
  for (let n = 0; n < 20; n++) {
    const a = (n / 20) * Math.PI * 2;
    m.beam(around(a, 5.9, 26.2), around(a, 4.3, 26.2), 0.75, S.dark);
    if (n % 5 === 0) {
      m.beam(around(a, 10, 26), around(a, 10, 29), 0.25, S.bright);
      m.beam(around(a, 10, 29.2), around(a, 10, 29.2), 0.5, S.beaconRed);
    }
  }
  // 33 motori sotto il booster
  for (const [count, ring, size] of [[3, 1, 0.65], [10, 2.5, 0.6], [20, 3.9, 0.5]])
    for (let n = 0; n < count; n++) {
      const [cx, , cz] = around((n / count) * Math.PI * 2, ring, 0);
      m.box(cx - size, cx + size, 23.5, 26, cz - size, cz + size, (x, y, z) => {
        const d = Math.hypot(x - cx, z - cz);
        const r = size * (1 - (y - 23.5) / 5);
        if (d > r + 0.05) return null;
        return y > 25.4 ? S.steel : d > r - 0.28 ? S.iron : S.black;
      });
    }

  // Super Heavy
  column(26, 98.3, () => R, (x, y, z, v, j) => {
    if (y < 27.2) return v % 5 === 0 ? S.black : S.dark;
    if (j % 7 === 0) return weld;
    if (y > 92.8 && y < 93.6) return S.dark;
    return hash(v >> 3, Math.floor(j / 7), 0, 41) > 0.82 ? shine : steel;
  });
  m.box(-0.5, 0.5, 29, 96, R - 0.3, R + 0.5, (x, y, z, i, j) => (mod(j, 11) === 0 ? S.dark : weld));
  for (const a of [0.8, Math.PI - 0.8, Math.PI + 0.8, -0.8]) for (let d = 0; d < 0.85; d += 0.2) m.beam(around(a, R + d - 0.2, 28), around(a, R + d - 0.2, 52 - d * 9), 0.5, weld);
  // tre alette a griglia
  for (const a of [0, Math.PI, -Math.PI / 2]) {
    const ux = Math.cos(a), uz = Math.sin(a);
    for (let y = 88.125; y < 93; y += 0.25)
      for (let d = R - 0.25; d < 8.4; d += 0.25) {
        const j = Math.floor(y * E), n = Math.floor(d * E);
        const frame = y < 88.6 || y > 92.5 || d > 7.9 || d < 5;
        if (!frame && mod(j + n, 5) > 0 && mod(j - n, 5) > 0) continue;
        for (let t = -0.375; t < 0.4; t += 0.25) m.put(Math.floor((ux * d - uz * t) * E), j, Math.floor((uz * d + ux * t) * E), frame ? S.iron : S.dark);
      }
  }
  // anello di separazione a caldo con le feritoie
  column(98.3, 101, () => R, (x, y, z, v) => (y < 98.8 || y > 100.5 ? weld : mod(v, 9) < 5 ? S.black : S.iron));

  // astronave: acciaio da un lato, scudo termico a piastrelle esagonali dall'altro
  const nose = (y) => (y < 130 ? R : Math.max(0.3, R * Math.sqrt(Math.max(0, 1 - ((y - 130) / 20.1) ** 2))));
  column(101, 150, nose, (x, y, z, v, j) => {
    if (x < 0.2 || y > 147) {
      const row = Math.floor(j / 3);
      const u = v + (row % 2) * 2;
      if (j % 3 === 0 && u % 4 < 1) return seam;
      return hash(Math.floor(u / 4), row, 2, 42) > 0.94 ? seam : hash(Math.floor(u / 4), row, 3, 43) > 0.5 ? tile : tileLit;
    }
    if (Math.abs(y - 128) < 0.4 && x > 2.5) return S.black; // portellone del carico
    if (y > 135 && y < 136 && x > 1 && Math.abs(z) < 0.5) return S.winCool;
    if (j % 7 === 0) return weld;
    return hash(v >> 3, Math.floor(j / 7), 1, 44) > 0.8 ? shine : steel;
  });
  // flap: lastre sottili sui due fianchi
  const flap = (y0, y1, span) => {
    for (let y = y0 + 0.125; y < y1; y += 0.25) {
      const k = (y - y0) / (y1 - y0);
      const out = span * Math.min(1, (1 - k) * 2.2, 0.55 + k * 2);
      const root = nose(y) - 0.4;
      for (let d = root; d < root + 0.4 + out; d += 0.25)
        for (const s of [-1, 1]) {
          const j = Math.floor(y * E), k = Math.floor(s * d * E);
          const rim = y < y0 + 0.3 || d > root + out;
          for (const i of [-2, -1]) m.put(i, j, k, rim ? seam : tile);
          m.put(0, j, k, d < root + 0.9 ? S.dark : weld);
        }
    }
  };
  flap(101.5, 114, 4.5);
  flap(128, 139, 3.5);
  return m;
}

/** Linea di scala graduata con i tre basamenti: segmenti da 100 m, tacche da 25 m, piloni ogni 500 m. */
export function buildDatum() {
  const m = new VoxelModel();
  const { x0, x1 } = DATUM;
  const top = BASE_Y, low = BASE_Y - 1.25;
  m.box(x0, x1, low, top, -0.75, 0.75, (x, y) => {
    const u = x - x0;
    const even = mod(Math.floor(u / 10), 2) === 0;
    if (mod(u, 2.5) < 0.25 && y > top - 0.55) return even ? S.slate : S.bright;
    return even ? S.light : S.dark;
  });
  for (let x = x0; x <= x1; x += 50) m.box(x, x + 0.5, BASE_Y - 3.75, low, -0.75, 0.75, S.orange);
  m.box(x1 - 0.5, x1, BASE_Y - 3.75, low, -0.75, 0.75, S.orange);
  const pad = (cx, size, round) => {
    m.box(cx - size, cx + size, low, top, -size, size, (x, y, z, i, j, k) => {
      const d = round ? Math.hypot(x - cx, z) : Math.max(Math.abs(x - cx), Math.abs(z));
      if (d > size) return null;
      if (d > size - 0.6) return mod(i + k, 10) < 5 ? S.orange : S.dark;
      if (y < top - 0.3) return m.core;
      return mod(i, 8) === 0 || mod(k, 8) === 0 ? S.iron : S.slate;
    });
    m.box(cx - size * 0.55, cx + size * 0.55, BASE_Y - 2.5, low, -size * 0.55, size * 0.55, (x, y, z, i, j, k) => (round && Math.hypot(x - cx, z) > size * 0.55 ? null : mod(i + k, 6) === 0 ? S.iron : S.dark));
  };
  pad(BURJ.x, 11, true);
  pad(EIFFEL.x, 7.75, false);
  pad(STARSHIP.x, 6.5, true);
  return m;
}

/** Un solo voxel della nave (2,5 m), per confronto accanto alla rampa. */
export function buildReferenceCube() {
  const m = new VoxelModel();
  m.put(0, 0, 0, style('radiator', 0x59e6a0));
  return m;
}
