// Compone il mondo: ogni modulo riempie un modello voxel, che diventa un gruppo di InstancedMesh.
import * as THREE from 'three';
import { VoxelModel } from './voxel/model.js';
import { meshModel } from './voxel/mesher.js';
import { buildShield, buildCommand, buildForwardTanks, buildDock } from './ship/bow.js';
import { buildSpine } from './ship/spine.js';
import { buildRing, buildBearing, RING } from './ship/rings.js';
import { buildCargo, buildTanks } from './ship/mid.js';
import { buildRadiators, buildReactor, buildEngines } from './ship/aft.js';
import { createPlume } from './fx/plume.js';
import { BASE_Y, BURJ, EIFFEL, STARSHIP, CUBE, buildBurj, buildEiffel, buildStarship, buildDatum, buildReferenceCube } from './scale/references.js';

export const METERS = 10; // metri per unita del mondo
export const VOXEL = 2.5; // lato in metri di un voxel della nave
export const RING_X = [72, -8];
export const SPIN = Math.sqrt(9.81 / RING.spinMeters); // rad/s che danno 1 g al centro del ponte

// MOTIVAZIONE: si cede il controllo fra un modulo e l'altro, altrimenti la pagina resta muta durante la costruzione
const breathe = () => new Promise((done) => setTimeout(done, 0));

export async function buildWorld(progress = () => {}) {
  const root = new THREE.Group();
  const parts = {};
  let quads = 0;
  let voxels = 0;

  function add(name, model, options) {
    const built = meshModel(model, { name, ...options });
    root.add(built.group);
    parts[name] = built;
    quads += built.quads;
    voxels += built.voxels;
    return built;
  }

  const hull = new VoxelModel();
  const steps = [
    ['Dorsale a tralicci', () => buildSpine(hull, -160, 156)],
    ['Scudo frontale', () => buildShield(hull)],
    ['Modulo di comando', () => buildCommand(hull)],
    ['Serbatoi sferici e attracco', () => { buildForwardTanks(hull); buildDock(hull); }],
    ['Moduli cargo', () => buildCargo(hull)],
    ['Serbatoi di propellente', () => buildTanks(hull)],
    ['Radiatori termici', () => buildRadiators(hull)],
    ['Reattore e motori', () => { buildReactor(hull); buildEngines(hull); for (const x of RING_X) buildBearing(hull, x); }],
    ['Facce dello scafo', () => add('hull', hull)],
    ['Anello abitativo A', () => add('ring0', buildRing(0), { origin: [RING_X[0], 0, 0] })],
    ['Anello abitativo B', () => add('ring1', buildRing(1), { origin: [RING_X[1], 0, 0] })],
    ['Burj Khalifa', () => add('burj', buildBurj(), { origin: [BURJ.x, BASE_Y, 0] })],
    ['Torre Eiffel', () => add('eiffel', buildEiffel(), { origin: [EIFFEL.x, BASE_Y, 0] })],
    ['Starship sulla rampa', () => add('starship', buildStarship(), { origin: [STARSHIP.x, BASE_Y, 0] })],
    ['Linea di scala', () => { add('datum', buildDatum()); add('cube', buildReferenceCube(), { origin: [CUBE.x, BASE_Y, 0] }); }],
  ];
  const timings = {};
  for (let n = 0; n < steps.length; n++) {
    const [label, run] = steps[n];
    progress(label, n / steps.length);
    await breathe();
    const t0 = performance.now();
    run();
    timings[label] = Math.round(performance.now() - t0);
  }
  progress('Accensione', 1);

  const rings = [parts.ring0.group, parts.ring1.group];
  parts.starship.group.rotation.y = -2.05; // tre quarti nella vista dedicata: acciaio, scudo termico e flap

  const plume = createPlume();
  root.add(plume.group);

  // ingombro della sola astronave (senza scie): e la misura mostrata nelle etichette
  const ship = parts.hull.box.clone();

  function update(angle, elapsed) {
    rings.forEach((g, i) => { g.rotation.x = (i ? -1 : 1) * angle + (i ? 0.39 : 0.12); });
    plume.update(elapsed);
  }

  return { root, parts, ship, update, timings, stats: () => ({ quads, voxels }) };
}
