import { PlayerBody } from '../../src/game/body';
import { FollowCamera } from '../../src/game/camera';
import { SPRINT, WALK } from '../../src/game/session';
import { airWorld, type AirWorld } from '../../src/sim/airworld';
import { DT } from '../../src/sim/config';
import { Gait, LEGS, type Frame, type Leg } from '../../src/sim/gait';
import { Locomotion, STANCE } from '../../src/sim/locomotion';
import { isInside, type Nest, type NodeId } from '../../src/sim/nest';
import { Rng } from '../../src/sim/rng';
import { add, angleTo, flatten, len, lerp, norm, sub, vec, type Vec3 } from '../../src/sim/vec';
import { planter } from './plant';
import { poseOf, type Eyes } from './pose';
import type { Rig } from './rig';
import type { HeightTable } from './table';

/** What the player does in one step. Turn and tilt in radians, right and down positive. */
interface Input { right: number; ahead: number; run: boolean; turn: number; tilt: number; view: boolean }
/** The body after a step. */
interface State { position: Vec3; up: Vec3; heading: Vec3; going: Vec3; speed: number; falling: boolean; inside: boolean }
export interface PoseCase { time: number; frame: Frame; feet: Record<Leg, Vec3>; eyes?: Eyes }
interface Walk { name: string; inputs: Input[]; states: State[]; eyes: Eyes[]; least: number; leastWay: number }

const RADIANS_PER_PIXEL = 0.0025, START = { x: 0, z: -6 }, LOOKS = vec(0, 0, 1);
/** The web version knows no edge, so the recorded walks keep away from it. */
const EDGE = 13.5;
/** Room that the body's centre keeps on a recorded walk after a step, and on the way there. */
const NEAR = 0.07, CORNER = 0.05;
/** While the body turns faster than this with the ground, in a step, the player waits, or does not run. */
const WAITS = 0.2, RUNS = 0.05;
const r6 = (v: number): number => Math.round(v * 1e6) / 1e6, v6 = ({ x, y, z }: Vec3): Vec3 => vec(r6(x), r6(y), r6(z)), list = (...v: Vec3[]): number[] => v.flatMap(({ x, y, z }) => [r6(x), r6(y), r6(z)]);
const clamp = (v: number, most: number) => Math.min(most, Math.max(-most, v));

/** The ant of the web version, played by a script: its own body and view, in the order of a step of the new scene. */
class Player {
  readonly view = new FollowCamera();
  readonly inputs: Input[] = []; readonly states: State[] = []; readonly eyes: Eyes[] = [];
  readonly walk: Locomotion;
  private readonly body: PlayerBody;
  least = Infinity; leastWay = Infinity;
  /** Most that the player turns in a step on the way to a place. */
  sharpest = 0.2;
  private inside = false;

  constructor(private readonly world: AirWorld, private readonly nest: Nest) {
    this.walk = new Locomotion(world, vec(START.x, world.terrain(START.x, START.z) + STANCE, START.z), LOOKS);
    this.body = new PlayerBody(this.walk, world, () => (this.view.mode === 'first' ? this.view.direction(0, 1, this.walk.up) : undefined));
    const { view, walk } = this; view.auto = false; view.switchTo('first'); view.forward = walk.heading; view.up = walk.up; view.update(0, walk.position, walk.up, world);
  }

  step(wish: Partial<Input>): void {
    const { view, walk, body, world } = this, from = walk.position, i: Input = { right: 0, ahead: 0, run: false, view: false, ...wish, turn: r6(wish.turn ?? 0), tilt: r6(wish.tilt ?? 0) };
    if (i.view) view.switchTo(view.mode === 'first' ? 'third' : 'first');
    view.look(i.turn / RADIANS_PER_PIXEL, i.tilt / RADIANS_PER_PIXEL, 1, false);
    body.step(view.direction(i.right, i.ahead, walk.up), i.run ? SPRINT : WALK);
    view.update(DT, walk.position, walk.up, world);
    const { position: p } = walk; this.inside = isInside(world.terrain(p.x, p.z) - p.y, this.inside);
    if (!this.inside && Math.hypot(p.x, p.z) > EDGE) throw new Error('A recorded walk comes too near to the edge');
    this.keepsRoom(from, p);
    this.inputs.push(i);
    this.states.push({ position: v6(p), up: v6(walk.up), heading: v6(walk.heading), going: v6(walk.going), speed: r6(walk.speed), falling: walk.falling, inside: this.inside });
    this.eyes.push({ position: v6(view.position), target: v6(view.target), up: v6(view.up), forward: v6(view.forward), kept: v6(view.kept) });
  }

