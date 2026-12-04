// Sole direzionale netto, riempimento freddo, mappa ambiente procedurale per i metalli.
import * as THREE from 'three';
import { SUN_DIR } from './sky.js';

function environment(renderer) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec3 vDir; void main(){ vec3 d=normalize(vDir);
        vec3 c = mix(vec3(0.07,0.075,0.10), vec3(0.20,0.26,0.40), smoothstep(-0.6,0.9,d.y));
        c += vec3(0.55,0.36,0.20) * pow(max(dot(d, normalize(vec3(0.2,-0.55,0.8))),0.0), 3.0);
        c += vec3(0.25,0.40,0.75) * pow(max(dot(d, normalize(vec3(-0.8,0.1,-0.6))),0.0), 4.0);
        gl_FragColor = vec4(c,1.0); }`,
    }),
  ));
  const panel = (dir, color, size) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(size, 24), new THREE.MeshBasicMaterial({ color }));
    m.position.copy(dir).multiplyScalar(40);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel(SUN_DIR, new THREE.Color(16, 13, 10), 5);
  panel(new THREE.Vector3(0.9, 0.15, 0.35).normalize(), new THREE.Color(1.6, 1.5, 1.4), 7);
  panel(new THREE.Vector3(-0.4, 0.5, 0.75).normalize(), new THREE.Color(0.9, 1.1, 1.5), 6);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(scene, 0.03).texture;
  pmrem.dispose();
  return tex;
}

export function createLights(renderer, scene) {
  scene.environment = environment(renderer);
  scene.environmentIntensity = 0.75;

  const sun = new THREE.DirectionalLight(0xfff1dc, 2.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0002;
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight(0x7fa6ff, 0.85);
  fill.position.set(-0.7, -0.25, 0.4);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 0.7);
  rim.position.set(-0.3, 0.35, -0.9);
  scene.add(fill, rim, new THREE.HemisphereLight(0x9db6e8, 0x4a3a30, 0.42));

  let lastKey = '';
  const center = new THREE.Vector3();
  /** Il riquadro d'ombra si stringe quando ci si avvicina: dettaglio netto anche sulla Starship. */
  function fitShadow(target, distance) {
    const wide = distance > 130;
    const radius = wide ? 260 : Math.pow(2, Math.ceil(Math.log2(Math.max(3, distance * 0.9))));
    center.set(30, -10, 0);
    if (!wide) {
      const step = radius / 8;
      center.set(Math.round(target.x / step), Math.round(target.y / step), Math.round(target.z / step)).multiplyScalar(step);
    }
    const key = `${radius}|${center.x}|${center.y}|${center.z}`;
    if (key === lastKey) return false;
    lastKey = key;
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(SUN_DIR, 600);
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -radius;
    cam.right = cam.top = radius;
    cam.near = 50;
    cam.far = 1200;
    cam.updateProjectionMatrix();
    sun.shadow.normalBias = Math.max(0.008, radius / 3200);
    return true;
  }
  return { fitShadow };
}
