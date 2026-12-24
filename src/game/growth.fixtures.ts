import { expect } from 'vitest';
import { DT, LAYOUT } from '../sim/config';
import { FlatBody } from '../sim/fixtures';
import { HomeField } from '../sim/flow';
import { Nest } from '../sim/nest';
import { add, vec, type Vec3 } from '../sim/vec';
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
function* through(from: NodeId, to: NodeId, loaded: boolean, end: Vec3): Generator<Act> {
  for (let t = secs(nest.between(from, to) / (WALK * (loaded ? CARRY_FACTOR : 1))); t > 0; t--) yield { input: NO_INPUT };
  yield { input: NO_INPUT, to: end };
}
const OUT = vec(0, 0.155, -0.4), below = (n: NodeId) => add(nest.floor(n, 0, 0), vec(0, 0.155, 0));
/** Goes to somebody and hears them to the end. */
function* talk(run: Session, who: Speaker, from: NodeId): Generator<Act> {
  const room = who === 'orsa' ? 'Q' : 'N';
  yield* through(from, room, false, add(run.dialogue.people.find((p) => p.who === who)!.at, vec(1, 0, 0)));
  do { yield { input: { ...NO_INPUT, bite: true } }; for (let t = 0; t < secs(2.5); t++) yield { input: NO_INPUT }; } while (run.dialogue.box);
}
export interface Marks { m1: number; m2: number; m2Done: number }
/** The way a real chapter goes: M1 with fruit, M2 at walking speed, then as `player`. @param help calls nestmates to dig */
export function* chapter(run: Session, help: boolean, meat: number, marks: Marks): Generator<Act> {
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
  yield* through('N', 'E', false, OUT);
  yield* player(run, meat);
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
