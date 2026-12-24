import { Brood } from '../sim/brood';
import { Caretakers } from '../sim/caretakers';
import { besides, Companion, LOST } from '../sim/companion';
import { cellOf, DT, HALF, LAYOUT, type FoodKind, type Layout, type SourceDef } from '../sim/config';
import { Digging, HEAP } from '../sim/dig';
import { Energy, HUNGRY, type Effort } from '../sim/energy';
import { HomeField } from '../sim/flow';
import { Food, Mandibles, type Prompt } from '../sim/food';
import { Health } from '../sim/health';
import { STANCE } from '../sim/locomotion';
import { lookouts, TOP } from '../sim/lookouts';
import { isInside, Nest } from '../sim/nest';
import { March, Elder } from '../sim/march';
import { Colony, isOut, STATES } from '../sim/nestmates';
import { restingPlace } from '../sim/rest';
import { queenBody, type Capsule } from '../sim/queen';
import { Rng } from '../sim/rng';
import { ScentField, ScentLayer } from '../sim/scent';
import { HEARD, Spider, WAKES, type SpiderEvent, type Victim } from '../sim/spider';
import { Store } from '../sim/store';
import { Combat, headOf, targetOf, type Clear } from '../sim/combat';
import { closest, type Stem } from '../sim/stems';
import { Ticks, type Tick } from '../sim/tick';
import { Trail } from '../sim/trail';
import { dot, len, norm, sub, UP, vec, type Vec3 } from '../sim/vec';
import { Dialogue } from './dialogue';
import { Destination } from './heading';
import { LINES, type Speaker } from './lines';
import { BARK, BARK_LOOKS, barkBody, BESIDE_BARK, nettleAt, peopleOf, type Person } from './people';
import type { QuestId } from './quest-data';
import { Quests } from './quests';
import type { End, SaveData } from './save';

