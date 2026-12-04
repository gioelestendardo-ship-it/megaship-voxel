// Da griglia voxel a InstancedMesh: una istanza per ogni rettangolo di facce visibili con stesso
// stile e stessa occlusione. Le facce interne non esistono e quelle complanari vengono unite.
import * as THREE from 'three';
import { STYLES, chunkKey } from './model.js';
import { KIND_NAMES, materialFor, isEmissive } from './materials.js';

const P = 34; // blocco 32 con un voxel di bordo preso dai vicini
const AO = [1, 0.85, 0.72, 0.6];
const STRIDE = [P * P, P, 1];
const BLOCK = 90; // larghezza in unita dei settori usati per scartare cio che e fuori campo
const SPLIT = 3000; // oltre questa soglia un settore si divide per orientamento delle facce

const inverse = new THREE.Matrix4();
const probe = new THREE.Vector3();
const AXIS = ['x', 'y', 'z'];

// MOTIVAZIONE: la scena e limitata dai vertici; un gruppo di facce tutte rivolte altrove si salta del tutto,
// sia in vista (camera dietro il loro piano) sia nelle ombre (che disegnano solo le facce opposte al sole)
function cullByFacing(mesh, axis, sign, lo, hi) {
  const full = mesh.count;
  const key = AXIS[axis];
  mesh.onBeforeRender = (renderer, scene, camera) => {
    probe.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
    if (sign > 0 ? probe[key] <= lo : probe[key] >= hi) mesh.count = 0;
  };
  mesh.onBeforeShadow = (renderer, object, camera, shadowCamera) => {
    probe.setFromMatrixColumn(shadowCamera.matrixWorld, 2).transformDirection(inverse.copy(mesh.matrixWorld).invert());
    if (sign * probe[key] > 0.001) mesh.count = 0;
  };
  mesh.onAfterRender = mesh.onAfterShadow = () => { mesh.count = full; };
}

const pad = new Uint8Array(P * P * P);
const masks = new Uint16Array(6 * 32 * 32 * 32);
const dirty = new Uint8Array(6 * 32);

function loadPad(chunks, cx, cy, cz) {
  pad.fill(0);
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++)
      for (let c = -1; c <= 1; c++) {
        const src = chunks.get(chunkKey(cx + a, cy + b, cz + c));
        if (!src) continue;
        const x0 = a < 0 ? -1 : a > 0 ? 32 : 0, x1 = a < 0 ? -1 : a > 0 ? 32 : 31;
        const y0 = b < 0 ? -1 : b > 0 ? 32 : 0, y1 = b < 0 ? -1 : b > 0 ? 32 : 31;
        for (let x = x0; x <= x1; x++)
          for (let y = y0; y <= y1; y++) {
            const from = ((x & 31) << 10) | ((y & 31) << 5);
            const to = ((x + 1) * P + (y + 1)) * P;
            if (c === 0) pad.set(src.subarray(from, from + 32), to + 1);
            else if (c < 0) pad[to] = src[from + 31];
            else pad[to + 33] = src[from];
          }
      }
}

