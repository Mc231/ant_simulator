import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { PlayerBody } from '../game/body';
import { FollowCamera, FOV } from '../game/camera';
import { FixedClock } from '../game/clock';
import { daylight } from '../game/daylight';
import { TickHint } from '../game/hints';
import { SaveBook, type SaveData } from '../game/save';
import { Save } from '../game/storage';
import { Session } from '../game/session';
import { Controls } from '../input/controls';
import { cellCentre, GRID, HALF, NEST_RADIUS } from '../sim/config';
import { feelTarget, Gait, type Frame } from '../sim/gait';
import { Locomotion, STANCE } from '../sim/locomotion';
import { headOf } from '../sim/combat';
import { add, len, lerp, norm, scale, sub, vec, type Vec3 } from '../sim/vec';
import { Shell } from '../ui/shell';
import { FLASH } from '../ui/texts';
import { createAnt } from './ant';
import { carried } from './sets';
import { createMinimap } from './minimap';
import { createNestPeople, queenLight } from './nest-people';
import { createSisters } from './sisters';
import { createStage } from './stage';
import { overNest, sway } from './standing';
import { createClimbWorld } from './surface';
import { createSpray, createTicks } from './ticks';
import { createWorld } from './world';

/** Where the player of a new colony stands, and where it looks. */
const START = vec(0, 0, -6), LOOKS = norm(vec(18, 0, -18));

