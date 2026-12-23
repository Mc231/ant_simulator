import { Brood } from '../sim/brood';
import { Caretakers } from '../sim/caretakers';
import { cellOf, DT, HALF, LAYOUT, type FoodKind, type Layout, type SourceDef } from '../sim/config';
import { Energy, HUNGRY, type Effort } from '../sim/energy';
import { HomeField } from '../sim/flow';
import { Food, Mandibles, type Prompt } from '../sim/food';
import { Health } from '../sim/health';
import { isInside, Nest } from '../sim/nest';
import { Colony, STATES } from '../sim/nestmates';
import { restingPlace } from '../sim/rest';
import { queenBody, type Capsule } from '../sim/queen';
import { Rng } from '../sim/rng';
import { ScentField, ScentLayer } from '../sim/scent';
import { Store } from '../sim/store';
import { Combat, headOf, targetOf, type Clear } from '../sim/combat';
import type { Stem } from '../sim/stems';
import { Ticks, type Tick } from '../sim/tick';
import { Trail } from '../sim/trail';
import { norm, UP, vec, type Vec3 } from '../sim/vec';
import type { SaveData } from './save';

export interface PlayerInput {
  /** Wanted direction in the world, length 0 to 1. */
  move: Vec3;
  sprint: boolean; bite: boolean; drop: boolean; scent: boolean;
  /** Grab a blade of grass, or let go of it. */
  climb?: boolean;
  /** Acid key held, call for help pressed, and where the player looks. */
  acid?: boolean; alarm?: boolean; aim?: Vec3;
}
export const NO_INPUT: PlayerInput = { move: { x: 0, y: 0, z: 0 }, sprint: false, bite: false, drop: false, scent: false };

/** The moving body, supplied by the locomotion code. */
export interface Body {
  position: Vec3; speed: number;
  heading?: Vec3; up?: Vec3; falling?: boolean;
  /** The blade of grass it holds. */
  stem?: Stem | null;
  step(move: Vec3, maxSpeed: number): void;
  /** Grabs a blade of grass or lets go. */
  climb?(): void;
  /** Lets go of whatever it holds. */
  release?(): void;
  /** Solid bodies to slide along. */
  avoid?(solid: readonly Capsule[]): void;
  /** Goes on somewhere else, standing on the ground below that place. */
  place(p: Vec3): void;
}

export type GameEvent = 'bite' | 'pickup' | 'drop' | 'deliver' | 'nestmate-deliver' | 'eat' | 'die' | 'takeover' | 'ended'
  | 'strike' | 'clank' | 'spray' | 'alarm' | 'attached' | 'shaken' | 'tick-dead' | 'laid' | 'born';
/** Short answers to a key press that could not do anything. */
export type Notice = 'empty' | 'full' | 'loaded' | 'no-acid' | null;

export const WALK = 5, SPRINT = 9, CARRY_FACTOR = 0.7;
const DYING = Math.round(2.5 / DT), NOTICE = Math.round(2 / DT), EARLY = 600;
const RIDDEN = 0.75, RIDE_DAMAGE = 3, CALL = Math.round(15 / DT);

export interface SessionOptions {
  seed: number; body: Body; layout?: Layout; heightOf?: (d: SourceDef) => number; home?: HomeField;
  nest?: Nest;
  /** Height of the soil. */
  soil?: (x: number, z: number) => number;
  /** Every blade of grass in the area; ticks live on some of them. */
  blades?: readonly Stem[];
  /** Whether nothing solid lies between two points. */
  clear?: Clear;
  /** Whether the queen lays for food from the start. Quest M1 will switch it on instead (`brood.laying`). */
  laying?: boolean;
  /** A saved colony to go on with; its seed counts then, not `seed`. */
  from?: SaveData;
}

