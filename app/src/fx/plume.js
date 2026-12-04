// Scie di fusione: coni volumetrici additivi piu faville voxel che si allontanano dagli ugelli.
import * as THREE from 'three';
import { time } from '../voxel/materials.js';
import { rng } from '../palette.js';
import { NOZZLES } from '../ship/aft.js';

function cone(r0, r1, length, color, power, diamonds) {
  const geo = new THREE.CylinderGeometry(r1, r0, length, 40, 1, true);
  geo.translate(0, length / 2, 0);
  geo.rotateZ(Math.PI / 2); // l'asse punta verso -X
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: time,
      uColor: { value: new THREE.Color(color) },
      uPower: { value: power },
      uLength: { value: length },
      uDiamonds: { value: diamonds },
    },
    vertexShader: `varying vec3 vN; varying vec3 vView; varying float vU; varying float vA; uniform float uLength;
      void main(){ vU = -position.x / uLength; vA = atan(position.y, position.z);
        vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vView = -mv.xyz;
        gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uTime, uPower, uDiamonds; uniform vec3 uColor; varying vec3 vN; varying vec3 vView; varying float vU; varying float vA;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        float facing = pow(abs(dot(normalize(vN), normalize(vView))), 2.2);
        float fade = pow(1.0 - clamp(vU,0.0,1.0), 2.1) * smoothstep(0.0, 0.015, vU);
        float streak = 0.65 + 0.7 * n(vec2(vA*7.0, vU*9.0 - uTime*7.0));
        float shock = 1.0 + uDiamonds * pow(max(0.0, sin(vU*70.0 - 0.6)), 6.0) * (1.0 - vU);
        gl_FragColor = vec4(uColor * uPower * facing * fade * streak * shock, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return mesh;
}

export function createPlume() {
  const group = new THREE.Group();
  for (const n of NOZZLES) {
    const main = n.exit > 10;
    const k = main ? 1 : 0.62;
    const layers = [
      cone(n.exit * 0.5, n.exit * 0.16, 62 * k, 0x7fe4ff, 0.62, 1.8),
      cone(n.exit * 0.82, n.exit * 1.25, 118 * k, 0x2aa0ff, 0.26, 0.4),
      cone(n.exit * 1.0, n.exit * 2.3, 180 * k, 0x1650e8, 0.085, 0),
    ];
    for (const mesh of layers) {
      mesh.position.set(n.exitX - 0.5, n.y, n.z);
      group.add(mesh);
    }
  }

  const COUNT = 650;
  const rand = rng(4242);
  const seeds = Array.from({ length: COUNT }, () => {
    const i = rand() < 0.4 ? 0 : 1 + Math.floor(rand() * 6);
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand());
    return { n: NOZZLES[i], y: Math.cos(a) * r, z: Math.sin(a) * r, phase: rand(), speed: 0.25 + rand() * 0.35, size: 0.3 + rand() * 0.55 };
  });
  const sparks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    COUNT,
  );
  sparks.frustumCulled = false;
  const hot = new THREE.Color(0xbdf6ff);
  const cold = new THREE.Color(0x0b3cc8);
  const color = new THREE.Color();
  const m = new THREE.Matrix4();
  group.add(sparks);

  const glow = new THREE.PointLight(0x49cfff, 950, 110, 2);
  glow.position.set(-194, 0, 0);
  const heat = new THREE.PointLight(0xff6a26, 520, 80, 2);
  heat.position.set(-112, 16, 18);
  group.add(glow, heat);

  function update(t) {
    seeds.forEach((s, i) => {
      const u = (s.phase + t * s.speed) % 1;
      const length = s.n.exit > 10 ? 150 : 95;
      const spread = s.n.exit * (0.45 + u * 1.15);
      const size = s.size * (1 - u * 0.75);
      m.makeScale(size * (1 + u * 3), size, size);
      m.setPosition(s.n.exitX - 2 - u * length, s.n.y + s.y * spread, s.n.z + s.z * spread);
      sparks.setMatrixAt(i, m);
      sparks.setColorAt(i, color.copy(hot).lerp(cold, Math.min(1, u * 1.6)).multiplyScalar(0.95 * Math.min(1, u * 9) * (1 - u) * (1 - u)));
    });
    sparks.instanceMatrix.needsUpdate = true;
    sparks.instanceColor.needsUpdate = true;
  }
  update(0);
  return { group, update };
}
