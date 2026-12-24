import { expect } from 'vitest';
import { DT, LAYOUT } from '../sim/config';
import { FlatBody } from '../sim/fixtures';
import { HomeField } from '../sim/flow';
import { Nest } from '../sim/nest';
import { add, vec, type Vec3 } from '../sim/vec';
import type { SaveData } from './save';
import { NO_INPUT, Session, type PlayerInput } from './session';

const nest = new Nest(0), home = new HomeField(LAYOUT.obstacles), F3 = LAYOUT.sources[2], HIGH = 1.3;
/** Climbs the branch, and stays where it is put. */
class Climber extends FlatBody {
  override step(move: Vec3, most: number): void {
    super.step(move, most);
    if (this.position.y > -1) this.position.y = home.isBlocked(this.position.x, this.position.z) ? HIGH : 0.155;
  }
}
/** The game on the real layout and flat ground, without ticks; the queen lays from the start. */
export const forest = (seed: number, from?: SaveData): Session =>
  new Session({ seed, body: new Climber(0, -6), nest, home, heightOf: (d) => (d.raised ? HIGH : 0), from, laying: true });

/** What a player does in one tick; `to`: the way through the tunnels has been gone; `plants`: units of fruit that others supplied. */
export interface Act { input: PlayerInput; to?: 'store' | 'out'; plants?: number }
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

export function act(run: Session, a: Act): void {
  if (a.to) run.body.place(a.to === 'out' ? vec(0, 0.155, -0.4) : add(nest.at('S'), vec(0, -1.5, 0)));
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