/** One session of the game, advanced in ticks of 1/30 s. It goes on until the colony has died out. */
export class Session {
  ticks = 0;
  ended = false;
  /** Of the whole game; the random numbers of a loaded one begin at another place. */
  readonly seed: number;
  births = 0;
  /** Ticks since the last progress, and the most there ever were (chapter-1 §9.3). */
  gap = 0;
  longestGap = 0;
  /** A boss fight, during which nothing is saved. `coming` for the last tick before it, which is saved. See `startBattle`. */
  battle: 'none' | 'coming' | 'on' = 'none';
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
  readonly store: Store;
  readonly mandibles = new Mandibles();
  readonly food: Food;
  readonly colony: Colony;
  /** Eggs, larvae and cocoons. Quest M1 will switch `laying` on, quest M2 `second`. */
  readonly brood: Brood;
  /** Only for the picture. */
  readonly caretakers: Caretakers;
  readonly body: Body;
  readonly nest?: Nest;
  /** The ticks. */
  readonly enemy: Ticks;
  combat = new Combat();
  /** Ticks until help can be called again. */
  callWait = 0;
  events: GameEvent[] = [];
  private readonly layer = new ScentLayer(0.6);
  private readonly soil: (x: number, z: number) => number;
  private readonly clear: Clear;
  private readonly trail: Trail;
  private held = false;
  /** The bite key went to an enemy and does nothing else until it is let go. */
  private fought = false;
  private acidHeld = false;
  private sprinting = 0;
  private onBlade = false;
  private offBlade = false;
  private noticeLeft = 0;

  constructor(o: SessionOptions) {
    const layout = o.layout ?? LAYOUT, { from } = o;
    this.seed = from?.seed ?? o.seed;
    this.ticks = from ? Math.round(from.playS / DT) : 0;
    const lot = this.seed + this.ticks, out = Math.floor((from?.nestmates ?? 0) / 3);
    this.store = new Store(from?.store, from?.store.pile);
    this.body = o.body;
    this.nest = o.nest;
    this.soil = o.soil ?? (() => 0);
    const home = o.home ?? new HomeField(layout.obstacles), floors = { home, soil: this.soil, nest: o.nest };
    this.trail = new Trail(home, (p) => restingPlace(vec(p.x, this.soil(p.x, p.z), p.z), floors, []).at);
    this.food = new Food(layout.sources, o.heightOf, (p, lying) => restingPlace(p, floors, lying));
    this.colony = new Colony(home, this.scent, this.food, new Rng(lot), this.soil, from && { searching: out, idle: from.nestmates - out });
    this.clear = o.clear ?? (() => true);
    this.enemy = new Ticks(o.blades ?? [], { soil: this.soil, blocked: (x, z) => home.isBlocked(x, z) }, this.food, new Rng(lot + 1));
    // Without a nest there is no inside, but the young need a place all the same.
    const nest = o.nest ?? new Nest(this.soil(0, 0));
    this.brood = new Brood(nest, this.store, o.laying);
    this.caretakers = new Caretakers(nest, new Rng(lot + 2), this.brood.places);
    if (o.nest) this.body.avoid?.([queenBody(o.nest)]);
    if (from) this.restore(from);
    this.inside = isInside(this.depth);
  }

  /** Everything of a saved colony that is not made anew. */
  private restore(d: SaveData): void {
    const c = d.counters;
    this.gap = Math.round(d.gapS / DT); this.longestGap = Math.round(d.longestGapS / DT);
    this.energy.value = d.energy; this.health.value = d.health;
    this.births = c.births; this.colony.losses = c.deaths;
    this.playerDeliveries = c.playerDeliveries; this.colony.deliveries = c.nestmateDeliveries;
    this.enemy.killed = c.ticksKilled; this.enemy.killedWithHelp = c.ticksKilledWithHelp;
    for (const s of this.food.sources) if (d.sources[s.id]) Object.assign(s, d.sources[s.id]);
    for (const l of d.loose) this.food.drop(l, l.kind, true);
    this.brood.restore(d.brood.map((y) => y.age), d.eggTimer, this.ants);
    this.body.place(this.home);
  }

  /** Where an ant of the player begins. */
  private get home(): Vec3 { return this.nest?.at('G') ?? { x: 0, y: 0, z: 0 }; }
  /** Whether the colony may be saved now. */
  get savable(): boolean { return this.ticks > 0 && !this.ended && !this.dying && this.battle !== 'on'; }
  /** All ants that have died: nestmates and those of the player. */
  get lost(): number { return this.colony.losses + this.deaths; }