  /** The web version sinks into the soil at sharp bends (B-24). AntCore does not, and goes another way there; so no recorded walk may come so near. The same limits as `Locomotion::clear`. */
  private keepsRoom(from: Vec3, to: Vec3): void {
    const end = this.room(to) / Math.max(1, len(this.slope(to))), way = Math.min(...[0.25, 0.5, 0.75].map((k) => this.room(lerp(from, to, k))));
    if (end < NEAR || way < CORNER) throw new Error(`A recorded walk comes too near to the soil: ${end.toFixed(3)}, on the way ${way.toFixed(3)}, step ${this.states.length}`);
    this.least = Math.min(this.least, end); this.leastWay = Math.min(this.leastWay, way);
  }
  private room(p: Vec3): number { const above = p.y - this.world.terrain(p.x, p.z); return above > 1 || Math.abs(p.x) > 18 || Math.abs(p.z) > 18 ? above : Math.max(above, -this.nest.distance(p)); }
  private slope(p: Vec3): Vec3 { const along = (e: Vec3) => (this.room(add(p, e, 0.05)) - this.room(add(p, e, -0.05))) / 0.1; return vec(along(vec(1, 0, 0)), along(vec(0, 1, 0)), along(vec(0, 0, 1))); }

  /** Turns towards a place and walks there when it is ahead. At a sharp bend it waits until the ant has come round, and it does not run into one. */
  towards(p: Vec3, wish: Partial<Input> = {}): void {
    const { view, walk } = this, want = flatten(sub(p, walk.position), view.up), off = len(want) > 0.05 ? angleTo(view.forward, want, view.up) : 0;
    const { up } = walk, before = this.states.at(-2)?.up ?? up, bend = len(sub(up, before));
    this.step({ ahead: Math.abs(off) < 1 && bend < WAITS ? 1 : 0, turn: -clamp(off, this.sharpest), ...wish, run: !!wish.run && bend < RUNS });
  }
  goes(p: Vec3, near: number, wish: Partial<Input> = {}): void { for (let n = 0; len(sub(p, this.walk.position)) > near; n++) { if (n > 400) throw new Error(`Never came to ${JSON.stringify(p)}`); this.towards(p, wish); } }
  /** On the ground, by its height. */
  out(x: number, z: number, wish: Partial<Input> = {}): void { this.goes(vec(x, this.world.terrain(x, z) + STANCE, z), 0.5, wish); }
  stays(n: number, wish: (k: number) => Partial<Input> = () => ({})): void { for (let k = 0; k < n; k++) this.step(wish(k)); }

  /** Along the tunnels, towards the furthest point in sight. */
  through(from: NodeId, to: NodeId, wish: Partial<Input> = {}): void {
    const { nest, walk, world } = this, points = nest.path(nest.at(from), to).filter((p) => p.y < nest.y0), end = points[points.length - 1], near = Math.max(1, 0.5 - nest.distance(end));
    for (let i = 0, n = 0; len(sub(walk.position, end)) > near; n++) {
      if (n > 600) throw new Error(`Never came from ${from} to ${to}`);
      for (let k = i + 1; k < points.length && k < i + 6; k++) { const d = sub(points[k], walk.position); if (!world.ray(walk.position, norm(d), len(d))) i = k; }
      this.towards(points[i], wish);
    }
  }
  /** To the ceiling of a room, where it is farthest from every tunnel. */
  ceiling(room: NodeId): void {
    const { nest } = this, middle = nest.at(room), h = nest.half(room)!, mouths = nest.mouths(room).map((way) => norm(sub(way[0], middle))); let best = middle, most = -Infinity;
    for (let k = 0; k < 64; k++) for (const y of [0.6, 0.7, 0.8]) { const r = Math.sqrt(1 - y * y), a = (k / 64) * 2 * Math.PI, d = vec(r * Math.cos(a), y, r * Math.sin(a)), off = Math.min(...mouths.map((m) => len(sub(m, d)))); if (off > most) { most = off; best = add(middle, vec(d.x * (h.x - STANCE), d.y * (h.y - STANCE), d.z * (h.z - STANCE))); } }
    this.goes(add(nest.floor(room, 0, 0), vec(0, STANCE, 0)), 0.35); this.goes(best, 0.2);
  }
  /** Out of the entrance, once it is near. */
  climbsOut(): void { for (let n = 0; this.walk.up.y < 0.6 || this.walk.position.y < this.nest.y0; n++) { if (n > 200) throw new Error('Never came out'); this.towards(add(this.walk.position, vec(0, 1, 0))); } }
  done(name: string): Walk { return { name, inputs: this.inputs, states: this.states, eyes: this.eyes, least: this.least, leastWay: this.leastWay }; }
}