/** The game: the whole forest floor with the rules running in it. With `?play` it begins at once and touches no saved colony. */
export async function startGame(params: URLSearchParams, done: () => void): Promise<void> {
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

  let storage: Storage | null = null;
  try { storage = localStorage; } catch { /* blocked: settings and hints last for this visit */ }
  const direct = params.has('play'), book = direct ? null : new SaveBook(storage), reading = book?.read() ?? { kind: 'none' as const };
  const save = new Save(storage, matchMedia('(prefers-reduced-motion: reduce)').matches), blades = world.blades();
  const view = new FollowCamera(), clock = new FixedClock(), controls = new Controls(stage.renderer.domElement);
  const begins = vec(START.x, ground.terrain(START.x, START.z) + STANCE, START.z), walk = new Locomotion(ground, begins, LOOKS);
  const body = new PlayerBody(walk, ground, () => (view.mode === 'first' || view.auto ? view.direction(0, 1, walk.up) : undefined));
  const lookAhead = () => { view.forward = walk.heading; view.up = walk.up; view.pitch = 0.08; };
  let home: Session['colony']['home'] | undefined;
  const colony = (from?: SaveData): Session => {
    walk.place(begins, LOOKS);
    const s = new Session({ seed: direct ? 1 : crypto.getRandomValues(new Uint32Array(1))[0], from, body, home, heightOf: world.heightOf, nest: world.nest, soil: ground.terrain, blades,
      clear: (a, b) => { const d = sub(b, a), l = len(d); return l < 0.15 || !ground.ray(a, scale(d, 1 / l), l - 0.12); } });
    home = s.colony.home;
    view.switchTo('first'); lookAhead();
    return s;
  };
  let run = colony(reading.kind === 'colony' ? reading.data : undefined);
  world.showFood(run.food.sources);
  world.update(START.x, START.z, true);

  const now = (): Frame => ({ position: walk.position, up: walk.up, heading: walk.heading, going: walk.going, speed: walk.speed, grip: walk.grip });
  let last = now(), next = last;
  const gait = new Gait(ant.home, next, (at, f) => (walk.stem ? walk.foothold(walk.stem, at) : ground.plant(at, f))), loose = new Map<number, THREE.Mesh>();
  const pieces = { fruit: carried('fruit'), seed: carried('seed'), meat: carried('meat') };
  stage.lit(world.below, ant.root, ...Object.values(pieces));

  const showLoose = () => {
    const there = new Set(run.food.loose.map((l) => l.id));
    for (const [id, m] of loose) if (!there.has(id)) { scene.remove(m); loose.delete(id); }
    for (const l of run.food.loose) if (!loose.has(l.id)) { const m = carried(l.kind); stage.lit(m); m.position.set(l.x, l.y - 0.06, l.z); scene.add(m); loose.set(l.id, m); }
  };

  const [sisters, ticks, people] = await Promise.all([createSisters(world.terrain, () => run.colony.ants, ground.terrain), createTicks(() => run.enemy.all), createNestPeople(world.nest, ground, () => run)]), spray = createSpray(ground.terrain);
  scene.add(sisters.group, ticks.group, spray.mesh, people.group);
  stage.lit(people.group);
  const chamber = queenLight(world.nest);
  stage.chamber(chamber.at);

  const hinted = () => new TickHint(save.hintsDone, (seen) => { save.hintsDone = [...new Set([...save.hintsDone, ...seen])]; });
  let hint = hinted(), dark = 0;
  /** Another colony takes the place of the present one. */
  const begin = (from?: SaveData): Session => {
    run = colony(from);
    last = next = now();
    for (const m of loose.values()) scene.remove(m);
    loose.clear(); clock.clear(); ticks.clear(); ant.hold(null);
    // Twice, so that nobody is drawn on the way from where they were.
    for (let i = 0; i < 2; i++) { sisters.tick(); people.tick(); }
    hint = hinted(); smell.value = 0;
    return run;
  };
  const shell = new Shell({ settings: save, controls, book, reading, run, begin }), { hud } = shell;
  const map = createMinimap(() => run, world.nest, hud.root);
  const lost = stage.renderer.onDeviceLost.bind(stage.renderer);
  stage.renderer.onDeviceLost = (info) => { lost(info); shell.graphicsLost(); };

  /** A waiting tick is hard to see against the sky, but an ant smells it before it walks under it. */
  const lurks = () => !run.inside && !run.dying && run.enemy.all.some((t) => t.state === 'waiting' && Math.hypot(t.position.x - walk.position.x, t.position.z - walk.position.z) < 5);
  const aim = () => (view.mode === 'first' ? norm(sub(view.target, view.position)) : view.forward);
  const show = () => {
    for (const e of run.events) {
      if (e === 'spray') spray.fire(add(headOf(walk.position, walk.heading), walk.up, 0.02), aim());
      else if (e === 'strike') hud.flash(FLASH.strike);
      else if (e === 'clank') hud.flash(FLASH.clank, false);
      else if (e === 'alarm') hud.flash(FLASH.alarm);
      else if (e === 'shaken') hud.flash(FLASH.shaken);
      else if (e === 'tick-dead') hud.flash(FLASH.dead);
    }
    if (run.events.includes('takeover')) { last = next; lookAhead(); }
    if (run.events.length) { ant.hold(run.mandibles.carrying ? pieces[run.mandibles.carrying] : null); showLoose(); }
  };

  const timer = new THREE.Timer(), subject = new THREE.Vector3(), warmed = stage.warm();
  // `lived` stands still with the game; the picture behind the pages goes on by the timer.
  let frames = 0, lived = 0, wasTitle = false;
  stage.loop(() => {
    timer.update();
    const passed = Math.min(0.1, timer.getDelta()), { playing, prefs } = shell, dt = playing ? passed : 0, m = controls.mouse(), still = prefs.reducedMotion;
    lived += dt;
    if (controls.switchView()) view.switchTo(view.mode === 'first' ? 'third' : 'first');
    const first = view.mode === 'first';
    if (controls.toggleAuto()) { shell.change({ autoCamera: !prefs.autoCamera }); hud.flash(prefs.autoCamera ? FLASH.manual : FLASH.auto); }
    view.auto = shell.prefs.autoCamera;
    // With the automatic camera left and right steer; on a blade of grass they still go round it.
    const steers = view.auto && !walk.stem;
    view.look(m.dx, m.dy, prefs.sensitivity, prefs.invertY);
    view.zoom(m.wheel);
    for (let n = playing ? clock.advance(dt) : 0; n > 0; n--) {
      const i = controls.read();
      last = next;
      run.tick({ move: view.direction(steers ? 0 : i.right, i.ahead, walk.up), sprint: i.sprint, bite: i.bite, drop: i.drop, scent: i.scent, climb: i.climb, acid: i.acid, alarm: i.alarm, aim: aim() });
      next = now();
      sisters.tick();
      ticks.tick();
      people.tick();
      show();
      shell.tick();
      hint.update(1 / 30, run.enemy.all.some((t) => t.open && len(sub(t.position, walk.position)) <= 6), run.enemy.killed > 0);
      smell.value += ((i.smell ? 1 : 0) - smell.value) * 0.3;
    }
    if (frames % 6 === 0) {
      world.showFood(run.food.sources);
      world.showStore(run.store.shown);
      hud.read(run, walk, lurks(), hint.showing);
      if (smell.value > 0.01) { run.scent.cells.forEach((c, i) => { scentData[i * 2] = c; }); scentMap.needsUpdate = true; }
      // The first page always shows the best light of the day.
      const d = daylight(playing || shell.state === 'paused' ? run.seconds : 0);
      stage.daylight(d.elevation, d.kelvin, d.progress);
    }

    const a = clock.alpha, mix = (p: Vec3, q: Vec3) => norm(lerp(p, q, a));
    const frame: Frame = { position: lerp(last.position, next.position, a), up: mix(last.up, next.up), heading: mix(last.heading, next.heading), going: next.going, speed: run.dying ? 0 : next.speed, grip: next.grip };
    gait.update(dt, frame, walk.falling);
    ant.drive({ time: lived, frame, feet: gait.feet, feel: feelTarget(add(frame.position, frame.up, 0), run.food.sources), bite: run.mandibles.prompt === 'biting' || run.combat.biting });
    spray.draw(dt);
    hud.draw(dt, lived, run.enemy.attached !== null || run.dying > 0, first, still);
    view.drive(dt, steers ? controls.steer : 0, run.sprints, frame.position, frame.up, ground, still, steers && controls.ahead > 0 && Math.hypot(frame.position.x, frame.position.z) < 18 ? world.nest.along(frame.position) : null);
    view.update(dt, frame.position, frame.up, ground);

    // Where the picture is taken from: the ant's eyes, or behind a page.
    const title = shell.state === 'title' || (shell.state === 'loading' && !direct), from = title ? overNest(ground, timer.getElapsed(), still) : playing ? view : sway(view, timer.getElapsed(), still), at = title ? from.position : frame.position;
    sisters.draw(dt, a, at, lived);
    ticks.draw(dt, a, lived, at, frame);
    const depth = ground.terrain(at.x, at.z) - at.y, away = Math.hypot(at.x, at.y - world.nest.y0, at.z), inside = run.inside && !title;
    if (playing) map.update(dt, view.direction(0, 1, frame.up), frame.up);
    // The eyes take 1.5 s to get used to the dark or the light.
    const goal = inside ? Math.min(1, depth / 3) : 0;
    dark = title || wasTitle ? goal : dark + Math.max(-dt / 1.5, Math.min(dt / 1.5, goal - dark));
    stage.underground(dark, subject.copy(from.position as THREE.Vector3).addScaledVector(from.up as THREE.Vector3, 0.32).addScaledVector(view.forward as THREE.Vector3, -0.25), chamber.share(from.position));
    world.group.visible = !inside || away < 6; world.below.visible = inside || away < 12; sisters.group.visible = ticks.group.visible = world.group.visible;
    people.draw(dt, a, lived, from.position, world.below.visible);
    world.update(at.x, at.z, title !== wasTitle);
    wasTitle = title;
    world.look(from.position);
    stage.camera.position.copy(from.position as THREE.Vector3);
    stage.camera.up.copy(from.up as THREE.Vector3);
    stage.camera.lookAt(from.target.x, from.target.y, from.target.z);
    if (Math.abs(stage.camera.fov - from.fov) > 0.01) { stage.camera.fov = from.fov; stage.camera.updateProjectionMatrix(); }
    stage.render(subject.copy((title ? from.target : frame.position) as THREE.Vector3), first && !title);
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__ant = { stage, get run() { return run; }, walk, view, gait, world, ground, people, shell, go: (x: number, z: number, y?: number) => { walk.place(vec(x, (y ?? ground.terrain(x, z)) + STANCE, z), walk.heading); last = next = now(); world.update(x, z, true); } };
    document.documentElement.dataset.frames = String(++frames);
    if (frames === 4) { warmed(); people.warmed(); shell.ready(); done(); }
  });
}
