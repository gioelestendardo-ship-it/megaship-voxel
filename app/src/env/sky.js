// Spazio profondo: nebulosa cotta una sola volta in una cubemap, stelle a punti, disco solare.
import * as THREE from 'three';
import { rng } from '../palette.js';

export const SUN_DIR = new THREE.Vector3(0.52, 0.66, 0.54).normalize();

function bakeNebula(renderer) {
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uSun: { value: SUN_DIR } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      varying vec3 vDir; uniform vec3 uSun;
      float h(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+1.7; a*=0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        vec3 col = mix(vec3(0.0055,0.0085,0.019), vec3(0.011,0.015,0.032), d.y*0.5+0.5);
        float band = exp(-pow(dot(d, normalize(vec3(0.25,0.9,-0.35)))*3.1, 2.0));
        float c = fbm(d*3.2), e = fbm(d*7.5 + 4.0);
        col += band * smoothstep(0.35,0.85,c) * vec3(0.052,0.052,0.085);
        col += band * smoothstep(0.5,0.8,e) * vec3(0.050,0.034,0.030);
        col *= 1.0 - 0.32*band*smoothstep(0.48,0.78,fbm(d*13.0+9.0));
        col += smoothstep(0.52,0.9,fbm(d*1.7+2.0)) * vec3(0.006,0.028,0.042);
        col += smoothstep(0.58,0.9,fbm(d*2.1+7.0)) * vec3(0.034,0.009,0.034);
        col += pow(max(dot(d,uSun),0.0), 24.0) * vec3(0.10,0.072,0.040);
        gl_FragColor = vec4(col,1.0);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat));
  const target = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType });
  new THREE.CubeCamera(0.1, 100, target).update(renderer, scene);
  return target.texture;
}

function starLayer(count, size, seed, bright) {
  const rand = rng(seed);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  const tints = [0xffffff, 0xcfe0ff, 0xfff0d6, 0xffd2b0, 0xa8c4ff].map((h) => new THREE.Color(h));
  const band = new THREE.Vector3(0.25, 0.9, -0.35).normalize();
  for (let i = 0; i < count; i++) {
    v.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
    if (v.lengthSq() > 1) { i--; continue; }
    v.normalize();
    // addensa una parte delle stelle lungo la via lattea
    if (rand() < 0.4) v.addScaledVector(band, -v.dot(band) * 0.85).normalize();
    v.multiplyScalar(9000).toArray(pos, i * 3);
    const t = tints[Math.floor(rand() * tints.length)];
    const k = bright * (0.18 + Math.pow(rand(), 3));
    col.set([t.r * k, t.g * k, t.b * k], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  p.frustumCulled = false;
  return p;
}

export function createSky(renderer, scene) {
  scene.background = bakeNebula(renderer);
  const follow = new THREE.Group();
  const stars = [starLayer(9000, 1.0, 11, 0.75), starLayer(1600, 1.8, 23, 0.95), starLayer(130, 3.0, 37, 1.9)];
  follow.add(...stars);

  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(95, 48),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 11.5, 8.5), depthWrite: false }),
  );
  sun.position.copy(SUN_DIR).multiplyScalar(8500);
  sun.lookAt(0, 0, 0);
  follow.add(sun);
  scene.add(follow);

  return {
    update(camera) { follow.position.copy(camera.position); },
    setPixelRatio(pr) { stars.forEach((s, i) => { s.material.size = [1.0, 1.8, 3.0][i] * pr; }); },
  };
}