/** The recorded walks and points for the tests of `AntCore` (§8), one row of numbers each. */
export function record(soft: HeightTable, exact: HeightTable, nest: Nest, rig: Rig): { data: Record<string, unknown>; poses: PoseCase[]; feet: { want: Vec3; frame: Frame }[]; report: string[] } {
  const world = airWorld(soft.at, nest), report: string[] = [];

  // --- X2: a tour of a minute, and another with everything a hand on the keys does.
  const tour = new Player(world, nest);
  tour.stays(20); tour.out(0, -1.6); tour.through('E', 'J1'); tour.stays(10); tour.ceiling('J1'); tour.stays(10);
  tour.through('J1', 'E'); tour.climbsOut();
  tour.out(-3.5, -3.5); tour.out(-9, 2, { run: true }); tour.out(-5, 9, { run: true });
  // Down once more, running.
  tour.out(0, -1.6, { run: true }); tour.through('E', 'J1', { run: true }); tour.ceiling('J1'); tour.through('J1', 'E', { run: true }); tour.climbsOut();
  // Calmer on the open ground: at 6 radians a second on the spot the gait of the web version now and then lifts all six feet at once, and X3 looks at the tripods here.
  tour.sharpest = 0.1; tour.out(-4, 3);
  for (let k = 0; tour.inputs.length < 1800; k++) { const a = 2.1 + k * 0.45; tour.out(9.5 * Math.cos(a), 9.5 * Math.sin(a), { run: k % 3 > 0 }); }
  tour.inputs.length = tour.states.length = tour.eyes.length = 1800;
  const free = new Player(world, nest), r = new Rng(15);
  for (let k = 0; k < 20; k++) {
    const right = r.next() < 0.4 ? (r.next() < 0.5 ? -1 : 1) : 0, ahead = r.next() < 0.75 ? 1 : r.next() < 0.5 ? -1 : 0, run = r.next() < 0.4, turn = (r.next() - 0.5) * 0.12, tilt = (r.next() - 0.5) * 0.04, away = () => Math.hypot(free.walk.position.x, free.walk.position.z);
    if (k % 7 === 6) free.step({ view: true });
    if (away() > 9) free.out(3, -4, { run }); else for (let n = 0; n < 28 && away() < 12; n++) free.step({ right, ahead, run, turn, tilt });
  }
  const deep = new Player(world, nest); deep.out(0, -1.6); deep.through('E', 'J1'); deep.stays(10); deep.through('J1', 'J2', { run: true }); deep.stays(2); deep.through('J2', 'S', { run: true }); deep.stays(20); deep.through('S', 'Q'); deep.stays(60, () => ({ ahead: 1, turn: 0.05 }));
  const walks = [tour.done('tour'), free.done('free'), deep.done('deep')];
  for (const w of walks) report.push(`walk ${w.name}: ${w.states.length} steps, ${w.states.filter((s) => s.inside).length} inside, ${w.states.filter((s) => s.up.y < -0.7).length} on a ceiling, ${w.states.filter((s) => s.speed > 6).length} running, ${w.states.filter((s) => s.falling).length} falling; room at least ${w.least.toFixed(3)}, on the way ${w.leastWay.toFixed(3)}`);

  // --- X1: a third all over the ground and beyond the tables, a third in and round the nest, a third near its walls.
  const at = new Rng(11), between = (a: number, b: number) => a + (b - a) * at.next(), points: number[][] = [];
  while (points.length < 10000) {
    const kind = points.length % 3, p = v6(kind === 0 ? vec(between(-21, 21), between(-2, 4), between(-21, 21)) : vec(between(-16, 14), nest.y0 + between(-24, 2), between(-14, 14.5)));
    if (kind === 2 && Math.abs(nest.distance(p)) > 0.6) continue;
    points.push([p.x, p.y, p.z, r6(nest.distance(p)), r6(soft.at(p.x, p.z)), r6(exact.at(p.x, p.z))]);
  }

  // --- X3: the first 20 s of the tour, down to the ceiling of J1, at three rates. The picture lies between two rounded steps, so that the tests start from the same numbers.
  const plant = planter(world, exact.at, nest, true), { states } = walks[0], blend = (a: State, b: State, t: number): Frame => ({ position: lerp(a.position, b.position, t), up: norm(lerp(a.up, b.up, t)), heading: norm(lerp(a.heading, b.heading, t)), going: b.going, speed: b.speed });
  const SECONDS = 20, rates = [30, 60, 144].map((rate) => {
    const home = Object.fromEntries(LEGS.map((l) => [l, rig.legs[l].home])) as Record<Leg, Vec3>, gait = new Gait(home, blend(states[0], states[0], 0), (want, f) => ({ at: plant(want, f), ground: 'soil' })), rows: number[][] = [];
    // Every so many pictures one is kept; no whole part of the rhythm of the steps.
    const keep = { 30: 1, 60: 3, 144: 11 }[rate] ?? 1;
    for (let n = 1; n < SECONDS * rate; n++) {
      const step = (n * 30) / rate, k = Math.floor(step + 1e-9), f = blend(states[k], states[k + 1], Math.max(0, step - k));
      gait.update(1 / rate, f, states[k + 1].falling);
      if (n % keep) continue;
      const { legs } = poseOf(rig, n / rate, f, gait.feet);
      rows.push([n, LEGS.reduce((bits, l, i) => bits | (gait.lifted[l] ? 1 << i : 0), 0), ...list(...LEGS.map((l) => legs[l].foot), ...LEGS.map((l) => legs[l].knee), ...LEGS.map((l) => legs[l].ankle)).map((v) => Math.round(v * 1e5) / 1e5)]);
    }
    return { rate, rows };
  });

  // --- Poses of the whole body with the eyes, and wishes of feet; also for the look at the running game.
  const poses: PoseCase[] = [], feet: { want: Vec3; frame: Frame }[] = [];
  for (const w of walks) for (let k = 7; k < w.states.length; k += 23) {
    const s = w.states[k], frame: Frame = { position: s.position, up: s.up, heading: s.heading, going: s.going, speed: s.speed }, wants = LEGS.map((l) => { const h = rig.legs[l].home; return v6(add(add(add(s.position, vec(s.heading.y * s.up.z - s.heading.z * s.up.y, s.heading.z * s.up.x - s.heading.x * s.up.z, s.heading.x * s.up.y - s.heading.y * s.up.x), h.x), s.up, h.y), s.heading, h.z)); });
    feet.push(...wants.map((want) => ({ want, frame })));
    // Every third time without eyes, as from behind; sometimes the ant looks far down.
    const eyes = w.eyes[k], down = k % 2 ? eyes : { ...eyes, target: v6(add(eyes.position, norm(add(eyes.forward, eyes.up, -1)))) };
    poses.push({ time: r6(k / 30), frame, feet: Object.fromEntries(LEGS.map((l, i) => [l, v6(plant(wants[i], frame))])) as Record<Leg, Vec3>, ...(poses.length % 3 ? { eyes: down } : {}) });
  }
  const data = {
    about: 'Recorded by tools/unreal-export with the code of the web version; see README.md. Do not edit.',
    points,
    walks: walks.map(({ name, inputs, states: s }) => ({ name, steps: inputs.map((i, k) => [i.right, i.ahead, +i.run, i.turn, i.tilt, +i.view, ...list(s[k].position, s[k].up, s[k].heading, s[k].going), s[k].speed, +s[k].falling, +s[k].inside]) })),
    gait: rates,
    poses: poses.map((c) => { const p = poseOf(rig, c.time, c.frame, c.feet, c.eyes); return [c.time, c.frame.speed, ...list(c.frame.position, c.frame.up, c.frame.heading, ...LEGS.map((l) => c.feet[l])), c.eyes ? 1 : 0, ...(c.eyes ? list(c.eyes.position, c.eyes.target, c.eyes.up, c.eyes.forward, c.eyes.kept) : Array<number>(15).fill(0)), ...list(p.root.at, p.root.y, p.root.z, p.head.at, p.head.y, p.head.z, ...p.antennae.flat(), ...LEGS.map((l) => p.legs[l].knee))]; }),
    plants: feet.map(({ want, frame }) => list(frame.position, frame.up, want, plant(want, frame))),
  };
  return { data, poses, feet, report };
}