export interface PlayerInput {
  /** Wanted direction in the world, length 0 to 1. */
  move: Vec3;
  sprint: boolean; bite: boolean; drop: boolean; scent: boolean;
  /** Grab a blade of grass, or let go of it. */
  climb?: boolean;
  /** Acid key held, call for help pressed, and where the player looks. */
  acid?: boolean; alarm?: boolean; aim?: Vec3;
  /** Track the next quest. */
  track?: boolean;
  /** Tell Nettle to wait, or to come. */
  wait?: boolean;
  /** In the nest: lead the player to the next goal. */
  choose?: boolean;
  /** Where the picture is taken from, if it is not the ant's head: what happens unseen, happens out of its sight. */
  eye?: Vec3;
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
  | 'strike' | 'clank' | 'spray' | 'alarm' | 'attached' | 'shaken' | 'tick-dead' | 'laid' | 'born' | 'talk' | 'quest-new' | 'quest-done'
  /** A load of soil comes out of the wall, is dumped where it counts, nestmates come to dig, and room D has grown. */
  | 'dig' | 'dump' | 'help' | 'grown'
  /** Nettle: is free, is told to wait or to come, bites something, falls and goes home, is back. */
  | 'freed' | 'waits' | 'comes' | 'nettle-bite' | 'nettle-down' | 'nettle-back'
  /** The boss breathes in its sleep, somebody is near. */
  | 'breath'
  /** The march begins; cannot begin yet, because too many are still on their way home from the last; goes home without a fight; is called back to the legs in the fight. Old Bark sits down. The fight ends without a win. */
  | 'march' | 'march-late' | 'march-over' | 'rally' | 'bark-down' | 'boss-lost'
  /** The player bites the boss while it is held, and while its belly is pressed to the ground. */
  | 'boss-hurt' | 'boss-pressed' | SpiderEvent;
/** An event as something to be heard: where it happened, if that is not simply at the player's, and who speaks. */
export interface Heard { id: GameEvent; at?: Vec3; who?: Speaker }
/** Short answers to a key press that could not do anything. */
export type Notice = 'empty' | 'full' | 'loaded' | 'no-acid' | 'no-soil' | 'near' | 'nobody' | 'enough' | null;

export const WALK = 5, SPRINT = 9, CARRY_FACTOR = 0.7;
const DYING = Math.round(2.5 / DT), NOTICE = Math.round(2 / DT), EARLY = 600;
const RIDDEN = 0.75, RIDE_DAMAGE = 3, CALL = Math.round(15 / DT), FREE_EGGS = 3, MORE_HELPERS = 8;
/** Nettle warns whoever comes so near, and again after they were so far away. She is home this near to the entrance. */
const WARNS = 5, FORGETS = 12, IS_HOME = 4;
/** An ant whose body is higher than this over the soil has climbed something. */
const CLIMBED = 0.55;
/** Out of reach of the boss's legs, over the soil. */
const HIGH = 1.2;
/** The fight is over for whoever has been so far from the hollow for so long. */
const FLED = 25, FLED_FOR = Math.round(5 / DT);
const BREATH = Math.round(3 / DT);
/** What the boss leaves: meat. Old Bark says something about it from so far away; so near to it nobody has time for him. */
const REMAINS = 30, IN_SIGHT = 20, BUSY = 5;
/** From so near a voice is heard from its place. */
const EARSHOT = IN_SIGHT + 1;
/** Ticks live so far from the hollow. */
const FREE_OF_TICKS = 20;

export interface SessionOptions {
  seed: number; body: Body; layout?: Layout; heightOf?: (d: SourceDef) => number; home?: HomeField;
  nest?: Nest;
  /** Height of the soil. */
  soil?: (x: number, z: number) => number;
  /** Every blade of grass in the area; ticks live on some of them. */
  blades?: readonly Stem[];
  /** Whether nothing solid lies between two points. */
  clear?: Clear;
  /** Whether something solid that the layout does not know lies on the ground there. */
  litter?: (x: number, z: number) => boolean;
  /** Whether the queen lays for food, whatever has become of quest M1, which otherwise decides it. For tests and scripts. */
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
  /** The soil of room D, for quest M2. */
  readonly digging: Digging;
  /** Eggs, larvae and cocoons. `rewards` switches its `laying` and `second` on. */
  readonly brood: Brood;
  readonly quests: Quests;
  readonly dialogue: Dialogue;
  /** The three blades of quest S2. */
  readonly blades: readonly Stem[];
  /** Only for the picture. */
  readonly caretakers: Caretakers;
  readonly body: Body;
  readonly nest?: Nest;
  /** The ticks. */
  readonly enemy: Ticks;
  /** Longshadow, asleep in its hollow until quest M4 (§7). It is none of the ticks. */
  readonly boss: Spider;
  /** Those who go with the player to fight it, and Old Bark, wherever he is. */
  readonly march: March;
  /** The figures of the chapter, once it is done (§9.3). */
  end: End | null = null;
  /** It was done in this tick, whose end gives its figures. */
  private ends = false;
  /** The page about it has been shown. */
  chapterSeen = false;
  /** Nettle, wherever she is. */
  readonly nettle: Companion;
  /** Where the player is led in the nest. It changes nothing in the world and is not saved. */
  readonly destination = new Destination();
  combat = new Combat();
  /** Ticks until help can be called again. */
  callWait = 0;
  events: GameEvent[] = [];
  /** The same events with their places. Loads dumped by helpers stand only here. */
  heard: Heard[] = [];
  private readonly layer = new ScentLayer(0.6);
  private readonly soil: (x: number, z: number) => number;
  private readonly clear: Clear;
  private readonly trail: Trail;
  private held = false;
  /** The bite key went to an enemy and does nothing else until it is let go. */
  private fought = false;
  private acidHeld = false;
  /** The bite key went to a conversation, and does nothing else until it is let go; `talkHeld`: it was down in the last tick. */
  private spoke = false;
  private talkHeld = false;
  private sprinting = 0;
  private readonly her: Person;
  private readonly bark: Person;
  /** The last fight was lost, and Old Bark has not spoken of it. Ticks that the player has been too far from the fight, and until the next breath. */
  private beaten = false;
  private fled = 0;
  private breath = 0;
  private warned = false;
  private onBlade = false;
  private offBlade = false;
  private noticeLeft = 0;

