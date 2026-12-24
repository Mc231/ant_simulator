import { cellCentre, DT, HALF, NEST_RADIUS, REACH, type FoodKind, type Vec2 } from './config';
import type { HomeField } from './flow';
import { landed, type Food, type Piece, type Source } from './food';
import { fromAxis, wayOut, type Capsule } from './queen';
import type { Rng } from './rng';
import type { Tick } from './tick';
import { ScentLayer, TRAIL_THRESHOLD, type ScentField } from './scent';
import { len, UP, vec } from './vec';

export const STATES = ['idle', 'searching', 'following', 'lost', 'biting', 'fetching', 'returning', 'resting', 'helping', 'digging', 'marching', 'homing', 'dead', 'unborn'] as const;
export type State = (typeof STATES)[number];
/** Not to be met above ground. */
const INDOORS: readonly string[] = ['idle', 'resting', 'digging', 'dead', 'unborn'];
/** Whether an ant in this state is alive and above ground. */
export const isOut = (state: string): boolean => !INDOORS.includes(state);

export interface Nestmate extends Vec2 {
  state: State;
  /** Radians; 0 looks along +x, a quarter turn along +z. */
  heading: number;
  carrying: FoodKind | null;
  /** Ticks spent in the state. */
  time: number;
  noScent: number;
  source: Source | null;
  /** The loose piece it is after while `fetching`. */
  piece: Piece | null;
  layer: ScentLayer;
  health: number;
  /** Died in a fight and still lies there. */
  body: boolean;
  /** Has just bitten, for the picture. */
  struck: number;
  /** While `digging`: which of the places at the wall it has. */
  place: number;
}
/** Where somebody on a march is to go now, how fast at most, how near is near enough, and what to look at there. */
export interface Order extends Vec2 { speed: number; near: number; look: Vec2 }
/** Where helpers take soil from. */
export interface Site { take(): boolean; back(): void; finish(): void }

/** Places for nestmates. Those without a living ant or a body are `unborn` and exist for no rule. */
export const COUNT = 60;
/** How many ants a new game begins with. */
export const START = { searching: 5, idle: 7 };
const SPEED = 4, CARRY_SPEED = 2.8, HOME_RANGE = 25;
const SENSOR = 1.2, SENSOR_ANGLE = (40 * Math.PI) / 180;
const TURN = 2 * Math.PI * DT, WANDER = ((40 * Math.PI) / 180) * Math.sqrt(DT);
const secs = (s: number) => Math.round(s / DT);
const LOSE = secs(5), LOST_MIN = secs(2), BITE = secs(2), REST = secs(3), RECRUIT = secs(1.5);
const PERSONAL = 0.8, FULL = 20;
/** How far a loose piece is noticed, from where it is taken, and when an ant that cannot get to it gives up. */
const NOTICE = 4, TAKE = 0.5, GIVE_UP = secs(6);
/** How long a body lies there. */
export const BODY = secs(20);
/** Helpers: how many, how far they hear, and how they fight. */
const AT_LEAST = 3, HEARS = 25, HELP_SPEED = 6, HELP = secs(20), WAIT = secs(3), AROUND = 6, CLOSE = 0.6, STAND = 1, HELP_BITE = secs(1), HELP_DAMAGE = 4;
/** Helpers in the nest: how many dig at a time, and how many ticks a load takes each, with the way out and back. */
export const DIG_CREW = 4, LOAD = secs(20);
const CALLABLE: readonly State[] = ['searching', 'following', 'lost', 'fetching', 'returning'];

const lives = (a: Nestmate) => a.state !== 'dead' && a.state !== 'unborn', goes = (a: Nestmate) => lives(a) && a.state !== 'homing';
/** Somebody in good health who has just begun with something. */
export const fresh = (state: State): Nestmate => ({ state, x: 0, z: 0, heading: 0, carrying: null, time: 0, noScent: 0, source: null, piece: null, layer: new ScentLayer(0.15), health: FULL, body: false, struck: 0, place: 0 });
/** How far a place is from the line in a solid body, seen from above. */
const beside = (c: Capsule, x: number, z: number) => len(fromAxis(c, vec(x, c.a.y, z)));
const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