  /** To be called inside a tick: the fight begins with the next one, so that this one can still be saved. */
  startBattle(): void { if (this.battle === 'none') this.battle = 'coming'; }
  endBattle(): void { this.battle = 'none'; }

  get seconds(): number { return this.ticks * DT; }
  /** Ants alive, the player's own included. */
  get ants(): number { return this.colony.alive + (this.dying || this.ended ? 0 : 1); }
  /** Sprinting now. */
  get sprints(): boolean { return this.sprinting > 0; }
  private get depth(): number { const p = this.body.position; return this.nest ? this.soil(p.x, p.z) - p.y : 0; }
  get atStore(): boolean { return this.inside && !!this.nest?.inStore(this.body.position); }
  get heading(): Vec3 { return this.body.heading ?? vec(1, 0, 0); }
  private get head(): Vec3 { return headOf(this.body.position, this.heading); }
  /** The enemy that a bite would hit. */
  get target(): Tick | null { return this.dying ? null : targetOf(this.enemy.all, this.head, this.heading, this.clear); }
  get prompt(): Prompt | 'eat' { return this.mandibles.prompt ?? (this.atStore && !this.mandibles.carrying && this.energy.value <= HUNGRY && this.store.total ? 'eat' : null); }

  tick(wish: PlayerInput): void {
    this.events = [];
    if (this.ended) return;
    this.ticks++;
    if (this.battle === 'coming') this.battle = 'on';
    const input = this.dying ? NO_INPUT : wish;
    const moving = Math.hypot(input.move.x, input.move.y, input.move.z) > 0;
    const sprint = moving && input.sprint && !this.energy.tired;
    this.call(input);
    const ridden = this.enemy.attached !== null;
    if (input.climb) this.body.climb?.();
    this.body.step(input.move, (sprint ? SPRINT : WALK) * (this.mandibles.carrying ? CARRY_FACTOR : 1) * (ridden ? RIDDEN : 1));
    this.inside = isInside(this.depth, this.inside);
    this.sprinting = sprint ? this.sprinting + 1 : 0;
    if (this.onBlade && !this.body.stem && this.body.falling) this.offBlade = true;
    const landed = this.offBlade && !this.body.falling;
    if (landed || this.body.stem) this.offBlade = false;
    this.onBlade = !!this.body.stem;
    if (!this.dying) this.fight(input);
    this.enemies(landed, ridden);

    if (!this.dying) this.hands(input, moving);
    this.food.step(this.body.position);
    if (!this.dying) {
      const effort: Effort = !moving ? 'idle' : sprint ? 'sprint' : 'walk';
      this.energy.step(effort);
      this.health.step(this.inside, this.energy.value <= 0);
    }

    const p = this.body.position;
    if (!input.scent || this.inside || Math.max(Math.abs(p.x), Math.abs(p.z)) > HALF) this.trail.stop();
    if (!input.scent) this.layer.stop();
    else if (Math.abs(p.x) <= HALF && Math.abs(p.z) <= HALF) { const at = this.inside ? p : this.trail.step(p); if (this.layer.lay(this.scent, at.x, at.z)) this.playerDeposits++; }
    this.colony.enemies = this.enemy.all;
    this.colony.step();
    for (const k of this.colony.delivered) { this.store.add(k); this.events.push('nestmate-deliver'); }
    this.brood.step(this.ants, () => this.colony.birth());
    for (const { kind } of this.brood.events) if (kind !== 'hatched') this.events.push(kind);
    this.caretakers.step(p);
    this.scent.step();
    this.fate();
    const born = this.events.filter((e) => e === 'born').length;
    this.births += born;
    // Quests will count as progress too.
    this.gap = born ? 0 : this.gap + 1;
    this.longestGap = Math.max(this.longestGap, this.gap);
  }

  /** Free eggs laid at once, as the reward of a quest. Belongs inside a tick, or its events are lost. @returns how many had room */
  layFree(count: number): number {
    const laid = this.brood.layFree(count, this.ants);
    for (let i = 0; i < laid; i++) this.events.push('laid');
    return laid;
  }

