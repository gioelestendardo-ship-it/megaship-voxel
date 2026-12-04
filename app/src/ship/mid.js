// Sezione centrale: moduli cargo a rastrelliera con gru, e serbatoi di propellente.
import { hash, rng } from '../palette.js';
import { S, oct, mod, quilt, lathe, antenna } from './shapes.js';

const FACES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Un container 80 x 40 x 42 m: pareti ondulate, spigoli, portelloni, targa con matricola. */
function container(m, x0, fy, fz, r0, lateral, main, deep, id) {
  const W = 2.1;
  const kind = main === S.gold;
  for (let u = 0.125; u < 8; u += 0.25)
    for (let r = 0.125; r < 4; r += 0.25)
      for (let w = -W + 0.075; w < W; w += 0.25) {
        const du = Math.min(u, 8 - u), dr = Math.min(r, 4 - r), dw = Math.min(w + W, W - w);
        const iu = Math.floor(u * 4), ir = Math.floor(r * 4), iw = Math.floor((w + W) * 4);
        const near = (du < 0.3) + (dr < 0.3) + (dw < 0.3);
        let s;
        if (Math.min(du, dr, dw) >= 0.5) s = m.core;
        else if (near >= 2) s = du < 0.55 && dr < 0.55 && dw < 0.55 ? S.bright : S.dark;
        else if (du < 0.3) {
          // portelloni di testa con barre di chiusura
          s = mod(iw, 4) === 1 ? S.steel : Math.abs(w) < 0.15 ? S.black : mod(ir, 7) === 3 && mod(iw, 4) === 2 ? S.orange : deep;
        } else if (dr < 0.3 || dw < 0.3) {
          // pareti ondulate: una scanalatura ogni tre voxel
          if (mod(iu, 3) === 0) continue;
          s = kind ? quilt(iu, ir + iw, 7) : mod(iu, 12) === 6 ? deep : main;
          if (r > 3.7 && u > 1.2 && u < 4.2 && Math.abs(w) < 1.1) s = hash(iu >> 1, iw >> 1, id, 51) > 0.55 ? S.white : S.black;
          if (dw < 0.3 && r > 2.9 && r < 3.4) s = S.white;
        } else s = kind ? S.goldDeep : deep;
        const radial = r0 + r, side = lateral + w;
        const p = fy ? [x0 + u, fy * radial, side] : [x0 + u, side, fz * radial];
        m.put(Math.floor(p[0] * 4), Math.floor(p[1] * 4), Math.floor(p[2] * 4), s);
      }
}