  constructor(o: SessionOptions) {
    const layout = o.layout ?? LAYOUT, { from } = o;
    this.seed = from?.seed ?? o.seed;
    this.ticks = from ? Math.round(from.playS / DT) : 0;
    const hollow = layout.hollow ?? LAYOUT.hollow, lot = this.seed + this.ticks, out = Math.floor((from?.nestmates ?? 0) / 3);
    this.store = new Store(from?.store, from?.store.pile);
    this.body = o.body;
    this.nest = o.nest;
    this.soil = o.soil ?? (() => 0);
    const home = o.home ?? new HomeField(layout.obstacles), floors = { home, soil: this.soil, nest: o.nest };
    this.trail = new Trail(home, (p) => restingPlace(vec(p.x, this.soil(p.x, p.z), p.z), floors, []).at);
    this.food = new Food(layout.sources, o.heightOf, (p, lying) => restingPlace(p, floors, lying));
    this.colony = new Colony(home, this.scent, this.food, new Rng(lot), this.soil, from && { searching: out, idle: from.nestmates - out });
    this.clear = o.clear ?? (() => true);
    const blades = o.blades ?? [], blocked = (x: number, z: number) => home.isBlocked(x, z);
    this.blades = lookouts(blades, blocked);
    // Without a nest there is no inside, but the young need a place all the same.
    const nest = o.nest ?? new Nest(this.soil(0, 0));
    this.quests = new Quests(from && { quests: from.quests, m1Units: from.m1Units, loads: from.loads, s2: from.s2, s1Step: from.s1Step, s1TickDead: from.s1TickDead });
    this.enemy = new Ticks(blades.filter((m) => !this.blades.includes(m) && Math.hypot(m.points[0].x - hollow.x, m.points[0].z - hollow.z) > FREE_OF_TICKS), { soil: this.soil, blocked }, this.food, new Rng(lot + 1), LOST, !this.quests.s1TickDead);
    this.digging = new Digging(this.quests.count('M2'), nest, this.soil, (p, lying, zone) => restingPlace(p, floors, lying, zone));
    this.colony.site = this.digging;
    this.boss = new Spider(hollow, { soil: this.soil, blocked });
    if (this.quests.count('M4')) this.boss.bury();
    const bark = barkBody(this.soil), solid = [bark, ...this.boss.solid], litter = o.litter ?? (() => false);
    this.nettle = new Companion({ nest: o.nest, soil: this.soil, blocked: (x, z) => blocked(x, z) || litter(x, z), way: (p) => home.direction(p), solid, clear: this.clear });
    this.march = new March(this.colony, new Elder(BARK, BARK_LOOKS, bark, { soil: this.soil, blocked }, this.boss.solid), this.boss, home);
    this.her = nettleAt(this.nettle.who.position, false);
    this.dialogue = new Dialogue([...peopleOf(nest, this.soil), this.her], this.quests);
    this.bark = this.dialogue.people.find((p) => p.who === 'bark')!;
    this.dialogue.passes = (p) => (p === this.her || p === this.bark) && !this.addresses(p);
    this.dialogue.word = () => (this.march.state !== 'none' || this.battle !== 'none' ? { line: 'wait', calls: false } : this.beaten ? { line: 'lost', calls: true } : this.march.ready || this.march.late ? { line: 'wait', calls: true } : { line: 'few', calls: false });
    this.brood = new Brood(nest, this.store, o.laying ?? this.quests.has('laying'));
    this.brood.second = this.quests.has('places');
    this.caretakers = new Caretakers(nest, new Rng(lot + 2), this.brood.places);
    if (this.brood.second) this.caretakers.open('D');
    if (this.quests.has('helpers')) this.colony.called = MORE_HELPERS;
    this.colony.solid = solid;
    this.body.avoid?.([...(o.nest ? [queenBody(o.nest)] : []), bark, ...this.boss.wide]);
    if (from) this.restore(from);
    this.inside = isInside(this.depth);
    this.settle();
    this.quests.reach('M3', this.ants);
  }

  /** Nettle where a game begins, by how far quest S1 has come. */
  private settle(): void {
    const { nettle, quests, body } = this;
    nettle.beside = besides(BARK, this.soil, BESIDE_BARK.x, BESIDE_BARK.z);
    if (quests.has('companion')) {
      const p = this.inside && this.nest ? this.nest.floor('G', 0.9, 0.9) : body.position;
      nettle.put('with', this.inside ? { ...p, y: p.y + STANCE } : besides(p, this.soil, 0.9, 0.9), this.heading);
    } else if (quests.s1Step === 'searching') nettle.put('stuck', besides(LOST, this.soil, 0, 0), vec(-0.6, 0, -0.8));
    else nettle.put('home', nettle.beside, vec(-1, 0, 0.2));
    this.meet();
  }

  /** Where Nettle and Old Bark can be spoken to now. */
  private meet(): void { const { her, nettle } = this; her.at = nettle.who.position; her.inside = nettle.inside; her.away = nettle.away; this.bark.at = this.march.elder.who.position; }

  /** Who goes with the player is always near: only who looks at them, with nothing else to do for that key, speaks to them. */
  private addresses(p: Person): boolean {
    if (p === this.her ? this.nettle.errand !== 'with' && this.nettle.errand !== 'down' : this.march.elder.duty === 'post') return true;
    if (this.battle !== 'none' && this.fromBoss <= BUSY) return false;
    const d = sub(p.at, this.head);
    return this.prompt === null && dot(norm(d), this.heading) > 0.75;
  }

