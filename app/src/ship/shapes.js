import { C, hash } from '../palette.js';
import { style } from '../voxel/model.js';

const named = (kind, color) => style(kind, color);
/** Stili ricorrenti. */
export const S = {
  white: named('hull', C.ceramic), warm: named('hull', C.ceramicWarm), light: named('hull', C.grayLight),
  gray: named('hull', C.gray), slate: named('hull', C.grayDark), orange: named('hull', C.orange),
  orangeDeep: named('hull', C.orangeDeep), navy: named('hull', C.navy), navyDeep: named('hull', C.navyDeep),
  red: named('hull', C.red), redDeep: named('hull', C.redDeep),
  dark: named('metal', C.anthracite), black: named('metal', C.graphite), steel: named('metal', C.gray),
  iron: named('metal', C.grayDark), bright: named('metal', C.grayLight),
  gold: named('gold', C.gold), goldDeep: named('gold', C.goldDeep),
  winWarm: named('window', C.winWarm), winCool: named('window', C.winCool), winOff: named('glass', C.navyDeep),
  glass: named('glass', C.glass), glassDeep: named('glass', C.glassDeep),
  beaconRed: named('beacon', C.beaconRed), beaconGreen: named('beacon', C.beaconGreen), beaconWhite: named('beacon', C.beaconWhite),
};

export const oct = (y, z) => Math.max(Math.abs(y), Math.abs(z), (Math.abs(y) + Math.abs(z)) / 1.38);
export const mod = (a, n) => ((a % n) + n) % n;

/** Pannellatura a file sfalsate (u, v in voxel): fughe sottili e placche di tono diverso. */
export function plating(u, v, seed = 3, base = S.white, h = 9, w = 15) {
  const row = Math.floor(v / h);
  const shift = Math.floor(hash(row, seed) * w);
  if (mod(v, h) === 0 || mod(u + shift, w) === 0) return S.light;
  const id = hash(Math.floor((u + shift) / w), row, seed);
  if (id > 0.95) return S.gray;
  if (id > 0.82) return S.light;
  if (id > 0.68) return S.warm;
  // botole e prese d'aria dentro alcune placche
  const du = mod(u + shift, w), dv = mod(v, h);
  if (id < 0.07 && du > 3 && du < 9 && dv > 2 && dv < 7) return dv % 2 ? S.slate : S.light;
  if (id > 0.62 && du > 2 && du < 5 && dv > 2 && dv < 5) return S.gray;
  return base;
}

export const quilt = (u, v, n = 6) => (mod(u, n) === 0 || mod(v, n) === 0 ? S.goldDeep : S.gold);

/**
 * Solido di rivoluzione lungo X (da x0 a x1, bordi inclusi). La buccia spessa "skin" viene dipinta,
 * l'interno e pieno. paint(x,y,z,r,R,i,j,k) con y,z relativi all'asse.
 */
export function lathe(m, x0, x1, radius, paint, { cy = 0, cz = 0, metric = Math.hypot, skin = 0.6, hole = 0 } = {}) {
  const rad = (x) => (x < x0 || x > x1 ? -1 : radius(x));
  for (let i = m.lo(x0), ie = m.hi(x1); i <= ie; i++) {
    const x = m.at(i);
    const R = radius(x);
    const inner = Math.min(R, rad(x - skin), rad(x + skin)) - skin;
    for (let j = m.lo(cy - R), je = m.hi(cy + R); j <= je; j++) {
      const y = m.at(j) - cy;
      for (let k = m.lo(cz - R), ke = m.hi(cz + R); k <= ke; k++) {
        const z = m.at(k) - cz;
        const r = metric(y, z);
        if (r > R || r < hole) continue;
        const s = r < inner ? m.core : paint(x, y, z, r, R, i, j, k);
        if (s !== null) m.put(i, j, k, s);
      }
    }
  }
}

/** Piccoli apparati appoggiati su una superficie cilindrica o ottagonale lungo X. */
export function greebles(m, rand, count, x0, x1, radiusAt, { cy = 0, cz = 0, angles = null } = {}) {
  const looks = [S.gray, S.slate, S.light, S.white, S.iron, S.gold, S.orange];
  for (let n = 0; n < count; n++) {
    const x = x0 + rand() * (x1 - x0);
    const a = angles ? angles[Math.floor(rand() * angles.length)] + (rand() - 0.5) * 0.22 : rand() * Math.PI * 2;
    const R = radiusAt(x);
    const cos = Math.cos(a), sin = Math.sin(a);
    const len = 0.5 + rand() * rand() * 2.4, wid = 0.25 + rand() * 1.2, high = 0.25 + rand() * 0.55;
    const look = looks[Math.floor(rand() * rand() * looks.length)];
    const slot = rand() < 0.4;
    const paint = (px, py, pz, i) => (slot && i % 2 ? S.black : look);
    const along = Math.abs(cos) > Math.abs(sin);
    const reach = R * Math.max(Math.abs(cos), Math.abs(sin));
    const sign = Math.sign(along ? cos : sin);
    const out = [Math.min(sign * (reach - 0.6), sign * (reach + high)), Math.max(sign * (reach - 0.6), sign * (reach + high))];
    const t = (along ? sin : cos) * R;
    if (along) m.box(x, x + len, cy + out[0], cy + out[1], cz + t - wid / 2, cz + t + wid / 2, paint);
    else m.box(x, x + len, cy + t - wid / 2, cy + t + wid / 2, cz + out[0], cz + out[1], paint);
  }
}

/** Antenna sottile con traversine e luce in cima. */
export function antenna(m, base, tip, light = S.beaconRed) {
  m.beam(base, tip, 0.25, S.bright);
  for (const u of [0.45, 0.7]) {
    const p = base.map((v, i) => v + (tip[i] - v) * u);
    m.beam([p[0] - 0.9, p[1], p[2]], [p[0] + 0.9, p[1], p[2]], 0.25, S.iron);
  }
  m.beam(tip, tip, 0.5, light);
}
