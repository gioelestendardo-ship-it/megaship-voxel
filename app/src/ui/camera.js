// Preset di inquadratura calcolati sulle proporzioni dello schermo, con voli fluidi.
import * as THREE from 'three';

// ogni vista inquadra uno o piu volumi: [xMin, xMax, yMin, yMax, zMin, zMax]
const SHIP = [[-182.5, 182.5, -47, 47, -34, 34], [-141, -80, -3, 3, -85, 85], [-14, 80, -62, 62, -62, 62], [156, 182.5, -43, 43, -43, 43]];
const BURJ = [204, 226, -67, 17, -10, 10];
const EIFFEL = [235, 251, -67, -33, -6.5, 6.5];
const STARSHIP = [259, 271, -67, -50, -3, 3];
const DATUM = [-183, 276, -68, -66, -2, 2];
const PLUME = [-228, -182.5, -30, 30, -30, 30];

export const PRESETS = {
  globale: { label: 'Vista Globale', boxes: [...SHIP, BURJ, EIFFEL, STARSHIP, DATUM, PLUME], dir: [0.24, 0.28, 0.93], margin: 1.04 },
  confronto: { label: 'Confronto Scala', boxes: [...SHIP, BURJ, EIFFEL, STARSHIP, DATUM, [-60, 60, 70, 84, 0, 1]], dir: [0, 0.02, 1], margin: 1.08 },
  anelli: { label: 'Anelli Rotanti', boxes: [[-16, 81, -60, 60, -60, 60]], dir: [0.56, 0.33, 0.76], margin: 1.04 },
  motori: { label: 'Motori', boxes: [[-228, -140, -34, 38, -34, 34]], dir: [-0.5, 0.27, 0.83], margin: 1.06 },
  starship: { label: 'Zoom Starship', boxes: [[259, 272, -67, -51, -3, 3]], dir: [0.22, 0.07, 0.97], margin: 1.18 },
};

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function createCameraRig(camera, controls) {
  let tween = null;
  let active = 'globale';

  /** Distanza e centro esatti perche tutti gli spigoli stiano nel fotogramma, a qualsiasi proporzione. */
  function pose(name) {
    const p = PRESETS[name];
    const dir = new THREE.Vector3(...p.dir).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
    const up = dir.clone().cross(right);
    const points = [];
    for (const b of p.boxes)
      for (const x of [b[0], b[1]]) for (const y of [b[2], b[3]]) for (const z of [b[4], b[5]]) points.push(new THREE.Vector3(x, y, z));
    const target = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const tanH = tanV * camera.aspect;
    const v = new THREE.Vector3();
    let distance = 0;
    for (let pass = 0; pass < 6; pass++) {
      distance = 0;
      for (const q of points) {
        v.copy(q).sub(target);
        distance = Math.max(distance, v.dot(dir) + (Math.abs(v.dot(right)) * p.margin) / tanH, v.dot(dir) + (Math.abs(v.dot(up)) * p.margin) / tanV);
      }
      if (pass === 5) break;
      // ricentra sull'ingombro proiettato
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const q of points) {
        v.copy(q).sub(target);
        const depth = distance - v.dot(dir);
        const sx = v.dot(right) / depth;
        const sy = v.dot(up) / depth;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      target.addScaledVector(right, ((x0 + x1) / 2) * distance).addScaledVector(up, ((y0 + y1) / 2) * distance);
    }
    return { target, offset: dir.multiplyScalar(distance) };
  }

  function apply(target, offset) {
    controls.target.copy(target);
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
  }

  function goto(name, instant = false) {
    active = name;
    const to = pose(name);
    if (instant) {
      tween = null;
      controls.enabled = true;
      apply(to.target, to.offset);
      controls.update();
      return;
    }
    // azzera l'inerzia residua dei controlli prima del volo
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
    const from = {
      target: controls.target.clone(),
      sph: new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)),
    };
    const end = new THREE.Spherical().setFromVector3(to.offset);
    let dTheta = end.theta - from.sph.theta;
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
    tween = { t: 0, from, end, dTheta, target: to.target };
  }

  function update(dt) {
    if (!tween) {
      controls.update();
      return;
    }
    tween.t = Math.min(1, tween.t + dt / 1.9);
    const e = ease(tween.t);
    const { from, end } = tween;
    const r0 = from.sph.radius;
    const r1 = end.radius;
    const radius = r0 * Math.pow(r1 / r0, e); // zoom logaritmico
    // il bersaglio segue lo zoom, cosi il soggetto non esce mai di campo
    const k = Math.abs(r1 - r0) > Math.max(r0, r1) * 0.25 ? (radius - r0) / (r1 - r0) : e;
    const target = from.target.clone().lerp(tween.target, k);
    const sph = new THREE.Spherical(radius, from.sph.phi + (end.phi - from.sph.phi) * e, from.sph.theta + tween.dTheta * e);
    apply(target, new THREE.Vector3().setFromSpherical(sph));
    if (tween.t >= 1) {
      tween = null;
      controls.update();
    }
  }

  function cancel() {
    tween = null;
  }

  return { goto, update, cancel, get active() { return active; }, get flying() { return !!tween; } };
}
