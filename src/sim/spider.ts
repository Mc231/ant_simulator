import type { Part, Target } from './combat';
import { DT, type Vec2 } from './config';
import { STANCE } from './locomotion';
import { fromAxis, type Capsule } from './queen';
import type { Source } from './food';
import type { Ground, Struck } from './tick';
import { add, len, scale, UP, vec, type Vec3 } from './vec';

export const SPIDER_STATES = ['sleeping', 'stalking', 'held', 'leaping', 'lifting', 'striking', 'shaking', 'dead'] as const;
export type SpiderState = (typeof SPIDER_STATES)[number];
/** What it does that can be seen or heard at once. */
export type SpiderEvent = 'boss-wakes' | 'boss-lifts' | 'boss-strikes' | 'boss-crouches' | 'boss-leaps' | 'boss-lands' | 'boss-held' | 'boss-shakes' | 'boss-throws' | 'boss-blind' | 'boss-dead';

/** Somebody it can hurt. `friend`: Nettle and Old Bark. */
export interface Victim extends Vec2 {
  kind: 'player' | 'friend' | 'ant';
  /** Whether it goes for that one; the others are only hit. */
  sought: boolean;
  /** Has climbed something, out of the reach of its legs. */
  high?: boolean;
  lose(amount: number): void;
}
/** Somebody who holds a leg if there is one to hold: the index of a nestmate, or `ELDER`. */
export interface Fighter extends Vec2 { id: number }
/** Old Bark among the fighters. */
export const ELDER = -1;
export interface Leg extends Vec2 {
  /** Whose place it is, and whether that one stands there and holds. */
  holder: number | null; holds: boolean;
}

const secs = (s: number) => Math.round(s / DT), rad = (d: number) => (d * Math.PI) / 180;
const flat = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The numbers of chapter-1 §7. Lengths in cm, times in seconds unless they are named ticks. */
export const HEALTH = 600;
/** How far it leaves the hollow, how far from it somebody is still sought, how near one wakes it, and hears it breathe. */
export const LEASH = 14, SEEKS = 16, WAKES = 10, HEARD = 18;
const TURN = 2.2 * DT, SPEED = 4 * DT, NEAR = 2.4;
/** Leg places: how many, how far out, how near one must stand; how many hold it, and how few are too few. */
export const LEGS = 8, RING = 2;
/** So many at their legs hold it. */
export const NEED = 6;
const HOLDS = 0.5, FEW = 4;
/** Ticks of a hold, if nobody lets go. */
export const HELD = secs(5);
const SHAKING = secs(0.8), SHAKE_DAMAGE = 2;
/** The pause between holds, and what is left of it when the others are called. */
export const PAUSE = secs(6), CALLED = secs(3);
/** With so much health or less it leaps. */
export const LEAPS_AT = 400;
const CROUCH = secs(1.2), FLIGHT = secs(0.5), HIGH = 3, LANDS = 2, LEAP_WAIT = secs(9);
const REACH = 3.2, SEES = rad(40), WIDE = rad(50), LIFT = secs(0.9), STRIKE = secs(0.4), STRIKE_WAIT = secs(1.5);
const HARM = { leap: { player: 40, friend: 25, ant: 10 }, strike: { player: 30, friend: 20, ant: 10 } };
const BITTEN = 6, PRESSED = 1, BLIND = secs(2), RECOVERS = 5, FORGOTTEN = secs(20);
/** Where those wait who hold no leg: so far away, and not nearer to its front than this. */
const AWAY = 4, ASIDE = rad(80);
/** Its body: two balls, from the point on the ground forwards and up. No ant comes nearer to them than `KEEPS`. `eyes`: how near the middle of the player's ant comes on the ground, so that its eyes stay out of the fur; the others have to slip through between the body and those at the legs. */
const BALLS = [{ ahead: -0.9, up: 0.6, radius: 0.7, eyes: 1.2 }, { ahead: 0.6, up: 0.5, radius: 0.5, eyes: 0.95 }], HEAD = 1, KEEPS = 0.2, PUSH = 8;