  /** Calls nestmates for help. */
  private call(input: PlayerInput): void {
    if (this.callWait > 0) this.callWait--;
    if (!input.alarm || this.callWait > 0 || this.inside) return;
    this.callWait = CALL;
    this.colony.alarm(this.body.position);
    this.events.push('alarm');
  }

  /** Bite and acid of the player. */
  private fight(input: PlayerInput): void {
    const { combat } = this, all = this.enemy.all, loaded = this.mandibles.carrying !== null, target = this.target;
    if (loaded) { combat.cancel(); if (input.bite && !this.held && target) this.say('loaded'); }
    if (!input.bite) this.fought = false;
    else if (target || combat.biting) this.fought = true;
    combat.stepBite(input.bite && !loaded, all, this.head, this.heading, this.clear);
    if (combat.struck) this.events.push(combat.struck === 'soft' ? 'strike' : 'clank');
    const pressed = !!input.acid && !this.acidHeld;
    this.acidHeld = !!input.acid;
    if (combat.stepAcid(pressed, this.inside, all, this.head, norm(input.aim ?? this.heading), this.clear)) this.events.push('spray');
    else if (pressed && !combat.sprays) this.say('no-acid');
  }

  private enemies(landed: boolean, ridden: boolean): void {
    const b = this.body, stem = b.stem ?? null;
    const died = this.enemy.step({ position: b.position, heading: this.heading, up: b.up ?? UP, stem, onGround: !stem && !b.falling && !this.inside, inside: this.inside, alive: !this.dying, landed, sprinting: this.sprinting }, this.colony.ants);
    for (let i = 0; i < died.length; i++) this.events.push('tick-dead');
    const rides = this.enemy.attached !== null;
    if (rides && !ridden) { this.events.push('attached'); this.sprinting = 0; }
    if (!rides && ridden && !this.dying) this.events.push('shaken');
    if (rides) this.health.lose(RIDE_DAMAGE * DT);
  }

  /** Biting, picking up, dropping, delivering and eating. */
  private hands(wish: PlayerInput, moving: boolean): void {
    const input = this.fought ? { ...wish, bite: false } : wish;
    const p = this.body.position, had = this.mandibles.carrying, loose = this.food.loose.length, pressed = input.bite && !this.held;
    this.held = wish.bite;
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
      this.combat.cancel();
      this.notice = null;
      this.body.release?.();
      this.events.push('die');
      return;
    }
    if (++this.dying <= DYING) return;
    this.dying = 0;
    if (!this.colony.giveUp()) {
      // The last hope of the colony hatches early.
      if (this.brood.hatchOldest()) this.events.push('born');
      else { this.ended = true; this.events.push('ended'); return; }
    }
    this.energy = new Energy();
    this.health = new Health();
    this.combat = new Combat();
    this.held = this.fought = false;
    this.sprinting = 0;
    this.body.place(this.home);
    this.inside = isInside(this.depth);
    this.events.push('takeover');
  }

  /** Short fingerprint of everything that matters, for replay checks. */
  hash(): string {
    let h = 2166136261;
    const add = (v: number) => { h = Math.imul(h ^ Math.round(v * 1e4), 16777619); };
    const p = this.body.position;
    [this.ticks, p.x, p.y, p.z, this.energy.value, this.health.value, this.store.total, this.dying, cellOf(p.x, p.z)].forEach(add);
    for (const a of this.colony.ants) { add(a.x); add(a.z); add(a.heading); add(a.health); add(STATES.indexOf(a.state)); }
    for (const s of this.food.sources) add(s.left);
    for (const l of this.food.loose) { add(l.id); add(l.x); add(l.y); add(l.z); add(l.time); }
    for (const t of this.enemy.all) { add(t.position.x); add(t.position.y); add(t.position.z); add(t.health); }
    this.brood.state.forEach(add); this.caretakers.state.forEach(add);
    this.scent.cells.forEach(add);
    return (h >>> 0).toString(16);
  }
}