export function buildCargo(m) {
  const rand = rng(777);
  const looks = [[S.white, S.light], [S.light, S.gray], [S.orange, S.orangeDeep], [S.gold, S.goldDeep], [S.navy, S.navyDeep], [S.red, S.redDeep]];
  const pickLook = (v) => looks[v < 0.3 ? 0 : v < 0.5 ? 1 : v < 0.7 ? 2 : v < 0.82 ? 3 : v < 0.93 ? 4 : 5];
  const point = (x, fy, fz, radial, side) => (fy ? [x, fy * radial, side] : [x, side, fz * radial]);
  let id = 0;
  for (const x0 of [11.75, 20.75, 29.75, 38.75, 47.75]) {
    for (const [fy, fz] of FACES) {
      for (const lateral of [-4.75, 0, 4.75]) {
        let below = true;
        [7, 12, 17].forEach((radial, layer) => {
          const roll = rand(), color = rand();
          id++;
          // un container esiste solo se sotto ce n'e un altro: niente pezzi sospesi
          if (!below || roll < [0.07, 0.32, 0.72][layer]) { below = false; return; }
          const [main, deep] = pickLook(color);
          container(m, x0, fy, fz, radial, lateral, main, deep, id);
          const from = layer === 0 ? 4 : radial - 1.2;
          for (const u of [0.75, 7.25]) for (const w of [-1.4, 1.4]) m.beam(point(x0 + u, fy, fz, from, lateral + w), point(x0 + u, fy, fz, radial + 0.2, lateral + w), 0.5, S.iron);
        });
      }
    }
  }
  // rastrelliere: montanti fra le file, correnti longitudinali, controventi
  for (const x of [11.25, 20.25, 29.25, 38.25, 47.25, 56.25]) {
    const end = x < 12 || x > 56;
    const reach = end ? 18 : 15.5;
    for (const [fy, fz] of FACES) {
      for (const side of [-7.15, -2.4, 2.4, 7.15]) m.beam(point(x, fy, fz, 3.9, side), point(x, fy, fz, reach, side), 0.5, S.dark);
      for (const radial of end ? [6, 11.5, 16.5, 18] : [6, 11.5]) m.beam(point(x, fy, fz, radial, -7.15), point(x, fy, fz, radial, 7.15), 0.5, radial === 18 ? S.orange : S.dark);
      m.beam(point(x, fy, fz, 6, -7.15), point(x, fy, fz, 11.5, -2.4), 0.25, S.steel);
      m.beam(point(x, fy, fz, 6, 7.15), point(x, fy, fz, 11.5, 2.4), 0.25, S.steel);
    }
  }
  for (const [fy, fz] of FACES) for (const side of [-7.15, 7.15]) {
    m.beam(point(11.25, fy, fz, 6, side), point(56.25, fy, fz, 6, side), 0.5, S.iron);
    for (let x = 13; x < 56; x += 4.5) m.beam(point(x, fy, fz, 6, side), point(x, fy, fz, 3.9, side * 0.55), 0.25, S.steel);
  }
  // gru a portale sul dorso con carrello e pinza
  for (const z of [-5, 5]) {
    m.beam([11.25, 22.5, z], [56.25, 22.5, z], 0.75, S.orange);
    for (const x of [11.25, 56.25]) m.beam([x, 18, z], [x, 22.5, z], 0.75, S.dark);
  }
  m.box(31.5, 35, 22.75, 24.25, -6, 6, (x, y, z, i, j, k) => (mod(k, 6) === 0 ? S.black : mod(i, 5) === 0 ? S.orangeDeep : S.orange));
  m.beam([33.25, 22.5, 0], [33.25, 18.5, 0], 0.5, S.steel);
  for (const [dx, dz] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) m.beam([33.25, 18.5, 0], [33.25 + dx, 16.9, dz], 0.5, S.gold);
  antenna(m, [11.25, 18, 0], [11.25, 21.5, 0], S.beaconRed);
  antenna(m, [56.25, -18, 0], [56.25, -21.5, 0], S.beaconWhite);
}

