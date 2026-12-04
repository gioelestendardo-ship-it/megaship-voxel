// Griglia voxel sparsa a blocchi da 32^3. Le forme si descrivono in unita di progetto
// (1 unita = 10 m per la nave) e vengono campionate a "res" voxel per unita.
export const STYLES = [null];
const ids = new Map();

/** Stile di un voxel: materiale + colore, in un byte. */
export function style(kind, color) {
  const key = `${kind}:${color}`;
  let id = ids.get(key);
  if (id === undefined) {
    id = STYLES.length;
    if (id > 255) throw new Error('troppi stili voxel');
    STYLES.push({ kind, color });
    ids.set(key, id);
  }
  return id;
}

export const CHUNK = 32;
export const chunkKey = (x, y, z) => ((x + 256) * 512 + (y + 256)) * 512 + (z + 256);
export const CORE = () => style('metal', 0x2a303a); // interno pieno

export class VoxelModel {
  constructor({ res = 4, unit = 1 } = {}) {
    this.res = res;
    this.size = unit / res; // lato di un voxel nel mondo
    this.chunks = new Map();
    this.lastKey = NaN;
    this.last = null;
    this.core = CORE();
  }

  put(i, j, k, s) {
    const key = chunkKey(i >> 5, j >> 5, k >> 5);
    let c = this.last;
    if (key !== this.lastKey) {
      c = this.chunks.get(key);
      if (!c) {
        if (!s) return;
        c = new Uint8Array(32768);
        this.chunks.set(key, c);
      }
      this.lastKey = key;
      this.last = c;
    }
    c[((i & 31) << 10) | ((j & 31) << 5) | (k & 31)] = s;
  }

  get(i, j, k) {
    const c = this.chunks.get(chunkKey(i >> 5, j >> 5, k >> 5));
    return c ? c[((i & 31) << 10) | ((j & 31) << 5) | (k & 31)] : 0;
  }

  /** Indici dei voxel il cui centro cade in [a, b]. */
  lo(a) { return Math.ceil(a * this.res - 0.5 - 1e-6); }
  hi(b) { return Math.floor(b * this.res - 0.5 + 1e-6); }
  at(i) { return (i + 0.5) / this.res; }

  /** paint: stile oppure funzione (x,y,z,i,j,k) che restituisce uno stile, 0 (scava) o null (lascia). */
  box(x0, x1, y0, y1, z0, z1, paint) {
    const fn = typeof paint === 'function';
    for (let i = this.lo(x0), ie = this.hi(x1); i <= ie; i++)
      for (let j = this.lo(y0), je = this.hi(y1); j <= je; j++)
        for (let k = this.lo(z0), ke = this.hi(z1); k <= ke; k++) {
          const s = fn ? paint(this.at(i), this.at(j), this.at(k), i, j, k) : paint;
          if (s !== null && s !== undefined) this.put(i, j, k, s);
        }
  }

  /** Trave a sezione quadrata di lato w fra due punti. */
  beam(a, b, w, paint) {
    const r = this.res;
    const n = Math.max(1, Math.round(w * r));
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2])) * r * 1.5));
    const fn = typeof paint === 'function';
    for (let t = 0; t <= steps; t++) {
      const u = t / steps;
      const i0 = Math.round((a[0] + d[0] * u) * r - n / 2);
      const j0 = Math.round((a[1] + d[1] * u) * r - n / 2);
      const k0 = Math.round((a[2] + d[2] * u) * r - n / 2);
      for (let i = i0; i < i0 + n; i++)
        for (let j = j0; j < j0 + n; j++)
          for (let k = k0; k < k0 + n; k++) this.put(i, j, k, fn ? paint(this.at(i), this.at(j), this.at(k), i, j, k) : paint);
    }
  }

  /** Tubo tondo di raggio r fra due punti. */
  pipe(a, b, r, paint) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const steps = Math.max(1, Math.ceil(Math.hypot(...d) * this.res * 1.2));
    for (let t = 0; t <= steps; t++) {
      const u = t / steps;
      const c = [a[0] + d[0] * u, a[1] + d[1] * u, a[2] + d[2] * u];
      this.box(c[0] - r, c[0] + r, c[1] - r, c[1] + r, c[2] - r, c[2] + r, (x, y, z, i, j, k) =>
        Math.hypot(x - c[0], y - c[1], z - c[2]) <= r + 0.05 ? (typeof paint === 'function' ? paint(x, y, z, i, j, k) : paint) : null);
    }
  }

  ball(cx, cy, cz, r, paint, skin = 0.6) {
    this.box(cx - r, cx + r, cy - r, cy + r, cz - r, cz + r, (x, y, z, i, j, k) => {
      const d = Math.hypot(x - cx, y - cy, z - cz);
      if (d > r) return null;
      return d < r - skin ? this.core : paint(x, y, z, i, j, k);
    });
  }

  /** Anello a sezione tonda attorno a un asse parallelo a X. */
  torus(x0, radius, tube, paint, cy = 0, cz = 0) {
    const out = radius + tube;
    for (let j = this.lo(cy - out), je = this.hi(cy + out); j <= je; j++) {
      const y = this.at(j);
      for (let k = this.lo(cz - out), ke = this.hi(cz + out); k <= ke; k++) {
        const z = this.at(k);
        const d = Math.hypot(y - cy, z - cz) - radius;
        if (d > tube || d < -tube) continue;
        for (let i = this.lo(x0 - tube), ie = this.hi(x0 + tube); i <= ie; i++)
          if (Math.hypot(this.at(i) - x0, d) <= tube) this.put(i, j, k, typeof paint === 'function' ? paint(this.at(i), y, z, i, j, k) : paint);
      }
    }
  }

  /** Numero di blocchi staccati (adiacenza a 26 vicini): serve al collaudo "zero pezzi fluttuanti". */
  components() {
    const left = new Map([...this.chunks].map(([k, c]) => [k, c.slice()]));
    const take = (i, j, k) => {
      const c = left.get(chunkKey(i >> 5, j >> 5, k >> 5));
      if (!c) return false;
      const n = ((i & 31) << 10) | ((j & 31) << 5) | (k & 31);
      if (!c[n]) return false;
      c[n] = 0;
      return true;
    };
    const found = [];
    const stack = [];
    for (const [key, c] of left) {
      const cz = (key % 512) - 256;
      const cy = (Math.floor(key / 512) % 512) - 256;
      const cx = Math.floor(key / 262144) - 256;
      for (let n = 0; n < 32768; n++) {
        if (!c[n]) continue;
        c[n] = 0;
        const first = [cx * 32 + (n >> 10), cy * 32 + ((n >> 5) & 31), cz * 32 + (n & 31)];
        stack.push(first[0], first[1], first[2]);
        let size = 0;
        while (stack.length) {
          const k = stack.pop(), j = stack.pop(), i = stack.pop();
          size++;
          for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++)
            if (take(i + a, j + b, k + d)) stack.push(i + a, j + b, k + d);
        }
        found.push({ size, at: first.map((v) => +this.at(v).toFixed(2)) });
      }
    }
    return found.sort((p, q) => q.size - p.size);
  }
}
