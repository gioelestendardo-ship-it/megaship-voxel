// Anelli abitativi: toro a sezione smussata con ponti finestrati, serre, scudi, raggi con ascensori.
import { C, hash, rng } from '../palette.js';
import { style, VoxelModel } from '../voxel/model.js';
import { S, mod, plating, quilt, lathe, antenna } from './shapes.js';

export const RING = { rIn: 50, rOut: 58, halfWidth: 6, centerRadius: 54, spinMeters: 540 };
const SEG = 24;

export function buildRing(variant) {
  const m = new VoxelModel();
  const { rIn, rOut, halfWidth: W, centerRadius: mid } = RING;
  const accent = variant ? S.navy : S.orange;
  const accentDeep = variant ? S.navyDeep : S.orangeDeep;
  const half = (rOut - rIn) / 2;
  const E = m.res;
  const garden = style('hull', C.garden), gardenDeep = style('hull', C.gardenDeep);

  for (let j = m.lo(-60.5), je = m.hi(60.5); j <= je; j++)
    for (let k = m.lo(-60.5), ke = m.hi(60.5); k <= ke; k++) {
      const y = m.at(j), z = m.at(k);
      const r = Math.hypot(y, z);
      if (r < rIn - 1.5 || r > rOut + 1.6) continue;
      const turn = (Math.atan2(z, y) / (Math.PI * 2) + 1 + (variant ? 0.5 / SEG : 0)) % 1;
      const seg = Math.floor(turn * SEG);
      const f = (turn * SEG) % 1;
      const arc = Math.round(turn * Math.PI * 2 * mid * E); // ascissa lungo l'anello, in voxel
      const joint = f < 0.065 || f > 0.955;
      const module = seg % 4 === 0;
      const dr = r - mid;
      const level = Math.floor(r * E);
      for (let i = m.lo(-7.5), ie = m.hi(7.5); i <= ie; i++) {
        const x = m.at(i), ax = Math.abs(x);
        const bump = module && !joint && f > 0.13 && f < 0.89;
        const limW = W + (bump && Math.abs(dr) < 2.6 ? 1 : 0) - (joint ? 0.5 : 0);
        let limH = half + (bump && ax < 4 ? 1.15 : 0) - (joint ? 0.75 : 0);
        if (!joint && !bump && dr > 0 && Math.abs(ax - 3) < 0.25) limH += 0.25; // rotaie di manutenzione
        const cut = bump ? 1.9 : 1.68;
        const cham = ax / W + Math.abs(dr) / half;
        if (ax > limW || Math.abs(dr) > limH || cham > cut) continue;
        const dSide = limW - ax, dRad = limH - Math.abs(dr), dCham = (cut - cham) * 3.2;
        if (Math.min(dSide, dRad, dCham) > 0.5) { m.put(i, j, k, m.core); continue; }

        const outer = dRad <= 0.3 && dr > 0, inner = dRad <= 0.3 && dr < 0, side = dSide <= 0.3;
        let s;
        if (joint) {
          s = mod(i, 4) === 0 ? S.black : S.dark;
          if (f < 0.012 && ax < 3 && mod(i, 6) === 0) s = S.winCool;
        } else if (side) {
          if (!bump) {
            // otto ponti: una finestra ogni due voxel, a gruppi di cabine accese o spente
            const row = level - 204;
            const windows = r > 51 && r < 57 && f > 0.1 && f < 0.915 && mod(row, 3) === 0;
            if (windows && mod(arc, 2) === 0) {
              const room = hash(arc >> 3, row, x > 0 ? 1 : 2, 60 + variant);
              s = room > 0.2 ? (room > 0.78 ? S.winCool : S.winWarm) : S.winOff;
            } else if (windows) s = S.light;
            else if (mod(arc, 22) === 0) s = S.gray;
            else if (mod(row, 3) === 2) s = S.warm;
            else s = hash(arc >> 4, row >> 1, i, 61) > 0.93 ? S.light : S.white;
          } else {
            const tile = hash(arc >> 3, level >> 3, i, 62);
            s = mod(arc, 8) === 0 || mod(level, 8) === 0 ? S.slate : tile > 0.7 ? S.gray : S.light;
            if (f < 0.19 || f > 0.83) s = mod(level, 5) === 0 ? accentDeep : accent;
            if (Math.abs(r - mid) < 1.2 && f > 0.35 && f < 0.65) s = mod(level, 2) ? S.black : S.steel;
          }
        } else if (inner) {
          if (ax < 3.6 && f > 0.14 && f < 0.86) {
            // serre e piazze viste dai lucernari interni
            if (mod(i, 7) === 0 || mod(arc, 9) === 0) s = S.white;
            else if (seg % 2) {
              const g = hash(arc >> 1, i >> 1, seg, 63);
              s = g > 0.93 ? S.winWarm : g > 0.55 ? garden : g > 0.2 ? gardenDeep : S.glass;
            } else s = hash(arc >> 1, i >> 1, seg, 64) > 0.86 ? S.winWarm : mod(arc + i, 9) < 4 ? S.glass : S.glassDeep;
          } else if (ax < 4.5) s = quilt(arc, i, 6);
          else s = plating(arc, i, 65 + variant, S.white, 6, 17);
        } else if (outer) {
          if (bump) {
            s = mod(arc, 5) < 2 && ax < 3 ? S.black : plating(arc, i, 66, S.light, 8, 12);
            if (f < 0.19 || f > 0.83) s = accent;
          } else if (ax < 0.25) s = mod(arc, 4) === 0 ? S.winCool : S.dark;
          else if (Math.abs(ax - 3) < 0.25) s = mod(arc, 7) === 0 ? S.gold : S.iron;
          else s = plating(arc, i, 67 + variant, S.white, 7, 19);
        } else {
          // smussi: fasce di lamina termica e pannelli
          if (Math.abs(ax - 4.6) < 0.55) s = quilt(arc, level, 5);
          else s = plating(arc, level, 68, S.white, 5, 14);
        }
        m.put(i, j, k, s);
      }
    }

  // apparati sul bordo esterno, antenne, luci
  const rand = rng(900 + variant);
  const at = (a, rad, x) => [x, Math.cos(a) * rad, Math.sin(a) * rad];
  for (let n = 0; n < 150; n++) {
    const a = rand() * Math.PI * 2, x = (rand() - 0.5) * 7.5, size = 0.25 + rand() * 0.8;
    const c = at(a, rOut - 0.7 + size * 0.5, x);
    const look = [S.gray, S.slate, S.white, S.gold, S.iron, accent][Math.floor(rand() * 6)];
    m.box(c[0] - size, c[0] + size * 0.6, c[1] - size * 0.7, c[1] + size * 0.7, c[2] - size * 0.7, c[2] + size * 0.7, look);
  }
  for (let n = 0; n < 16; n++) {
    const a = ((n + 0.5) / 16) * Math.PI * 2;
    const x = n % 2 ? 2 : -2;
    const reach = n % 4 === 0 ? 4.5 : 2.2;
    m.beam(at(a, rOut - 1.5, x), at(a, rOut + reach, x), 0.25, S.bright);
    const tip = at(a, rOut + reach + 0.2, x);
    m.beam(tip, tip, 0.5, n % 2 ? S.beaconRed : S.beaconWhite);
  }

  // quattro raggi: tubi ascensore pressurizzati con costole, finestre, rotaia e cabina
  [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([cy, cz], n) => {
    const fill = (d0, d1, x0, x1, w0, w1, paint) => {
      for (let d = d0 + 0.125; d < d1; d += 0.25)
        for (let x = x0 + 0.125; x < x1; x += 0.25)
          for (let w = w0 + 0.125; w < w1; w += 0.25) {
            const s = paint(d, x, w);
            if (s !== null) m.put(Math.floor(x * E), Math.floor((cy * d - cz * w) * E), Math.floor((cz * d + cy * w) * E), s);
          }
    };
    fill(10, 50.5, -2.75, 2.75, -2.75, 2.75, (d, x, w) => {
      const rho = Math.hypot(x, w);
      const rib = mod(d, 4) < 0.5, band = mod(d, 4) < 1;
      if (rho > (rib ? 2.55 : 2.2)) return null;
      if (rho < 1.7) return m.core;
      if (rib) return S.dark;
      if (band) return quilt(Math.floor(d * E), Math.floor((x + w) * E), 4);
      if (Math.abs(w) < 0.3 && mod(Math.floor(d * E), 3) === 0) return S.winWarm;
      return mod(Math.floor(d * E), 9) === 0 ? S.light : S.white;
    });
    fill(10, 48, -0.5, 0.5, 2, 2.5, (d, x) => (Math.abs(x) > 0.25 ? S.dark : null));
    const car = 17 + n * 7.5;
    fill(car, car + 3, -1.25, 1.25, 2.25, 4, (d, x, w) => (w > 3.75 && Math.abs(x) < 0.8 && Math.abs(d - car - 1.5) < 0.9 ? S.winCool : mod(d - car, 3) < 0.25 ? S.dark : accent));
    fill(45.5, 50.75, -4.5, 4.5, -4.5, 4.5, (d, x, w) => {
      const e = Math.abs(x) + Math.abs(w);
      if (e > 7.2) return null;
      const face = Math.abs(x) > 4.25 || Math.abs(w) > 4.25 || e > 6.7;
      if (d < 46) return quilt(Math.floor(x * E), Math.floor(w * E), 5);
      if (!face) return d < 46.5 ? S.light : m.core;
      if (mod(Math.floor(d * E), 4) === 2 && mod(Math.floor((x + w) * E), 2) === 0) return S.winWarm;
      return d > 49.5 ? S.dark : S.light;
    });
  });
  // tiranti sottili
  for (let n = 0; n < 8; n++) {
    const a = (n / 8) * Math.PI * 2 + Math.PI / 4 + (n % 2 ? 0.12 : -0.12);
    const b = (Math.floor(n / 2) / 4) * Math.PI * 2 + Math.PI / 4;
    for (const side of [-1, 1]) m.beam(at(b, 9.4, side * 6.4), at(a, 51.5, side * 1.8), 0.25, S.steel);
  }

  // mozzo rotante, cavo al centro per il cuscinetto
  lathe(m, -8.5, 8.5, (x) => (Math.abs(x) > 6.5 ? 10 : 11.4), (x, y, z, r, R, i) => {
    const v = Math.round((Math.atan2(z, y) + 4) * R * E);
    if (Math.abs(x) > 8) return quilt(i, v, 5);
    if (Math.abs(Math.abs(x) - 5) < 0.4) return mod(v, 6) === 0 ? S.gold : S.dark;
    if (Math.abs(x) < 0.5) return mod(v, 5) < 3 ? S.winCool : S.dark;
    if (Math.abs(Math.abs(x) - 2.5) < 0.15 && mod(v, 3) === 0) return S.winWarm;
    return plating(i, v, 69, S.light, 8, 6);
  }, { hole: 8, skin: 0.75 });
  for (let n = 0; n < 12; n++) {
    const a = (n / 12) * Math.PI * 2 + 0.26;
    m.beam(at(a, 11.6, -4.5), at(a, 11.6, 4.5), 0.75, n % 3 ? S.gray : S.gold);
    antenna(m, at(a, 9.7, 7.5), at(a, 13.4, 7.5), S.beaconWhite);
  }
  return m;
}

/** Parte fissa del cuscinetto: collare sulla dorsale su cui gira il mozzo. */
export function buildBearing(m, cx) {
  lathe(m, cx - 10, cx + 10, (x) => (Math.abs(x - cx) > 8.75 ? 9 : 7.7), (x, y, z, r, R, i, j, k) => {
    if (Math.abs(x - cx) > 8.75) return quilt(i, j + k, 4);
    return mod(i, 5) === 0 ? S.dark : mod(j + k, 7) === 0 ? S.iron : S.steel;
  }, { hole: 4.7, skin: 3.5 });
}
