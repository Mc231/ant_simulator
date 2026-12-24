import { DT, HALF, type Vec2 } from './config';
import type { HomeField } from './flow';
import { STANCE } from './locomotion';
import type { Colony, Nestmate, Order } from './nestmates';
import { fromAxis, type Capsule } from './queen';
import { ELDER, THROWN, type Fighter, type Spider, NEED } from './spider';
import type { Ground } from './tick';
import { add, angleTo, flatten, len, norm, rotate, sub, UP, vec, type Vec3 } from './vec';
import type { Walker } from './walkway';

const secs = (s: number) => Math.round(s / DT);
const flat = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

/** How many march with Old Bark, and how long they follow without a fight. */
export const MARCHERS = 12, LIMIT = secs(240);
export const ELDER_HEALTH = 60;
/** Speeds: on the march, in the fight, and home. */
const FOLLOW = 7, RUN = 6, WALK = 4;
/** The column: Old Bark so far behind the player, then pairs, each so far behind the one before and so far to the side. */
const LEADS = 2, FIRST = 2.9, ROW = 0.85, FILE = 0.5;
/** Marks on the player's way. Whoever is put somewhere else has not walked there. */
const APART = 0.5, MOST = 80, LEAP = 3;
/** Those who wait in the fight keep so far from each other. */
const ELBOWS = 1;
/** Ticks that somebody thrown off is in the air. */
const FLIES = 6;
const TURN = 2 * Math.PI * DT, TURNS = [0, 0.4, 0.8, 1.2, 1.6, 2.1, -0.4, -0.8, -1.2, -1.6, -2.1];

/**
 * What Old Bark does. `post`: stands beside the entrance; `march`: goes with the player; `fight`: holds a leg of the boss, or
 * sits hurt at the edge of the fight; `home`: walks back to his place.
 */
export type Duty = 'post' | 'march' | 'fight' | 'home';
export const DUTIES: readonly Duty[] = ['post', 'march', 'fight', 'home'];

/** Old Bark, who leaves his place only for the march. He cannot die. */
export class Elder {
  duty: Duty = 'post';
  health = ELDER_HEALTH;
  readonly who: Walker;
  private round = 1;
  private readonly reach: number;

  /** @param body his solid body at his place, which moves with him from now on */
  constructor(private readonly post: Vec2, private readonly looks: Vec3, readonly body: Capsule, private readonly ground: Ground, private readonly solid: readonly Capsule[]) {
    this.reach = len(sub(body.b, body.a)) / 2;
    this.who = { position: vec(0, 0, 0), heading: looks, up: UP, speed: 0 };
    this.put(post, looks);
  }

  /** Hurt so much that he sits down until the fight is over. */
  get sits(): boolean { return this.duty === 'fight' && this.health <= 0; }
  lose(amount: number): void { this.health = Math.max(0, this.health - amount); }

  put({ x, z }: Vec2, ahead: Vec3): void {
    const { who, body, reach, ground: { soil } } = this, e = 0.25;
    who.up = norm(vec(soil(x - e, z) - soil(x + e, z), 2 * e, soil(x, z - e) - soil(x, z + e)));
    who.position = vec(x, soil(x, z) + STANCE, z);
    who.heading = norm(flatten(ahead, who.up));
    const level = norm(vec(ahead.x, 0, ahead.z));
    body.a = add(who.position, level, -reach); body.b = add(who.position, level, reach);
  }

  private closed(q: Vec2): boolean {
    const { position: p } = this.who, deep = (c: Capsule, o: Vec2) => len(fromAxis(c, vec(o.x, c.a.y, o.z)));
    return Math.max(Math.abs(q.x), Math.abs(q.z)) > HALF - 1 || this.ground.blocked(q.x, q.z) || this.solid.some((c) => deep(c, q) < c.radius && deep(c, q) < deep(c, p));
  }

