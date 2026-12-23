import { cellOf, DT, HALF, LAYOUT, type FoodKind, type Layout, type SourceDef } from '../sim/config';
import { Energy, HUNGRY, type Effort } from '../sim/energy';
import { HomeField } from '../sim/flow';
import { Food, Mandibles, type Prompt } from '../sim/food';
import { Health } from '../sim/health';
import { isInside, type Nest } from '../sim/nest';
import { Colony } from '../sim/nestmates';
import { Rng } from '../sim/rng';
import { ScentField, ScentLayer } from '../sim/scent';
import { Store } from '../sim/store';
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
export interface Body {
  position: Vec3; speed: number;
  step(move: Vec3, maxSpeed: number): void;
  /** Grabs a blade of grass or lets go. */
  climb?(): void;
  /** Lets go of whatever it holds. */
  release?(): void;
  /** Goes on somewhere else, standing on the ground below that place. */
  place(p: Vec3): void;
}

export type GameEvent = 'bite' | 'pickup' | 'drop' | 'deliver' | 'nestmate-deliver' | 'eat' | 'die' | 'takeover' | 'ended';
/** Short answers to a key press that could not do anything. */
export type Notice = 'empty' | 'full' | null;

export const WALK = 5, SPRINT = 9, CARRY_FACTOR = 0.7;
const DYING = Math.round(2.5 / DT), NOTICE = Math.round(2 / DT), EARLY = 600;

export interface SessionOptions {
  seed: number; body: Body; layout?: Layout; heightOf?: (d: SourceDef) => number; home?: HomeField;
  nest?: Nest;
  /** Height of the soil. */
  soil?: (x: number, z: number) => number;
}

/** One session of the game, advanced in ticks of 1/30 s. It goes on until the colony has died out. */
export class Session {
  ticks = 0;
  ended = false;
  inside = false;
  /** Ticks since the player's ant died; 0 while it lives. */
  dying = 0;
  deaths = 0;
  deathsEarly = 0;
  playerDeliveries = 0;
  firstPlayerDeliveryS: number | null = null;
  playerDeposits = 0;
  notice: Notice = null;
  energy = new Energy();
  health = new Health();
  readonly scent = new ScentField();
  readonly store = new Store();
  readonly mandibles = new Mandibles();
  readonly food: Food;
  readonly colony: Colony;
  readonly body: Body;
  readonly nest?: Nest;
  events: GameEvent[] = [];
  private readonly layer = new ScentLayer(0.6);
  private readonly soil: (x: number, z: number) => number;
  private held = false;
  private noticeLeft = 0;

  constructor(o: SessionOptions) {
    const layout = o.layout ?? LAYOUT;
    this.body = o.body;
    this.nest = o.nest;
    this.soil = o.soil ?? (() => 0);
    this.food = new Food(layout.sources, o.heightOf);
    this.colony = new Colony(o.home ?? new HomeField(layout.obstacles), this.scent, this.food, new Rng(o.seed), this.soil);
    this.inside = isInside(this.depth);
  }

  get seconds(): number { return this.ticks * DT; }
  /** Ants alive, the player's own included. */
  get ants(): number { return this.colony.alive + (this.dying || this.ended ? 0 : 1); }
  private get depth(): number { const p = this.body.position; return this.nest ? this.soil(p.x, p.z) - p.y : 0; }
  get atStore(): boolean { return this.inside && !!this.nest?.inStore(this.body.position); }
  get prompt(): Prompt | 'eat' { return this.mandibles.prompt ?? (this.atStore && !this.mandibles.carrying && this.energy.value <= HUNGRY && this.store.total ? 'eat' : null); }

