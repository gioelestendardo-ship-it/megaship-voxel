// Pagina di ripresa: disegna un fotogramma esatto alla volta, con sfocatura di movimento vera
// (piu istanti dentro l'otturatore, ciascuno spostato di una frazione di pixel) e scritte sovrimpresse.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { time } from '../src/voxel/materials.js';
import { VoxelModel } from '../src/voxel/model.js';
import { meshModel } from '../src/voxel/mesher.js';
import { createSky } from '../src/env/sky.js';
import { createLights } from '../src/env/lights.js';
import { createPost } from '../src/fx/post.js';
import { buildWorld, SPIN } from '../src/world.js';
import { BASE_Y, STARSHIP } from '../src/scale/references.js';
import { FPS, DURATION, SHOTS, shotAt } from './regia.js';

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// viraggio da trailer: ombre verso il ciano, alte luci verso l'ambra, contrasto morbido
const Grade = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126,0.7152,0.0722));
      c += vec3(-0.022, 0.008, 0.028) * (1.0 - smoothstep(0.0, 0.55, l));
      c *= mix(vec3(1.0), vec3(1.055, 1.0, 0.925), smoothstep(0.35, 0.95, l));
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
      gl_FragColor = vec4(c, 1.0); }`,
};

/** Separa la Starship dalla sua rampa, per poterla far decollare nella coda. */
function splitStarship(model) {
  const pad = new VoxelModel({ res: model.res, unit: STARSHIP.micro });
  const rocket = new VoxelModel({ res: model.res, unit: STARSHIP.micro });
  for (const [key, c] of model.chunks) {
    const cz = (key % 512) - 256, cy = (Math.floor(key / 512) % 512) - 256, cx = Math.floor(key / 262144) - 256;
    for (let n = 0; n < 32768; n++) {
      if (!c[n]) continue;
      const i = cx * 32 + (n >> 10), j = cy * 32 + ((n >> 5) & 31), k = cz * 32 + (n & 31);
      const y = model.at(j), r = Math.hypot(model.at(i), model.at(k));
      (y >= 26.6 || (y >= 23.5 && r < 4.55) ? rocket : pad).put(i, j, k, c[n]);
    }
  }
  return { pad, rocket };
}

function exhaust() {
  const group = new THREE.Group();
  for (const [r, len, color, power] of [[0.34, 3.2, 0xfff0c8, 3.4], [0.55, 6.5, 0xff8a2a, 1.4], [0.95, 9.5, 0xff4a12, 0.5]]) {
    const geo = new THREE.CylinderGeometry(0.28, r, len, 32, 1, true);
    geo.translate(0, -len / 2, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: time, uColor: { value: new THREE.Color(color) }, uPower: { value: power }, uLen: { value: len } },
      vertexShader: `uniform float uLen; varying float vU; varying vec3 vN; varying vec3 vV; varying float vA;
        void main(){ vU = -position.y / uLen; vA = atan(position.x, position.z); vec4 mv = modelViewMatrix * vec4(position,1.0);
          vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uTime, uPower; uniform vec3 uColor; varying float vU; varying vec3 vN; varying vec3 vV; varying float vA;
        void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
          float k = 0.75 + 0.25 * sin(vU * 46.0 - uTime * 60.0 + vA * 3.0);
          gl_FragColor = vec4(uColor * uPower * f * pow(1.0 - clamp(vU,0.0,1.0), 1.7) * k, 1.0); }`,
    });
    group.add(new THREE.Mesh(geo, mat));
  }
  const light = new THREE.PointLight(0xff8a3a, 26, 14, 2);
  group.add(light);
  return group;
}

async function start() {
  const gl = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 20000);
  const sky = createSky(renderer, scene);
  const lights = createLights(renderer, scene);
  const world = await buildWorld();
  scene.add(world.root);
  const post = createPost(renderer, scene, camera);
  const composer = post.composer;
  composer.insertPass(new ShaderPass(Grade), composer.passes.length - 1);
  composer.renderToScreen = false;

  const split = splitStarship(world.parts.starship.model);
  const original = world.parts.starship.group;
  original.visible = false;
  const padMesh = meshModel(split.pad, { name: 'pad', origin: [STARSHIP.x, BASE_Y, 0] }).group;
  const rocketMesh = meshModel(split.rocket, { name: 'rocket', origin: [STARSHIP.x, BASE_Y, 0] }).group;
  padMesh.rotation.y = rocketMesh.rotation.y = original.rotation.y;
  const flame = exhaust();
  scene.add(padMesh, rocketMesh, flame);
  const refs = ['burj', 'eiffel', 'datum', 'cube'].map((n) => world.parts[n].group).concat([padMesh, rocketMesh]);

  const out = document.getElementById('out');
  const ctx = out.getContext('2d');
  let accum = null;
  const addQuad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tMap: { value: null }, uW: { value: 1 } },
    vertexShader: Grade.vertexShader,
    fragmentShader: 'uniform sampler2D tMap; uniform float uW; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tMap, vUv).rgb * uW, 1.0); }',
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false,
  }));
  const showQuad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tMap: { value: null } },
    vertexShader: Grade.vertexShader,
    fragmentShader: `uniform sampler2D tMap; varying vec2 vUv; void main(){ vec3 c = texture2D(tMap, vUv).rgb;
      float n = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715)))); gl_FragColor = vec4(c + (n-0.5)/255.0, 1.0); }`,
    depthTest: false, depthWrite: false,
  }));

  let W = 0, H = 0;
  function resize(w, h) {
    if (w === W && h === H) return;
    W = w; H = h;
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(1);
    composer.setSize(w, h);
    sky.setPixelRatio(h / 1080);
    camera.aspect = w / h;
    out.width = w; out.height = h;
    accum?.dispose();
    accum = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
  }

  const pose = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 40, roll: 0, up: null };
  function place(shot, t) {
    const u = (t - shot.from) / (shot.to - shot.from);
    pose.up = null;
    shot.pose(u, pose);
    camera.position.copy(pose.position);
    camera.up.set(0, 1, 0);
    if (pose.up) camera.up.fromArray(pose.up).normalize();
    camera.lookAt(pose.target);
    if (pose.roll) camera.rotateZ(pose.roll);
    camera.fov = pose.fov;
    const d = camera.position.distanceTo(pose.target);
    camera.near = THREE.MathUtils.clamp(d * 0.01, 0.02, 3);
    return d;
  }

  function stage(shot, t) {
    time.value = t;
    world.update(t * SPIN, t);
    for (const g of refs) g.visible = shot.refs;
    flame.visible = false;
    rocketMesh.position.y = BASE_Y;
    if (shot.launch) {
      const u = (t - shot.from) / (shot.to - shot.from);
      const lift = 0.25 + 5.2 * u * u + 1.2 * u;
      const shake = 0.012 * Math.sin(t * 91) * (1 - u);
      rocketMesh.position.y = BASE_Y + lift;
      rocketMesh.position.x = STARSHIP.x + shake;
      flame.visible = true;
      flame.position.set(STARSHIP.x + shake, BASE_Y + lift + 2.4, 0);
      flame.scale.setScalar(0.75 + 0.35 * Math.min(1, u * 3));
    }
  }

  function scene3d(shot, t, samples) {
    const black = new THREE.Color(0, 0, 0);
    renderer.setRenderTarget(accum);
    renderer.setClearColor(black, 1);
    renderer.clear();
    // ombre con riquadro fisso per tutta l'inquadratura: nessuno scatto di luce a meta clip
    const mid = place(shot, (shot.from + shot.to) / 2);
    const [center, radius] = shot.shadow || [pose.target.toArray(), null];
    lights.fitShadow(new THREE.Vector3(...center), radius ? radius / 0.9 : Math.min(120, mid * 1.4));
    for (let k = 0; k < samples; k++) {
      // otturatore a 180 gradi: gli istanti coprono meta del fotogramma, mai oltre lo stacco
      const ts = Math.min(shot.to - 1e-4, t + ((k + 0.5) / samples - 0.5) * (0.5 / FPS));
      const tc = Math.max(shot.from, ts);
      stage(shot, tc);
      place(shot, tc);
      if (samples > 1) camera.setViewOffset(W, H, halton(k + 1, 2) - 0.5, halton(k + 1, 3) - 0.5, W, H);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      sky.update(camera);
      renderer.shadowMap.needsUpdate = k === 0;
      composer.render();
      addQuad.material.uniforms.tMap.value = composer.readBuffer.texture;
      addQuad.material.uniforms.uW.value = 1 / samples;
      renderer.setRenderTarget(accum);
      renderer.autoClear = false;
      addQuad.render(renderer);
      renderer.autoClear = true;
    }
    renderer.setRenderTarget(null);
    showQuad.material.uniforms.tMap.value = accum.texture;
    showQuad.render(renderer);
    ctx.drawImage(gl, 0, 0, W, H);
  }

  function text(str, y, size, spacing, color, alpha, weight = 400, scale = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(W / 2, y);
    ctx.scale(scale, scale);
    const px = (size * H) / 1080;
    ctx.font = `${weight} ${px}px "Century Gothic", "Segoe UI Light", sans-serif`;
    ctx.letterSpacing = `${spacing * px}px`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.shadowColor = 'rgba(190,220,255,0.35)';
    ctx.shadowBlur = px * 0.28;
    ctx.fillText(str, (spacing * px) / 2, 0);
    ctx.restore();
  }

  function drawCard(shot, t) {
    const d = shot.to - shot.from, local = t - shot.from;
    ctx.fillStyle = '#010206';
    ctx.fillRect(0, 0, W, H);
    const fade = Math.min(clamp01(local / (shot.title ? 0.12 : 0.35)), clamp01((d - local) / 0.28));
    const zoom = 1 + 0.045 * (local / d);
    if (shot.title) {
      const rule = Math.min(1, local / 1.2);
      text(shot.card[0], H * 0.43, 128, 0.36, '#f1f3f6', fade, 400, zoom);
      ctx.globalAlpha = fade * 0.85;
      ctx.fillStyle = '#ff9a45';
      ctx.fillRect(W / 2 - W * 0.17 * rule, H * 0.535, W * 0.34 * rule, Math.max(1, H / 540));
      ctx.globalAlpha = 1;
      text(shot.sub, H * 0.6, 27, 0.34, '#bcd0ea', fade * clamp01((local - 0.35) / 0.4), 400, zoom);
      const a = fade * clamp01(local / 0.4) * 0.78;
      text('Music: “The Climb” by Scott Buckley · CC BY 4.0 · scottbuckley.com.au', H * 0.82, 21, 0.08, '#c8d6ec', a);
      text('Unofficial fan-made project for non-commercial showcase purposes only.', H * 0.89, 19, 0.04, '#9fb0c8', a);
      text('All trademarks, characters, properties, and music belong to their respective owners.', H * 0.923, 19, 0.04, '#9fb0c8', a);
    } else {
      shot.card.forEach((line, i) => text(line, H * 0.5 + i * H * 0.08, 52, 0.34, '#f1f3f6', fade, 400, zoom));
    }
  }

  const LABELS = [
    { at: [265, -51, 0], name: 'STARSHIP', size: '150 M', from: 0.5, to: 15.1, lift: 30, side: 70 },
    { at: [243, -33, 0], name: 'EIFFEL TOWER', size: '330 M', from: 4.2, to: 15.3, lift: 40 },
    { at: [215, 17, 0], name: 'BURJ KHALIFA', size: '828 M', from: 8.1, to: 15.6, lift: 40 },
    { at: [-20, 66, 0], name: 'MEGASHIP', size: '3,650 M', big: true, from: 20.2, to: 99, lift: 50 },
  ];
  function drawLabels(shot, t) {
    const local = t - shot.from;
    place(shot, t);
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const v = new THREE.Vector3();
    for (const l of LABELS) {
      const a = Math.min(clamp01((local - l.from) / 0.3), clamp01((l.to - local) / 0.3));
      if (!a) continue;
      v.set(...l.at).project(camera);
      const k = H / 1080;
      const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      const lift = (l.lift || 40) * k, side = (l.side || 0) * k;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#8fd8ff';
      ctx.lineWidth = Math.max(1, 1.5 * k);
      ctx.beginPath(); ctx.moveTo(x, y - 6 * k); ctx.lineTo(x + side, y - lift); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 8 * k;
      const px = (l.big ? 38 : 28) * k;
      ctx.letterSpacing = `${px * 0.24}px`;
      ctx.fillStyle = '#f1f3f6';
      ctx.font = `400 ${px}px "Century Gothic", "Segoe UI Light", sans-serif`;
      ctx.fillText(l.name, x + side, y - lift - px * 1.55);
      ctx.fillStyle = '#ffb066';
      ctx.fillText(l.size, x + side, y - lift - px * 0.35);
      ctx.restore();
    }
  }

  function renderAt(t, samples = 1) {
    const shot = shotAt(t);
    ctx.globalAlpha = 1;
    if (shot.card) drawCard(shot, t);
    else {
      scene3d(shot, t, samples);
      if (shot.labels) drawLabels(shot, t);
      if (shot.fade && t > shot.to - shot.fade) {
        ctx.fillStyle = `rgba(0,0,0,${clamp01((t - (shot.to - shot.fade)) / (shot.fade - 0.05))})`;
        ctx.fillRect(0, 0, W, H);
      }
    }
    return shot.id;
  }

  /** Controllo urti: la camera non deve entrare nei voxel (con un margine) lungo tutta la traiettoria. */
  function collisions(shot, steps = 90) {
    const local = new THREE.Vector3();
    let hits = 0;
    const where = new Set();
    for (let n = 0; n <= steps; n++) {
      const t = shot.from + ((shot.to - shot.from) * n) / steps;
      stage(shot, Math.min(t, shot.to - 1e-4));
      place(shot, Math.min(t, shot.to - 1e-4));
      scene.updateMatrixWorld(true);
      const checks = ['hull', 'ring0', 'ring1'].map((k) => [k, world.parts[k].model, world.parts[k].group, 0.9]);
      if (shot.refs) for (const k of ['burj', 'eiffel', 'datum']) checks.push([k, world.parts[k].model, world.parts[k].group, 0.35]);
      if (shot.refs) checks.push(['pad', split.pad, padMesh, 0.25], ['rocket', split.rocket, rocketMesh, 0.25]);
      for (const [name, model, group, margin] of checks) {
        local.copy(camera.position);
        group.worldToLocal(local);
        const s = model.size, m = Math.ceil(margin / s);
        const ci = Math.floor(local.x / s), cj = Math.floor(local.y / s), ck = Math.floor(local.z / s);
        const step = Math.max(1, Math.floor(m / 3));
        let hit = false;
        for (let a = -m; a <= m && !hit; a += step)
          for (let b = -m; b <= m && !hit; b += step)
            for (let c = -m; c <= m && !hit; c += step) if (a * a + b * b + c * c <= m * m && model.get(ci + a, cj + b, ck + c)) hit = true;
        if (hit) { hits++; where.add(`${name}@${t.toFixed(2)}`); break; }
      }
    }
    return { id: shot.id, hits, where: [...where].slice(0, 4) };
  }

  /** Tutto cio che di un'inquadratura decide l'immagine: serve a capire quali blocchi vanno rifatti. */
  function describe(shot) {
    const poses = [];
    if (shot.pose)
      for (let n = 0; n <= 40; n++) {
        pose.up = null;
        shot.pose(n / 40, pose);
        poses.push([...pose.position.toArray(), ...pose.target.toArray(), pose.fov, pose.roll || 0, ...(pose.up || [])].map((v) => +v.toFixed(5)));
      }
    return JSON.stringify({ ...shot, note: undefined, act: undefined, poses });
  }

  resize(1920, 1080);
  window.trailer = { FPS, DURATION, shots: SHOTS, resize, renderAt, collisions, describe, canvas: out };
}

start().catch((e) => { console.error(e); window.trailerError = e.message; });
