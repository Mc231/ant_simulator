import * as THREE from 'three/webgpu';
import { PlayerBody } from '../game/body';
import { FollowCamera, FOV } from '../game/camera';
import { FixedClock } from '../game/clock';
import { daylight } from '../game/daylight';
import { Follower } from '../game/heading';
import { TickHint } from '../game/hints';
import { SaveBook, type SaveData } from '../game/save';
import { Nose } from '../game/senses';
import { Save } from '../game/storage';
import { Session } from '../game/session';
import { LineLight } from '../game/signs';
import { extras, POSED, troupe } from '../game/title-scene';
import { Controls } from '../input/controls';
import { DT, HALF } from '../sim/config';
import { feelTarget, Gait, type Frame } from '../sim/gait';
import { Locomotion, STANCE } from '../sim/locomotion';
import { headOf } from '../sim/combat';
import { add, len, lerp, norm, scale, sub, vec, type Vec3 } from '../sim/vec';
import { showFailure } from '../ui/notices';
import { Shell } from '../ui/shell';
import { FLASH } from '../ui/texts';
import { createAnt } from './ant';
import { meshes, thick } from './characters';
import { behindEyes, dressFeelers } from './feelers';
import { createHearing } from './hearing';
import { carried } from './sets';
import { createLongshadow } from './longshadow';
import { createLoose } from './loose';
import { createMinimap } from './minimap';
import { createNestPeople, queenLight } from './nest-people';
import { createQuestWorld } from './quest-world';
import { createSisters } from './sisters';
import { shelter } from './shelter';
import { createSmell } from './smell';
import { createStage } from './stage';
import { overNest, sway } from './standing';
import { createClimbWorld, litterOn, mound } from './surface';
import { createSpray, createTicks } from './ticks';
import { createWorld } from './world';

/** Where the player of a new colony stands, and where it looks. */
const START = vec(0, 0, -6), LOOKS = norm(vec(18, 0, -18));
/** Pictures a second that are enough behind the main menu, and behind every other page. */
const CALM = 60, STILL = 30;