export function meshModel(model, { name = 'voxels', origin = [0, 0, 0] } = {}) {
  const size = model.size;
  const buckets = new Map();
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let voxels = 0;

  for (const [key, chunk] of model.chunks) {
    const cz = (key % 512) - 256;
    const cy = (Math.floor(key / 512) % 512) - 256;
    const cx = Math.floor(key / 262144) - 256;
    const base = [cx * 32, cy * 32, cz * 32];
    loadPad(model.chunks, cx, cy, cz);

    // 1) raccoglie le facce esposte, con occlusione calcolata dagli otto vicini davanti alla faccia
    for (let n = 0; n < 32768; n++) {
      if (!chunk[n]) continue;
      voxels++;
      const l0 = n >> 10, l1 = (n >> 5) & 31, l2 = n & 31;
      const p = ((l0 + 1) * P + (l1 + 1)) * P + l2 + 1;
      for (let d = 0; d < 6; d++) {
        const axis = d >> 1;
        const sign = d & 1 ? -1 : 1;
        const front = p + sign * STRIDE[axis];
        if (pad[front]) continue;
        const ua = (axis + 1) % 3, va = (axis + 2) % 3;
        const u = STRIDE[ua], v = STRIDE[va];
        let occ = (pad[front + u] ? 1 : 0) + (pad[front - u] ? 1 : 0) + (pad[front + v] ? 1 : 0) + (pad[front - v] ? 1 : 0);
        occ += 0.5 * ((pad[front + u + v] ? 1 : 0) + (pad[front + u - v] ? 1 : 0) + (pad[front - u + v] ? 1 : 0) + (pad[front - u - v] ? 1 : 0));
        // le superfici che emettono luce non usano l'occlusione: senza distinguerla si uniscono meglio
        const level = occ === 0 || isEmissive(STYLES[chunk[n]].kind) ? 0 : occ <= 1.5 ? 1 : occ <= 3 ? 2 : 3;
        const l = axis === 0 ? [l0, l1, l2] : axis === 1 ? [l1, l2, l0] : [l2, l0, l1]; // [slice, u, v]
        masks[((d * 32 + l[0]) * 32 + l[2]) * 32 + l[1]] = chunk[n] | (level << 8);
        dirty[d * 32 + l[0]] = 1;
        const g = [base[0] + l0, base[1] + l1, base[2] + l2];
        for (let a = 0; a < 3; a++) {
          if (g[a] < min[a]) min[a] = g[a];
          if (g[a] > max[a]) max[a] = g[a];
        }
      }
    }

    // 2) unisce le facce uguali in rettangoli
    for (let d = 0; d < 6; d++) {
      const axis = d >> 1;
      const sign = d & 1 ? -1 : 1;
      for (let s = 0; s < 32; s++) {
        if (!dirty[d * 32 + s]) continue;
        dirty[d * 32 + s] = 0;
        const off = (d * 32 + s) * 1024;
        for (let v = 0; v < 32; v++)
          for (let u = 0; u < 32; u++) {
            const code = masks[off + v * 32 + u];
            if (!code) continue;
            let w = 1;
            while (u + w < 32 && masks[off + v * 32 + u + w] === code) w++;
            let h = 1;
            grow: while (v + h < 32) {
              for (let q = 0; q < w; q++) if (masks[off + (v + h) * 32 + u + q] !== code) break grow;
              h++;
            }
            for (let b = 0; b < h; b++) masks.fill(0, off + (v + b) * 32 + u, off + (v + b) * 32 + u + w);
            const c = [0, 0, 0];
            const ua = (axis + 1) % 3, va = (axis + 2) % 3;
            c[axis] = (base[axis] + s + (sign > 0 ? 1 : 0)) * size;
            c[ua] = (base[ua] + u + w / 2) * size;
            c[va] = (base[va] + v + h / 2) * size;
            const st = STYLES[code & 255];
            const bucketKey = `${st.kind}|${Math.floor((c[0] + origin[0]) / BLOCK)}`;
            let list = buckets.get(bucketKey);
            if (!list) buckets.set(bucketKey, (list = []));
            list.push(d, c[0], c[1], c[2], w * size, h * size, st.color, code >> 8);
          }
      }
    }
  }

  const group = new THREE.Group();
  group.name = name;
  group.position.fromArray(origin);
  const geo = new THREE.PlaneGeometry(1, 1);
  const color = new THREE.Color();
  let quads = 0;
  const batches = [];
  for (const [bucketKey, list] of buckets) {
    const kind = bucketKey.split('|')[0];
    if (list.length / 8 < SPLIT) { batches.push([kind, list, -1]); continue; }
    const sides = [[], [], [], [], [], []];
    for (let o = 0; o < list.length; o += 8) for (let v = 0; v < 8; v++) sides[list[o]].push(list[o + v]);
    sides.forEach((side, d) => { if (side.length) batches.push([kind, side, d]); });
  }
  for (const [kind, list, facing] of batches) {
    const n = list.length / 8;
    const g = new THREE.BufferGeometry();
    g.index = geo.index;
    g.setAttribute('position', geo.attributes.position);
    g.setAttribute('normal', geo.attributes.normal);
    const ao = new Float32Array(n);
    const mesh = new THREE.InstancedMesh(g, materialFor(kind, size), n);
    const m = mesh.instanceMatrix.array;
    // MOTIVAZIONE: InstancedMesh parte da matrici identita; senza azzerarle la diagonale residua deforma le facce
    m.fill(0);
    for (let q = 0; q < n; q++) {
      const o = q * 8;
      const d = list[o];
      const axis = d >> 1;
      const sign = d & 1 ? -1 : 1;
      const ua = (axis + 1) % 3, va = (axis + 2) % 3;
      // sulle facce negative si scambiano le tangenti per mantenere il verso dei triangoli
      const first = sign > 0 ? ua : va, second = sign > 0 ? va : ua;
      const lenU = list[o + 4] + size * 0.012, lenV = list[o + 5] + size * 0.012; // niente fessure fra rettangoli
      const t = q * 16;
      m[t + first] = sign > 0 ? lenU : lenV;
      m[t + 4 + second] = sign > 0 ? lenV : lenU;
      m[t + 8 + axis] = sign;
      m[t + 12] = list[o + 1];
      m[t + 13] = list[o + 2];
      m[t + 14] = list[o + 3];
      m[t + 15] = 1;
      mesh.setColorAt(q, color.setHex(list[o + 6]));
      ao[q] = AO[list[o + 7]];
    }
    g.setAttribute('aAO', new THREE.InstancedBufferAttribute(ao, 1));
    mesh.castShadow = mesh.receiveShadow = !isEmissive(kind);
    mesh.computeBoundingSphere();
    if (facing >= 0) {
      const axis = facing >> 1;
      let lo = Infinity, hi = -Infinity;
      for (let q = 0; q < n; q++) { const c = list[q * 8 + 1 + axis]; if (c < lo) lo = c; if (c > hi) hi = c; }
      cullByFacing(mesh, axis, facing & 1 ? -1 : 1, lo, hi);
    }
    mesh.renderOrder = KIND_NAMES.indexOf(kind) * 0.001;
    group.add(mesh);
    quads += n;
  }

  const box = new THREE.Box3(
    new THREE.Vector3(...min.map((v, i) => v * size + origin[i])),
    new THREE.Vector3(...max.map((v, i) => (v + 1) * size + origin[i])),
  );
  return { group, quads, voxels, box, model };
}