/** Longshadow, the boss of chapter 1. */
export class Spider implements Target {
  state: SpiderState = 'sleeping';
  /** Ticks spent in the state. */
  time = 0;
  health = HEALTH;
  /** On the ground, also during a leap; `height` is how high it is over it then. */
  position: Vec3;
  height = 0;
  heading: Vec3 = vec(1, 0, 0);
  /** Units/s over the ground. */
  speed = 0;
  /** Where the leap will land that it crouches for or flies. */
  landing: Vec3 | null = null;
  readonly legs: Leg[] = Array.from({ length: LEGS }, () => ({ x: 0, z: 0, holder: null, holds: false }));
  /** It fights; otherwise it sleeps, or walks back to its hollow. */
  awake = false;
  /** Dead, and nothing of it is left to be seen. */
  gone = false;
  /** What happened in the last step. */
  events: SpiderEvent[] = [];
  /** Who has been thrown off in the last step. */
  thrown: readonly number[] = [];
  /** What is left of it to eat; null while it lives, and in a colony that was saved since. */
  carcass: Source | null = null;
  /** Its body as something solid. Changed in place. */
  readonly solid: readonly Capsule[] = BALLS.map(() => ({ a: vec(0, 0, 0), b: vec(0, 0, 0), radius: 0, push: PUSH }));
  /** The same for the player, who keeps farther away. */
  readonly wide: readonly Capsule[] = BALLS.map(() => ({ a: vec(0, 0, 0), b: vec(0, 0, 0), radius: 0, push: PUSH }));
  /** Moves during which it was held, struck and leapt, for measuring. */
  readonly moves = { held: 0, struck: 0, leapt: 0 };
  private from: Vec2 = { x: 0, z: 0 };
  /** Ticks left: blinded by acid, until it may strike, leap or be held again; and since the last hold ended. */
  private blindFor = 0;
  private strikeWait = 0;
  private leapWait = 0;
  private pause = 0;
  private sinceHold = FORGOTTEN;

  constructor(readonly hollow: Vec2, private readonly ground: Ground) { this.position = vec(0, 0, 0); this.put(hollow); }

  get seconds(): number { return this.time * DT; }
  /** Acid in its face: it cannot turn. */
  get blind(): boolean { return this.blindFor > 0; }
  get dead(): boolean { return this.state === 'dead'; }
  /** Can be attacked. */
  get open(): boolean { return this.awake && !this.dead; }
  /** Its legs are let go of, and nobody can hold them yet. */
  get rests(): boolean { return this.pause > 0; }
  get parts(): readonly Part[] { const { position: p, heading } = this; return BALLS.map((b) => ({ at: add(vec(p.x, p.y + this.height + b.up, p.z), heading, b.ahead), radius: b.radius })); }
  /** Middle of the belly on the ground. */
  get belly(): Vec3 { return this.at(BALLS[0].ahead, 0); }
  get holders(): number { return this.legs.filter((l) => l.holds).length; }

  /** A place on the ground, so far ahead of it and to its side. */
  private at(ahead: number, aside: number): Vec3 { const { position: p, heading: h } = this, x = p.x + h.x * ahead - h.z * aside, z = p.z + h.z * ahead + h.x * aside; return vec(x, this.ground.soil(x, z), z); }
  /** How far a place lies beside its front, in radians. */
  private beside(p: Vec2): number { return wrap(Math.atan2(p.z - this.position.z, p.x - this.position.x) - Math.atan2(this.heading.z, this.heading.x)); }

  private put(p: Vec2): void { this.position = vec(p.x, this.ground.soil(p.x, p.z), p.z); this.shape(); }

  /** Legs and solid body follow where it stands. */
  private shape(): void {
    this.legs.forEach((l, i) => { const a = (Math.PI * 2 * (i + 0.5)) / LEGS, { x, z } = this.at(RING * Math.cos(a), RING * Math.sin(a)); l.x = x; l.z = z; });
    this.solid.forEach((c, i) => {
      const b = BALLS[i], low = b.up - STANCE, r = b.radius + KEEPS, at = add(this.at(b.ahead, 0), UP, STANCE), w = this.wide[i];
      // As wide as the ball is for whoever stands on the ground. Nothing is in the way of those below it while it flies.
      c.a = w.a = at; c.b = w.b = add(at, this.heading, 0.02);
      c.radius = this.height > 0 ? 0 : Math.sqrt(r * r - low * low); w.radius = this.height > 0 ? 0 : b.eyes;
    });
  }

  private enter(state: SpiderState): void { this.state = state; this.time = 0; }

  /** The fight begins, from wherever it is. */
  wake(): void {
    if (this.dead) return;
    this.awake = true; this.health = HEALTH;
    this.blindFor = this.strikeWait = this.leapWait = this.pause = 0; this.sinceHold = FORGOTTEN;
    this.free();
    if (this.height <= 0) { this.landing = null; this.enter('stalking'); }
    this.events.push('boss-wakes');
  }

  /** The fight is over and not won: it goes back to its hollow and sleeps. */
  rest(): void {
    if (this.dead) return;
    this.awake = false; this.health = HEALTH; this.blindFor = 0;
    this.free();
    if (this.height <= 0) { this.landing = null; this.enter('stalking'); }
  }

  /** Nothing of it is left: it is eaten up, or was killed in a colony that was saved since. */
  bury(): void { this.gone = true; this.health = 0; if (!this.dead) this.enter('dead'); for (const c of [...this.solid, ...this.wide]) c.radius = 0; }