export class Colony {
  readonly ants: Nestmate[];
  deliveries = 0;
  /** Nestmates that have died so far. */
  losses = 0;
  /** What came in during the last tick. */
  delivered: FoodKind[] = [];
  /** Who the helpers fight. */
  enemies: readonly Tick[] = [];
  /** Where there is something to dig. */
  site: Site | null = null;
  /** Bodies above ground that nestmates go round. They are too small for the field of the ways home, which knows whole cells. */
  solid: readonly Capsule[] = [];
  /** Orders for those who march, by their index; null: the march is over. */
  orders: (a: Nestmate, index: number) => Order | null = () => null;
  /** How many come at most when the player calls for help. */
  called = 6;
  /** Others above ground whom they step round, but who are none of them. */
  others: readonly Vec2[] = [];
  private alarmAt: Vec2 = { x: 0, z: 0 };
  private alarmTime = 0;
  private clock = 0;
  private readonly entrance: number[] = [];

  constructor(readonly home: HomeField, private readonly scent: ScentField, private readonly food: Food, private readonly rng: Rng, private readonly heightAt: (x: number, z: number) => number = () => 0, start = START) {
    this.ants = Array.from({ length: COUNT }, (_, i) => {
      if (i >= start.searching) return fresh(i < start.searching + start.idle ? 'idle' : 'unborn');
      const a = (i / start.searching) * 2 * Math.PI;
      return { ...fresh('searching'), x: 8 * Math.cos(a), z: 8 * Math.sin(a), heading: a };
    });
    home.dist.forEach((d, c) => { if (d >= 4 && d <= 6) this.entrance.push(c); });
  }

  get alive(): number { return this.ants.filter(lives).length; }
  /** Those who can be sent on a march: all but those who are on their way home from one. */
  get free(): number { return this.ants.filter(goes).length; }

  /** A new idle ant in the lowest free place. @returns false if living ants and bodies fill them all */
  birth(): boolean {
    const a = this.ants.find((b) => b.state === 'unborn');
    if (a) Object.assign(a, fresh('idle'));
    return !!a;
  }

  /** Those who carried food when the game was saved go on home with it, each from its place, or from where it begins if nobody can stand there. @param loads not more than there are living ants, in a colony that has just begun */
  carryOn(loads: readonly (Vec2 & { kind: FoodKind })[]): void {
    loads.forEach(({ kind, x, z }, i) => {
      const a = this.ants[i], d = this.home.direction(this.home.at(x, z) < Infinity ? Object.assign(a, { x, z }) : a);
      Object.assign(a, { carrying: kind, heading: Math.atan2(d.z, d.x) });
      this.enter(a, 'returning');
    });
  }

  /** Gives one ant away to the player: idle, else resting, else the one nearest to the nest. */
  giveUp(): boolean {
    const near = this.ants.filter(lives).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    const a = this.ants.find((b) => b.state === 'idle') ?? this.ants.find((b) => b.state === 'resting') ?? near;
    if (!a) return false;
    this.leave(a);
    if (a.carrying) this.food.drop({ x: a.x, y: this.heightAt(a.x, a.z), z: a.z }, a.carrying);
    Object.assign(a, fresh('unborn'));
    return true;
  }

  /** Calls nestmates to a place. @returns how many come */
  alarm(p: Vec2): number {
    for (const a of this.ants) if (a.state === 'helping') this.enter(a, 'lost');
    this.alarmAt = { x: p.x, z: p.z };
    this.alarmTime = 0;
    const far = (a: Vec2) => Math.hypot(a.x - p.x, a.z - p.z);
    const called = this.ants.filter((a) => CALLABLE.includes(a.state) && !a.carrying && far(a) <= HEARS).sort((a, b) => far(a) - far(b)).slice(0, this.called);
    const way = Math.atan2(p.z, p.x);
    // Those who dig leave their work only if nobody else is free.
    for (const state of ['idle', 'digging']) for (const a of this.ants) {
      if (called.length >= AT_LEAST) break;
      if (a.state !== state) continue;
      a.heading = way + (called.length - 1) * 0.35;
      Object.assign(a, this.outside({ x: Math.cos(a.heading) * NEST_RADIUS, z: Math.sin(a.heading) * NEST_RADIUS }));
      called.push(a);
    }
    for (const a of called) { this.enter(a, 'helping'); a.struck = 0; }
    return called.length;
  }

