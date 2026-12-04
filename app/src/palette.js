// Palette chiusa: ogni voxel pesca da qui.
export const C = {
  ceramic: 0xe9edf2,
  ceramicWarm: 0xdfe0dc,
  grayLight: 0xb9c0ca,
  gray: 0x878f9b,
  grayDark: 0x59616d,
  anthracite: 0x3a414c,
  graphite: 0x2a303a,
  gold: 0xf2b441,
  goldDeep: 0xcf8d26,
  orange: 0xe8661f,
  red: 0xb93a2a,
  navy: 0x3d5578,

  winWarm: 0xffd08a,
  winCool: 0xbfe6ff,
  beaconRed: 0xff2a1a,
  beaconGreen: 0x28ff8a,
  beaconWhite: 0xffffff,

  radHot: 0xffa238,
  radMid: 0xff5a18,
  radCool: 0xc92410,

  fusionCore: 0xd8fbff,
  fusion: 0x48d8ff,
  fusionDeep: 0x1676ff,

  glass: 0x9fbdd6,
  glassDeep: 0x6f90b0,
  silver: 0xd6dde6,

  steel: 0xcfd3d8,
  steelDark: 0x9aa0a8,
  tile: 0x1d2026,
  tileEdge: 0x3a3f49,
  garden: 0x4f9e52,
  gardenDeep: 0x2f6b45,
  iron: 0x9b7352,
  ironDark: 0x71543d,
  orangeDeep: 0xb84e18,
  navyDeep: 0x2c415f,
  redDeep: 0x8c2c20,
};

/** Rumore deterministico 0..1 da coordinate intere. */
export function hash(x, y = 0, z = 0, seed = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177) ^ Math.imul(seed | 0, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Scurisce/schiarisce un colore esadecimale. */
export function shade(hex, f) {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 255) * f)));
  return (r << 16) | (g << 8) | b;
}