  private free(): void { for (const l of this.legs) { l.holder = null; l.holds = false; } }

  private lose(amount: number): void {
    if (!this.open) return;
    this.health = this.health - amount < 1e-9 ? 0 : this.health - amount;
    if (this.health > 0) return;
    this.height = 0; this.landing = null; this.speed = 0; this.blindFor = 0;
    this.free(); this.enter('dead'); this.shape();
    this.events.push('boss-dead');
  }

  bitten(_from: Vec3, _damage: number, byNestmate = false): Struck {
    if (!this.open) return null;
    const soft = this.state === 'held';
    if (!byNestmate) this.lose(soft ? BITTEN : PRESSED);
    return soft ? 'soft' : 'armour';
  }
  /** Bitten by nestmates and friends, who hurt it only while it is held. */
  gnawed(damage: number): void { if (this.state === 'held') this.lose(damage); }

  sprayed(damage: number, part: number): void {
    if (part === HEAD) {
      this.blindFor = BLIND; this.events.push('boss-blind');
      // As if it had struck: otherwise it would lift its legs again at once.
      if (this.state === 'lifting') { this.strikeWait = STRIKE_WAIT; this.enter('stalking'); }
    }
    this.lose(damage);
  }

  /** The others are called: they come back sooner. @returns whether that changes anything */
  hurry(): boolean {
    if (!this.open || !this.pause) return false;
    this.pause = Math.max(0, this.pause - (PAUSE - CALLED));
    return true;
  }

  /** Pushes somebody out of its body, sideways. @returns the new place, or null if there was no need */
  shove(p: Vec2): Vec2 | null {
    for (const c of this.solid) {
      const d = fromAxis(c, vec(p.x, c.a.y, p.z)), l = len(d);
      if (l >= c.radius) continue;
      const out = l > 1e-3 ? scale(d, 1 / l) : vec(-this.heading.z, 0, this.heading.x), k = Math.min(PUSH * DT, c.radius - l);
      return { x: p.x + out.x * k, z: p.z + out.z * k };
    }
    return null;
  }

  /** Where a fighter is to go, and whether it has a leg there. */
  station(f: Fighter): Vec2 & { leg: boolean } {
    const leg = this.legs.find((l) => l.holder === f.id);
    if (leg) return { x: leg.x, z: leg.z, leg: true };
    const off = this.beside(f), a = Math.abs(off) < ASIDE ? ASIDE * (off < 0 ? -1 : 1) : off, { x, z } = this.at(AWAY * Math.cos(a), AWAY * Math.sin(a));
    return { x, z, leg: false };
  }

  /** One tick. @param fighters in the order in which they choose their places */
  step(victims: readonly Victim[], fighters: readonly Fighter[]): void {
    this.time++; this.sinceHold++;
    if (this.blindFor > 0) this.blindFor--;
    if (this.strikeWait > 0) this.strikeWait--;
    if (this.leapWait > 0) this.leapWait--;
    if (this.pause > 0) this.pause--;
    this.speed = 0; this.thrown = [];
    const { state } = this;
    if (state === 'dead' || state === 'sleeping') return;
    this.seat(fighters);
    this[state](victims);
    if (this.open && this.state !== 'held' && this.sinceHold >= FORGOTTEN) this.health = Math.min(HEALTH, this.health + RECOVERS * DT);
    this.shape();
  }
  /** To be called before anything can happen to it in a tick. */
  begin(): void { this.events = []; }

  /** Gives every free leg to the first who has none and stands nearest to it. */
  private seat(fighters: readonly Fighter[]): void {
    if (!this.open || this.pause > 0 || this.height > 0) { this.free(); return; }
    for (const l of this.legs) { const f = fighters.find((o) => o.id === l.holder); if (!f) l.holder = null; l.holds = !!f && flat(f, l) <= HOLDS; }
    for (const f of fighters) {
      if (this.legs.some((l) => l.holder === f.id)) continue;
      const free = this.legs.filter((l) => l.holder === null).sort((a, b) => flat(a, f) - flat(b, f))[0];
      if (!free) return;
      free.holder = f.id; free.holds = flat(f, free) <= HOLDS;
    }
  }

  private grabbed(): boolean {
    if (!this.open || this.pause > 0 || this.holders < NEED) return false;
    this.landing = null; this.moves.held++;
    this.enter('held'); this.events.push('boss-held');
    return true;
  }

  /** Hurts everybody it reaches. */
  private hit(victims: readonly Victim[], reach: number, harm: Record<Victim['kind'], number>, wide = Math.PI): void {
    for (const v of victims) if (!v.high && flat(v, this.position) <= reach && Math.abs(this.beside(v)) <= wide) v.lose(harm[v.kind]);
  }