  /** Sends so many on a march, but nobody who is still on the way home from the last: idle ones first, who come out at the edge of the mound, then the nearest to a place. */
  march(count: number, p: Vec2): void {
    const far = (a: Vec2) => Math.hypot(a.x - p.x, a.z - p.z), indoors = (a: Nestmate) => !isOut(a.state), living = this.ants.filter(goes);
    const rest = living.filter((a) => a.state !== 'idle').sort((a, b) => far(a) - far(b)), way = Math.atan2(p.z, p.x);
    [...living.filter((a) => a.state === 'idle'), ...rest].slice(0, count).forEach((a, i) => {
      // All round the entrance, those on both sides of the place first.
      if (indoors(a)) { a.heading = way + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.4; Object.assign(a, this.outside({ x: Math.cos(a.heading) * NEST_RADIUS, z: Math.sin(a.heading) * NEST_RADIUS })); }
      if (a.carrying) this.food.drop({ x: a.x, y: this.heightAt(a.x, a.z), z: a.z }, a.carrying);
      a.carrying = null;
      this.enter(a, 'marching');
    });
  }
  /** The march is over: all who are on it go home. */
  dismiss(): void { for (const a of this.ants) if (a.state === 'marching') this.enter(a, 'homing'); }
  /** Moves an ant that somebody pushes or throws, as far as nothing is in the way. */
  push(a: Nestmate, dx: number, dz: number): void { this.shift(a, Math.atan2(dz, dx), Math.hypot(dx, dz)); }

  /** Calls idle nestmates to dig, until four are at work. Each takes a load at once. @returns how many come */
  dig(): number {
    let came = 0;
    for (let place = 0; place < DIG_CREW; place++) {
      if (this.ants.some((a) => a.state === 'digging' && a.place === place)) continue;
      const a = this.ants.find((b) => b.state === 'idle');
      if (!a || !this.site?.take()) break;
      Object.assign(a, { x: 0, z: 0, place });
      this.enter(a, 'digging');
      came++;
    }
    return came;
  }
  get diggers(): number { return this.ants.filter((a) => a.state === 'digging').length; }

  step(): void {
    this.delivered = [];
    this.alarmTime++;
    for (const a of this.ants) if (a.health <= 0 && lives(a)) {
      if (a.carrying) this.food.drop({ x: a.x, y: this.heightAt(a.x, a.z), z: a.z }, a.carrying);
      a.carrying = null; a.body = a.state !== 'digging'; this.losses++;
      this.enter(a, 'dead');
    }
    for (const a of this.ants) { a.time++; this[a.state](a); }
    if (++this.clock % RECRUIT === 0) this.recruit();
  }

  /** Whoever stops digging in the middle leaves its load in the wall. */
  private leave(a: Nestmate): void { if (a.state === 'digging') this.site?.back(); }

  private enter(a: Nestmate, state: State): void { this.leave(a); a.state = state; a.time = 0; a.noScent = 0; }

  private recruit(): void {
    const ant = this.ants.find((a) => a.state === 'idle');
    if (!ant) return;
    let best = -1, v = TRAIL_THRESHOLD;
    for (const c of this.entrance) if (this.scent.cells[c] > v || (best < 0 && this.scent.cells[c] >= v)) { best = c; v = this.scent.cells[c]; }
    if (best < 0) return;
    Object.assign(ant, this.outside(cellCentre(best)));
    this.follow(ant);
  }

  /** The nearest place outside all solid bodies, for whoever comes out of the nest. */
  private outside({ x, z }: Vec2): Vec2 {
    for (const c of this.solid) if (beside(c, x, z) < c.radius) { const out = wayOut(c, vec(x, c.a.y, z), UP, c.radius); x += out.x; z += out.z; }
    return { x, z };
  }

  /** Joins a trail facing away from the nest. */
  private follow(a: Nestmate): void {
    this.enter(a, 'following');
    let best = -1;
    const here = Math.floor(a.z + HALF) * 200 + Math.floor(a.x + HALF);
    this.home.around(here, (n) => {
      if (this.scent.cells[n] >= TRAIL_THRESHOLD && (best < 0 || this.home.dist[n] > this.home.dist[best])) best = n;
    });
    if (best >= 0) { const c = cellCentre(best); a.heading = Math.atan2(c.z - a.z, c.x - a.x); return; }
    const d = this.home.direction(a);
    a.heading = Math.atan2(-d.z, -d.x);
  }

