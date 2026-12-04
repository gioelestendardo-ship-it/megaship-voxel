// Poppa: radiatori termici, scudo d'ombra, reattore e grappolo di sette motori a fusione.
import { C, hash } from '../palette.js';
import { style } from '../voxel/model.js';
import { S, oct, mod, plating, quilt, lathe, antenna } from './shapes.js';

function radiatorPanel(m, axis, sign, reach, frontX, backX, sweepFront, sweepBack) {
  const heat = [style('radiator', C.radHot), style('radiator', C.radMid), style('radiator', C.radCool)];
  const start = 11;
  const at = (x, d, t = 0) => (axis === 'z' ? [x, t, sign * d] : [x, sign * d, t]);
  const set = (x, d, t, s) => {
    const p = at(x, d, t);
    m.put(Math.floor(p[0] * 4), Math.floor(p[1] * 4), Math.floor(p[2] * 4), s);
  };
  const plate = (x, d, half, s) => { for (let t = -half + 0.125; t < half; t += 0.25) set(x, d, t, s); };
  for (let d = start + 0.125; d < reach; d += 0.25) {
    const xb = frontX - (d - start) * sweepFront;
    const xa = backX - (d - start) * sweepBack;
    const k = (d - start) / (reach - start);
    for (let i = Math.ceil(xa * 4); i < Math.floor(xb * 4); i++) {
      const x = (i + 0.5) / 4;
      const id = Math.floor(d * 4);
      const border = d > reach - 1.25 || x < xa + 1 || x > xb - 1;
      const rib = mod(x + 200, 10) < 0.75;
      const cross = mod(d - start, 13) < 0.5;
      if (border || rib) {
        plate(x, d, border && d > reach - 1.25 ? 0.75 : 0.5, mod(id, 9) === 0 ? S.steel : S.dark);
        if (rib && mod(id, 6) === 0) plate(x, d, 0.75, S.bright);
        continue;
      }
      if (cross) { plate(x, d, 0.5, mod(i, 5) === 0 ? S.steel : S.dark); continue; }
      // dal fluido caldo alla radice (arancio chiaro) a quello raffreddato in punta (rosso cupo)
      let h = k + (hash(i >> 2, id >> 3, sign, 21) - 0.5) * 0.24 + (hash(i, id, sign, 22) - 0.5) * 0.08;
      const channel = mod(i, 6);
      if (channel === 3) { plate(x, d, 0.5, heat[h - 0.22 < 0.28 ? 0 : h - 0.22 < 0.68 ? 1 : 2]); continue; }
      if (channel === 0) { set(x, d, -0.125, S.dark); continue; }
      if (hash(i >> 1, id >> 4, sign, 23) > 0.975) h = 1;
      plate(x, d, 0.25, heat[h < 0.28 ? 0 : h < 0.68 ? 1 : 2]);
    }
  }
  const tipFront = frontX - (reach - start) * sweepFront;
  const tipBack = backX - (reach - start) * sweepBack;
  for (const [x, light] of [[tipFront - 0.8, sign > 0 ? S.beaconGreen : S.beaconRed], [tipBack + 0.8, S.beaconWhite]]) {
    m.beam(at(x, reach - 0.5), at(x, reach + 0.8), 1, S.dark);
    m.beam(at(x, reach + 1.2), at(x, reach + 1.2), 0.5, light);
  }
  antenna(m, at((tipFront + tipBack) / 2, reach - 0.5), at((tipFront + tipBack) / 2, reach + 1), S.beaconWhite);
  // collettori del refrigerante e puntoni verso la dorsale
  for (const [d, rad, s] of [[8.6, 0.8, S.bright], [10.4, 0.75, S.orange]]) {
    m.pipe(at(backX, d), at(frontX, d), rad, s);
    for (let x = backX + 1; x < frontX; x += 4) {
      const p = at(x, d);
      m.box(p[0], p[0] + 0.75, p[1] - rad - 0.25, p[1] + rad + 0.25, p[2] - rad - 0.25, p[2] + rad + 0.25, (a, b, c, i, j, k) => quilt(i, j + k, 4));
    }
  }
  for (let x = backX + 2; x <= frontX - 0.5; x += 5) {
    m.beam(at(x, 0.5), at(x, 9), 0.5, S.dark);
    if (x + 5 <= frontX) m.beam(at(x, 4), at(x + 5, 8.5), 0.25, S.steel);
    m.pipe(at(x + 1, 2), at(x + 1, 8.4), 0.3, S.navy);
  }
}

