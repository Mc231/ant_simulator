import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createAnt, type AntPose } from './ant';
import { createGround, type Surface } from './ground';
import { createScenery } from './scenery';
import { beetle, berry, branch, foodPiece, scentTrail, seeds, thatch } from './sets';
import { createStage } from './stage';

/** Camera position relative to the ant, look-at offset, field of view. */
const VIEWS: Record<string, [number[], number[], number]> = {
  hero: [[1.25, 0.42, -1.62], [0.02, 0.05, -0.12], 26],
  side: [[2.9, 0.4, 0.05], [0, 0.0, 0.02], 26],
  face: [[0.42, 0.16, -1.05], [0.02, 0.03, -0.2], 26],
  game: [[0.5, 1.35, 3.3], [0, 0.1, -0.4], 35],
  low: [[-1.7, 0.14, -1.9], [0, 0.05, 0], 30],
  berry: [[2.3, 0.7, 0.05], [0, 0.18, -0.62], 32],
  berrygame: [[1.1, 1.25, 2.6], [0.1, 0.1, -0.75], 35],
  seeds: [[1.7, 0.75, 0.5], [0, 0.0, -0.75], 34],
  beetle: [[2.8, 1.1, -1.7], [0, 0.1, -0.75], 36],
  nest: [[1.5, 2.1, 1.5], [0.0, 0.0, -0.9], 38],
};

export async function startLookdev(params: URLSearchParams): Promise<void> {
  const scene = new THREE.Scene(), set = params.get('set') ?? '';
  const ground = await createGround(set === 'nest' || set === 'delivered' ? [0, -2.4] : undefined);
  // Set pieces for the design review; the game places the same objects at their real distances.
  let floor: Surface = ground;
  const pose: AntPose = { x: 0, z: 0, yaw: 0 }, others: AntPose[] = [], clear: [number, number, number][] = [];
  if (set === 'berry' || set === 'bite' || set === 'empty' || set === 'biting') {
    clear.push([0, -1.05, 0.75]);
    scene.add(berry(ground, 0, -1.12, { berry: 0.08, bite: 0.22, empty: 0.8, biting: 0.12 }[set]));
    if (set === 'biting') { pose.z = -0.16; pose.bite = true; }
    pose.feel = new THREE.Vector3(0, ground.height(0, -1.12) + 0.4, -0.8);
  } else if (set === 'seeds') { clear.push([0, -1.1, 0.9]); scene.add(seeds(ground, 0, -1.15, 14)); }
  else if (set === 'piece') { const f = foodPiece(); f.position.set(0.42, ground.height(0.42, -0.42) + 0.085, -0.42); scene.add(f); clear.push([0.42, -0.42, 0.35]); }
  else if (set === 'carry') pose.carry = foodPiece();
  else if (set === 'beetle') {
    const b = await branch();
    scene.add(b.mesh); floor = b.over(ground); clear.push([0, 0, 2.5]);
    // Follow the ridge of the branch.
    const ridge = (z: number) => { let x = 0, y = -99; for (let i = -3; i <= 3; i += 0.05) { const h = floor.height(i, z); if (h > y) { y = h; x = i; } } return x; };
    pose.x = ridge(-0.35); pose.z = -0.35;
    const bz = -2.0, bx = ridge(bz), at = new THREE.Vector3(bx, floor.height(bx, bz), bz);
    scene.add(await beetle(at, floor.normal(bx, bz), 1.2));
  } else if (set === 'nest' || set === 'delivered') {
    clear.push([0, -2.4, 3.2]); scene.add(thatch(ground, 0, -2.4));
    if (set === 'nest') pose.carry = foodPiece();
    pose.z = -0.85;
    // Ants walk on top of the needles.
    floor = { height: (x, z) => ground.height(x, z) + 0.17, normal: (x, z) => ground.normal(x, z, 0.5) };
    others.push({ x: 0.85, z: -1.75, yaw: 0.9, phase: 2 }, { x: -1.0, z: -2.0, yaw: 2.6, phase: 5 }, { x: 0.5, z: -3.5, yaw: 3.6, phase: 9 }, { x: -1.7, z: -0.5, yaw: -0.6, phase: 4, carry: foodPiece() });
  }
  if (params.has('scent') && set !== 'nest') others.push({ x: 0.35, z: -2.4, yaw: 0.15, phase: 3 }, { x: -0.6, z: -4.6, yaw: 3.3, phase: 6, carry: foodPiece() });
  const [scenery, ant, ...sisters] = await Promise.all([createScenery(ground, clear), createAnt(floor, pose), ...others.map((o) => createAnt(floor, o))]);
  for (const o of sisters) scene.add(o.root);
  scene.add(ground.mesh, scenery, ant.root);

  const [from, at, fov] = VIEWS[params.get('view') ?? 'hero'] ?? VIEWS.hero;
  let trails: THREE.Scene | undefined;
  if (params.has('scent')) {
    trails = new THREE.Scene();
    trails.add(scentTrail(ground, [[0.3, 1.6], [0, 0.2], [0.35, -2], [-0.5, -4.4], [0.4, -7], [2.4, -9.5]].map(([x, z]) => new THREE.Vector2(x, z)).reverse()));
  }
  const { renderer, camera, render } = await createStage(params, scene, fov, trails);
  const target = ant.root.position.clone().add(new THREE.Vector3(...at));
  camera.position.copy(ant.root.position).add(new THREE.Vector3(...from));
  camera.position.y = Math.max(camera.position.y, ground.height(camera.position.x, camera.position.z) + 0.12);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  controls.enableDamping = true;
  controls.minDistance = 0.7;
  controls.maxDistance = 12;
  controls.update();

  // Measuring aid: true cost per frame, one frame in flight at a time.
  const device = (renderer.backend as unknown as { device: GPUDevice }).device, ms: number[] = [];
  let busy = false;
  const measure = params.has('gpu');

  const timer = new THREE.Timer();
  let frames = 0;
  const freeze = params.has('t');
  renderer.setAnimationLoop(() => {
    if (busy) return;
    const t0 = performance.now();
    timer.update();
    const now = freeze ? Number(params.get('t')) : timer.getElapsed();
    ant.update(now);
    for (const o of sisters) o.update(now);
    controls.update();
    render(ant.root.position);
    if (measure && frames > 120 && ms.length < 300) {
      busy = true;
      void device.queue.onSubmittedWorkDone().then(() => {
        busy = false;
        if (ms.push(performance.now() - t0) < 300) return;
        ms.sort((a, b) => a - b);
        document.documentElement.dataset.gpu = `median ${ms[150].toFixed(1)} ms, 95% under ${ms[285].toFixed(1)} ms, slowest 1% ${((ms[297] + ms[298] + ms[299]) / 3).toFixed(1)} ms`;
      });
    }
    document.documentElement.dataset.frames = String(++frames);
  });
}