  /** Everything of a saved colony that is not made anew. */
  private restore(d: SaveData): void {
    const c = d.counters;
    this.gap = Math.round(d.gapS / DT); this.longestGap = Math.round(d.longestGapS / DT);
    this.energy.value = d.energy; this.health.value = d.health;
    this.births = c.births; this.colony.losses = c.deaths;
    this.end = d.end && { ...d.end }; this.chapterSeen = c.chapterSeen;
    this.playerDeliveries = c.playerDeliveries; this.colony.deliveries = c.nestmateDeliveries;
    this.enemy.killed = c.ticksKilled; this.enemy.killedWithHelp = c.ticksKilledWithHelp;
    for (const s of this.food.sources) if (d.sources[s.id]) Object.assign(s, d.sources[s.id]);
    for (const l of d.loose) this.food.drop(l, l.kind, true);
    this.colony.carryOn(d.carried); this.mandibles.carrying = d.load;
    this.brood.restore(d.brood.map((y) => y.age), d.eggTimer, this.ants);
    this.body.place(this.home);
  }

  /** Where an ant of the player begins. */
  private get home(): Vec3 { return this.nest?.at('G') ?? { x: 0, y: 0, z: 0 }; }
  /** Whether the colony may be saved now. */
  get savable(): boolean { return this.ticks > 0 && !this.ended && !this.dying && this.battle !== 'on'; }
  /** All ants that have died: nestmates and those of the player. */
  get lost(): number { return this.colony.losses + this.deaths; }

  /** The chapter is done and its page has not been shown. */
  get chapterEnds(): boolean { return !!this.end && !this.chapterSeen; }
  /** The page about the chapter is shown, once in every colony. */
  seeChapter(): void { this.chapterSeen = true; }

  /** To be called inside a tick: the fight begins with the next one, so that this one can still be saved. */
  startBattle(): void { if (this.battle === 'none') this.battle = 'coming'; }
  endBattle(): void { this.battle = 'none'; }

  get seconds(): number { return this.ticks * DT; }
  /** Ants alive, the player's own included. */
  get ants(): number { return this.colony.alive + (this.dying || this.ended ? 0 : 1); }
  /** The player's ant lives and can do something. At 0 health its death is certain, though `dying` begins at the end of the tick. */
  private get acts(): boolean { return !this.dying && !this.health.dead; }
  /** Sprinting now. */
  get sprints(): boolean { return this.sprinting > 0; }
  private get depth(): number { const p = this.body.position; return this.nest ? this.soil(p.x, p.z) - p.y : 0; }
  get atStore(): boolean { return this.inside && !!this.nest?.inStore(this.body.position); }
  get heading(): Vec3 { return this.body.heading ?? vec(1, 0, 0); }
  private get head(): Vec3 { return headOf(this.body.position, this.heading); }
  /** Whether there is soil to be taken out of room D. */
  get digs(): boolean { return this.quests.state.M2 === 'active' && !!this.nest; }
  /** What to do with the soil in the mandibles: take it out, take it farther, or drop it. */
  get soilTo(): 'out' | 'farther' | 'here' | null { return this.mandibles.carrying !== 'soil' ? null : this.inside ? 'out' : this.digging.counts(this.body.position) ? 'here' : 'farther'; }
  private get foes(): readonly (Tick | Spider)[] { return this.boss.open ? [...this.enemy.all, this.boss] : this.enemy.all; }
  private get fromBoss(): number { const { position: p } = this.body, b = this.boss.position; return Math.hypot(p.x - b.x, p.z - b.z); }
  /** Something large breathes nearby, and the ground drums. */
  get drums(): boolean { return this.boss.state === 'sleeping' && !this.inside && this.acts && this.fromBoss <= HEARD; }
  /** The enemy that a bite would hit. */
  get target(): Tick | Spider | null { return this.dying ? null : targetOf(this.foes, this.head, this.heading, this.clear); }
  get prompt(): Prompt | 'eat' { return this.mandibles.prompt ?? (this.atStore && !this.mandibles.carrying && this.energy.value <= HUNGRY && this.store.total ? 'eat' : null); }