  /** One tick. @param order where to go, or null: home */
  step(order: Order | null): void {
    this.who.speed = 0;
    if (this.duty === 'post' || this.sits) return;
    const p = this.who.position, o = order ?? { ...this.post, speed: WALK, near: 0.05, look: add(p, this.looks) }, d = flat(o, p);
    if (d <= o.near) {
      this.turn(sub(vec(o.look.x, 0, o.look.z), vec(p.x, 0, p.z)));
      if (this.duty === 'home' && angleTo(level(this.who.heading), this.looks, UP) ** 2 < 0.01) { this.duty = 'post'; this.health = ELDER_HEALTH; }
      return;
    }
    const pace = Math.min(o.speed, d / DT, 0.6 + 4 * d), straight = norm(vec(o.x - p.x, 0, o.z - p.z));
    for (const turn of TURNS) {
      const way = rotate(straight, UP, turn * this.round), q = add(p, way, pace * DT);
      if (this.closed(q)) continue;
      if (turn < 0) this.round = -this.round;
      this.put(q, this.who.heading); this.turn(way);
      this.who.speed = pace;
      return;
    }
  }

  private turn(to: Vec3): void {
    if (len(to) < 1e-3) return;
    const h = level(this.who.heading), a = angleTo(h, to, UP);
    this.put(this.who.position, rotate(h, UP, Math.max(-TURN, Math.min(TURN, a))));
  }

  /** For the fingerprint of the session. */
  get numbers(): number[] { const { position: p, heading: h } = this.who; return [DUTIES.indexOf(this.duty), this.health, p.x, p.z, h.x, h.z]; }
}
const level = (v: Vec3): Vec3 => norm(vec(v.x, 0, v.z));

/** Whom the march follows. */
export interface Leader { position: Vec3; /** Walks on the ground above, where they can go too. */ out: boolean }

/** The march on Longshadow (chapter-1 §7): twelve nestmates and Old Bark go with the player and fight. */
export class March {
  /** `going`: follows the player; `fighting`: at the boss. */
  state: 'none' | 'going' | 'fighting' = 'none';
  /** Ticks since it began. */
  time = 0;
  /** Where the player went, oldest first. */
  private trail: Vec2[] = [];
  /** Places in the column, by the index of the nestmate. */
  private rank = new Map<number, number>();
  private readonly flies = new Map<number, { dx: number; dz: number; left: number }>();

  constructor(private readonly colony: Colony, readonly elder: Elder, private readonly boss: Spider, private readonly home: HomeField) { colony.orders = (a, i) => this.order(a, i); }

  /** Those who are on it. */
  get marchers(): { ant: Nestmate; index: number }[] { return this.colony.ants.map((ant, index) => ({ ant, index })).filter(({ ant }) => ant.state === 'marching'); }
  /** Enough are left in the fight to hold the boss. */
  get enough(): boolean { return this.marchers.length + (this.elder.sits ? 0 : 1) >= NEED; }
  /** Enough nestmates are free to go, and none marches yet. */
  get ready(): boolean { return this.state === 'none' && this.colony.free >= MARCHERS; }
  /** Enough nestmates live, but too many of them are still on their way home from the last march. */
  get late(): boolean { return this.state === 'none' && !this.ready && this.colony.alive >= MARCHERS; }

  /** Old Bark calls. @returns whether they come */
  call(p: Vec2): boolean {
    if (!this.ready) return false;
    this.state = 'going'; this.time = 0;
    this.trail = [{ x: p.x, z: p.z }];
    this.colony.march(MARCHERS, this.elder.who.position);
    this.rank = new Map(this.marchers.map(({ index }, i) => [index, i]));
    this.elder.duty = 'march'; this.elder.health = ELDER_HEALTH;
    return true;
  }
  /** The fight has begun. */
  fight(): void { if (this.state === 'going') { this.state = 'fighting'; this.elder.duty = 'fight'; } }
  /** After a win, a loss or the time limit all go home. */
  end(): void {
    if (this.state === 'none') return;
    this.state = 'none'; this.flies.clear();
    this.colony.dismiss();
    this.elder.duty = 'home';
  }

  /** Who can hold a leg, in the order in which they choose: Old Bark, who has one to collect, then by index. */
  get fighters(): Fighter[] {
    if (this.state !== 'fighting') return [];
    const { elder } = this, { x, z } = elder.who.position;
    return [...(elder.sits ? [] : [{ id: ELDER, x, z }]), ...this.marchers.filter(({ index }) => !this.flies.has(index)).map(({ ant, index }) => ({ id: index, x: ant.x, z: ant.z }))];
  }

