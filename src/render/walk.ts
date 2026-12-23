import * as THREE from 'three/webgpu';
import { FollowCamera, FOV } from '../game/camera';
import { FixedClock } from '../game/clock';
import { SPRINT, WALK } from '../game/run';
import { Controls } from '../input/controls';
import { feelTarget, Gait, type Frame } from '../sim/gait';
import { Locomotion, STANCE } from '../sim/locomotion';
import { lerp, norm, vec } from '../sim/vec';
import { createAnt } from './ant';
import { createGround } from './ground';
import { createScenery } from './scenery';
import { berry, branch } from './sets';
import { createStage } from './stage';
import { createClimbWorld } from './surface';

const HALF = 26;

/** Walking demo: one ant on the ground, stones and a branch, steered with the keyboard and mouse. */
export async function startWalk(params: URLSearchParams): Promise<void> {
  // Lighter settings than the look test, which draws stills.
  if (!params.has('scale')) params.set('scale', '0.8');
  if (!params.has('taps')) params.set('taps', '14');
  const scene = new THREE.Scene(), ground = await createGround();
  const { mesh: log } = await branch();
  log.rotation.y += Math.PI / 2;
  log.position.set(-1, ground.height(-1, -8) + 1.8, -8);
  const food = vec(3.2, ground.height(3.2, -3.4) + 0.4, -3.4);
  const [stage, scenery, ant] = await Promise.all([createStage(params, scene, FOV.first), createScenery(ground, [[-9, -4, 2], [-5, -5.2, 2], [-1, -7, 2.2], [3, -8.8, 2], [7, -9.8, 2], [3.2, -3.4, 0.9]]), createAnt(ground)]);
  scene.add(ground.mesh, scenery, log, berry(ground, food.x, food.z, 0.08), ant.root);
  scene.updateMatrixWorld(true);
  const solids: THREE.Mesh[] = [log];
  scenery.traverse((o) => { if (o.userData.climb) solids.push(o as THREE.Mesh); });
  const world = createClimbWorld(ground, solids, HALF);

  const body = new Locomotion(world, vec(0, ground.height(0, 0) + STANCE + 0.1, 0)), view = new FollowCamera(), clock = new FixedClock(), controls = new Controls(stage.renderer.domElement);
  view.switchTo(params.get('walk') === 'third' ? 'third' : 'first');
  body.step(vec(0, 0, 0), WALK);
  const now = (): Frame => ({ position: body.position, up: body.up, heading: body.heading, going: body.going, speed: body.speed });
  let last = now(), next = last;
  const gait = new Gait(ant.home, next, world.plant), sources = [{ ...food, left: 1 }];

  const help = document.createElement('p');
  help.textContent = 'W A S D to walk, Shift to run. Click the picture to look around with the mouse, Esc to release it. V to switch between the ant’s eyes and the view from behind.';
  help.style.cssText = 'position:fixed;left:24px;bottom:16px;margin:0;color:#f6f1e4;font:16px/1.4 "Avenir Next",system-ui,sans-serif;text-shadow:0 1px 3px #000,0 0 12px #000;pointer-events:none';
  document.body.append(help);

  const timer = new THREE.Timer(), subject = new THREE.Vector3(), up = new THREE.Vector3();
  let frames = 0;
  const warmed = stage.warm();
  stage.loop(() => {
    timer.update();
    const dt = Math.min(0.1, timer.getDelta()), m = controls.mouse();
    if (controls.switchView()) view.switchTo(view.mode === 'first' ? 'third' : 'first');
    const first = view.mode === 'first';
    view.look(m.dx, m.dy, 1, false);
    view.zoom(m.wheel);
    for (let n = clock.advance(dt); n > 0; n--) {
      const i = controls.read();
      last = next;
      body.step(view.direction(i.right, i.ahead, body.up), i.sprint ? SPRINT : WALK, first ? view.direction(0, 1, body.up) : undefined);
      next = now();
    }
    const a = clock.alpha, mix = (p: typeof last.up, q: typeof last.up) => norm(lerp(p, q, a));
    const frame: Frame = { position: lerp(last.position, next.position, a), up: mix(last.up, next.up), heading: mix(last.heading, next.heading), going: next.going, speed: next.speed };
    gait.update(dt, frame, body.falling);
    ant.drive({ time: timer.getElapsed(), frame, feet: gait.feet, feel: feelTarget(frame.position, sources) });
    view.update(dt, frame.position, frame.up, world);
    stage.camera.position.copy(view.position as THREE.Vector3);
    stage.camera.up.copy(up.copy(view.up as THREE.Vector3));
    stage.camera.lookAt(view.target.x, view.target.y, view.target.z);
    if (stage.camera.fov !== FOV[view.mode]) { stage.camera.fov = FOV[view.mode]; stage.camera.updateProjectionMatrix(); }
    stage.render(subject.copy(frame.position as THREE.Vector3), first);
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__walk = { body, view, gait, log };
    document.documentElement.dataset.frames = String(++frames);
    if (frames === 4) warmed();
  });
}
