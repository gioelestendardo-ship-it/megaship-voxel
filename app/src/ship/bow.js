// Prua: scudo anti-micrometeoriti a tre strati, modulo di comando, serbatoi sferici, nodo di attracco.
import { hash, rng } from '../palette.js';
import { S, oct, mod, plating, quilt, lathe, greebles, antenna } from './shapes.js';

export const SHIELD = { tip: 182.5, radius: 42.5 };

/** Distanza dal bordo della cella esagonale e identificativo della cella. */
function hexCell(y, z, s) {
  const q = ((Math.sqrt(3) / 3) * y - z / 3) / s;
  const r = ((2 / 3) * z) / s;
  let a = Math.round(q);
  let c = Math.round(r);
  const b = Math.round(-q - r);
  const da = Math.abs(a - q), db = Math.abs(b + q + r), dc = Math.abs(c - r);
  if (da > db && da > dc) a = -b - c;
  else if (db <= dc) c = -a - b;
  const ly = y - s * Math.sqrt(3) * (a + c / 2), lz = z - s * 1.5 * c;
  const d = Math.max(Math.abs(ly), Math.abs(0.5 * ly + 0.866 * lz), Math.abs(0.5 * ly - 0.866 * lz));
  return { edge: s * 0.866 - d, a, c };
}

