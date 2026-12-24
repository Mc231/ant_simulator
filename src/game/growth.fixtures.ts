import { expect } from 'vitest';
import { DT, LAYOUT } from '../sim/config';
import { LOST } from '../sim/companion';
import { FlatBody } from '../sim/fixtures';
import { HomeField } from '../sim/flow';
import { Nest } from '../sim/nest';
import { add, sub, vec, type Vec3 } from '../sim/vec';
import type { SaveData } from './save';
import { CARRY_FACTOR, NO_INPUT, Session, WALK, type PlayerInput } from './session';
import type { Speaker } from './lines';
import type { NodeId } from '../sim/nest';
import { HEAP } from '../sim/dig';

const nest = new Nest(0), home = new HomeField(LAYOUT.obstacles), F3 = LAYOUT.sources[2], HIGH = 1.3;
/** Climbs the branch, and stays where it is put. */
class Climber extends FlatBody {
  override step(move: Vec3, most: number): void {
    super.step(move, most);
    if (this.position.y > -1) this.position.y = home.isBlocked(this.position.x, this.position.z) ? HIGH : 0.155;
  }
}
/** The game on the real layout and flat ground, without ticks; the queen lays from the start, or `quested` once M1 is done. */
export const forest = (seed: number, from?: SaveData, quested = false): Session =>
  new Session({ seed, body: new Climber(0, -6), nest, home, heightOf: (d) => (d.raised ? HIGH : 0), from, laying: quested ? undefined : true });

/** What a player does in one tick; `to`: the way through the tunnels has been gone; `plants`: units of fruit that others supplied. */
export interface Act { input: PlayerInput; to?: 'store' | 'out' | Vec3; plants?: number }
const secs = (s: number) => Math.round(s / DT), CYCLE = secs(240), TUNNEL = secs(10);

export function* walk(run: Session, x: number, z: number, scent: boolean): Generator<Act> {
  for (;;) {
    const p = run.body.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.3) return;
    yield { input: { ...NO_INPUT, scent, move: { x: dx / d, y: 0, z: dz / d } } };
  }
}
/** Bites off pieces of the beetle and throws them down, letting go of the keys in between. */
export function* throwDown(run: Session, pieces: number): Generator<Act> {
  yield* walk(run, F3.x + 0.4, F3.z + 0.2, false);
  for (let i = 0; i < pieces; i++) {
    for (let t = 0; t < 45 && !run.mandibles.carrying; t++) yield { input: { ...NO_INPUT, bite: true } };
    yield { input: { ...NO_INPUT, drop: true } };
    for (let t = 0; t < 8; t++) yield { input: NO_INPUT };
  }
}
export const trailHome = (run: Session): Generator<Act> => walk(run, 0, -0.4, true);

/** Every 4 minutes: throws down `meat` pieces, lays a trail home, brings the plants for as many eggs, then rests in the store and eats when hungry. */
function* player(run: Session, meat: number): Generator<Act> {
  for (;;) {
    const end = run.ticks + CYCLE;
    if (meat) { yield { input: NO_INPUT, to: 'out' }; yield* throwDown(run, meat); yield* trailHome(run); for (let t = 0; t < TUNNEL; t++) yield { input: NO_INPUT }; }
    yield { input: NO_INPUT, to: 'store', plants: meat * 2 };
    while (run.ticks < end) yield { input: run.energy.value <= 40 && run.ticks % 30 === 0 ? { ...NO_INPUT, bite: true } : NO_INPUT };
  }
}

