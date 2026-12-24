import * as THREE from 'three/webgpu';
import { HALF } from '../sim/config';
import { add, cross, norm, vec, type Vec3 } from '../sim/vec';
import { createHollow } from './hollow';
import { createLandingShadow, createSpider, type SpiderPose, type SpiderState } from './spider';
import { createStage } from './stage';
import { createClimbWorld } from './surface';
import { createWorld } from './world';

/** Seconds each state is shown for when it acts by itself, and how a leap goes. */
const SHOW: [SpiderState, number][] = [['sleeping', 5], ['stalking', 7], ['lifting', 0.9], ['striking', 0.4], ['stalking', 2.5], ['leaping', 2.0], ['stalking', 1.5], ['held', 6], ['shaking', 0.8], ['stalking', 2], ['dead', 7]];
const CROUCH = 1.2, FLIGHT = 0.5, PEAK = 3, WALK = 4;

/**
 * Look test for Longshadow, in the forest and its light: /?scene=spider
 *   at=x,z   where it stands (its hollow without it);  state=   only this state, again and again;  t=   stands still at this second of it
 *   from=x,y,z  to=x,y,z  fov=   camera and aim relative to it: x to its right, y up, z in front of it;  follow   the camera goes with it
 *   health=0..600   blind   bare   without the hollow
 */
export async function startSpider(params: URLSearchParams): Promise<void> {
  const scene = new THREE.Scene(), world = await createWorld(), stage = await createStage(params, scene, Number(params.get('fov') ?? 45));
  scene.add(world.group);
  const ground = createClimbWorld(world.terrain, world.solids, HALF + 2, undefined, world.stems), soil = world.terrain.height;
  const three = (s: string | null, or: number[]) => (s ? s.split(',').map(Number) : or);
  const hollow = await createHollow(soil), [x0, z0] = three(params.get('at'), [hollow.at.x, hollow.at.z]);
  const spider = await createSpider(ground.plant, soil), shadow = createLandingShadow(soil);
  scene.add(spider.root, shadow.mesh);
  if (!params.has('bare')) scene.add(hollow.group);
  world.update(x0, z0, true);

  const yaw0 = Number(params.get('yaw') ?? 0.6), pose: SpiderPose = { state: 'sleeping', time: 0, position: vec(x0, soil(x0, z0), z0), height: 0, heading: vec(Math.sin(yaw0), 0, Math.cos(yaw0)), speed: 0, health: Number(params.get('health') ?? 600), blind: params.has('blind') };
  let land: Vec3 | null = null, take = pose.position, turn = 0, walk = WALK;
  const enter = (state: SpiderState) => {
    pose.state = state; pose.time = 0; pose.height = 0; land = null;
    if (state === 'leaping') { take = pose.position; const p = add(take, pose.heading, leapFar); land = vec(p.x, soil(p.x, p.z), p.z); }
  };
  let leapFar = 5;
  /** Moves the pose as the rules would. */
  const act = (dt: number) => {
    pose.time += dt;
    pose.speed = 0;
    if (pose.state === 'stalking') {
      const a = turn * dt, c = Math.cos(a), s = Math.sin(a), h = pose.heading;
      pose.heading = norm(vec(h.x * c + h.z * s, 0, h.z * c - h.x * s));
      pose.speed = walk;
      const p = add(pose.position, pose.heading, walk * dt);
      pose.position = vec(p.x, soil(p.x, p.z), p.z);
    }
    if (pose.state === 'leaping' && land) {
      const k = Math.min(1, Math.max(0, (pose.time - CROUCH) / FLIGHT)), x = take.x + (land.x - take.x) * k, z = take.z + (land.z - take.z) * k;
      pose.position = vec(x, soil(x, z), z); pose.height = PEAK * 4 * k * (1 - k);
      if (k >= 1) enter('stalking');
    }
  };
  const step = (dt: number) => {
    act(dt);
    spider.draw(dt, pose);
    shadow.draw(dt, land, pose.state === 'leaping' ? Math.max(0, (pose.time - CROUCH) / FLIGHT) : 0);
  };

  // The camera, relative to a place and a front that stay, or that go with the animal.
  const view = { from: three(params.get('from'), [2.6, 0.5, 3.2]), to: three(params.get('to'), [0, 0.5, 0]), fov: Number(params.get('fov') ?? 45), follow: params.has('follow'), anchor: pose.position, front: pose.heading };
  const eye = new THREE.Vector3(), aim = new THREE.Vector3();
  const look = () => {
    if (view.follow) { view.anchor = pose.position; view.front = pose.heading; }
    const f = view.front, r = cross(f, vec(0, 1, 0)), at = ([x, y, z]: number[]) => add(add(add(view.anchor, r, x), vec(0, 1, 0), y), f, z), a = at(view.from), b = at(view.to);
    eye.set(a.x, Math.max(a.y, soil(a.x, a.z) + 0.12), a.z); aim.set(b.x, b.y, b.z);
    stage.camera.position.copy(eye); stage.camera.lookAt(aim); stage.camera.fov = view.fov; stage.camera.updateProjectionMatrix();
  };
  const see = (from: number[], to: number[], fov = 45, follow = false) => Object.assign(view, { from, to, fov, follow, anchor: pose.position, front: pose.heading });

  const only = params.get('state') as SpiderState | null, stop = params.has('t') ? Number(params.get('t')) : NaN, timer = new THREE.Timer(), warmed = stage.warm();
  // Settle in the first state.
  if (only) enter(only);
  spider.draw(0, pose);
  let scenePart = 0, frames = 0;
  const run = { hold: false };
  if (!only) { enter(SHOW[0][0]); turn = 0.7; }
  stage.loop(() => {
    timer.update();
    let dt = Math.min(0.05, timer.getDelta());
    if (!Number.isNaN(stop)) dt = Math.min(1 / 60, Math.max(0, stop - pose.time));
    if (!run.hold && dt > 0) {
      if (only) { if (Number.isNaN(stop) && pose.time > (SHOW.find(([s]) => s === only)?.[1] ?? 3) + 1) { pose.position = vec(x0, soil(x0, z0), z0); enter(only); } } else if (pose.time >= SHOW[scenePart][1] && pose.state !== 'leaping') { scenePart = (scenePart + 1) % SHOW.length; if (scenePart === 0) { pose.position = vec(x0, soil(x0, z0), z0); } enter(SHOW[scenePart][0]); turn = SHOW[scenePart][0] === 'stalking' ? 0.7 : 0; }
      step(dt);
    } else if (run.hold) spider.draw(0, pose);
    look();
    world.update(eye.x, eye.z); world.look(vec(eye.x, eye.y, eye.z));
    stage.render(aim, !params.has('focus'));
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__spider = {
      see, pose, run, spider, stage, world, view,
      /** Stops the clock and moves on by hand: a state, seconds, and how it walks. */
      play: (state: SpiderState | null, seconds: number, o: { walk?: number; turn?: number; far?: number; rate?: number } = {}) => {
        run.hold = true; walk = o.walk ?? walk; turn = o.turn ?? turn; leapFar = o.far ?? leapFar;
        if (state) enter(state);
        const n = Math.round(seconds * (o.rate ?? 60));
        for (let i = 0; i < n; i++) step(1 / (o.rate ?? 60));
      },
      place: (x: number, z: number, yaw: number) => { pose.position = vec(x, soil(x, z), z); pose.heading = vec(Math.sin(yaw), 0, Math.cos(yaw)); world.update(x, z, true); },
    };
    document.documentElement.dataset.frames = String(++frames);
    if (frames === 4) warmed();
  });
}
