import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { FollowCamera, FOV } from '../game/camera';
import { FixedClock } from '../game/clock';
import { daylight } from '../game/daylight';
import { Session, type Body } from '../game/session';
import { Controls } from '../input/controls';
import { cellCentre, GRID, HALF, NEST_RADIUS } from '../sim/config';
import { feelTarget, Gait, type Frame } from '../sim/gait';
import { Locomotion, STANCE, type World } from '../sim/locomotion';
import { add, lerp, norm, vec, type Vec3 } from '../sim/vec';
import { createAnt } from './ant';
import { carried } from './sets';
import { createMinimap } from './minimap';
import { createSisters } from './sisters';
import { createStage } from './stage';
import { createClimbWorld } from './surface';
import { createWorld } from './world';

/** The player's body: in first person it faces where the player looks. */
class PlayerBody implements Body {
  constructor(readonly walk: Locomotion, private readonly world: World, private readonly face: () => Vec3 | undefined) {}
  get position(): Vec3 { return this.walk.position; }
  get speed(): number { return this.walk.speed; }
  climb(): void { this.walk.climb(); }
  release(): void { this.walk.release(); }
  place(p: Vec3): void { const floor = this.world.ray(p, vec(0, -1, 0), 20); this.walk.place(add(floor?.point ?? p, vec(0, STANCE, 0)), vec(-1, 0, 0)); }
  step(move: Vec3, maxSpeed: number): void {
    this.walk.step(move, maxSpeed, this.face());
  }
}