/** Time for a way through the tunnels at walking speed. */
export function* through(from: NodeId, to: NodeId, loaded: boolean, end: Vec3): Generator<Act> {
  for (let t = secs(nest.between(from, to) / (WALK * (loaded ? CARRY_FACTOR : 1))); t > 0; t--) yield { input: NO_INPUT };
  yield { input: NO_INPUT, to: end };
}
export const OUT = vec(0, 0.155, -0.4), below = (n: NodeId) => add(nest.floor(n, 0, 0), vec(0, 0.155, 0));
/** Goes to somebody and hears them to the end. */
export function* talk(run: Session, who: Speaker, from: NodeId): Generator<Act> {
  const room = who === 'orsa' ? 'Q' : 'N';
  yield* through(from, room, false, add(run.dialogue.people.find((p) => p.who === who)!.at, vec(1, 0, 0)));
  do { yield { input: { ...NO_INPUT, bite: true } }; for (let t = 0; t < secs(2.5); t++) yield { input: NO_INPUT }; } while (run.dialogue.box);
}
export interface Marks { m1: number; m2: number; m2Done: number }
/** M1 with fruit and M2 at walking speed. @param help calls nestmates to dig */
function* begins(run: Session, help: boolean, marks: Marks): Generator<Act> {
  const [F1] = run.food.sources;
  yield* talk(run, 'orsa', 'E');
  yield* through('Q', 'E', false, OUT);
  while (run.quests.state.M1 === 'active') {
    yield* walk(run, F1.x - 0.6, F1.z + 0.6, true);
    for (let t = 0; t < 35 && !run.mandibles.carrying; t++) yield { input: { ...NO_INPUT, bite: true } };
    yield* walk(run, 0, -0.4, true);
    yield* through('E', 'S', true, add(nest.at('S'), vec(0, -1.5, 0)));
    yield* through('S', 'E', false, OUT);
  }
  yield* talk(run, 'orsa', 'E');
  marks.m1 = run.seconds;
  yield* talk(run, 'tilly', 'Q');
  marks.m2 = run.seconds;
  yield* through('N', 'D', false, below('D'));
  while (run.quests.state.M2 === 'active') {
    if (run.digging.wall) {
      if (help) yield { input: { ...NO_INPUT, alarm: true } };
      for (let t = 0; t < 50 && !run.mandibles.carrying; t++) yield { input: { ...NO_INPUT, bite: true } };
      yield* through('D', 'E', true, OUT);
      yield* walk(run, HEAP.x, HEAP.z, false);
      yield { input: { ...NO_INPUT, drop: true } };
      yield* walk(run, 0, -0.4, false);
      yield* through('E', 'D', false, below('D'));
    } else yield { input: NO_INPUT };
  }
  yield* talk(run, 'tilly', 'D');
  marks.m2Done = run.seconds;
}
/** The way a real chapter goes: M1, M2, then as `player`. */
export function* chapter(run: Session, help: boolean, meat: number, marks: Marks): Generator<Act> {
  yield* begins(run, help, marks);
  yield* through('N', 'E', false, OUT);
  yield* player(run, meat);
}