  protected stalking(victims: readonly Victim[]): void {
    if (this.grabbed()) return;
    const { hollow } = this;
    let prey: Victim | null = null, least = Infinity;
    if (this.open) for (const v of victims) { const d = flat(v, this.position); if (v.sought && d < least && flat(v, hollow) <= SEEKS) { prey = v; least = d; } }
    if (prey && this.health <= LEAPS_AT && !this.leapWait) {
      const far = flat(prey, hollow), k = Math.min(1, LEASH / Math.max(far, 1e-6)), x = hollow.x + (prey.x - hollow.x) * k, z = hollow.z + (prey.z - hollow.z) * k;
      this.landing = vec(x, this.ground.soil(x, z), z);
      this.enter('leaping'); this.events.push('boss-crouches');
      return;
    }
    if (prey && least <= REACH && Math.abs(this.beside(prey)) <= SEES && !this.strikeWait) { this.enter('lifting'); this.events.push('boss-lifts'); return; }
    if (prey) this.walk(prey, NEAR);
    else if (flat(hollow, this.position) > 0.1) this.walk(hollow, 0);
    else if (!this.awake) this.enter('sleeping');
  }

  /** Turns to a place and goes there once that lies ahead. @param near where it stops */
  private walk(to: Vec2, near: number): void {
    const { heading: h, position: p } = this, d = flat(to, p);
    let off = this.beside(to);
    if (!this.blindFor) {
      const a = Math.atan2(h.z, h.x) + Math.max(-TURN, Math.min(TURN, off));
      this.heading = vec(Math.cos(a), 0, Math.sin(a));
      off = this.beside(to);
    }
    // Close to its goal it takes the last bit in any direction.
    const step = Math.min(SPEED * (d < 0.5 && !near ? 1 : Math.max(0, Math.cos(off))), d - near);
    if (step <= 0) return;
    const go = d < 0.5 && !near ? vec((to.x - p.x) / d, 0, (to.z - p.z) / d) : this.heading, x = p.x + go.x * step, z = p.z + go.z * step;
    if (this.ground.blocked(x, z) || (flat({ x, z }, this.hollow) > LEASH && flat({ x, z }, this.hollow) > flat(p, this.hollow))) return;
    this.speed = step / DT;
    this.position = vec(x, this.ground.soil(x, z), z);
  }

  protected held(): void {
    const { holders } = this;
    if (holders < FEW || this.time > HELD) { this.enter('shaking'); this.events.push('boss-shakes'); return; }
    this.lose(holders * DT);
  }

  protected shaking(): void {
    if (this.time < SHAKING) return;
    this.thrown = this.legs.filter((l) => l.holds).map((l) => l.holder!);
    this.pause = PAUSE; this.sinceHold = 0;
    this.free(); this.enter('stalking'); this.events.push('boss-throws');
  }

  protected lifting(victims: readonly Victim[]): void {
    if (this.grabbed() || this.time < LIFT) return;
    this.enter('striking'); this.events.push('boss-strikes'); this.moves.struck++;
    this.hit(victims, REACH, HARM.strike, WIDE);
  }
  protected striking(): void { if (this.time >= STRIKE) { this.strikeWait = STRIKE_WAIT; this.enter('stalking'); } }

  protected leaping(victims: readonly Victim[]): void {
    const { landing } = this, t = (this.time - CROUCH) / FLIGHT;
    if (t <= 0 && this.grabbed()) return;
    if (t < 0 || !landing) return;
    if (t === 0) { this.from = { x: this.position.x, z: this.position.z }; this.events.push('boss-leaps'); return; }
    const k = Math.min(1, t), x = this.from.x + (landing.x - this.from.x) * k, z = this.from.z + (landing.z - this.from.z) * k;
    this.position = vec(x, this.ground.soil(x, z), z);
    this.speed = flat(landing, this.from) / (FLIGHT * DT);
    this.height = 4 * HIGH * k * (1 - k);
    if (k < 1) return;
    this.height = 0; this.speed = 0; this.landing = null; this.leapWait = LEAP_WAIT; this.moves.leapt++;
    this.enter('stalking'); this.events.push('boss-lands');
    if (this.open) this.hit(victims, LANDS, HARM.leap);
  }

  /** For the fingerprint of the session. */
  get numbers(): number[] { const { position: p, heading: h } = this; return [SPIDER_STATES.indexOf(this.state), this.time, this.health, p.x, p.z, this.height, h.x, h.z, this.blindFor, this.strikeWait, this.leapWait, this.pause, ...this.legs.map((l) => l.holder ?? -2)]; }
}
/** What a holder loses when it is shaken off, and how far it is thrown. */
export const THROWN = { harm: SHAKE_DAMAGE, far: 2.5 };