/** The game: the whole forest floor with the rules running in it. */
export async function startGame(params: URLSearchParams): Promise<void> {
  // Lighter settings than the look test, which draws stills.
  if (!params.has('scale')) params.set('scale', '0.8');
  if (!params.has('taps')) params.set('taps', '14');
  const scene = new THREE.Scene(), scentMap = new THREE.DataTexture(new Float32Array(GRID * GRID * 2), GRID, GRID, THREE.RGFormat, THREE.FloatType);
  scentMap.magFilter = scentMap.minFilter = THREE.LinearFilter;
  const smell = uniform(0);
  const world = await createWorld();
  const [stage, ant] = await Promise.all([createStage(params, scene, FOV.first, undefined, { map: scentMap, half: HALF, strength: smell }), createAnt(world.terrain)]);
  scene.add(world.group, world.below, ant.root);
  scene.updateMatrixWorld(true);
  // The thatch of the nest carries the ants a little above the soil.
  const thatch = (x: number, z: number) => { const r = Math.hypot(x, z); return 0.25 * Math.min(1, Math.max(0, (NEST_RADIUS - r) / 0.8)) * Math.min(1, Math.max(0, (r - 0.8) / 0.3)); };
  const ground = createClimbWorld(world.terrain, world.solids, HALF + 2, thatch, world.stems, world.nest);

  const scentData = (scentMap.image as { data: Float32Array }).data;
  for (let c = 0; c < GRID * GRID; c++) { const p = cellCentre(c); scentData[c * 2 + 1] = ground.terrain(p.x, p.z); }
  scentMap.needsUpdate = true;

  const view = new FollowCamera(), clock = new FixedClock(), controls = new Controls(stage.renderer.domElement);
  view.switchTo('first');
  const start = vec(0, 0, -6), walk = new Locomotion(ground, vec(start.x, ground.terrain(start.x, start.z) + STANCE, start.z), norm(vec(18, 0, -18)));
  view.forward = walk.heading;
  const run = new Session({ seed: 1, body: new PlayerBody(walk, ground, () => (view.mode === 'first' ? view.direction(0, 1, walk.up) : undefined)), heightOf: world.heightOf, nest: world.nest, soil: ground.terrain });
  world.showFood(run.food.sources);
  world.update(start.x, start.z, true);

  const now = (): Frame => ({ position: walk.position, up: walk.up, heading: walk.heading, going: walk.going, speed: walk.speed, grip: walk.grip });
  let last = now(), next = last;
  const gait = new Gait(ant.home, next, (at, f) => (walk.stem ? walk.foothold(walk.stem, at) : ground.plant(at, f))), loose = new Map<number, THREE.Mesh>();
  const pieces = { fruit: carried('fruit'), seed: carried('seed'), meat: carried('meat') };
  stage.lit(world.below, ant.root, ...Object.values(pieces));

  // Plain read-out until the designed one is built.
  const text = (css: string) => { const p = document.createElement('p'); p.style.cssText = `position:fixed;margin:0;color:#f6f1e4;font:16px/1.4 "Avenir Next",system-ui,sans-serif;text-shadow:0 1px 3px #000,0 0 12px #000;pointer-events:none;${css}`; document.body.append(p); return p; };
  const status = text('left:24px;top:16px;font-size:20px'), prompt = text('left:0;right:0;bottom:22%;text-align:center;font-size:20px');
  text('left:24px;bottom:16px').textContent = 'Click, then look with the mouse. W A S D walk, Shift run, E bite, Q drop, C climb grass, Space lay scent, F smell, V view from behind.';
  const PROMPTS = { take: 'Hold E to bite', biting: 'Biting', pickup: 'E to pick up', eat: 'E to eat' }, NOTICES = { empty: 'The store is empty', full: 'Not hungry' };
  addEventListener('keydown', (e) => { if (e.code === 'Enter' && run.ended) location.reload(); });

  const map = createMinimap(run, world.nest);

  const showLoose = () => {
    const there = new Set(run.food.loose.map((l) => l.id));
    for (const [id, m] of loose) if (!there.has(id)) { scene.remove(m); loose.delete(id); }
    for (const l of run.food.loose) if (!loose.has(l.id)) { const m = carried(l.kind); stage.lit(m); m.position.set(l.x, l.y - 0.06, l.z); scene.add(m); loose.set(l.id, m); }
  };

  const sisters = await createSisters(world.terrain, run.colony.ants, ground.terrain);
  scene.add(sisters.group);

  const timer = new THREE.Timer(), subject = new THREE.Vector3();
  let frames = 0, dark = 0;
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
      run.tick({ move: view.direction(i.right, i.ahead, walk.up), sprint: i.sprint, bite: i.bite, drop: i.drop, scent: i.scent, climb: i.climb });
      next = now();
      sisters.tick();
      smell.value += ((i.smell ? 1 : 0) - smell.value) * 0.3;
      if (run.events.includes('takeover')) { last = next; view.forward = walk.heading; view.up = walk.up; view.pitch = 0.08; }
      if (run.events.length) { ant.hold(run.mandibles.carrying ? pieces[run.mandibles.carrying] : null); showLoose(); }
    }
    if (frames % 6 === 0) {
      world.showFood(run.food.sources);
      world.showStore(run.store.shown);
      status.textContent = `Health ${Math.ceil(run.health.value)}   Energy ${Math.round(run.energy.value)}   Food in the nest ${run.store.total}   Ants ${run.ants}`;
      const answer = run.prompt ? PROMPTS[run.prompt] : walk.stem ? 'C to let go' : walk.within ? 'C to climb the grass' : run.mandibles.carrying && !run.inside && Math.hypot(walk.position.x, walk.position.z) < 6 ? 'Carry it down into the nest' : '';
      prompt.textContent = run.ended ? `The colony has died out. ${Math.floor(run.seconds / 60)} minutes, ${run.playerDeliveries + run.colony.deliveries} food brought in. Press Enter to start again` : run.dying ? 'This ant has died. You go on as another one' : run.notice ? NOTICES[run.notice] : answer;
      if (smell.value > 0.01) { run.scent.cells.forEach((c, i) => { scentData[i * 2] = c; }); scentMap.needsUpdate = true; }
      const d = daylight(run.seconds);
      stage.daylight(d.elevation, d.kelvin, d.progress);
    }

    const a = clock.alpha, mix = (p: Vec3, q: Vec3) => norm(lerp(p, q, a));
    const frame: Frame = { position: lerp(last.position, next.position, a), up: mix(last.up, next.up), heading: mix(last.heading, next.heading), going: next.going, speed: run.dying ? 0 : next.speed, grip: next.grip };
    gait.update(dt, frame, walk.falling);
    ant.drive({ time: timer.getElapsed(), frame, feet: gait.feet, feel: feelTarget(add(frame.position, frame.up, 0), run.food.sources), bite: run.mandibles.prompt === 'biting' });
    sisters.draw(dt, a, frame.position, timer.getElapsed());
    view.update(dt, frame.position, frame.up, ground);
    const depth = ground.terrain(frame.position.x, frame.position.z) - frame.position.y, away = Math.hypot(frame.position.x, frame.position.y - world.nest.y0, frame.position.z);
    const inside = run.inside;
    map.update(dt, view.direction(0, 1, frame.up), frame.up);
    // The eyes take 1.5 s to get used to the dark or the light.
    dark += Math.max(-dt / 1.5, Math.min(dt / 1.5, (inside ? Math.min(1, depth / 3) : 0) - dark));
    stage.underground(dark, subject.copy(view.position as THREE.Vector3).addScaledVector(view.up as THREE.Vector3, 0.32).addScaledVector(view.forward as THREE.Vector3, -0.25));
    world.group.visible = !inside || away < 6; world.below.visible = inside || away < 12; sisters.group.visible = world.group.visible;
    world.update(frame.position.x, frame.position.z);
    stage.camera.position.copy(view.position as THREE.Vector3);
    stage.camera.up.copy(view.up as THREE.Vector3);
    stage.camera.lookAt(view.target.x, view.target.y, view.target.z);
    if (stage.camera.fov !== FOV[view.mode]) { stage.camera.fov = FOV[view.mode]; stage.camera.updateProjectionMatrix(); }
    stage.render(subject.copy(frame.position as THREE.Vector3), first);
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__ant = { run, walk, view, gait, world, ground, go: (x: number, z: number, y?: number) => { walk.place(vec(x, (y ?? ground.terrain(x, z)) + STANCE, z), walk.heading); last = next = now(); world.update(x, z, true); } };
    document.documentElement.dataset.frames = String(++frames);
    if (frames === 4) warmed();
  });
}
