// Spina dorsale: traliccio esposto con condotte, passerella, blocchi di servizio e propulsori di assetto.
import { hash, rng } from '../palette.js';
import { S, mod, lathe } from './shapes.js';

const H = 3.9;

export function buildSpine(m, x0, x1) {
  const corners = [[H, H], [H, -H], [-H, -H], [-H, H]];
  for (const [y, z] of corners) {
    m.box(x0, x1, y - 0.375, y + 0.375, z - 0.375, z + 0.375, (x, a, b, i) => (mod(i, 14) < 1 ? S.steel : S.dark));
    for (let x = x0; x < x1; x += 3.5) m.box(x, x + 0.5, y - 0.6, y + 0.6, z - 0.6, z + 0.6, S.iron);
  }
  let n = 0;
  for (let x = x0; x < x1; x += 3.5, n++) {
    const end = Math.min(x1, x + 3.5);
    for (let s = 0; s < 4; s++) {
      const a = corners[s], b = corners[(s + 1) % 4];
      m.beam([x + 0.25, ...a], [x + 0.25, ...b], 0.5, S.dark);
      m.beam([x, ...(n % 2 ? a : b)], [end, ...(n % 2 ? b : a)], 0.25, S.steel);
    }
    m.beam([x + 0.25, -H, 0], [x + 0.25, H, 0], 0.25, S.iron);
    m.beam([x + 0.25, 0, -H], [x + 0.25, 0, H], 0.25, S.iron);
  }
  // nucleo pressurizzato e condotte
  lathe(m, x0, x1, (x) => (mod(x, 5.5) < 0.75 ? 1.9 : 1.45), (x, y, z, r, R, i) => (R > 1.6 ? (mod(i, 44) < 22 ? S.gold : S.dark) : mod(i, 9) === 0 ? S.iron : S.bright));
  for (const [y, z, s, rad] of [[-2.4, 1.5, S.orange, 0.4], [2.3, -1.8, S.navy, 0.5], [-1.5, -2.6, S.light, 0.35], [1.8, 2.5, S.gold, 0.3]]) {
    m.pipe([x0, y, z], [x1, y, z], rad, s);
    for (let x = x0 + 2; x < x1; x += 7) {
      m.box(x, x + 0.5, y - rad - 0.25, y + rad + 0.25, z - rad - 0.25, z + rad + 0.25, S.dark);
      m.beam([x + 0.25, y, z], [x + 0.25, y * 0.3, z * 0.3], 0.25, S.iron);
    }
  }
  // passerella dorsale con ringhiere e luci
  m.box(x0, x1, 4.5, 4.75, -1.5, 1.5, (x, y, z, i, j, k) => (Math.abs(z) > 1.25 ? S.iron : mod(i, 3) === 0 || mod(k, 3) === 0 ? S.slate : null));
  for (const z of [-1.4, 1.4]) {
    for (let x = x0 + 0.2; x < x1; x += 1) m.beam([x, 4.6, z], [x, 5.6, z], 0.25, S.bright);
    m.beam([x0, 5.6, z], [x1, 5.6, z], 0.25, S.bright);
    for (let x = x0 + 5; x < x1; x += 11) m.box(x, x + 0.25, 5.75, 6, z - 0.2, z + 0.2, S.winWarm);
  }
  for (let x = x0 + 0.25; x < x1; x += 3.5) m.beam([x, H, 0], [x, 4.6, 0], 0.5, S.iron);
  // scala laterale
  for (const y of [-0.6, 0.6]) m.beam([x0, y, -4.6], [x1, y, -4.6], 0.25, S.steel);
  for (let x = x0 + 0.2; x < x1; x += 0.75) m.beam([x, -0.6, -4.6], [x, 0.6, -4.6], 0.25, S.steel);
  for (let x = x0 + 0.25; x < x1; x += 3.5) m.beam([x, 0, -4.6], [x, 0, -H], 0.25, S.steel);

  // blocchi di servizio con feritoie, oblo e luci
  const rand = rng(1234);
  for (let x = x0 + 2; x < x1 - 5; x += 4.75) {
    if (rand() < 0.25) continue;
    const face = 1 + Math.floor(rand() * 3); // sotto o ai lati: sopra c'e la passerella
    const len = 1.5 + rand() * 3.5, w = 0.75 + rand() * 1.6, high = 1 + rand() * 1.6;
    const pick = rand();
    const base = pick > 0.72 ? S.gold : pick > 0.4 ? S.white : pick > 0.15 ? S.slate : S.orange;
    const paint = (px, py, pz, i, j, k) => {
      const u = face === 1 ? k : j, v = face === 1 ? j : k;
      if (mod(i, 6) === 0) return S.light;
      if (pick < 0.4 && mod(u, 2) === 0 && mod(i, 12) < 8) return S.black;
      if (pick > 0.4 && pick < 0.72 && mod(i, 3) === 1 && mod(u, 4) === 1) return S.winWarm;
      return hash(i >> 2, u >> 2, v >> 2, 4) > 0.82 ? S.gray : base;
    };
    const lo = 4.1, hi = lo + high;
    if (face === 1) m.box(x, x + len, -hi, -lo, -w, w, paint);
    else if (face === 2) m.box(x, x + len, -w, w, lo, hi, paint);
    else {
      m.box(x, x + len, -w - 1.6, w - 1.6, -hi - 0.8, -lo - 0.8, paint);
      m.beam([x + 0.5, -1.6, -5], [x + 0.5, -1.6, -3.8], 0.5, S.dark);
      m.beam([x + 0.5, -1.6, -3.8], [x + 0.5, -3.9, -3.9], 0.5, S.dark);
    }
    if (rand() < 0.3) {
      const p = face === 1 ? [x + len / 2, -hi - 0.2, 0] : face === 2 ? [x + len / 2, 0, hi + 0.2] : [x + len / 2, -1.6, -hi - 1];
      m.beam(p, p, 0.5, S.beaconWhite);
    }
  }
  // quartetti di propulsori di assetto
  for (const x of [-139.5, -76, -19, 60.5, 98, 131.5]) {
    for (const s of [-1, 1]) {
      m.beam([x, 0, s * 3.9], [x, 0, s * 9.75], 0.75, S.dark);
      m.box(x - 1, x + 1, -1, 1, s * 10.25 - 0.75, s * 10.25 + 0.75, (px, py, pz, i) => (mod(i, 3) ? S.white : S.orange));
      for (const [dx, dy] of [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) {
        m.beam([x + dx * 0.5, dy * 0.5, s * 10.25], [x + dx, dy, s * 10.25], 0.75, S.iron);
        m.beam([x + dx * 1.25, dy * 1.25, s * 10.25], [x + dx * 1.25, dy * 1.25, s * 10.25], 0.5, S.black);
      }
    }
  }
}