  tick(wish: PlayerInput): void {
    const { quests, dialogue } = this, before = quests.changes;
    this.events = []; this.heard = []; quests.news = []; dialogue.said = [];
    if (this.ended) return;
    this.ticks++;
    this.boss.begin();
    if (this.battle === 'coming') { this.battle = 'on'; this.fled = 0; this.dialogue.close(); this.boss.wake(); this.march.fight(); }
    // The key is watched while nobody lives to use it, too.
    const sprays = !!wish.acid && !this.acidHeld;
    this.acidHeld = !!wish.acid;
    let input = this.speak(this.dying ? NO_INPUT : wish);
    const moving = Math.hypot(input.move.x, input.move.y, input.move.z) > 0;
    const sprint = moving && input.sprint && !this.energy.tired;
    this.call(input);
    if (input.choose) this.destination.next(this);
    const ridden = this.enemy.attached !== null;
    if (input.climb) this.body.climb?.();
    this.body.step(input.move, (sprint ? SPRINT : WALK) * (this.mandibles.carrying ? CARRY_FACTOR : 1) * (ridden ? RIDDEN : 1));
    this.inside = isInside(this.depth, this.inside);
    this.sprinting = sprint ? this.sprinting + 1 : 0;
    if (this.onBlade && !this.body.stem && this.body.falling) this.offBlade = true;
    const landed = this.offBlade && !this.body.falling;
    if (landed || this.body.stem) this.offBlade = false;
    this.onBlade = !!this.body.stem;
    if (this.acts) this.fight(input, sprays);
    this.enemies(landed, ridden);
    this.hunt();
    this.escort(input);
    // Whoever an enemy has just killed does nothing more.
    if (!this.acts) input = NO_INPUT;

    this.digging.step();
    if (this.acts) { this.hands(input, moving); this.muster(input); }
    this.food.step(this.body.position);
    if (!this.dying) {
      const effort: Effort = !moving ? 'idle' : sprint ? 'sprint' : 'walk';
      this.energy.step(effort);
      this.health.step(this.inside, this.energy.value <= 0);
    }
    // After everything that takes health from the player, hunger too, and before the next turn of the boss.
    this.judge();

    const p = this.body.position;
    if (!input.scent || this.inside || Math.max(Math.abs(p.x), Math.abs(p.z)) > HALF) this.trail.stop();
    if (!input.scent) this.layer.stop();
    else if (Math.abs(p.x) <= HALF && Math.abs(p.z) <= HALF) { const at = this.inside ? p : this.trail.step(p); if (this.layer.lay(this.scent, at.x, at.z)) this.playerDeposits++; }
    this.colony.enemies = this.enemy.all; this.colony.others = this.nettle.out ? [this.nettle.who.position] : [];
    if (this.march.step({ position: p, out: !this.inside && this.grounded })) this.tell('march-over', this.march.elder.who.position);
    this.bark.at = this.march.elder.who.position;
    const { dumped } = this.digging;
    this.colony.step();
    for (let n = this.digging.dumped - dumped; n > 0; n--) this.heard.push({ id: 'dump', at: vec(HEAP.x, this.digging.level(HEAP), HEAP.z) });
    // Only now: helpers kill too.
    this.enemy.count();
    for (const t of this.enemy.died) this.tell('tick-dead', t.position);
    for (const k of this.colony.delivered) { this.store.add(k); this.tell('nestmate-deliver', this.nest?.at('S') ?? this.home); }
    if (this.digging.grew) this.grown();
    this.brood.step(this.ants, () => this.colony.birth());
    for (const { kind } of this.brood.events) if (kind !== 'hatched') this.tell(kind);
    this.caretakers.step(p);
    this.scent.step();
    this.fate();
    this.advance();
    this.destination.step(this);
    const born = this.events.filter((e) => e === 'born').length;
    this.births += born;
    this.gap = born || quests.changes !== before ? 0 : this.gap + 1;
    this.longestGap = Math.max(this.longestGap, this.gap);
    // Only now everybody who was born or died in this tick is counted.
    if (this.ends) { this.ends = false; this.end = { playS: this.seconds, longestGapS: this.longestGap * DT, sideDone: quests.sideDone, births: this.births, deaths: this.lost }; }
  }

  /** @param at where it is heard, if not simply at the player's */
  private tell(id: GameEvent, at?: Vec3, who?: Speaker): void { this.events.push(id); this.heard.push({ id, at, who }); }

  /** Free eggs laid at once, as the reward of a quest. Belongs inside a tick, or its events are lost. @returns how many had room */
  layFree(count: number): number {
    const laid = this.brood.layFree(count, this.ants);
    for (let i = 0; i < laid; i++) this.tell('laid');
    return laid;
  }

  /** Who would answer now; nobody while a talk is on, an enemy is in front or the boss is awake. */
  get partner(): Person | null { return this.dying || this.ended || this.battle === 'on' || this.dialogue.box || this.combat.biting || this.target ? null : this.dialogue.near(this.body.position); }