export function buildRadiators(m) {
  for (const s of [-1, 1]) {
    radiatorPanel(m, 'z', s, 84, -80, -133, 0.3, 0.09);
    radiatorPanel(m, 'y', s, 47, -90, -131, 0.55, 0.12);
  }
}

export function buildReactor(m) {
  const slit = style('engine', C.fusionDeep);
  // scudo d'ombra contro le radiazioni
  lathe(m, -146.5, -141.5, (x) => 19.5 + (x + 146.5), (x, y, z, r, R, i, j, k) => {
    const v = Math.round((Math.atan2(z, y) + 4) * R * 4);
    if (x > -141.8) {
      if (r > R - 2.2) return mod(v, 12) < 6 ? S.orange : S.black;
      if (mod(j, 14) === 0 || mod(k, 14) === 0 || Math.abs(r - 18) < 0.3) return S.dark;
      return quilt(j, k, 7);
    }
    if (r > R - 0.8) return mod(i, 4) === 0 ? S.black : mod(v, 18) === 0 ? S.steel : S.iron;
    return mod(j, 9) === 0 || mod(k, 9) === 0 ? S.dark : S.slate;
  }, { metric: oct });
  const profile = [7, 9, 10, 11, 11.4, 11.4, 11.4, 11, 10, 9, 7];
  const radius = (x) => {
    const t = Math.min(9.999, Math.max(0, x + 157));
    const n = Math.floor(t);
    return profile[n] + (profile[n + 1] - profile[n]) * (t - n);
  };
  lathe(m, -157.5, -146.5, radius, (x, y, z, r, R, i) => {
    const a = Math.atan2(z, y) + 4;
    const v = Math.round(a * R * 4);
    if (Math.abs(x + 152) < 0.65) return mod(v, 14) < 9 ? slit : S.dark;
    if (Math.abs(x + 155) < 0.4 || Math.abs(x + 149) < 0.4) return quilt(i, v, 5);
    if (Math.floor(a * 6) % 4 === 0) return mod(i, 3) === 0 ? S.black : S.dark;
    return plating(i, v, 71, S.light, 7, 9);
  });
  for (const x of [-154, -150]) m.torus(x, 11.9, 0.75, (a, y, z, i, j, k) => (mod(j + k, 5) === 0 ? S.dark : S.gold));
  m.torus(-152, 12.6, 0.35, S.bright);
  for (let n = 0; n < 8; n++) {
    const a = (n / 8) * Math.PI * 2;
    const p = (x, r, t = a) => [x, Math.cos(t) * r, Math.sin(t) * r];
    m.beam(p(-146, 17), p(-159.5, 9), 0.75, S.steel);
    m.beam(p(-146, 17), p(-159.5, 9, a + Math.PI / 4), 0.25, S.iron);
    m.beam(p(-146.3, 8), p(-152, 12.6), 0.5, S.dark);
    m.pipe(p(-146.5, 13, a + 0.39), p(-159, 13, a + 0.39), 0.3, n % 2 ? S.orange : S.navy);
    m.beam(p(-152.8, 10, a + 0.39), p(-152.8, 13, a + 0.39), 0.5, S.dark);
  }
}

export const NOZZLES = [
  { y: 0, z: 0, throatX: -162.5, exitX: -182.5, throat: 4, exit: 13 },
  ...Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    return { y: Math.round(Math.cos(a) * 24), z: Math.round(Math.sin(a) * 24), throatX: -165.5, exitX: -182.5, throat: 2.5, exit: 8.2 };
  }),
];

