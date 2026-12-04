import * as THREE from 'three';

export const time = { value: 0 };

const DEFS = {
  hull: { rough: 0.52, metal: 0.08, edge: 0.22, bevel: 0.75, tone: 0.075 },
  metal: { rough: 0.44, metal: 0.55, edge: 0.28, bevel: 0.9, tone: 0.16 },
  gold: { rough: 0.32, metal: 1.0, edge: 0.14, bevel: 0.45, tone: 0.2, foil: 0.5, glow: 0.05 },
  glass: { rough: 0.34, metal: 0.55, edge: 0.3, bevel: 0.35, tone: 0.16 },
  steel: { rough: 0.55, metal: 0.68, edge: 0.18, bevel: 0.35, tone: 0.1 },
  window: { emissive: 1.65, edge: 0.55, tone: 0.3 },
  radiator: { emissive: 1.75, edge: 0.4, tone: 0.2, flow: true },
  engine: { emissive: 1.55, edge: 0.5, tone: 0.2, throb: true },
  beacon: { emissive: 4.5, edge: 0.2, tone: 0, blink: true },
};

export const KIND_NAMES = Object.keys(DEFS);
export const isEmissive = (kind) => !!DEFS[kind].emissive;

const cache = new Map();
const f = (v) => v.toFixed(3);

export function materialFor(kind, size) {
  const id = `${kind}-${size}`;
  if (cache.has(id)) return cache.get(id);
  const d = DEFS[kind];
  const mat = d.emissive ? new THREE.MeshBasicMaterial() : new THREE.MeshStandardMaterial({ roughness: d.rough, metalness: d.metal });

  mat.shadowSide = THREE.BackSide; // il mesher conta su questo per scartare facce nelle ombre
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.uniforms.uInv = { value: 1 / size };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aAO;
        varying float vAO; varying vec3 vObj; varying vec3 vNo; varying vec3 vAx; varying vec3 vAy; varying vec3 vAz;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAO = aAO;
        vObj = (instanceMatrix * vec4(position, 1.0)).xyz;
        vNo = mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0);
        vAx = normalMatrix * vec3(1.0, 0.0, 0.0); vAy = normalMatrix * vec3(0.0, 1.0, 0.0); vAz = normalMatrix * vec3(0.0, 0.0, 1.0);`);

    // i rettangoli sono uniti, ma ogni voxel resta leggibile: bordi, smusso e tono si ricavano dalla posizione
    const cellCode = `
      vec3 grid = vObj * uInv;
      vec3 axisN = abs(normalize(vNo));
      vec3 cell = floor(grid - normalize(vNo) * 0.5);
      vec3 q = (fract(grid) - 0.5) * (1.0 - axisN);
      float rim = max(max(abs(q.x), abs(q.y)), abs(q.z));
      vec3 fw = fwidth(grid) * (1.0 - axisN);
      float px = max(fw.x, max(fw.y, fw.z));
      float detail = 1.0 - smoothstep(0.09, 0.42, px);
      float grain = 1.0 - smoothstep(0.4, 1.2, px);
      float vary = 1.0 + (hash33(cell).x - 0.5) * ${f(d.tone)} * grain + (hash33(floor(cell / 9.0) + 19.0).y - 0.5) * ${f(d.tone * 0.55)};
      float edgeLine = smoothstep(0.46 - px, 0.46 + px * 0.4, rim);
      diffuseColor.rgb *= vary * (1.0 - ${f(d.edge)} * edgeLine * detail);`;

    let colorCode = cellCode;
    if (d.emissive) {
      let k = f(d.emissive);
      if (d.flow) k += ' * (0.86 + 0.14 * sin(length(vObj.yz) * 0.33 - uTime * 1.7 + vObj.x * 0.09))';
      if (d.throb) k += ' * (0.93 + 0.07 * sin(uTime * 23.0 + vObj.y * 1.7 + vObj.z * 2.3))';
      if (d.blink) k += ' * (0.08 + 0.92 * step(0.72, fract(uTime * 0.55 + hash33(floor(vObj * 0.5)).z)))';
      colorCode += `\n diffuseColor.rgb *= ${k} * mix(0.84, 1.0, detail);`;
    } else colorCode += '\n diffuseColor.rgb *= vAO;';

    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uInv;
        varying float vAO; varying vec3 vObj; varying vec3 vNo; varying vec3 vAx; varying vec3 vAy; varying vec3 vAz;
        vec3 hash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colorCode}`);

    if (!d.emissive) {
      let n = `normal = normalize(normal + (vAx * q.x + vAy * q.y + vAz * q.z) * (smoothstep(0.32, 0.5, rim) * detail * ${f(d.bevel * 1.9)}));`;
      if (d.foil) n += `
        vec3 crinkle = (hash33(floor(cell / 2.0) * 7.31) - 0.5) * (1.0 - smoothstep(0.5, 1.6, px)) + (hash33(floor(cell / 9.0)) - 0.5) * 0.45;
        normal = normalize(normal + crinkle * ${f(d.foil)});`;
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${n}`);
      if (d.glow) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${f(d.glow)};`);
    }
  };
  mat.customProgramCacheKey = () => `voxel-${kind}`;
  cache.set(id, mat);
  return mat;
}