  tick(wish: PlayerInput): void {
    this.events = [];
    if (this.ended) return;
    this.ticks++;
    const input = this.dying ? NO_INPUT : wish;
    const moving = Math.hypot(input.move.x, input.move.y, input.move.z) > 0;
    const sprint = moving && input.sprint && !this.energy.tired;
    if (input.climb) this.body.climb?.();
    this.body.step(input.move, (sprint ? SPRINT : WALK) * (this.mandibles.carrying ? CARRY_FACTOR : 1));
    this.inside = isInside(this.depth, this.inside);

    if (!this.dying) this.hands(input, moving);
    this.food.step(this.body.position);
    if (!this.dying) {
      const effort: Effort = !moving ? 'idle' : sprint ? 'sprint' : 'walk';
      this.energy.step(effort);
      this.health.step(this.inside, this.energy.value <= 0);
    }

    const p = this.body.position;
    if (!input.scent) this.layer.stop();
    else if (Math.abs(p.x) <= HALF && Math.abs(p.z) <= HALF && this.layer.lay(this.scent, p.x, p.z)) this.playerDeposits++;
    this.colony.step();
    for (const k of this.colony.delivered) { this.store.add(k); this.events.push('nestmate-deliver'); }
    this.scent.step();
    this.fate();
  }

  /** Biting, picking up, dropping, delivering and eating. */
  private hands(input: PlayerInput, moving: boolean): void {
    const p = this.body.position, had = this.mandibles.carrying, loose = this.food.loose.length, pressed = input.bite && !this.held;
    this.held = input.bite;
    const free = !had && !this.mandibles.prompt;
    this.mandibles.step(this.food, p, { bite: input.bite, drop: input.drop, moving });
    const has = this.mandibles.carrying;
    if (has && !had) this.events.push(this.food.loose.length < loose ? 'pickup' : 'bite');
    if (!has && had) this.events.push('drop');
    if (this.noticeLeft > 0 && --this.noticeLeft === 0) this.notice = null;
    if (!this.atStore) return;
    if (has) { this.deliver(has); return; }
    if (!pressed || !free || this.mandibles.prompt) return;
    if (this.energy.value > HUNGRY) this.say('full');
    else if (this.store.take()) { this.energy.eat(); this.events.push('eat'); } else this.say('empty');
  }

  private deliver(k: FoodKind): void {
    this.mandibles.carrying = null;
    this.store.add(k);
    this.playerDeliveries++;
    this.firstPlayerDeliveryS ??= this.seconds;
    this.events.push('deliver');
  }

  private say(n: Notice): void { this.notice = n; this.noticeLeft = NOTICE; }

  /** Death of the player's ant, and going on as another one. */
  private fate(): void {
    if (!this.dying) {
      if (!this.health.dead) return;
      this.dying = 1;
      this.deaths++;
      if (this.seconds <= EARLY) this.deathsEarly++;
      if (this.mandibles.carrying) this.food.drop(this.body.position, this.mandibles.carrying);
      this.mandibles.reset();
      this.notice = null;
      this.body.release?.();
      this.events.push('die');
      return;
    }
    if (++this.dying <= DYING) return;
    this.dying = 0;
    if (!this.colony.giveUp()) { this.ended = true; this.events.push('ended'); return; }
    this.energy = new Energy();
    this.health = new Health();
    this.held = false;
    this.body.place(this.nest?.at('G') ?? { x: 0, y: 0, z: 0 });
    this.inside = isInside(this.depth);
    this.events.push('takeover');
  }

  /** Short fingerprint of everything that matters, for replay checks. */
  hash(): string {
    let h = 2166136261;
    const add = (v: number) => { h = Math.imul(h ^ Math.round(v * 1e4), 16777619); };
    const p = this.body.position;
    [this.ticks, p.x, p.y, p.z, this.energy.value, this.health.value, this.store.total, this.dying, cellOf(p.x, p.z)].forEach(add);
    for (const a of this.colony.ants) { add(a.x); add(a.z); add(a.heading); }
    for (const s of this.food.sources) add(s.left);
    this.scent.cells.forEach(add);
    return (h >>> 0).toString(16);
  }
}