export function buildShield(m) {
  const R = SHIELD.radius;
  const rand = rng(2024);
  const pits = Array.from({ length: 110 }, () => ({ y: (rand() - 0.5) * 78, z: (rand() - 0.5) * 78, r: 0.25 + rand() * rand() * 0.9 }));
  const front = (r) => SHIELD.tip - Math.round(((r * r) / 330) * 4) / 4;
  const E = m.res;

  // strato 1: piastrelle ceramiche esagonali, guide radiali, fascia di segnalazione, crateri da impatto
  for (let j = m.lo(-R), je = m.hi(R); j <= je; j++)
    for (let k = m.lo(-R), ke = m.hi(R); k <= ke; k++) {
      const y = m.at(j), z = m.at(k);
      const o = oct(y, z);
      if (o > R) continue;
      const r = Math.hypot(y, z);
      const ang = Math.atan2(z, y) + Math.PI;
      let top = front(r);
      const cell = hexCell(y, z, 2.3);
      const id = hash(cell.a, cell.c, 0, 5);
      let s = id > 0.93 ? S.gray : id > 0.78 ? S.light : id > 0.62 ? S.warm : S.white;
      if (id < 0.018) s = S.gold;
      if (cell.edge < 0.17) { s = S.light; top -= 0.25; }
      else if (cell.edge < 0.75 && cell.edge > 0.5 && id > 0.45 && id < 0.52) s = S.slate;
      const spoke = Math.abs((((ang / (Math.PI * 2)) * 16) % 1) - 0.5);
      if (r > 7 && (0.5 - spoke) * ((r * Math.PI * 2) / 16) < 0.35) { s = mod(Math.floor(r * E), 9) < 2 ? S.slate : S.gray; top = front(r) + 0.25; }
      if (r >= 28.6 && r < 31.4) {
        s = mod(Math.floor((ang * 30 + r) * E * 0.5), 14) < 7 ? S.orange : S.white;
        if (r < 29 || r >= 31) s = S.dark;
        top = front(r) + 0.25;
      }
      if ((r >= 15 && r < 15.6) || (r >= 38 && r < 38.5)) { s = S.slate; top = front(r) + 0.25; }
      if (r < 5.4) { s = r < 1 ? S.black : mod(Math.floor(r * E), 5) === 0 ? S.dark : quilt(j, k, 5); top = SHIELD.tip - (r < 3 ? 0 : 0.25); }
      if (o > R - 1.5) {
        s = o > R - 0.5 ? S.dark : S.iron;
        if (o <= R - 0.75 && mod(Math.floor(ang * R * E), 17) < 2) s = S.winCool;
      }
      for (const p of pits) {
        const d = Math.hypot(y - p.y, z - p.z);
        if (r > 6 && d < p.r) { s = d < p.r * 0.55 ? S.black : S.gray; top -= d < p.r * 0.55 ? 0.5 : 0.25; break; }
      }
      top = Math.min(SHIELD.tip, top);
      for (let i = m.hi(top), n = 0; n < 5; n++, i--) m.put(i, j, k, n === 0 ? s : n === 4 ? S.dark : S.light);
    }

  // strato 2: grigliato di travi con controventi
  for (let j = m.lo(-38), je = m.hi(38); j <= je; j++)
    for (let k = m.lo(-38), ke = m.hi(38); k <= ke; k++) {
      const y = m.at(j), z = m.at(k);
      const o = oct(y, z);
      if (o > 38) continue;
      const a = mod(y, 3.5), b = mod(z, 3.5);
      if (o > 36) for (let i = m.lo(170.5), ie = m.hi(172.5); i <= ie; i++) m.put(i, j, k, mod(j + k, 11) === 0 ? S.gold : i % 3 === 0 ? S.dark : S.bright);
      else if (a < 0.6 || b < 0.6) for (let i = m.lo(170.75), ie = m.hi(172.25); i <= ie; i++) m.put(i, j, k, a < 0.6 && b < 0.6 ? S.gold : S.bright);
      else if (Math.abs(a - b) < 0.2 || Math.abs(a + b - 3.5) < 0.2) m.put(m.lo(171.25), j, k, S.steel);
    }

  // strato 3: lamina d'oro trapuntata dentro telai strutturali
  for (let j = m.lo(-33), je = m.hi(33); j <= je; j++)
    for (let k = m.lo(-33), ke = m.hi(33); k <= ke; k++) {
      const y = m.at(j), z = m.at(k);
      const o = oct(y, z);
      if (o > 33) continue;
      const r = Math.hypot(y, z);
      const frame = o > 31.4 || Math.abs(y) < 0.6 || Math.abs(z) < 0.6 || Math.abs(Math.abs(y) - Math.abs(z)) < 0.6 || Math.abs(r - 18) < 0.55 || Math.abs(r - 8) < 0.4;
      for (let i = m.lo(frame ? 164.5 : 165), ie = m.hi(frame ? 166.5 : 166); i <= ie; i++)
        m.put(i, j, k, frame ? (mod(j + k, 7) === 0 && i % 4 === 0 ? S.bright : S.dark) : quilt(j, k, 10));
    }

  // montanti, controventi incrociati e nodi fra gli strati
  for (const [rad, count] of [[34, 16], [24, 8], [13, 8]]) {
    const pts = Array.from({ length: count }, (_, n) => {
      const a = (n / count) * Math.PI * 2 + 0.07;
      return [Math.cos(a) * rad, Math.sin(a) * rad];
    });
    pts.forEach(([y, z], n) => {
      const end = front(rad) - 1;
      m.beam([166, y, z], [end, y, z], 0.75, S.dark);
      m.box(170.25, 172.75, y - 0.75, y + 0.75, z - 0.75, z + 0.75, S.iron);
      const [py, pz] = pts[(n + 1) % count];
      m.beam([166.5, y, z], [170.5, py, pz], 0.25, S.steel);
      m.beam([172.5, y, z], [end - 0.5, py, pz], 0.25, S.steel);
    });
  }

  // cono posteriore a traliccio verso la dorsale, con ordini di anelli
  const ringAt = (x) => 9 + ((x - 151) / 13.5) * 19.5;
  for (let n = 0; n < 8; n++) {
    const a = (n / 8) * Math.PI * 2 + Math.PI / 8;
    const b = a + Math.PI / 4;
    const p = (x, t) => [x, Math.cos(t) * ringAt(x), Math.sin(t) * ringAt(x)];
    m.beam(p(164.7, a), p(151, a), 1.25, S.dark);
    for (const [x0, x1] of [[164.7, 160], [160, 155.5], [155.5, 151]]) {
      m.beam(p(x0, a), p(x1, b), 0.25, S.steel);
      m.beam(p(x0, b), p(x1, a), 0.25, S.steel);
      m.beam(p(x0, a), p(x0, b), 0.5, S.iron);
      const [, py, pz] = p(x0, a);
      m.box(x0 - 0.6, x0 + 0.4, py - 0.8, py + 0.8, pz - 0.8, pz + 0.8, S.gray);
    }
  }
  for (const [y, z, light] of [[0, 42.75, S.beaconGreen], [0, -42.75, S.beaconRed], [42.75, 0, S.beaconWhite], [-42.75, 0, S.beaconWhite]])
    m.box(176.5, 177.5, y - 0.4, y + 0.4, z - 0.4, z + 0.4, light);
}