export function buildTanks(m) {
  const centers = [[15, 0], [-15, 0], [0, 15], [0, -15]];
  const x0 = -71.5, x1 = -22.5;
  const radius = (x) => {
    const cap = 7;
    const d = Math.min(x - x0, x1 - x);
    return d >= cap ? 10 : 10 * Math.sqrt(Math.max(0.1, 1 - Math.pow((cap - d) / (cap + 0.6), 2)));
  };
  for (const [cy, cz] of centers) {
    lathe(m, x0, x1, radius, (x, y, z, r, R, i) => {
      const v = Math.round((Math.atan2(y, z) + 4) * 10 * m.res);
      const band = [-60, -47, -34].find((b) => Math.abs(x - b) < 2.3);
      if (band !== undefined) {
        const d = Math.abs(x - band);
        if (d < 0.35) return S.dark;
        if (d < 1.75) return quilt(i, v, 8);
        return mod(v, 3) === 0 ? S.black : S.steel;
      }
      if (Math.abs(x + 65.5) < 0.5 || Math.abs(x + 28.75) < 0.5) return mod(v, 7) === 0 ? S.iron : S.slate;
      if (x > -26 || x < -68) return Math.abs(x + 25.2) < 0.15 || Math.abs(x + 68.8) < 0.15 ? S.white : mod(v, 11) === 0 ? S.orangeDeep : S.orange;
      if (x > -28.2 && x < -27) return mod(v + i, 8) < 4 ? S.orange : S.black;
      if (mod(i, 21) === 0 || mod(v, 31) === 0) return S.light;
      const panel = hash(Math.floor(i / 21), Math.floor(v / 31), cy * 3 + cz, 15);
      if (panel < 0.04 && mod(i, 21) > 5 && mod(i, 21) < 14 && mod(v, 31) > 8 && mod(v, 31) < 20) return mod(v, 2) ? S.slate : S.light;
      return panel > 0.86 ? S.light : panel > 0.72 ? S.warm : S.white;
    }, { cy, cz });
    // sul lato esterno: due condotte, scala e collari
    const uy = Math.sign(cy), uz = Math.sign(cz);
    const out = (x, d, side) => [x, cy + uy * d + (uy ? 0 : side), cz + uz * d + (uz ? 0 : side)];
    for (const side of [-1.7, 1.7]) m.pipe(out(-66, 10.15, side), out(-28, 10.15, side), 0.4, side > 0 ? S.steel : S.orange);
    for (const side of [-0.55, 0.55]) m.beam(out(-65, 10.35, side), out(-29, 10.35, side), 0.25, S.bright);
    for (let x = -65; x < -29; x += 0.75) m.beam(out(x, 10.35, -0.55), out(x, 10.35, 0.55), 0.25, S.bright);
    for (let x = -64; x < -29; x += 4.5) m.beam(out(x, 9.6, 0), out(x, 10.35, 0), 0.5, S.dark);
    for (let x = -63; x < -29; x += 9) m.box(...[x, x + 1.5], ...[out(x, 10.2, 0)[1] - 1, out(x, 10.2, 0)[1] + 1], ...[out(x, 10.2, 0)[2] - 1, out(x, 10.2, 0)[2] + 1], (a, b, c, i) => (mod(i, 2) ? S.slate : S.gold));
    for (const x of [-60, -47, -34]) m.beam([x, 0, 0], [x, cy * 0.4, cz * 0.4], 1.5, S.dark);
  }
  for (const x of [-34, -47, -60])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        m.ball(x, sy * 13, sz * 13, 3.5, (a, b, c, i, j, k) => (Math.abs(a - x) < 0.35 ? S.dark : Math.abs(Math.abs(a - x) - 2.2) < 0.15 ? S.goldDeep : quilt(i, j + k, 6)));
        m.beam([x, sy * 3.9, sz * 3.9], [x, sy * 11, sz * 11], 0.75, S.steel);
        m.pipe([x + 3.4, sy * 13, sz * 13], [x + 5, sy * 3.9, sz * 3.9], 0.3, S.navy);
      }
  // anelli di contenimento alle estremita
  for (const x of [-73, -21]) {
    lathe(m, x - 0.5, x + 0.5, () => 24, (a, y, z, r, R, i, j, k) => (mod(j + k, 14) < 2 ? S.orange : S.dark), { metric: oct, hole: 22.5 });
    for (const [cy, cz] of centers) {
      m.beam([x, cy * 0.26, cz * 0.26], [x, cy * 1.52, cz * 1.52], 0.75, S.steel);
      m.beam([x, cy, cz], [x < -50 ? x + 2 : x - 2, cy, cz], 1.5, S.dark);
    }
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) m.beam([x, sy * 3.9, sz * 3.9], [x, sy * 16.6, sz * 16.6], 0.75, S.dark);
    for (const [y, z] of [[24.2, 0], [-24.2, 0], [0, 24.2], [0, -24.2]]) m.box(x - 0.4, x + 0.4, y - 0.4, y + 0.4, z - 0.4, z + 0.4, S.beaconWhite);
  }
}