/** The game: the whole forest floor with the rules running in it. With `?play` it begins at once and touches no saved colony; with `&laying` the queen lays without quest M1. `?noline` leaves out the line in the nest, to measure what it costs. */
export async function startGame(params: URLSearchParams, done: () => void): Promise<void> {
  // Lighter settings than the look test, which draws stills.
  if (!params.has('scale')) params.set('scale', '0.8');
  if (!params.has('taps')) params.set('taps', '14');
  const scene = new THREE.Scene(), world = await createWorld();
  scene.add(world.group, world.below);
  scene.updateMatrixWorld(true);
  const ground = createClimbWorld(world.terrain, world.solids, HALF + 2, mound, world.stems, world.nest), smell = createSmell(ground.terrain, world.nest, () => run, () => follower.trail.points), litter = litterOn(ground);
  let gone = false, /** What a lost graphics card means so far: at first only that there is nothing to be seen. */ onLost = () => { gone = true; showFailure('graphics'); };
  const [stage, ant] = await Promise.all([createStage(params, scene, FOV.first, undefined, smell, () => { onLost(); }), createAnt(world.terrain)]);
  const feelers = dressFeelers(ant.root), wide = thick(meshes(ant.root));
  scene.add(ant.root);

  let storage: Storage | null = null;
  try { storage = localStorage; } catch { /* blocked: settings and hints last for this visit */ }
  const direct = params.has('play'), laying = params.has('laying') || undefined, book = direct ? null : new SaveBook(storage), reading = book?.read() ?? { kind: 'none' as const };
  const save = new Save(storage, matchMedia('(prefers-reduced-motion: reduce)').matches), blades = world.blades();
  const view = new FollowCamera(), clock = new FixedClock(), controls = new Controls(stage.renderer.domElement), follower = new Follower();
  const begins = vec(START.x, ground.terrain(START.x, START.z) + STANCE, START.z), walk = new Locomotion(ground, begins, LOOKS);
  const body = new PlayerBody(walk, ground, () => (view.mode === 'first' || view.auto ? view.direction(0, 1, walk.up) : undefined));
  const lookAhead = () => { view.forward = walk.heading; view.up = walk.up; view.pitch = 0.08; };
  let home: Session['colony']['home'] | undefined;
  const colony = (from?: SaveData): Session => {
    walk.place(begins, LOOKS);
    const s = new Session({ seed: direct ? 1 : crypto.getRandomValues(new Uint32Array(1))[0], from, laying, body, home, heightOf: world.heightOf, nest: world.nest, soil: ground.terrain, blades, litter,
      clear: (a, b) => { const d = sub(b, a), l = len(d); return l < 0.15 || !ground.ray(a, scale(d, 1 / l), l - 0.12); } });
    home = s.colony.home;
    view.switchTo('first'); lookAhead();
    return s;
  };
  let run = colony(reading.kind === 'colony' ? reading.data : undefined);
  follower.keep(run);
  smell.lineless = params.has('noline');
  world.showFood(run.food.sources);
  world.update(START.x, START.z, true);

  const now = (): Frame => ({ position: walk.position, up: walk.up, heading: walk.heading, going: walk.going, speed: walk.speed, grip: walk.grip });
  let last = now(), next = last;
  const gait = new Gait(ant.home, next, (at, f) => (walk.stem ? { at: walk.foothold(walk.stem, at), ground: 'grass' } : ground.plant(at, f))), loose = createLoose(() => run);
  const pieces = { fruit: carried('fruit'), seed: carried('seed'), meat: carried('meat'), soil: carried('soil') };
  /** A loaded colony may begin with something in the mandibles. */
  const holds = () => { ant.hold(run.mandibles.carrying ? pieces[run.mandibles.carrying] : null); };
  holds();
  stage.lit(world.below, ant.root, loose.group, ...Object.values(pieces));
  stage.litNear(...feelers);
  scene.add(loose.group);

  // Behind the main menu extras walk instead of the colony, by a clock of their own: the saved colony stands still.
  const cast = troupe(run.colony.ants.length), menu = { cast, on: false, still: false, ticks: Math.round(POSED / DT), clock: new FixedClock() };
  const boss = await createLongshadow(ground, world.terrain.height, () => run);
  const [sisters, ticks, people, chapter] = await Promise.all([createSisters(world.terrain, () => (menu.on ? cast : run.colony.ants), ground.terrain, boss, () => run.boss.position), createTicks(() => run.enemy.all), createNestPeople(world.nest, ground, () => run), createQuestWorld(ground, () => run, boss)]), spray = createSpray(ground.terrain);
  scene.add(sisters.group, ticks.group, spray.mesh, people.group, chapter.group, boss.group);
  stage.lit(people.group, chapter.goes);
  const chamber = queenLight(world.nest);
  stage.chamber(chamber.at);

  const hinted = () => new TickHint(save.hintsDone, (seen) => { save.hintsDone = [...new Set([...save.hintsDone, ...seen])]; });
  let hint = hinted(), senses = new Nose(), dark = 0, nose = 0, line = new LineLight(), /** Another colony is there, of which the read-out knows nothing yet. */ stale = true;
  /** Another colony takes the place of the present one. */
  const begin = (from?: SaveData): Session => {
    run = colony(from);
    follower.keep(run);
    last = next = now();
    clock.clear(); ticks.clear(); boss.clear(); holds();
    // Twice, so that nobody is drawn on the way from where they were.
    for (let i = 0; i < 2; i++) people.tick();
    sisters.settle();
    hint = hinted(); senses = new Nose(); nose = 0; line = new LineLight(); stale = true;
    hearing.begin();
    return run;
  };
  const shell = new Shell({ settings: save, controls, book, reading, run, begin }), { hud } = shell;
  const hearing = createHearing({ run: () => run, tune: direct ? 1 : undefined, shell, view, up: () => walk.up, soil: ground.terrain, scent: () => nose, touched: gait.touched });
  const map = createMinimap(() => run, world.nest, hud.root);
  // The sound gets one more look, since no picture will bring it to the level of a page.
  onLost = () => { shell.graphicsLost(); hearing.frame(0); };
  if (gone) onLost();

  const aim = () => (view.mode === 'first' ? norm(sub(view.target, view.position)) : view.forward);
  const show = () => {
    if (run.events.includes('spray')) spray.fire(add(headOf(walk.position, walk.heading), walk.up, 0.02), aim());
    if (run.events.includes('takeover')) { last = next; lookAhead(); }
    if (run.events.length) holds();
  };

  /** The extras of the main menu. @returns seconds since the last picture for them */
  const act = (title: boolean, still: boolean, passed: number): number => {
    const { clock: own } = menu, ants = shell.settled ? run.ants : 0, turned = title !== menu.on || (title && still !== menu.still);
    menu.on = title; menu.still = still;
    if (!title) { if (turned) sisters.settle(); return 0; }
    if (still) menu.ticks = Math.round(POSED / DT);
    if (turned) { own.clear(); extras(menu.ticks * DT, ants, cast); sisters.settle(); }
    if (still) return 0;
    for (let n = own.advance(passed); n > 0; n--) { extras(++menu.ticks * DT, ants, cast); sisters.tick(); }
    return passed;
  };

  const timer = new THREE.Timer(), subject = new THREE.Vector3(), before = new THREE.Vector3(), warmed = stage.warm();
  // `lived` stands still with the game; the picture behind the pages goes on by the timer.
  let frames = 0, lived = 0, wasTitle = false;
  /** The first pictures are there. Without a graphics card none comes, and the fault stands there instead. */
  const begun = () => { shell.ready(); done(); };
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
    let steps = 0, walked = 0;
    for (let n = playing ? clock.advance(dt) : 0; n > 0; n--) {
      const i = controls.read();
      last = next;
      run.tick({ move: follower.step(run, view, i) ?? view.direction(steers ? 0 : i.right, i.ahead, walk.up), sprint: i.sprint, bite: i.bite, drop: i.drop, scent: i.scent, climb: i.climb, acid: i.acid, alarm: i.alarm, track: i.track, wait: i.wait, choose: i.choose, aim: aim(), eye: view.position });
      follower.keep(run);
      next = now();
      steps++; walked += Math.min(0.5, len(sub(next.position, last.position)));
      sisters.tick();
      ticks.tick();
      people.tick();
      boss.tick();
      show();
      shell.tick();
      hint.update(1 / 30, run.enemy.all.some((t) => t.open && len(sub(t.position, walk.position)) <= 6), run.enemy.killed > 0, hud.warnsOfTicks);
      nose += ((i.smell ? 1 : 0) - nose) * 0.3;
      hearing.step();
    }
    if (steps || stale) { stale = false; hud.read(steps * DT, run, { walk, walked, lurks: senses.smellsTick(run), ticks: hint.showing, smells: nose > 0.5, mouse: controls.locked }); }
    if (frames % 6 === 0) {
      world.showFood(run.food.sources);
      world.showStore(run.store.shown);
      // The first page always shows the best light of the day.
      const d = daylight(playing || shell.state === 'paused' ? run.seconds : 0);
      stage.daylight(d.elevation, d.kelvin, d.progress);
    }

    const a = clock.alpha, mix = (p: Vec3, q: Vec3) => norm(lerp(p, q, a));
    const frame: Frame = { position: lerp(last.position, next.position, a), up: mix(last.up, next.up), heading: mix(last.heading, next.heading), going: next.going, speed: run.dying ? 0 : next.speed, grip: next.grip };
    gait.update(dt, frame, walk.falling);
    hearing.frame(dt);
    ant.drive({ time: lived, frame, feet: gait.feet, feel: feelTarget(add(frame.position, frame.up, 0), run.food.sources), bite: run.mandibles.progress > 0 || run.combat.biting });
    spray.draw(dt);
    hud.draw(dt, lived, run.enemy.attached !== null || run.dying > 0, first, still);
    view.drive(dt, steers ? controls.steer : 0, run.sprints, frame.position, frame.up, ground, still, steers && controls.ahead > 0 && Math.hypot(frame.position.x, frame.position.z) < 18 ? world.nest.along(frame.position) : null, follower.lead);
    view.update(dt, frame.position, frame.up, boss.seen);
    if (first) behindEyes(ant.root, view);

    // Where the picture is taken from: the ant's eyes, or behind a page.
    const title = shell.state === 'title' || (shell.state === 'loading' && !direct), from = title ? overNest(ground, timer.getElapsed(), still) : !playing ? sway(view, timer.getElapsed(), still) : still ? view : boss.shaken(view), at = title ? from.position : frame.position;
    const depth = ground.terrain(at.x, at.z) - at.y, away = Math.hypot(at.x, at.y - world.nest.y0, at.z), inside = run.inside && !title;
    // It comes first: whoever holds a leg has to know where that is.
    boss.draw(dt, a, at, !inside);
    const acted = act(title, still, passed), own = menu.clock.alpha;
    sisters.draw(title ? acted : dt, title ? own : a, at, title ? (menu.ticks - 1 + own) * DT : lived);
    ticks.draw(dt, a, lived, at, frame);
    loose.draw(a);
    if (playing) map.update(dt, view.direction(0, 1, frame.up), frame.up);
    // The eyes take 1.5 s to get used to the dark or the light.
    const goal = inside ? Math.min(1, depth / 3) : 0;
    dark = title || wasTitle ? goal : dark + Math.max(-dt / 1.5, Math.min(dt / 1.5, goal - dark));
    stage.underground(dark, subject.copy(from.position as THREE.Vector3).addScaledVector(from.up as THREE.Vector3, 0.32).addScaledVector(view.forward as THREE.Vector3, -0.25), before.copy(from.position as THREE.Vector3).addScaledVector(from.up as THREE.Vector3, 0.22).addScaledVector(view.forward as THREE.Vector3, 0.42), chamber.share(from.position));
    shelter.begin(from.position, dark);
    if (!first) wide.forEach(shelter.part);
    world.group.visible = !inside || away < 6; world.below.visible = inside || away < 12; sisters.group.visible = ticks.group.visible = world.group.visible;
    people.draw(dt, a, lived, from.position, world.below.visible, still);
    chapter.draw(dt, a, lived, from.position, inside, title, still, !first);
    world.update(at.x, at.z, title !== wasTitle);
    wasTitle = title;
    world.look(from.position);
    // Behind a page there is no line. Its time stands still with the game, so that it is back at once.
    const shines = line.step(dt, run.inside && !run.dying && !run.ended, nose, still);
    smell.update(passed, nose, playing ? shines : 0, run.scent.cells, still, inside);
    stage.camera.position.copy(from.position as THREE.Vector3);
    stage.camera.up.copy(from.up as THREE.Vector3);
    stage.camera.lookAt(from.target.x, from.target.y, from.target.z);
    if (Math.abs(stage.camera.fov - from.fov) > 0.01) { stage.camera.fov = from.fov; stage.camera.updateProjectionMatrix(); }
    shelter.end();
    stage.render(subject.copy((title ? from.target : frame.position) as THREE.Vector3), first && !title, boss.sharp());
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__ant = { stage, get run() { return run; }, walk, view, gait, world, ground, people, shell, hearing, boss, menu, map, timer, smell, follower, go: (x: number, z: number, y?: number) => { walk.place(vec(x, (y ?? ground.terrain(x, z)) + STANCE, z), walk.heading); last = next = now(); world.update(x, z, true); } };
    document.documentElement.dataset.frames = String(++frames);
    if (frames === 4) { warmed(); people.warmed(); chapter.warmed(); boss.warmed(); void stage.drawn().then(begun, begun); }
  }, () => (shell.playing || shell.state === 'loading' ? 0 : shell.state === 'title' ? CALM : STILL),
  // What is heard follows the page and the settings also while no picture comes.
  () => { hearing.frame(0); });
}
