import * as THREE from 'three/webgpu';
import { builtinAOContext, lights, mix, mrt, normalView, pass, perspectiveDepthToViewZ, renderOutput, screenUV, uniform, vec3, velocity, vec4 } from 'three/tsl';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { lensBlur } from './lens';
import type { Smell } from './smell';
import { dimmed } from './shelter';
import { clearing, type N } from './tsl-util';
import { Turns } from './turns';

/** Colour of a black body at the given temperature, 1000-6600 K (Tanner Helland's fit). */
function sunColor(kelvin: number): THREE.Color {
  const t = kelvin / 100, c = (v: number) => Math.min(255, Math.max(0, v)) / 255;
  return new THREE.Color().setRGB(1, c(99.47 * Math.log(t) - 161.12), c(138.52 * Math.log(t - 10) - 305.04), THREE.SRGBColorSpace);
}

/** Daylight that falls in at the entrance, and the faint warmth that lets the queen's outline be seen in her room. */
const HOLE_LIGHT = { color: 0xcfe0ff, intensity: 5, distance: 7, decay: 1.6 }, ROOM_LIGHT = { color: 0xffc890, intensity: 1.3, distance: 7, decay: 1 };

/** How strong the light for the player's own antennae is. */
const SPILL = 1.1;

/** From here on everything is sharp for the eyes of the ant. Its antennae and the ground before its feet are just beyond. */
const NEAREST = 0.15;

/** Most frames that may wait for the graphics card at a time. */
const QUEUE = 4;

export interface Stage {
  renderer: THREE.WebGPURenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera;
  /** Keeps the subject sharp and the shadows centred on it, then draws the frame. @param reach through the ant's eyes everything up to here is sharp too */
  render(subject: THREE.Vector3, firstPerson?: boolean, reach?: number): void;
  /** Time of day: sun height in degrees, colour temperature, and 0 to 1 from afternoon to dusk. */
  daylight(elevation: number, kelvin: number, progress: number): void;
  /** 0 in the open, 1 deep in the nest: no daylight, only a dim glow round the ant's head. @param feelers where the light for its antennae stands @param room 0 near the entrance, 1 near the queen's room, see `chamber` */
  underground(k: number, head: THREE.Vector3, feelers: THREE.Vector3, room?: number): void;
  /** Where the faint light of the queen's room comes from. */
  chamber(at: THREE.Vector3): void;
  /** Things that the light in the nest falls on. */
  lit(...objects: THREE.Object3D[]): void;
  /** The same for what is right before the eye. After `lit`. */
  litNear(...objects: THREE.Object3D[]): void;
  /** Call when the scene is complete; the returned function ends the warm-up after a few frames. */
  warm(): () => void;
  /** Runs the frames. With `?gpu` in the address it also measures their true cost. @param most pictures a second that are enough now; 0: as many as the screen shows @param waits instead of a picture, while the graphics card has not done the last ones yet */
  loop(frame: () => void, most?: () => number, waits?: () => void): void;
  /** The graphics card has done all pictures so far. The very first ones can take it many seconds, since it prepares everything for them. */
  drawn(): Promise<void>;
}