  /** Strongest of three points ahead, as an angle from the heading. Ties go straight on. */
  private sense(a: Nestmate): { angle: number; value: number } {
    const read = (angle: number) => this.scent.sample(a.x + SENSOR * Math.cos(a.heading + angle), a.z + SENSOR * Math.sin(a.heading + angle));
    let angle = 0, value = read(0);
    for (const s of [-SENSOR_ANGLE, SENSOR_ANGLE]) { const v = read(s); if (v > value) { value = v; angle = s; } }
    return { angle, value };
  }

  /** The body lies there for a while, then its place is free for a birth. */
  protected dead(a: Nestmate): void { if (a.time >= BODY) Object.assign(a, fresh('unborn')); }

  protected unborn(): void { /* does not exist */ }

  protected idle(): void { /* waits in the nest for recruitment */ }

  /** Goes for the nearest loose piece that it notices and nobody else is after. */
  private notices(a: Nestmate): boolean {
    let best: Piece | null = null, least = NOTICE;
    for (const l of this.food.loose) {
      const d = Math.hypot(l.x - a.x, l.z - a.z);
      if (d >= least || l.inside || !landed(l) || this.ants.some((b) => b.state === 'fetching' && b.piece === l) || !this.home.open(a, l)) continue;
      best = l; least = d;
    }
    if (!best) return false;
    a.piece = best;
    this.enter(a, 'fetching');
    return true;
  }

  protected searching(a: Nestmate): void {
    if (this.notices(a)) return;
    if (this.sense(a).value >= TRAIL_THRESHOLD) { this.follow(a); return; }
    a.heading += this.rng.normal() * WANDER;
    if (this.home.at(a.x, a.z) >= HOME_RANGE) this.turnTo(a, this.home.direction(a));
    this.walk(a, SPEED);
  }

  protected following(a: Nestmate): void {
    if (this.notices(a)) return;
    const s = this.food.sources.find((f) => !f.raised && Math.hypot(f.x - a.x, f.z - a.z) <= REACH);
    if (s) {
      a.source = s;
      this.enter(a, s.left > 0 ? 'biting' : 'returning');
      return;
    }
    const { angle, value } = this.sense(a);
    a.noScent = value < TRAIL_THRESHOLD ? a.noScent + 1 : 0;
    if (a.noScent >= LOSE) { this.enter(a, 'lost'); return; }
    a.heading += Math.max(-TURN, Math.min(TURN, angle));
    this.walk(a, SPEED);
  }

  protected lost(a: Nestmate): void {
    if (this.notices(a)) return;
    if (a.time > LOST_MIN && this.sense(a).value >= TRAIL_THRESHOLD) { this.follow(a); return; }
    if (this.home.at(a.x, a.z) <= HOME_RANGE) { this.enter(a, 'searching'); return; }
    this.turnTo(a, this.home.direction(a));
    this.walk(a, SPEED);
  }

  /** Straight to a loose piece, which somebody else may take first. */
  protected fetching(a: Nestmate): void {
    const l = a.piece!;
    if (!this.food.loose.includes(l)) { this.enter(a, 'following'); return; }
    const d = Math.hypot(l.x - a.x, l.z - a.z);
    if (d <= TAKE) {
      this.food.pickUp(l);
      a.carrying = l.kind;
      a.layer.stop();
      this.enter(a, 'returning');
      return;
    }
    if (a.time >= GIVE_UP) { this.enter(a, 'returning'); return; }
    this.turnTo(a, { x: l.x - a.x, z: l.z - a.z }, 3);
    this.walk(a, SPEED);
  }

  protected biting(a: Nestmate): void {
    if (a.time < BITE) return;
    a.carrying = this.food.take(a.source!) ? a.source!.kind : null;
    a.layer.stop();
    this.enter(a, 'returning');
  }

  protected returning(a: Nestmate): void {
    if (this.home.at(a.x, a.z) <= NEST_RADIUS) {
      if (a.carrying) { this.deliveries++; this.delivered.push(a.carrying); }
      a.carrying = null;
      this.enter(a, 'resting');
      return;
    }
    this.turnTo(a, this.home.direction(a));
    if (a.carrying) a.layer.lay(this.scent, a.x, a.z);
    this.walk(a, a.carrying ? CARRY_SPEED : SPEED);
  }