export function buildEngines(m) {
  const fusion = [style('engine', C.fusionCore), style('engine', C.fusion), style('engine', C.fusionDeep)];
  // telaio di spinta
  lathe(m, -161.5, -158.5, () => 29.5, (x, y, z, r, R, i, j, k) => {
    if (r > 27.5) return mod(j + k, 9) < 2 && mod(i, 4) === 1 ? S.bright : x > -159 ? S.orange : S.dark;
    if (r < 9) return mod(Math.floor(r * 4), 7) === 0 ? S.dark : S.steel;
    const mid = Math.abs(x + 160) < 0.6;
    const web = Math.abs(y) < 1.2 || Math.abs(z) < 1.2 || Math.abs(Math.abs(y) - Math.abs(z)) < 1 || Math.abs(r - 18) < 0.8;
    if (web) return mid || Math.abs(Math.abs(x + 160) - 1.25) < 0.3 ? S.dark : null;
    return mid && (mod(j, 11) === 0 || mod(k, 11) === 0) ? S.iron : null;
  }, { metric: oct, skin: 5 });

  for (const n of NOZZLES) {
    const main = n.exit > 10;
    const length = n.throatX - n.exitX;
    const sectors = main ? 56 : 36;
    const R = (x) => n.throat + (n.exit - n.throat) * Math.pow(Math.min(1, Math.max(0, (n.throatX - x) / length)), 0.62);
    for (let i = m.lo(n.exitX), ie = m.hi(n.throatX); i <= ie; i++) {
      const x = m.at(i);
      const t = (n.throatX - x) / length;
      const rx = R(x);
      const hoop = Math.abs(t - 0.4) < 0.028 || Math.abs(t - 0.74) < 0.022 || t > 0.975;
      const size = rx + 0.8;
      for (let j = m.lo(n.y - size), je = m.hi(n.y + size); j <= je; j++)
        for (let k = m.lo(n.z - size), ke = m.hi(n.z + size); k <= ke; k++) {
          const y = m.at(j) - n.y, z = m.at(k) - n.z;
          const r = Math.hypot(y, z);
          if (r > rx + 0.65 || r < rx - 2.3) continue;
          const sector = Math.floor(((Math.atan2(z, y) + 4) / (Math.PI * 2)) * sectors);
          let s = null;
          if (hoop && r > rx - 0.9) s = t > 0.975 ? (mod(sector, 4) === 0 ? S.gold : S.bright) : r > rx + 0.25 && mod(sector, 4) === 0 ? S.dark : quilt(sector, i, 5);
          else if (r > rx) s = sector % 2 === 0 && r <= rx + 0.25 ? S.iron : null; // tubi di raffreddamento
          else if (r > rx - 0.9) s = mod(i, 17) === 0 ? S.black : S.dark;
          else if (x > n.exitX + 0.5) s = fusion[mod(i, 7) === 0 ? 2 : t < 0.28 ? 0 : t < 0.62 ? 1 : 2];
          if (s !== null) m.put(i, j, k, s);
        }
    }
    m.box(n.throatX - 0.5, n.throatX, n.y - n.throat, n.y + n.throat, n.z - n.throat, n.z + n.throat, (x, y, z) => (Math.hypot(y - n.y, z - n.z) <= n.throat ? fusion[0] : null));
    // testa del motore: bobine magnetiche dorate
    lathe(m, n.throatX, -158.5, () => n.throat + 1.5, (x, y, z, r, rr, i) => (mod(i, 3) === 0 ? S.dark : mod(i, 3) === 1 ? S.gold : S.steel), { cy: n.y, cz: n.z });
    m.torus(n.throatX - 0.5, n.throat + 2, 0.6, (a, y, z, i, j, k) => quilt(j, k, 4), n.y, n.z);
    // attuatori di orientamento
    const mount = n.throatX - length * 0.42;
    for (let q = 0; q < 4; q++) {
      const a = (q / 4) * Math.PI * 2 + Math.PI / 4;
      const p = (x, r) => [x, n.y + Math.cos(a) * r, n.z + Math.sin(a) * r];
      m.beam(p(-161, n.throat + (main ? 7 : 3.6)), p(mount, R(mount) - 0.3), 0.5, S.bright);
      m.beam(p(-161, n.throat + (main ? 7 : 3.6)), p(-161, n.throat + 0.5), 0.75, S.dark);
      m.pipe(p(-159.5, n.throat + 1.4), p(n.throatX - 3, R(n.throatX - 3) + 0.2), 0.3, S.orange);
    }
  }
}