  /** Talking comes after a bite and an enemy, and before anything else that the key does. @returns the input without a press that went to a talk */
  private speak(input: PlayerInput): PlayerInput {
    const { quests, dialogue } = this, pressed = input.bite && !this.talkHeld;
    this.talkHeld = input.bite;
    if (!input.bite) this.spoke = false;
    if (input.track) quests.next();
    dialogue.step(this.body.position);
    if (pressed && !this.combat.biting && !this.target && (dialogue.box || this.battle !== 'on') && dialogue.press(this.body.position)) this.spoke = true;
    if (dialogue.marches) { dialogue.marches = this.beaten = false; if (this.march.call(this.body.position)) this.tell('march', this.bark.at); else if (this.march.late) this.tell('march-late', this.bark.at); }
    for (const n of quests.news) if (n.state === 'done') this.reward(n.id);
    return this.spoke ? { ...input, bite: false } : input;
  }

  /** What a quest gives in the moment in which it is done. What lasts is worked out from its state, also after loading. */
  private reward(id: QuestId): void {
    const { reward } = this.quests.def(id);
    if (reward === 'laying') { this.brood.laying = true; this.layFree(FREE_EGGS); }
    if (reward === 'helpers') this.colony.called = MORE_HELPERS;
    if (reward === 'companion') this.nettle.enter('with');
    if (reward === 'end') this.ends = true;
    if (reward === 'places') { this.brood.second = true; this.caretakers.open('D'); }
  }

  /** Goals of the quests, at the end of the tick. */
  private advance(): void {
    const { quests, dialogue, body } = this;
    quests.add('M1', this.events.filter((e) => e === 'deliver' || e === 'nestmate-deliver').length);
    quests.reach('M2', this.digging.dumped);
    quests.reach('M3', this.ants);
    if (this.boss.dead) quests.reach('M4', 1);
    if (this.enemy.guard?.state === 'dead') quests.killGuard();
    const { hollow } = this.boss, { x, z } = body.position;
    if (quests.state.M4 === 'active' && this.acts && !this.inside && !this.boss.dead && Math.hypot(x - hollow.x, z - hollow.z) <= WAKES) this.startBattle();
    const top = body.stem ? this.blades.indexOf(body.stem) : -1;
    if (top >= 0 && !this.dying && closest(body.stem!, body.position).s > TOP * body.stem!.length && quests.climb(top)) dialogue.call('s2.top');
    for (const n of quests.news) if (n.state === 'open') this.tell('quest-new'); else if (n.state === 'done') this.tell('quest-done');
    if (dialogue.said.length) {
      const { who } = LINES[dialogue.said[dialogue.said.length - 1]], at = dialogue.people.find((q) => q.who === who)!.at;
      // From farther away it is a memory of that voice, and has no place.
      this.tell('talk', len(sub(at, body.position)) <= EARSHOT ? at : undefined, who);
    }
  }

  /** The player is hurt by an enemy, which also ends a talk. */
  private wound(amount: number): void { this.health.lose(amount); this.dialogue.close(); if (this.mandibles.prompt === 'digging') this.mandibles.cancel(); }

  /** In the nest the call for help brings nestmates to dig (§4). After the player's hands, who takes a load first. */
  private muster(input: PlayerInput): void {
    if (!input.alarm || this.callWait > 0 || !this.inside || !this.digs) return;
    if (!this.digging.wall) { this.say('no-soil'); return; }
    if (!this.colony.dig()) { this.say(this.colony.diggers ? 'enough' : 'nobody'); return; }
    this.callWait = CALL;
    this.tell('help');
  }

  /** Room D is larger: what lay on its old floor falls on to the new one. */
  private grown(): void {
    const moved = (p: Vec3) => this.nest!.inRoom('D', p);
    this.food.settle(moved);
    this.digging.settle(moved);
    this.tell('grown', this.nest!.at('D'));
  }

  /** Calls nestmates for help. */
  private call(input: PlayerInput): void {
    if (this.callWait > 0) this.callWait--;
    if (!input.alarm || this.callWait > 0 || this.inside) return;
    // In the fight it brings those back who let go of the legs, and nobody else.
    if (this.battle === 'on') { if (this.boss.hurry()) { this.callWait = CALL; this.tell('rally'); } return; }
    this.callWait = CALL;
    this.colony.alarm(this.body.position);
    this.tell('alarm');
  }

  /** Bite and acid of the player. @param pressed the acid key went down in this tick */
  private fight(input: PlayerInput, pressed: boolean): void {
    const { combat, foes: all } = this, loaded = this.mandibles.carrying !== null, target = this.target;
    if (loaded) { combat.cancel(); if (input.bite && !this.held && target) this.say('loaded'); }
    if (!input.bite) this.fought = false;
    else if (target || combat.biting) this.fought = true;
    combat.stepBite(input.bite && !loaded, all, this.head, this.heading, this.clear);
    if (combat.struck) this.tell(combat.victim === this.boss ? (combat.struck === 'soft' ? 'boss-hurt' : 'boss-pressed') : combat.struck === 'soft' ? 'strike' : 'clank');
    if (combat.stepAcid(pressed, this.inside, all, this.head, norm(input.aim ?? this.heading), this.clear)) this.tell('spray');
    else if (pressed && !combat.sprays) this.say('no-acid');
  }