  /** Runs to the alarm and fights what is there. */
  protected helping(a: Nestmate): void {
    if (this.alarmTime >= HELP) { this.enter(a, 'lost'); return; }
    if (a.struck > 0) a.struck--;
    let foe: Tick | null = null, least = Infinity;
    for (const t of this.enemies) {
      const d = Math.hypot(t.position.x - a.x, t.position.z - a.z);
      if (t.onGround && d < least && Math.hypot(t.position.x - this.alarmAt.x, t.position.z - this.alarmAt.z) <= AROUND) { foe = t; least = d; }
    }
    const goal = foe ? foe.position : this.alarmAt, d = Math.hypot(goal.x - a.x, goal.z - a.z);
    if (d > (foe ? CLOSE : STAND)) {
      a.noScent = 0;
      this.turnTo(a, { x: goal.x - a.x, z: goal.z - a.z }, 3);
      this.walk(a, Math.min(HELP_SPEED, d / DT));
      return;
    }
    this.turnTo(a, { x: goal.x - a.x, z: goal.z - a.z });
    // `noScent` counts the time spent waiting here.
    if (!foe) { if (++a.noScent >= WAIT) this.enter(a, 'lost'); return; }
    a.noScent = 0;
    if (a.struck > 0) return;
    a.struck = HELP_BITE;
    foe.bitten({ x: a.x, y: foe.position.y, z: a.z }, HELP_DAMAGE, true);
  }

  /** Carries one load after the other out of the nest, as long as there are any. */
  protected digging(a: Nestmate): void {
    if (a.time < LOAD) return;
    this.site!.finish();
    if (this.site!.take()) a.time = 0; else a.state = 'idle';
  }

  /** Goes where the march wants it. */
  protected marching(a: Nestmate): void {
    const o = this.orders(a, this.ants.indexOf(a));
    if (!o) { this.enter(a, 'homing'); return; }
    if (a.struck > 0) a.struck--;
    const d = Math.hypot(o.x - a.x, o.z - a.z);
    if (d <= o.near) { this.turnTo(a, { x: o.look.x - a.x, z: o.look.z - a.z }); return; }
    this.turnTo(a, { x: o.x - a.x, z: o.z - a.z }, 3);
    this.walk(a, Math.min(o.speed, d / DT));
  }

  /** Straight home from a march, whatever it smells or hears on the way. */
  protected homing(a: Nestmate): void {
    if (this.home.at(a.x, a.z) <= NEST_RADIUS) { this.enter(a, 'idle'); return; }
    this.turnTo(a, this.home.direction(a));
    this.walk(a, SPEED);
  }

  protected resting(a: Nestmate): void { if (a.time >= REST) this.enter(a, 'idle'); }

  private turnTo(a: Nestmate, d: Vec2, times = 1): void {
    a.heading += Math.max(-TURN * times, Math.min(TURN * times, wrap(Math.atan2(d.z, d.x) - a.heading)));
  }

  /** One step ahead, round obstacles and past other ants. */
  private walk(a: Nestmate, speed: number): void {
    const step = speed * DT;
    // Lean away from the nearest ant in front.
    const leans = (b: Vec2) => {
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= PERSONAL) return false;
      const side = wrap(Math.atan2(dz, dx) - a.heading), ahead = Math.abs(side) < Math.PI / 2;
      if (ahead) this.shift(a, a.heading + (side > 0 ? -1 : 1) * (Math.PI / 2), step * 0.5 * (1 - d / PERSONAL));
      return ahead;
    };
    if (!this.others.some(leans)) for (const b of this.ants) if (b !== a && isOut(b.state) && leans(b)) break;
    // Try straight on, then ever wider to both sides.
    for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.4, -2.4]) if (this.shift(a, a.heading + turn, step)) { a.heading += turn; return; }
    a.heading += Math.PI / 2;
  }

  private shift(a: Nestmate, heading: number, step: number): boolean {
    const x = a.x + Math.cos(heading) * step, z = a.z + Math.sin(heading) * step, edge = HALF - 0.01;
    if (Math.abs(x) > edge || Math.abs(z) > edge || this.home.isBlocked(x, z)) return false;
    // Never deeper into a solid body; away from it always, so that nobody can be caught in one.
    for (const c of this.solid) { const d = beside(c, x, z); if (d < c.radius && d < beside(c, a.x, a.z)) return false; }
    a.x = x; a.z = z;
    return true;
  }
}