export function buildCommand(m) {
  const rand = rng(31);
  const radius = (x) => (x < 136.5 ? 9 : x < 139.5 ? 11 : x <= 148.5 ? 13 : x <= 151.5 ? 11 : 9);
  lathe(m, 133.5, 153.5, radius, (x, y, z, r, R, i, j, k) => {
    if (x < 134.25 || x > 152.75) return mod(j, 5) === 0 || mod(k, 5) === 0 ? S.iron : S.dark;
    const diag = (Math.abs(y) + Math.abs(z)) / 1.38 >= Math.max(Math.abs(y), Math.abs(z));
    const yFace = Math.abs(y) > Math.abs(z);
    const v = diag ? j * Math.sign(z || 1) * Math.sign(y || 1) : yFace ? k : j;
    const t = Math.abs(diag ? Math.abs(y) - Math.abs(z) : yFace ? z : y);
    if (Math.abs(x - 139) < 0.55 || Math.abs(x - 149) < 0.55) return mod(v, 8) === 0 ? S.orangeDeep : S.orange;
    if (Math.abs(x - 140) < 0.15 || Math.abs(x - 148) < 0.15) return S.white;
    // ponti abitati: file di finestre da un voxel
    const deck = (x > 140.4 && x < 147.7) || (x > 149.8 && x < 151.3) || (x > 135 && x < 136.3);
    if (deck && t < R * 0.36) {
      if (mod(i, 4) === 1) {
        if (mod(v, 2) === 0) return hash(i, v >> 3, yFace ? 1 : 2, 8) > 0.24 ? (hash(v >> 2, i, 0, 9) > 0.25 ? S.winWarm : S.winCool) : S.winOff;
        return S.light;
      }
      return mod(v, 12) === 0 ? S.gray : S.white;
    }
    return plating(i, v, 17, S.white, 8, 13);
  }, { metric: oct });
  greebles(m, rand, 130, 134.5, 150.5, radius, { angles: [0.39, 1.18, 1.96, 2.75, 3.53, 4.32, 5.11, 5.89] });
  for (const x of [136.4, 151.4]) lathe(m, x - 0.25, x + 0.25, () => 12, (a, y, z, r, R, i, j, k) => (r > R - 0.6 ? (mod(j + k, 6) === 0 ? S.gold : S.dark) : null), { metric: oct, hole: 9 });

  // sovrastruttura: ponte di comando a gradoni con vetrate
  m.box(138, 151, 12.75, 15.5, -7.5, 7.5, (x, y, z, i, j, k) => {
    if (y > 15.25) return mod(i, 6) === 0 || mod(k, 6) === 0 ? S.light : S.white;
    const side = Math.abs(z) > 7.25 || x > 150.75 || x < 138.25;
    if (side && y > 14 && y < 14.5) return mod(i + k, 2) === 0 ? S.winWarm : S.winOff;
    return plating(i + k, j, 5, S.white, 6, 11);
  });
  m.box(139.5, 151, 15.5, 18.5, -5.5, 5.5, (x, y, z, i, j, k) => {
    const side = Math.abs(z) > 5.25 || x > 150.75;
    if (side && y > 16.5 && y < 17.75) return mod(i + k, 5) === 0 ? S.dark : S.winCool;
    if (y > 18.25) return mod(i, 5) === 0 || mod(k, 5) === 0 ? S.gray : S.light;
    return plating(i + k, j, 6, S.white, 5, 9);
  });
  m.box(141, 149, 18.5, 19.25, -3.5, 3.5, (x, y, z, i) => (mod(i, 3) === 0 ? S.gray : S.light));
  m.ball(143.5, 20, -2.25, 1.25, (x, y, z, i, j) => (mod(j, 3) === 0 ? S.light : S.white));
  m.ball(147.5, 19.75, 2, 0.9, (x, y, z, i, j, k) => quilt(i, k, 3));
  m.box(140, 140.5, 19, 23, -3, 3, (x, y, z, i, j, k) => (mod(j, 3) === 0 || mod(k, 3) === 0 ? S.dark : S.navy));
  for (const z of [-2.5, 2.5]) m.beam([140.25, 18.25, z], [140.25, 19.5, z], 0.5, S.dark);
  antenna(m, [142, 19, 2.5], [142, 33, 2.5]);
  antenna(m, [146, 19, -3], [146, 27.5, -3], S.beaconWhite);
  antenna(m, [149.5, 18.5, 0], [149.5, 23.5, 0], S.beaconGreen);
  for (const z of [-7.25, 7.25]) {
    for (let x = 138.25; x <= 151; x += 1) m.beam([x, 15.5, z], [x, 16.4, z], 0.25, S.bright);
    m.beam([138.25, 16.4, z], [150.75, 16.4, z], 0.25, S.bright);
  }

  // baia sensori sotto la pancia
  m.box(139, 149.5, -16, -12.5, -5.5, 5.5, (x, y, z, i, j) => (mod(i, 4) === 0 ? S.black : mod(j, 6) === 0 || Math.abs(z) > 5.25 ? S.slate : S.iron));
  for (let n = 0; n < 7; n++) {
    const x = 140 + n * 1.35, z = ((n % 3) - 1) * 3.2;
    m.pipe([x, -16, z], [x, -17.2 - (n % 2), z], 0.45, n % 2 ? S.gold : S.light);
    m.box(x - 0.2, x + 0.2, -18 - (n % 2), -17.3 - (n % 2), z - 0.2, z + 0.2, S.winCool);
  }

  // grande parabola ad alto guadagno
  const dish = (r) => 24.5 + (r * r) / 21;
  for (let i = m.lo(118), ie = m.hi(140); i <= ie; i++)
    for (let k = m.lo(-11), ke = m.hi(11); k <= ke; k++) {
      const dx = m.at(i) - 129, z = m.at(k);
      const r = Math.hypot(dx, z);
      if (r > 11) continue;
      const j = Math.floor(dish(r) * m.res);
      const rib = Math.abs((((Math.atan2(z, dx) / Math.PI) * 8 + 16.5) % 1) - 0.5) * r * 0.39 < 0.14;
      m.put(i, j, k, r > 10.4 ? S.white : rib ? S.dark : mod(Math.floor(r * m.res), 11) === 0 ? S.goldDeep : S.gold);
      m.put(i, j - 1, k, r > 10.4 ? S.light : S.gray);
      m.put(i, j - 2, k, rib ? S.dark : S.slate);
    }
  m.beam([129, 8, 0], [129, 24.5, 0], 1.25, S.dark);
  for (const [dx, dz] of [[7, 0], [-7, 0], [0, 7], [0, -7]]) {
    m.beam([129, 17, 0], [129 + dx, dish(7) - 0.5, dz], 0.5, S.steel);
    m.beam([129 + dx * 1.35, dish(9.4), dz * 1.35], [129, 35.5, 0], 0.25, S.bright);
    m.beam([129 + dx * 0.55, 10, dz * 0.55], [129, 17, 0], 0.25, S.iron);
  }
  m.box(128.25, 129.75, 35, 36.75, -0.75, 0.75, (x, y, z, i, j) => quilt(i, j, 3));
  m.box(128.75, 129.25, 36.75, 37.5, -0.25, 0.25, S.beaconWhite);

  // bracci sensori a traliccio con pannelli in punta
  for (const s of [-1, 1]) {
    for (const [a, b] of [[[142, 1, s * 12], [132.5, 1, s * 33]], [[142, -1, s * 12], [132.5, -1, s * 33]], [[136, 0, s * 8], [131.5, 0, s * 33]]]) m.beam(a, b, 0.5, S.dark);
    for (let n = 0; n < 9; n++) {
      const u = n / 9;
      const p = [142 - 9.5 * u, 1, s * (12 + 21 * u)];
      const q = [136 - 4.5 * u, 0, s * (8 + 25 * u)];
      m.beam(p, [p[0], -1, p[2]], 0.25, S.steel);
      m.beam(p, q, 0.25, S.steel);
    }
    const z = s * 34.5;
    m.box(129.5, 134.5, -2.5, 2.5, z - 1.75, z + 1.75, (x, y, a, i, j, k) => {
      if (x > 134.25) return mod(j, 4) === 0 || mod(k, 4) === 0 ? S.dark : S.gold;
      if (Math.abs(y) > 2.25 && mod(i, 5) < 2) return S.winCool;
      return plating(i + k, j, 23, S.white, 6, 8);
    });
    m.ball(135, 1, z, 0.8, () => S.winCool);
    antenna(m, [132, 2.5, z], [132, 6.5, z], s > 0 ? S.beaconGreen : S.beaconRed);
  }
}