  /** The player stands on the ground or in the nest, and has climbed nothing. */
  private get grounded(): boolean { const { body } = this, p = body.position; return !body.stem && !body.falling && (this.inside || p.y - this.soil(p.x, p.z) < CLIMBED); }

  /** Everybody whom the boss can hurt, in the order in which it chooses of equally near ones. */
  private get victims(): Victim[] {
    const { nettle, march, colony, body: { position: p, stem } } = this, { elder } = march, all: Victim[] = [];
    if (this.acts && !this.inside) all.push({ kind: 'player', x: p.x, z: p.z, sought: true, high: !!stem || p.y - this.soil(p.x, p.z) > HIGH, lose: (n) => this.wound(n) });
    if (nettle.out && nettle.errand === 'with' && nettle.health > 0) all.push({ kind: 'friend', x: nettle.who.position.x, z: nettle.who.position.z, sought: true, lose: (n) => { nettle.health = Math.max(0, nettle.health - n); } });
    if (elder.duty === 'fight' && !elder.sits) all.push({ kind: 'friend', x: elder.who.position.x, z: elder.who.position.z, sought: true, lose: (n) => { elder.lose(n); if (elder.sits) this.tell('bark-down', elder.who.position); } });
    for (const a of colony.ants) if (isOut(a.state) && a.health > 0) all.push({ kind: 'ant', x: a.x, z: a.z, sought: a.state === 'marching', lose: (n) => { a.health = Math.max(0, a.health - n); } });
    return all;
  }

  /** The boss: asleep, in the fight, or on its way back. */
  private hunt(): void {
    const { boss, march, colony, nettle } = this, on = this.battle === 'on';
    if (this.drums) { if (--this.breath < 0) { this.breath = BREATH; this.tell('breath', boss.position); } } else this.breath = 0;
    boss.step(on ? this.victims : [], on ? march.fighters : []);
    for (const a of colony.ants) if (isOut(a.state)) { const q = boss.shove(a); if (q) colony.push(a, q.x - a.x, q.z - a.z); }
    const q = nettle.out ? boss.shove(nettle.who.position) : null;
    if (q) nettle.shoved(q);
    if (boss.carcass?.left === 0 && !boss.gone) { this.food.remove(boss.carcass); boss.bury(); }
  }

  /** How the fight stands, after everybody who can hurt the boss or the player. If both have died in this tick it is won. */
  private judge(): void {
    const { boss, march, dialogue, body: { position: p } } = this;
    for (const e of boss.events) this.tell(e, boss.position);
    if (this.battle !== 'on') return;
    this.fled = Math.hypot(p.x - boss.hollow.x, p.z - boss.hollow.z) > FLED ? this.fled + 1 : 0;
    if (boss.dead) {
      const { x, y, z } = boss.belly;
      boss.carcass = this.food.add({ id: 'boss', kind: 'meat', x, z, units: REMAINS, raised: false }, y + STANCE);
      if (len(sub(march.elder.who.position, p)) <= IN_SIGHT) dialogue.call('m4.done.1'); else dialogue.owes = true;
    } else if (this.acts && !this.inside && this.fled < FLED_FOR) return;
    else { boss.rest(); this.beaten = true; this.tell('boss-lost'); }
    march.end();
    this.endBattle();
  }

  /** Nettle: lost, on her way home, or beside the player (§5 S1, §6). */
  private escort(input: PlayerInput): void {
    const { nettle, body, quests, dialogue } = this, p = body.position, was = nettle.errand;
    if (input.wait && nettle.tell()) this.tell(nettle.waiting ? 'waits' : 'comes', nettle.who.position, 'nettle');
    if (nettle.errand === 'stuck' && quests.s1Step === 'freed') { nettle.enter('limping'); this.tell('freed', nettle.who.position, 'nettle'); }
    const { grounded } = this;
    nettle.step({ position: p, up: body.up ?? UP, inside: this.inside, alive: !this.dying, grounded, eye: input.eye ?? this.head, aim: norm(input.aim ?? this.heading) }, this.enemy.all, this.boss.open ? this.boss : null);
    if (nettle.struck === 0) this.tell('nettle-bite', nettle.who.position, 'nettle');
    if (nettle.fell) { dialogue.call('nettle.down'); this.tell('nettle-down', nettle.who.position, 'nettle'); }
    if (was === 'down' && nettle.errand === 'with') this.tell('nettle-back', nettle.who.position, 'nettle');
    const { x, z } = nettle.who.position, far = len(sub(nettle.who.position, p));
    if (nettle.errand === 'limping' && Math.hypot(x, z) <= IS_HOME) nettle.enter('home');
    if (nettle.errand === 'home') quests.bring('home');
    if (far > FORGETS) this.warned = false;
    if (nettle.errand === 'stuck' && this.enemy.guard?.open && far <= WARNS && !this.warned && !this.dying) { this.warned = true; dialogue.call('s1.found.1'); }
    this.meet();
  }

