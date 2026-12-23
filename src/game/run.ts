import { cellOf, DT, HALF, LAYOUT, NEST_RADIUS, RUN_TICKS, STORE_TARGET, type Layout, type SourceDef } from '../sim/config';
import { Energy, type Effort } from '../sim/energy';
import { HomeField } from '../sim/flow';
import { Food, Mandibles } from '../sim/food';
import { Colony } from '../sim/nestmates';
import { Rng } from '../sim/rng';
import { ScentField, ScentLayer } from '../sim/scent';
import type { Vec3 } from '../sim/vec';

export interface PlayerInput {
  /** Wanted direction in the world, length 0 to 1. */
  move: Vec3;
  sprint: boolean; bite: boolean; drop: boolean; scent: boolean;
  /** Grab a blade of grass, or let go of it. */
  climb?: boolean;
}
export const NO_INPUT: PlayerInput = { move: { x: 0, y: 0, z: 0 }, sprint: false, bite: false, drop: false, scent: false };

/** The moving body, supplied by the locomotion code. */
export interface Body { position: Vec3; speed: number; step(move: Vec3, maxSpeed: number): void; climb?(): void }

export type Result = 'won' | 'lost' | null;
export type Reason = 'dusk' | 'exhaustion' | null;
export type GameEvent = 'bite' | 'pickup' | 'drop' | 'deliver' | 'nestmate-deliver' | 'won' | 'lost';

export const WALK = 5, SPRINT = 9, CARRY_FACTOR = 0.7;

export interface RunOptions { seed: number; body: Body; layout?: Layout; heightOf?: (d: SourceDef) => number; home?: HomeField }

/** One run of the game, advanced in ticks of 1/30 s. */
export class Run {
  ticks = 0;
  result: Result = null;
  reason: Reason = null;
  playerDeliveries = 0;
  firstPlayerDeliveryS: number | null = null;
  playerDeposits = 0;
  readonly scent = new ScentField();
  readonly energy = new Energy();
  readonly mandibles = new Mandibles();
  readonly food: Food;
  readonly colony: Colony;
  readonly body: Body;
  events: GameEvent[] = [];
  private readonly layer = new ScentLayer(0.6);

  constructor(o: RunOptions) {
    const layout = o.layout ?? LAYOUT;
    this.body = o.body;
    this.food = new Food(layout.sources, o.heightOf);
    this.colony = new Colony(o.home ?? new HomeField(layout.obstacles), this.scent, this.food, new Rng(o.seed));
  }

  get seconds(): number { return this.ticks * DT; }
  get store(): number { return this.playerDeliveries + this.colony.deliveries; }
  get inNest(): boolean { return Math.hypot(this.body.position.x, this.body.position.z) <= NEST_RADIUS; }

  tick(input: PlayerInput): void {
    this.events = [];
    if (this.result) return;
    this.ticks++;
    const moving = Math.hypot(input.move.x, input.move.y, input.move.z) > 0;
    const sprint = moving && input.sprint && !this.energy.tired;
    if (input.climb) this.body.climb?.();
    this.body.step(input.move, (sprint ? SPRINT : WALK) * (this.mandibles.carrying ? CARRY_FACTOR : 1));

    const p = this.body.position, had = this.mandibles.carrying, loose = this.food.loose.length;
    this.mandibles.step(this.food, p, { bite: input.bite, drop: input.drop, moving });
    if (this.mandibles.carrying && !had) this.events.push(this.food.loose.length < loose ? 'pickup' : 'bite');
    if (!this.mandibles.carrying && had) this.events.push('drop');

    if (this.inNest && this.mandibles.carrying) {
      this.mandibles.carrying = false;
      this.playerDeliveries++;
      this.firstPlayerDeliveryS ??= this.seconds;
      this.events.push('deliver');
    }

    const effort: Effort = !moving ? 'idle' : sprint ? 'sprint' : 'walk';
    this.energy.step(effort, this.inNest);

    if (!input.scent) this.layer.stop();
    else if (Math.abs(p.x) <= HALF && Math.abs(p.z) <= HALF && this.layer.lay(this.scent, p.x, p.z)) this.playerDeposits++;
    const before = this.colony.deliveries;
    this.colony.step();
    if (this.colony.deliveries > before) this.events.push('nestmate-deliver');
    this.scent.step();
    this.judge();
  }

  private judge(): void {
    if (this.store >= STORE_TARGET) this.finish('won', null);
    else if (this.energy.value <= 0) this.finish('lost', 'exhaustion');
    else if (this.ticks >= RUN_TICKS) this.finish('lost', 'dusk');
  }

  private finish(result: 'won' | 'lost', reason: Reason): void {
    this.result = result;
    this.reason = reason;
    this.events.push(result);
  }

  /** Short fingerprint of everything that matters, for replay checks. */
  hash(): string {
    let h = 2166136261;
    const add = (v: number) => { h = Math.imul(h ^ Math.round(v * 1e4), 16777619); };
    const p = this.body.position;
    [this.ticks, p.x, p.y, p.z, this.energy.value, this.store, cellOf(p.x, p.z)].forEach(add);
    for (const a of this.colony.ants) { add(a.x); add(a.z); add(a.heading); }
    for (const s of this.food.sources) add(s.left);
    this.scent.cells.forEach(add);
    return (h >>> 0).toString(16);
  }
}
