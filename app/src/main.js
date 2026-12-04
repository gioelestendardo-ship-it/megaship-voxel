import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { time } from './voxel/materials.js';
import { createSky } from './env/sky.js';
import { createLights } from './env/lights.js';
import { createPost } from './fx/post.js';
import { createCameraRig } from './ui/camera.js';
import { createHud } from './ui/hud.js';
import { buildWorld, SPIN } from './world.js';

async function start() {
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 1, 20000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.zoomToCursor = true;
  controls.zoomSpeed = 1.15;
  controls.minDistance = 1;
  controls.maxDistance = 3000;
  // scorrimento verso destra lungo la fila dei paragoni: frecce, rotella orizzontale o Maiusc + rotella
  controls.keyPanSpeed = 28;
  controls.listenToKeyEvents(window);

  const sky = createSky(renderer, scene);
  const lights = createLights(renderer, scene);
  const loading = document.getElementById('loading');
  const world = await buildWorld((label, done) => { loading.textContent = `Assemblaggio · ${label} · ${Math.round(done * 100)}%`; });
  scene.add(world.root);
  const post = createPost(renderer, scene, camera);
  const rig = createCameraRig(camera, controls);

  const state = { paused: false, angle: 0, elapsed: 0, ratio: 1, samples: 4, cap: 60, fps: 60, frame: 0, auto: true };
  const maxRatio = Math.min(devicePixelRatio || 1, 1.5);
  const hud = createHud({ scene, camera, rig, state, world });

  function resize(ratio = state.ratio) {
    state.ratio = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    post.setSize(innerWidth, innerHeight, ratio);
    sky.setPixelRatio(ratio);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  resize(maxRatio);
  rig.goto('globale', true);

  let userMoved = false;
  controls.addEventListener('start', () => { userMoved = true; rig.cancel(); hud.clearActive(); });
  document.getElementById('presets').addEventListener('click', () => { userMoved = false; });
  const side = new THREE.Vector3();
  function slide(pixels) {
    const distance = camera.position.distanceTo(controls.target);
    const perPixel = (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / innerHeight;
    side.setFromMatrixColumn(camera.matrix, 0).multiplyScalar(pixels * perPixel);
    camera.position.add(side);
    controls.target.add(side);
    userMoved = true;
    rig.cancel();
    hud.clearActive();
  }
  // MOTIVAZIONE: in cattura, prima di OrbitControls, che userebbe lo stesso evento per lo zoom
  addEventListener('wheel', (e) => {
    const sideways = e.shiftKey ? e.deltaY || e.deltaX : Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0;
    if (!sideways || e.ctrlKey || e.target !== canvas) return;
    e.preventDefault();
    e.stopPropagation();
    slide(sideways * (e.deltaMode === 1 ? 16 : 1));
  }, { capture: true, passive: false });
  addEventListener('keydown', (e) => {
    if (!e.key.startsWith('Arrow')) return;
    userMoved = true;
    rig.cancel();
    hud.clearActive();
  });
  addEventListener('resize', () => {
    resize(Math.min(state.ratio, Math.min(devicePixelRatio || 1, 1.5)));
    if (!userMoved) rig.goto(rig.active, true);
  });

  function draw() {
    time.value = state.elapsed;
    world.update(state.angle, state.elapsed);
    const distance = camera.position.distanceTo(controls.target);
    camera.near = THREE.MathUtils.clamp(distance * 0.012, 0.01, 4);
    camera.updateProjectionMatrix();
    sky.update(camera);
    const refit = lights.fitShadow(controls.target, distance);
    // le ombre si ricalcolano solo quando serve: anelli in moto (un fotogramma su due) o inquadratura nuova
    renderer.shadowMap.needsUpdate = refit || state.frame < 3 || (!state.paused && state.frame % 2 === 0);
    post.render();
    hud.update(performance.now());
    state.frame++;
  }

  // qualita adattiva a gradini: prima si dimezza l'antialiasing, poi si riduce un poco la densita dei pixel
  const levels = [[4, maxRatio], [2, maxRatio]];
  for (let r = maxRatio - 0.15; r > 0.76; r -= 0.15) levels.push([2, r]);
  levels.push([2, 0.75]);
  let level = 0;
  function setLevel(n) {
    level = n;
    state.samples = levels[n][0];
    post.setSamples(state.samples);
    resize(levels[n][1]);
  }
  let acc = 0;
  let frames = 0;
  let slow = 0;
  function adapt(dt) {
    acc += dt;
    frames++;
    if (acc < 1) return;
    state.fps = frames / acc;
    acc = 0;
    frames = 0;
    if (!state.auto || document.hidden) return;
    if (state.fps < 50) slow++;
    else slow = state.fps > 58 ? Math.min(0, slow) - 1 : 0;
    if (slow >= 2 && level < levels.length - 1) { setLevel(level + 1); slow = 0; }
    else if (slow <= -8 && level > 0) { setLevel(level - 1); slow = 0; }
  }

  let last = performance.now();
  let due = last;
  let manual = false;
  function loop(now) {
    requestAnimationFrame(loop);
    // MOTIVAZIONE: tetto a 60 fps; sugli schermi piu veloci i fotogrammi in piu scalderebbero solo la scheda
    if (state.cap) {
      if (now < due - 3) return;
      due = Math.max(due + 1000 / state.cap, now);
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    adapt((now - last) / 1000);
    last = now;
    if (manual) return;
    state.elapsed += dt;
    if (!state.paused) state.angle += dt * SPIN;
    rig.update(dt);
    draw();
  }
  requestAnimationFrame(loop);

  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');

  // API per verifiche automatiche e render deterministico a fotogrammi
  window.__app = {
    ready: true,
    three: renderer,
    rig,
    camera,
    controls,
    world,
    state,
    hud,
    view(position, target) {
      rig.cancel();
      camera.position.fromArray(position);
      controls.target.fromArray(target);
      controls.update();
    },
    renderAt(t) {
      manual = true;
      state.elapsed = t;
      state.angle = t * SPIN;
      state.frame = 0;
      rig.update(0);
      draw();
    },
    resume() { manual = false; last = due = performance.now(); },
    setQuality(ratio, samples = 4) { state.auto = false; state.samples = samples; post.setSamples(samples); resize(ratio); },
    bench(n = 60) {
      const pixel = new Uint8Array(4);
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        state.angle += SPIN / 60;
        draw();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      }
      return (performance.now() - t0) / n;
    },
    stats() {
      return {
        ...world.stats(),
        ratio: state.ratio,
        samples: state.samples,
        fps: Math.round(state.fps),
        gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'n/d',
      };
    },
  };
  document.getElementById('loading').classList.add('done');
}

// un fotogramma di attesa perche il messaggio di caricamento sia visibile durante la costruzione
requestAnimationFrame(() => setTimeout(async () => {
  try {
    await start();
  } catch (error) {
    console.error(error);
    document.getElementById('loading').textContent = `Impossibile avviare la scena 3D: ${error.message}`;
  }
}, 30));