/** Speaks with somebody within reach until they are silent. */
export function* hear(run: Session): Generator<Act> { do { yield { input: { ...NO_INPUT, bite: true } }; for (let t = 0; t < secs(2.5); t++) yield { input: NO_INPUT }; } while (run.dialogue.box); }
/** Goes to Nettle, bites her tick to death, frees her and leads her home to Old Bark. */
function* fetchHer(run: Session): Generator<Act> {
  const to = (d: Vec3): Vec3 => { const l = Math.hypot(d.x, d.z) || 1; return vec(d.x / l, 0, d.z / l); }, bark = run.dialogue.people.find((p) => p.who === 'bark')!.at;
  yield* walk(run, bark.x + 0.8, bark.z + 0.8, false); yield* hear(run);
  yield* walk(run, LOST.x - 3, LOST.z - 5, false);
  while (!run.quests.s1TickDead) {
    const t = run.enemy.guard!, d = sub(t.position, run.body.position), away = Math.hypot(d.x, d.z), dir = to(d), shakes = t.state === 'attached';
    if (!shakes) Object.assign(run.body, { heading: dir });
    yield { input: { ...NO_INPUT, bite: true, sprint: shakes, move: shakes ? run.heading : away > 0.85 ? dir : away < 0.6 ? vec(-dir.x, 0, -dir.z) : vec(0, 0, 0) } };
  }
  yield* walk(run, LOST.x - 0.6, LOST.z - 0.4, false); yield { input: NO_INPUT }; yield* hear(run);
  while (run.quests.s1Step === 'freed') {
    const p = run.body.position, q = run.nettle.who.position, w = home.direction(p);
    yield { input: Math.hypot(p.x - q.x, p.z - q.z) < 3 && Math.hypot(p.x, p.z) > 2 ? { ...NO_INPUT, move: vec(w.x, 0, w.z) } : NO_INPUT };
  }
  yield* walk(run, bark.x + 0.8, bark.z + 0.8, false); yield* hear(run);
}
export interface Course extends Marks { s1: number; m3: number; fetched: number }
/** From the first second to the end of M3: M1, M2, S1, M3. */
export function* course(run: Session, marks: Course): Generator<Act> {
  yield* begins(run, true, marks);
  yield* talk(run, 'tilly', 'N');
  yield* through('N', 'E', false, OUT);
  yield* throwDown(run, 6); yield* trailHome(run);
  yield* fetchHer(run);
  marks.s1 = run.seconds;
  const rest = player(run, 6);
  while (run.quests.state.M3 === 'active') yield rest.next().value as Act;
  marks.fetched = run.seconds;
  yield* talk(run, 'tilly', 'E');
  marks.m3 = run.seconds;
}

export function act(run: Session, a: Act): void {
  if (a.to) run.body.place(typeof a.to === 'object' ? a.to : a.to === 'out' ? vec(0, 0.155, -0.4) : add(nest.at('S'), vec(0, -1.5, 0)));
  for (let i = 0; i < (a.plants ?? 0); i++) run.store.add('fruit');
  run.tick(a.input);
}

export interface Growth { acts: Act[]; /** Seconds of the births. */ births: number[]; /** Ants after every minute. */ ants: number[]; toTwenty: number; longest: number; run: Session }
/** @param meat pieces every 4 minutes, or what another player did, to do the same again */
export function grow(seed: number, meat: number | Act[], second: boolean, minutes: number): Growth {
  const run = forest(seed), acts: Act[] = [], births: number[] = [], ants: number[] = [], script = typeof meat === 'number' ? player(run, meat) : meat.values();
  run.brood.second = second;
  let toTwenty = Infinity;
  while (run.ticks < minutes * secs(60)) {
    const a = script.next().value as Act;
    acts.push(a);
    act(run, a);
    for (const e of run.events) if (e === 'born') births.push(run.seconds);
    if (run.ants >= 20) toTwenty = Math.min(toTwenty, run.seconds);
    if (run.ticks % secs(60) === 0) ants.push(run.ants);
  }
  return { acts, births, ants, toTwenty, longest: run.longestGap * DT, run };
}

/** Does the same with 4 and with 10 brood places for 20 minutes. @param rates least births per minute, from the first possible one on, with 4 and with 10 places */
export function expectGrowth(seed: number, meat: number, rates: [number, number]): void {
  const MINUTES = 20, four = grow(seed, meat, false, MINUTES), ten = grow(seed, four.acts, true, MINUTES), rate = (g: Growth) => g.births.length / (MINUTES - 4), beetle = four.run.food.sources[2];
  // Four places cannot give more than one ant a minute.
  expect(rate(four)).toBeGreaterThanOrEqual(rates[0]); expect(rate(four)).toBeLessThanOrEqual(1.05); expect(rate(ten)).toBeGreaterThanOrEqual(rates[1]);
  for (const g of [four, ten]) { expect(g.longest).toBeLessThan(300); expect(g.toTwenty).toBeLessThan(12 * 60); expect(g.run.colony.deliveries).toBeGreaterThanOrEqual(beetle.units); expect(g.run.playerDeliveries).toBe(0); expect(g.run.lost).toBe(0); }
}