/** Renderer, light and lens, shared by the look test and the game. @param onLost the graphics card has stopped answering, perhaps before this is done; no picture comes any more */
export async function createStage(params: URLSearchParams, scene: THREE.Scene, fov: number, trails?: THREE.Scene, smell?: Pick<Smell, 'over'>, onLost: () => void = () => { /* nobody asked */ }): Promise<Stage> {
  if (!navigator.gpu || !(await navigator.gpu.requestAdapter())) throw new Error('This game needs WebGPU. Please use a current desktop version of Chrome.');
  const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance' });
  const cap = () => Math.min(devicePixelRatio, 2560 / innerWidth, 1440 / innerHeight) * Number(params.get('scale') ?? 1);
  renderer.setPixelRatio(cap());
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = Number(params.get('ev') ?? 1 + 0.75 * Math.max(0, Number(params.get('day') ?? 0.15) - 0.4));
  document.body.append(renderer.domElement);
  // Without a graphics card no picture comes any more: nothing is worked out for one until the page is opened anew.
  const fault = renderer.onDeviceLost.bind(renderer);
  let lost = false, runs = false;
  renderer.onDeviceLost = (info) => {
    fault(info);
    if (lost) return;
    lost = true;
    if (runs) void renderer.setAnimationLoop(null);
    onLost();
  };
  await renderer.init();

  const day = Number(params.get('day') ?? 0.15), env = await new HDRLoader().loadAsync('/assets/hdris/forest_slope.hdr');
  env.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = scene.background = env;
  scene.backgroundBlurriness = 0.12;
  scene.environmentIntensity = Number(params.get('env') ?? 0.6 - 0.16 * day);
  scene.environmentRotation.y = scene.backgroundRotation.y = Number(params.get('rot') ?? 0);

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

  const camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.03, 400);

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
  const near = uniform(camera.near), far0 = uniform(camera.far);
  const viewZ = (uv: N): N => (perspectiveDepthToViewZ(depth.sample(uv).r, near, far0) as N).negate();
  const sharp: N = beauty.getTextureNode();
  const blurred: N = params.get('dof') === '0' ? sharp : lensBlur(sharp, viewZ, focus, range, aperture, maxRadius, Number(params.get('taps') ?? 32));
  const lens: N = traa(blurred, depth, vel, camera);
  let picture: N = lens;
  if (trails) {
    // The world loses its colour and dims; scent is drawn over it, hidden behind anything in front.
    const glow = pass(trails, camera);
    const gd: N = (glow.getTextureNode('depth') as N).r, visible: N = gd.lessThan(depth.r.add(0.0006)).and(gd.lessThan(1)).select(1, 0);
    // Whatever stands in front of the trail keeps its own sharp edge; the glow does not spill over it.
    const covered: N = gd.greaterThan(depth.r.add(0.0006)).and(gd.lessThan(1)).select(0.12, 1);
    const grey: N = lens.rgb.dot(vec3(0.2126, 0.7152, 0.0722));
    const g: N = (gaussianBlur(vec4((glow.getTextureNode() as N).rgb.mul(visible), 1) as N, null, 6) as N).rgb;
    picture = vec4(mix(vec3(grey), lens.rgb, 0.12).mul(vec3(0.42, 0.50, 0.58)).add(g.mul(0.55).mul(covered)), 1);
  }
  if (smell) picture = smell.over(picture, depth, camera);
  pipeline.outputColorTransform = false;
  pipeline.outputNode = renderOutput(picture.add(bloom(picture, 0.16, 0.6, 1.0) as N)) as N;

  addEventListener('resize', () => {
    renderer.setPixelRatio(cap());
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });

  const offset = sun.position.clone(), ahead = new THREE.Vector3(), rel = new THREE.Vector3();
  const render = (subject: THREE.Vector3, firstPerson = false, reach = 0) => {
    // Move the shadow map in coarse steps, so that shadow edges do not crawl while the ant walks.
    sun.target.position.copy(subject).divideScalar(2).round().multiplyScalar(2);
    sun.position.copy(sun.target.position).add(offset);
    // The ant itself stays sharp, wherever the camera points; the zone covers its length.
    const d = rel.copy(subject).sub(camera.position).dot(camera.getWorldDirection(ahead));
    // Through the ant's eyes everything near is sharp; only the distance and the antennae soften.
    const far = Math.max(9.6, reach + 3);
    focus.value = firstPerson ? (far + NEAREST) / 2 : d;
    range.value = firstPerson ? (far - NEAREST) / 2 : 0.22 + d * 0.17;
    clearing.value = firstPerson ? 0 : d - 0.75;
    pipeline.render();
  };
  // Draw everything once, wherever it is, so that nothing has to be prepared when it first comes into view.
  const warm = () => {
    const culled: THREE.Object3D[] = [];
    scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    return () => { for (const o of culled) o.frustumCulled = true; };
  };
  const device = () => (renderer.backend as unknown as { device: GPUDevice }).device;
  const drawn = async () => { await device().queue.onSubmittedWorkDone(); };
  const loop: Stage['loop'] = (frame, most = () => 0, waits = () => { /* nothing to do meanwhile */ }) => {
    if (lost) return;
    runs = true;
    // True cost per frame: one frame in flight at a time, timed until the graphics card has finished it.
    const ms: number[] = [], measure = params.has('gpu'), turns = new Turns(QUEUE);
    let busy = false, n = 0, due = 0;
    const picture = () => {
      // Without this limit frames pile up on a screen that is faster than the graphics card, until one has to wait for all of them.
      if (busy || !turns.free) {
        waits();
        if (!busy && !measure) turns.next(() => { if (!lost) { renderer.updateFrame(); picture(); } });
        return;
      }
      const t0 = performance.now(), enough = measure ? 0 : most();
      if (enough) {
        // A screen never comes to the millisecond; what comes early is taken off the next wait, so that the mean stays.
        if (t0 < due - 3) return;
        due = Math.max(due + 1000 / enough, t0);
      }
      turns.take(frame, drawn);
      // Deleting the result starts the next measurement.
      if (measure && ms.length >= 200 && !document.documentElement.dataset.gpu) { ms.length = 0; n = 60; }
      if (!measure || ++n <= 90 || ms.length >= 200) return;
      const cpu = performance.now() - t0;
      busy = true;
      void drawn().then(() => {
        busy = false;
        if (ms.push(performance.now() - t0) < 200) return;
        ms.sort((a, b) => a - b);
        document.documentElement.dataset.gpu = `median ${ms[100].toFixed(1)} ms, 95% under ${ms[190].toFixed(1)} ms, script ${cpu.toFixed(1)} ms, ${(renderer.info.render.triangles / 1e6).toFixed(1)}M triangles, ${renderer.info.render.drawCalls} draws, ${renderer.domElement.width}x${renderer.domElement.height}`;
      }, () => { busy = false; });
    };
    void renderer.setAnimationLoop(picture);
  };
  // These two shine only on what `lit` names: on every blade of grass they would cost a third of the frame.
  const glow = new THREE.PointLight(0xffe0bd, 0, 8, 1.0), hole = new THREE.PointLight(HOLE_LIGHT.color);
  // The antennae are so close to the lamp that they would be the brightest thing in the picture: a weaker one before them shows their edges.
  const spill = new THREE.PointLight(glow.color, 0, 3, 1.0), nestLights = lights([sun, glow, hole]) as N, nearLights = lights([sun, spill, hole]) as N;
  const soft = !params.has('noshelter'), under = (all: N, objects: THREE.Object3D[]) => {
    for (const o of objects) o.traverse((c) => { const m = (c as THREE.Mesh).material as THREE.NodeMaterial | undefined; if (m) { m.lightsNode = all; if (soft) m.outputNode = dimmed; m.needsUpdate = true; } });
  };
  const lit = (...objects: THREE.Object3D[]) => { under(nestLights, objects); }, litNear = (...objects: THREE.Object3D[]) => { under(nearLights, objects); };
  const chamberAt = new THREE.Vector3();
  let deep = 0, share = 0, day1 = { sun: sun.intensity, env: scene.environmentIntensity, exposure: renderer.toneMappingExposure };
  const light = () => {
    const open = 1 - deep;
    sun.intensity = day1.sun * open; scene.environmentIntensity = day1.env * (0.07 + 0.93 * open);
    renderer.toneMappingExposure = day1.exposure * (1 + 0.5 * deep);
    glow.intensity = 3.4 * deep; spill.intensity = SPILL * deep;
    // One light serves the entrance and the queen's room, since they are never seen together: on the way it goes out here and on again there.
    const low = share > 0.5, l = low ? ROOM_LIGHT : HOLE_LIGHT;
    hole.color.setHex(l.color); hole.distance = l.distance; hole.decay = l.decay; hole.intensity = l.intensity * deep * Math.abs(2 * share - 1);
    if (low) hole.position.copy(chamberAt); else hole.position.set(0, 0, 0);
    hole.updateMatrixWorld();
    // No sun, no shadows: their pass would be drawn for nothing.
    sun.shadow.autoUpdate = open > 0;
  };
  const chamber = (at: THREE.Vector3) => { chamberAt.copy(at); };
  const underground: Stage['underground'] = (k, head, feelers, room = 0) => { deep = k; share = room; glow.position.copy(head); glow.updateMatrixWorld(); spill.position.copy(feelers); spill.updateMatrixWorld(); light(); };
  const daylight = (elevation: number, kelvin: number, progress: number) => {
    const e = THREE.MathUtils.degToRad(elevation);
    offset.set(Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e)).multiplyScalar(60);
    sun.color.copy(sunColor(kelvin));
    day1 = { sun: 9 - 3.5 * progress, env: 0.6 - 0.16 * progress, exposure: 1 + 0.75 * Math.max(0, progress - 0.4) };
    light();
  };
  return { renderer, scene, camera, render, daylight, underground, chamber, lit, litNear, warm, loop, drawn };
}