  private enemies(landed: boolean, ridden: boolean): void {
    const b = this.body, { helper } = this.nettle, stem = b.stem ?? null;
    this.enemy.step({ position: b.position, heading: this.heading, up: b.up ?? UP, stem, onGround: !stem && !b.falling && !this.inside, inside: this.inside, alive: !this.dying, landed, sprinting: this.sprinting }, [...this.colony.ants, helper]);
    this.nettle.health = helper.health;
    const rides = this.enemy.attached !== null;
    if (rides && !ridden) { this.tell('attached'); this.sprinting = 0; }
    if (!rides && ridden && !this.dying) this.tell('shaken');
    if (rides) this.wound(RIDE_DAMAGE * DT);
  }

  /** Biting, digging, picking up, dropping, delivering and eating. */
  private hands(wish: PlayerInput, moving: boolean): void {
    const input = this.fought ? { ...wish, bite: false } : wish;
    const p = this.body.position, had = this.mandibles.carrying, pressed = input.bite && !this.held;
    this.held = wish.bite;
    const free = !had && !this.mandibles.prompt;
    this.mandibles.step(this.food, p, { bite: input.bite, drop: input.drop, moving }, this.digs ? this.digging : null);
    const has = this.mandibles.carrying;
    const { did } = this.mandibles;
    if (did && did !== 'refused') this.tell(did, did === 'dig' || did === 'dump' ? this.head : undefined);
    if (this.noticeLeft > 0 && --this.noticeLeft === 0) this.notice = null;
    if (did === 'refused') this.say('no-soil');
    if (did === 'drop' && had === 'soil' && !this.inside) this.say('near');
    if (!this.atStore || has === 'soil') return;
    if (has) { this.deliver(has); return; }
    if (!pressed || !free || this.mandibles.prompt) return;
    if (this.energy.value > HUNGRY) this.say('full');
    else if (this.store.take()) { this.energy.eat(); this.tell('eat'); } else this.say('empty');
  }

  private deliver(k: FoodKind): void {
    this.mandibles.carrying = null;
    this.store.add(k);
    this.playerDeliveries++;
    this.firstPlayerDeliveryS ??= this.seconds;
    this.tell('deliver');
  }

  private say(n: Notice): void { this.notice = n; this.noticeLeft = NOTICE; }

  /** Death of the player's ant, and going on as another one. */
  private fate(): void {
    if (!this.dying) {
      if (!this.health.dead) return;
      this.dying = 1;
      this.deaths++;
      if (this.seconds <= EARLY) this.deathsEarly++;
      const { carrying } = this.mandibles;
      if (carrying === 'soil') this.digging.lose(this.body.position); else if (carrying) this.food.drop(this.body.position, carrying);
      this.mandibles.reset();
      this.combat.cancel();
      this.notice = null;
      this.dialogue.close();
      this.body.release?.();
      this.tell('die');
      return;
    }
    if (++this.dying <= DYING) return;
    this.dying = 0;
    if (!this.colony.giveUp()) {
      // The last hope of the colony hatches early.
      if (this.brood.hatchOldest()) this.tell('born');
      else { this.ended = true; this.tell('ended'); return; }
    }
    this.energy = new Energy();
    this.health = new Health();
    this.combat = new Combat();
    this.held = this.fought = false;
    this.sprinting = 0;
    this.body.place(this.home);
    this.inside = isInside(this.depth);
    this.dialogue.mourn();
    this.tell('takeover');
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
    this.digging.state.forEach(add);
    for (const t of this.enemy.all) { add(t.position.x); add(t.position.y); add(t.position.z); add(t.health); }
    this.brood.state.forEach(add); this.quests.numbers.forEach(add); this.caretakers.state.forEach(add); this.nettle.numbers.forEach(add); this.boss.numbers.forEach(add); this.march.numbers.forEach(add);
    this.scent.cells.forEach(add);
    return (h >>> 0).toString(16);
  }
}
