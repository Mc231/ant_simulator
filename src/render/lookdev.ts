import * as THREE from 'three/webgpu';
import { builtinAOContext, mix, mrt, normalView, pass, perspectiveDepthToViewZ, renderOutput, screenUV, uniform, vec3, velocity, vec4 } from 'three/tsl';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createAnt, type AntPose } from './ant';
import { createGround, type Surface } from './ground';
import { lensBlur } from './lens';
import { createScenery } from './scenery';
import { beetle, berry, branch, foodPiece, scentTrail, seeds, thatch } from './sets';
import type { N } from './tsl-util';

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

/** Colour of a black body at the given temperature, 1000-6600 K (Tanner Helland's fit). */
function sunColor(kelvin: number): THREE.Color {
  const t = kelvin / 100, c = (v: number) => Math.min(255, Math.max(0, v)) / 255;
  return new THREE.Color().setRGB(1, c(99.47 * Math.log(t) - 161.12), c(138.52 * Math.log(t - 10) - 305.04), THREE.SRGBColorSpace);
}

export async function startLookdev(params: URLSearchParams): Promise<void> {
  if (!navigator.gpu || !(await navigator.gpu.requestAdapter())) throw new Error('This game needs WebGPU. Please use a current desktop version of Chrome.');
  const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance' });
  const cap = () => Math.min(devicePixelRatio, 2560 / innerWidth, 1440 / innerHeight);
  renderer.setPixelRatio(cap());
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = Number(params.get('ev') ?? 1 + 0.75 * Math.max(0, Number(params.get('day') ?? 0.15) - 0.4));
  document.body.append(renderer.domElement);
  await renderer.init();

  const scene = new THREE.Scene(), set = params.get('set') ?? '', day = Number(params.get('day') ?? 0.15);
  const [ground, env] = await Promise.all([createGround(set === 'nest' || set === 'delivered' ? [0, -2.4] : undefined), new HDRLoader().loadAsync('/assets/hdris/forest_slope.hdr')]);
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
  env.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = scene.background = env;
  scene.backgroundBlurriness = 0.12;
  scene.environmentIntensity = Number(params.get('env') ?? 0.6 - 0.16 * day);
  scene.environmentRotation.y = scene.backgroundRotation.y = Number(params.get('rot') ?? 0);
  scene.add(ground.mesh, scenery, ant.root);

  // Afternoon sun through the canopy, from behind and to the left of the hero view.
  const sun = new THREE.DirectionalLight(sunColor(5200 - 2600 * day), Number(params.get('sun') ?? 9 - 3.5 * day));
  const az = Number(params.get('az') ?? 0.9), el = THREE.MathUtils.degToRad(Number(params.get('el') ?? 35 - 32 * day));
  sun.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(60);
  sun.castShadow = !params.has('noshadow');
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 5, far: 120 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);

  const [from, at, fov] = VIEWS[params.get('view') ?? 'hero'] ?? VIEWS.hero;
  const camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.05, 400);
  const target = ant.root.position.clone().add(new THREE.Vector3(...at));
  camera.position.copy(ant.root.position).add(new THREE.Vector3(...from));
  camera.position.y = Math.max(camera.position.y, ground.height(camera.position.x, camera.position.z) + 0.12);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  controls.enableDamping = true;
  controls.minDistance = 0.7;
  controls.maxDistance = 12;
  controls.update();

  const pipeline = new THREE.RenderPipeline(renderer);
  const pre = pass(scene, camera);
  pre.setMRT(mrt({ output: vec4(normalView, 1), velocity }));
  const preNormal: N = pre.getTextureNode('output'), depth: N = pre.getTextureNode('depth'), vel: N = pre.getTextureNode('velocity');
  const aoPass = ao(depth, preNormal, camera);
  aoPass.radius.value = 0.35;
  aoPass.thickness.value = 0.4;
  aoPass.samples.value = 16;
  const beauty = pass(scene, camera);
  if (!params.has('noao')) beauty.contextNode = builtinAOContext((aoPass.getTextureNode() as N).sample(screenUV).r) as N;
  aoPass.resolutionScale = 0.5;
  const focus = uniform(2), range = uniform(1), aperture = uniform(Number(params.get('blur') ?? 0.055)), maxRadius = uniform(0.03);
  const near = uniform(camera.near), far = uniform(camera.far);
  const viewZ = (uv: N): N => (perspectiveDepthToViewZ(depth.sample(uv).r, near, far) as N).negate();
  const sharp: N = beauty.getTextureNode();
  const blurred: N = params.get('dof') === '0' ? sharp : lensBlur(sharp, viewZ, focus, range, aperture, maxRadius);
  const lens: N = traa(blurred, depth, vel, camera);
  let picture: N = lens;
  if (params.has('scent')) {
    // The world loses its colour and dims; scent is drawn over it, hidden behind anything in front.
    const trails = new THREE.Scene();
    trails.add(scentTrail(ground, [[0.3, 1.6], [0, 0.2], [0.35, -2], [-0.5, -4.4], [0.4, -7], [2.4, -9.5]].map(([x, z]) => new THREE.Vector2(x, z)).reverse()));
    const glow = pass(trails, camera);
    const gd: N = (glow.getTextureNode('depth') as N).r, visible: N = gd.lessThan(depth.r.add(0.0006)).and(gd.lessThan(1)).select(1, 0);
    // Whatever stands in front of the trail keeps its own sharp edge; the glow does not spill over it.
    const covered: N = gd.greaterThan(depth.r.add(0.0006)).and(gd.lessThan(1)).select(0.12, 1);
    const grey: N = lens.rgb.dot(vec3(0.2126, 0.7152, 0.0722));
    const g: N = (gaussianBlur(vec4((glow.getTextureNode() as N).rgb.mul(visible), 1) as N, null, 6) as N).rgb;
    picture = vec4(mix(vec3(grey), lens.rgb, 0.12).mul(vec3(0.42, 0.50, 0.58)).add(g.mul(0.55).mul(covered)), 1);
  }
  pipeline.outputColorTransform = false;
  pipeline.outputNode = renderOutput(picture.add(bloom(picture, 0.16, 0.6, 1.0) as N)) as N;

  addEventListener('resize', () => {
    renderer.setPixelRatio(cap());
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });

  // Measuring aid: true cost per frame, one frame in flight at a time.
  const device = (renderer.backend as unknown as { device: GPUDevice }).device, ms: number[] = [];
  let busy = false;
  const measure = params.has('gpu');

  const timer = new THREE.Timer();
  let frames = 0;
  const subject = new THREE.Vector3(), ahead = new THREE.Vector3();
  const freeze = params.has('t');
  renderer.setAnimationLoop(() => {
    if (busy) return;
    const t0 = performance.now();
    timer.update();
    const now = freeze ? Number(params.get('t')) : timer.getElapsed();
    ant.update(now);
    for (const o of sisters) o.update(now);
    controls.update();
    // The ant itself stays sharp, wherever the camera points; the zone covers its length.
    const d = subject.copy(ant.root.position).sub(camera.position).dot(camera.getWorldDirection(ahead));
    focus.value = d;
    range.value = 0.22 + d * 0.17;
    pipeline.render();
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