export function buildForwardTanks(m) {
  const centers = [[13, 0], [-13, 0], [0, 13], [0, -13]];
  const R = 8.4;
  for (const cx of [104, 121]) {
    for (const [cy, cz] of centers) {
      m.ball(cx, cy, cz, R, (x, y, z, i) => {
        const dx = x - cx;
        const phi = Math.atan2(y - cy, z - cz);
        const v = Math.round(phi * R * m.res);
        if (Math.abs(dx) < 0.3) return S.dark;
        if (Math.abs(dx) < 2.2) return quilt(i, v, 7);
        if (Math.abs(dx) < 2.6) return mod(v, 3) === 0 ? S.dark : S.steel;
        if (Math.abs(dx) > 6.9) return Math.abs(Math.abs(dx) - 7.5) < 0.15 ? S.white : mod(v, 9) === 0 ? S.orangeDeep : S.orange;
        if (mod(v, 26) === 0 || Math.abs(Math.abs(dx) - 4.6) < 0.15) return S.light;
        const panel = hash(Math.floor(v / 26), Math.floor(dx / 2.3), cy * 3 + cz, 12);
        return panel > 0.86 ? S.light : panel > 0.72 ? S.warm : S.white;
      });
      const uy = Math.sign(cy), uz = Math.sign(cz);
      // boccaporto esterno, scala meridiana e condotte
      m.pipe([cx + 4.4, cy + uy * 6.4, cz + uz * 6.4], [cx + 4.4, cy + uy * 7.9, cz + uz * 7.9], 1.2, (x, y, z, i) => (i % 3 ? S.steel : S.dark));
      for (const side of [-0.6, 0.6]) {
        let prev = null;
        for (let a = -1.15; a <= 1.16; a += 0.115) {
          const p = [cx + Math.sin(a) * (R + 0.2), cy + uy * Math.cos(a) * (R + 0.2) + (uy ? 0 : side), cz + uz * Math.cos(a) * (R + 0.2) + (uz ? 0 : side)];
          if (prev) m.beam(prev, p, 0.25, S.bright);
          prev = p;
        }
      }
      m.beam([cx, 0, 0], [cx, cy * 0.5, cz * 0.5], 1.5, S.dark);
      m.pipe([cx + 8, cy, cz], [cx + 8.4, cy * 0.2, cz * 0.2], 0.45, S.steel);
      m.pipe([cx - 8, cy * 0.9, cz * 0.9], [cx - 8.4, cy * 0.2, cz * 0.2], 0.35, S.orange);
      m.ball(cx + 8.4, cy, cz, 0.9, () => S.gold);
      m.beam([cx + 8.4, cy * 0.2, cz * 0.2], [cx + 8.4, 0, 0], 0.5, S.dark);
      m.beam([cx - 8.4, cy * 0.2, cz * 0.2], [cx - 8.4, 0, 0], 0.5, S.dark);
    }
    lathe(m, cx - 1.5, cx + 1.5, () => 6, (x, y, z, r, rr, i) => (r > rr - 0.75 ? (i % 4 === 0 ? S.gold : S.steel) : null), { metric: oct, hole: 4 });
  }
  for (const x of [95.5, 112.5, 129.75]) {
    lathe(m, x - 0.5, x + 0.5, () => 22.4, (a, y, z, r, rr, i, j, k) => (mod(j + k, 13) < 2 ? S.gold : S.dark), { metric: oct, hole: 21 });
    if (x === 112.5) for (const [cy, cz] of centers) m.beam([x, cy * 0.3, cz * 0.3], [x, cy * 1.65, cz * 1.65], 0.75, S.dark);
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) m.beam([x, sy * 3.9, sz * 3.9], [x, sy * 15.4, sz * 15.4], 0.75, S.iron);
  }
  for (const sy of [-1, 1])
    for (const sz of [-1, 1]) {
      m.beam([95.5, sy * 15.2, sz * 15.2], [129.75, sy * 15.2, sz * 15.2], 0.75, S.dark);
      m.pipe([96, sy * 14.5, sz * 14.5], [129, sy * 14.5, sz * 14.5], 0.35, sy * sz > 0 ? S.orange : S.navy);
      for (let x = 97; x < 128; x += 4) m.beam([x, sy * 15.2, sz * 15.2], [x + 4, sy * 11, sz * 11], 0.25, S.steel);
      for (let x = 97; x < 128; x += 4) m.beam([x + 4, sy * 11, sz * 11], [x + 4, sy * 15.2, sz * 15.2], 0.25, S.iron);
      for (let x = 100; x < 129; x += 8) m.box(x, x + 0.5, sy * 15.8 - 0.35, sy * 15.8 + 0.35, sz * 15.8 - 0.35, sz * 15.8 + 0.35, S.beaconWhite);
    }
}