  /** One tick, before the nestmates' own. @returns whether they have given up waiting for a fight in it */
  step(leader: Leader): boolean {
    this.toss();
    this.elder.step(this.state === 'none' ? null : this.orderFor(ELDER, this.elder.who.position, LEADS, 0));
    if (this.state === 'none') return false;
    this.time++;
    const { position: p, out } = leader, last = this.trail[this.trail.length - 1], d = flat(p, last);
    if (out && d > LEAP) this.trail = [{ x: p.x, z: p.z }];
    else if (out && d >= APART) { this.trail.push({ x: p.x, z: p.z }); if (this.trail.length > MOST) this.trail.shift(); }
    if (this.state !== 'going' || this.time < LIMIT) return false;
    this.end();
    return true;
  }

  /** Whoever has been shaken off flies away from the boss and is hurt; whoever stands in its body is pushed out. */
  private toss(): void {
    const { boss, colony, elder, flies } = this, each = THROWN.far / FLIES;
    for (const id of boss.thrown) {
      const who = id === ELDER ? elder : colony.ants[id], at = id === ELDER ? elder.who.position : colony.ants[id], away = norm(vec(at.x - boss.position.x, 0, at.z - boss.position.z));
      if (id === ELDER) elder.lose(THROWN.harm); else (who as Nestmate).health = Math.max(0, (who as Nestmate).health - THROWN.harm);
      flies.set(id, { dx: away.x * each, dz: away.z * each, left: FLIES });
    }
    for (const [id, f] of flies) {
      if (id === ELDER) { const p = elder.who.position; elder.put({ x: p.x + f.dx, z: p.z + f.dz }, elder.who.heading); } else colony.push(colony.ants[id], f.dx, f.dz);
      if (--f.left <= 0) flies.delete(id);
    }
    const q = boss.shove(elder.who.position);
    if (q) elder.put(q, elder.who.heading);
  }

  private order(a: Nestmate, index: number): Order | null {
    if (this.state === 'none') return null;
    if (this.flies.has(index)) return { x: a.x, z: a.z, speed: 0, near: 1, look: this.boss.position };
    const k = this.rank.get(index) ?? 0;
    return this.orderFor(index, a, FIRST + ROW * Math.floor(k / 2), k % 2 ? FILE : -FILE);
  }

  private orderFor(id: number, p: Vec2, back: number, aside: number): Order {
    if (this.state === 'fighting') return this.battle(id, p);
    const goal = this.behind(back, aside), d = flat(goal, p), look = this.trail[this.trail.length - 1];
    return { ...goal, speed: Math.min(FOLLOW, 1.5 + 3 * d), near: 0.35, look };
  }

  /** In the fight: at a leg, or waiting, not too near to others who wait. */
  private battle(id: number, p: Vec2): Order {
    const { boss } = this, s = boss.station({ id, x: p.x, z: p.z });
    if (s.leg) return { ...s, speed: RUN, near: 0.05, look: boss.position };
    const from = norm(vec(s.x - boss.position.x, 0, s.z - boss.position.z)), across = vec(-from.z, 0, from.x);
    let aside = 0;
    for (const o of this.fighters) { const d = flat(o, p); if (o.id !== id && d < ELBOWS) aside += (ELBOWS - d) * (((p.x - o.x) * across.x + (p.z - o.z) * across.z || o.id - id) < 0 ? -1 : 1); }
    return { x: s.x + across.x * aside, z: s.z + across.z * aside, speed: RUN, near: 0.4, look: boss.position };
  }

  /** A place in the column, so far back on the player's way. Those for whom it is not long enough gather where it begins. */
  private behind(back: number, aside: number): Vec2 {
    const { trail } = this; let left = back;
    for (let i = trail.length - 1; i > 0; i--) {
      const a = trail[i], b = trail[i - 1], d = flat(a, b);
      if (left > d) { left -= d; continue; }
      const k = left / d, ux = (b.x - a.x) / d, uz = (b.z - a.z) / d, at = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }, beside = { x: at.x - uz * aside, z: at.z + ux * aside };
      return this.home.isBlocked(beside.x, beside.z) ? at : beside;
    }
    const a = left * 3.3 + Math.sign(aside), r = 0.9 + left * 0.35, o = { x: trail[0].x + r * Math.cos(a), z: trail[0].z + r * Math.sin(a) };
    return this.home.isBlocked(o.x, o.z) ? trail[0] : o;
  }

  /** For the fingerprint of the session. */
  get numbers(): number[] { return [['none', 'going', 'fighting'].indexOf(this.state), this.time, this.trail.length, ...this.elder.numbers]; }
}