/** Piccola navetta di servizio (circa 70 m) agganciata a un portello. */
function shuttle(m, [x, y, z], up) {
  lathe(m, x - 3.5, x + 3, (u) => (u > x + 1 ? 1.7 - (u - x - 1) * 0.6 : 1.7), (a, py, pz, r, R, i) => {
    if (a > x + 1.4 && a < x + 2.2) return S.winCool;
    if (a < x - 3) return S.dark;
    return mod(i, 7) === 0 ? S.light : mod(i, 29) < 4 ? S.orange : S.white;
  }, { cy: y, cz: z });
  m.box(x - 3, x - 1, y - 0.25, y + 0.25, z - 3.4, z + 3.4, (a, b, pz, i) => (Math.abs(pz - z) > 3 ? S.orange : i % 3 ? S.white : S.light));
  m.box(x - 3, x - 1.75, y + Math.min(0, up * 2.9), y + Math.max(0, up * 2.9), z - 0.25, z + 0.25, S.slate);
  m.box(x - 4, x - 3.5, y - 0.8, y + 0.8, z - 0.8, z + 0.8, S.winCool);
}

export function buildDock(m) {
  const radius = (x) => (x < 83.5 || x > 93.5 ? 7 : 10);
  lathe(m, 82.5, 94.5, radius, (x, y, z, r, R, i, j, k) => {
    const diag = (Math.abs(y) + Math.abs(z)) / 1.38 >= Math.max(Math.abs(y), Math.abs(z));
    const v = diag ? j : Math.abs(y) > Math.abs(z) ? k : j;
    if (Math.abs(x - 86) < 0.55 || Math.abs(x - 91) < 0.55) return mod(v, 6) === 0 ? S.gold : S.dark;
    if (diag && x > 86.7 && x < 90.3 && mod(i, 3) === 0) return mod(v, 2) === 0 ? S.winWarm : S.winOff;
    return plating(i, v, 41, S.light, 7, 11);
  }, { metric: oct });
  greebles(m, rng(88), 60, 83, 92, radius, { angles: [0.79, 2.36, 3.93, 5.5] });
  for (const [ay, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    // portello: collare, flangia e boccaporto lungo l'asse radiale
    for (let d = 9.625; d < 15; d += 0.25)
      for (let a = -3.625; a < 3.7; a += 0.25)
        for (let b = -3.625; b < 3.7; b += 0.25) {
          const rho = Math.hypot(a, b);
          let s = null;
          if (d > 13.5) s = rho >= 2 && rho <= 3.6 ? (mod(Math.floor(Math.atan2(b, a) * 5), 2) ? S.orange : S.white) : null;
          else if (rho <= 3.2 && rho >= 2.2) s = mod(Math.floor(d * 4), 6) === 0 ? S.dark : S.steel;
          if (s === null && rho < 2.2 && d > 13 && d < 13.5) s = rho < 0.9 ? S.winCool : Math.abs(a) < 0.2 || Math.abs(b) < 0.2 ? S.light : S.black;
          if (s === null && rho < 2.25 && d > 13 && d < 13.5) s = S.dark;
          if (s !== null) m.put(Math.floor((88.5 + a) * 4), Math.floor((ay * d + az * b) * 4), Math.floor((az * d + ay * b) * 4), s);
        }
    for (const t of [-1, 1]) m.beam([88.5 + t * 2.7, ay * 14.8, az * 14.8], [88.5 + t * 2, ay * 16, az * 16], 0.5, S.gold);
    m.box(91.25, 92.25, ay * 14.5 - 0.4, ay * 14.5 + 0.4, az * 14.5 - 0.4, az * 14.5 + 0.4, S.beaconGreen);
  }
  // due navette agganciate: sul portello di dritta e sotto la pancia
  m.box(87.5, 89.5, -1, 1, 12.75, 17, S.dark);
  shuttle(m, [88.5, 0, 18.2], 1);
  m.box(87.5, 89.5, -17, -12.75, -1, 1, S.dark);
  shuttle(m, [89.5, -18.2, 0], -1);
}
