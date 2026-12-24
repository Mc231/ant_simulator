import type { Part, Target } from './combat';
import { DT, HALF, type Vec2 } from './config';
import type { Food, Source } from './food';
import { isOut } from './nestmates';
import type { Rng } from './rng';
import { closest, outward, reachOf, spotAt, type Stem } from './stems';
import { add, dot, flatten, len, norm, scale, sub, UP, vec, type Vec3 } from './vec';

export type TickState = 'waiting' | 'dropping' | 'attached' | 'crawling' | 'climbing' | 'flipped' | 'dead';
/** What the ticks notice of the player. */
export interface Prey {
  position: Vec3; heading: Vec3; up: Vec3; stem: Stem | null;
  /** Walking on something, above the soil. */
  onGround: boolean; inside: boolean; alive: boolean;
  /** Has just landed after letting go of a blade. */
  landed: boolean;
  /** Ticks of unbroken sprint. */
  sprinting: number;
}
/** A nestmate as an enemy sees it. */
export interface Helper extends Vec2 { state: string; health: number }
export interface Ground { soil(x: number, z: number): number; blocked(x: number, z: number): boolean }
export type Struck = 'soft' | 'armour' | null;

export const HEALTH = 40, MOST = 6, SIT = 0.1;
const secs = (s: number) => Math.round(s / DT);
const SPEED = 1.6 * DT, FALL = 981, PERCH = 0.85, REAR = Math.cos((50 * Math.PI) / 180), BESIDE = Math.cos(Math.PI / 3);
const FLIPPED = secs(4), THREE_BITES = secs(3), GONE = secs(120), SHAKE = secs(1.5), HELPED = secs(1), BITE = secs(2), BITE_DAMAGE = 5;
const KEEP_OUT = 6, NEAR = 8, REACH = 0.6, MEAT = 3;
/** One that has a post stays this near to it, crawls round it at that distance, and keeps so far off whoever lies there. */
const LEASH = 3, ROUND = 1.9, BESIDE_POST = 0.85;
const flat = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
const within = (post: Vec2, p: Vec2): Vec2 => { const k = Math.min(1, LEASH / Math.max(1e-6, flat(post, p))); return { x: post.x + (p.x - post.x) * k, z: post.z + (p.z - post.z) * k }; };

export class Tick implements Target {
  state: TickState = 'waiting';
  /** Ticks spent in the state. */
  time = 0;
  health = HEALTH;
  position: Vec3 = vec(0, 0, 0);
  heading: Vec3 = vec(0, 0, 1);
  up: Vec3 = UP;
  /** A nestmate has hurt it. */
  helped = false;
  /** What is left of it to eat. */
  carcass: Source | null = null;
  private rise: number;
  private fall = 0;
  /** Lies on its back; one that dies like that stays so. */
  private onBack = false;
  private side = 1;
  private bites: number[] = [];
  private clock = 0;
  private beside = 0;
  private lastBite = -BITE;

  /** @param post a place that it crawls round and does not leave; such a one has no blade */
  constructor(readonly id: number, readonly blade: Stem | null, private readonly ground: Ground, private readonly food: Food, readonly post: Vec2 | null = null) {
    this.rise = (blade?.length ?? 0) * PERCH;
    if (blade) { this.perch(blade, false); return; }
    this.state = 'crawling';
    if (post) this.position = vec(post.x + ROUND, 0, post.z);
    this.settle();
  }

  /** Whether it can be bitten, sprayed or fought. */
  get open(): boolean { return this.state !== 'attached' && this.state !== 'dead'; }
  get parts(): readonly Part[] { return [{ at: this.position, radius: 0 }]; }
  get onGround(): boolean { return this.state === 'crawling' || this.state === 'flipped'; }
  get gone(): boolean { return this.state === 'dead' && (this.time >= GONE || this.carcass?.left === 0); }

  enter(state: TickState): void { this.state = state; this.time = 0; this.beside = 0; }

  /** Whether an attack from that point meets a soft part. */
  softTo(from: Vec3): boolean {
    if (this.state === 'flipped') return true;
    const d = flatten(sub(from, this.position), this.up);
    return dot(norm(d), this.heading) <= -REAR;
  }

  /** @param from where the attacker's mandibles are @param damage on soft parts; armour lets 1 through */
  bitten(from: Vec3, damage: number, byNestmate = false): Struck {
    if (!this.open) return null;
    const soft = this.softTo(from);
    if (byNestmate) this.helped = true;
    if (this.lose(soft ? damage : 1) || soft) return soft ? 'soft' : 'armour';
    this.bites = [...this.bites.filter((t) => this.clock - t < THREE_BITES), this.clock];
    if (this.state === 'crawling' && this.bites.length >= 3) this.flip();
    return 'armour';
  }

  sprayed(damage: number): void { if (this.open && !this.lose(damage) && this.state === 'crawling') this.flip(); }

  private flip(): void { this.bites = []; this.onBack = true; this.enter('flipped'); this.settle(); }

  /** Takes health away. True when that kills it. */
  private lose(amount: number): boolean {
    this.health = Math.max(0, this.health - amount);
    if (this.health <= 0) { this.fall = 0; this.enter('dead'); return true; }
    if (this.state === 'waiting' || this.state === 'climbing') this.letGo();
    return false;
  }

  private letGo(): void { this.fall = 0; this.enter('dropping'); this.up = UP; this.heading = this.level(this.heading); }

  private level(h: Vec3): Vec3 { const f = vec(h.x, 0, h.z); return len(f) > 0.05 ? norm(f) : vec(1, 0, 0); }

  /** Holds on to its blade. */
  private perch(blade: Stem, headsUp: boolean): void {
    const at = spotAt(blade, this.rise), out = outward(at, 0);
    this.position = add(at.centre, out, reachOf(at, 0) + SIT * 0.6);
    this.up = out;
    this.heading = scale(at.along, headsUp ? 1 : -1);
  }

  /** Sits on the ground at its place. */
  private settle(): void {
    const { x, z } = this.position, e = 0.25, h = this.ground.soil;
    const n = norm(vec(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)));
    this.position = vec(x, h(x, z) + SIT, z);
    this.up = this.onBack ? scale(n, -1) : n;
    this.heading = norm(flatten(this.level(this.heading), this.up));
  }

  /** @param free nobody sits on the player yet */
  step(p: Prey, free: boolean, helpers: readonly Helper[]): void {
    this.time++; this.clock++;
    switch (this.state) {
      case 'waiting': if (this.senses(p)) this.letGo(); return;
      case 'climbing': {
        const blade = this.blade!;
        if (this.senses(p)) { this.letGo(); return; }
        this.rise = Math.min(blade.length * PERCH, this.rise + SPEED);
        this.perch(blade, true);
        if (this.rise >= blade.length * PERCH) { this.enter('waiting'); this.perch(blade, false); }
        return;
      }
      case 'dropping': this.drop(p, free); return;
      case 'attached': this.ride(p, helpers); return;
      case 'crawling': this.crawl(p, free, helpers); return;
      case 'flipped': if (this.time >= FLIPPED) { this.onBack = false; this.enter('crawling'); this.settle(); } return;
      case 'dead': this.lie(); return;
    }
  }

  private senses(p: Prey): boolean {
    if (!p.alive || p.inside) return false;
    if (this.blade && p.stem === this.blade) return Math.abs(closest(this.blade, p.position).s - this.rise) <= 2.5;
    return p.onGround && flat(p.position, this.position) <= 1.2;
  }

  /** One tick of falling. True at the ground. */
  private sink(): boolean {
    this.fall += FALL * DT;
    const y = this.position.y - this.fall * DT, floor = this.ground.soil(this.position.x, this.position.z) + SIT;
    this.position = { ...this.position, y: Math.max(floor, y) };
    return y <= floor;
  }

  private drop(p: Prey, free: boolean): void {
    const from = this.position, landed = this.sink();
    // It is fast: look along the whole way of this tick.
    const y = Math.max(this.position.y, Math.min(from.y, p.position.y));
    if (free && p.alive && !p.inside && len(sub({ ...from, y }, p.position)) <= REACH) { this.enter('attached'); this.hold(p); return; }
    if (landed) { this.enter('crawling'); this.settle(); }
  }

  private hold(p: Prey): void { this.position = add(add(p.position, p.up, 0.16), p.heading, -0.12); this.up = p.up; this.heading = p.heading; }

  private ride(p: Prey, helpers: readonly Helper[]): void {
    this.beside = !p.inside && helpers.some((h) => outside(h) && flat(h, p.position) <= 1) ? this.beside + 1 : 0;
    if (p.alive && !p.inside && (p.sprinting >= SHAKE || p.landed || this.beside >= HELPED)) {
      const back = this.level(p.heading);
      this.position = add(p.position, back, -0.8);
      this.heading = back;
      this.flip();
      return;
    }
    if (!p.alive || p.inside || Math.hypot(p.position.x, p.position.z) <= KEEP_OUT) { this.position = p.position; this.enter('crawling'); this.settle(); return; }
    this.hold(p);
  }

  private crawl(p: Prey, free: boolean, helpers: readonly Helper[]): void {
    const leaving = Math.hypot(this.position.x, this.position.z) < KEEP_OUT, root = this.blade?.points[0];
    const hunting = p.alive && !p.inside && len(sub(p.position, this.position)) <= NEAR;
    if (!leaving && hunting && free && p.onGround && len(sub(p.position, this.position)) <= 0.4 && dot(norm(sub(this.position, p.position)), p.heading) < BESIDE) { this.enter('attached'); this.hold(p); return; }
    if (this.blade && root && !leaving && !hunting && flat(root, this.position) < 0.3) { this.enter('climbing'); this.rise = 0.3; this.perch(this.blade, true); return; }
    const victim = helpers.find((h) => h.health > 0 && h.state === 'helping' && flat(h, this.position) <= REACH);
    if (victim && this.clock - this.lastBite >= BITE) { this.lastBite = this.clock; victim.health = Math.max(0, victim.health - BITE_DAMAGE); }
    const goal = leaving ? { x: this.position.x * 1e3 + 1, z: this.position.z * 1e3 } : hunting ? add(p.position, p.heading, -0.3) : root ?? this.onRound(this.post!);
    this.walk(this.post && !leaving ? within(this.post, goal) : goal, leaving);
  }

  /** The next point on its round. */
  private onRound(post: Vec2): Vec2 {
    if (flat(post, this.position) > LEASH) return post;
    const a = Math.atan2(this.position.z - post.z, this.position.x - post.x) + 0.6;
    return { x: post.x + ROUND * Math.cos(a), z: post.z + ROUND * Math.sin(a) };
  }

  /** One step towards a place, round obstacles on the side it began with. */
  private walk(goal: Vec2, leaving: boolean): void {
    const { x, z } = this.position, d = Math.hypot(goal.x - x, goal.z - z), step = Math.min(d, SPEED);
    if (d > 0.02) {
      const a = Math.atan2(goal.z - z, goal.x - x);
      for (const turn of [0, 0.4, 0.8, 1.2, 1.6, -0.4, -0.8, -1.2, -1.6, 2.2, -2.2]) {
        const b = a + turn * this.side, nx = x + Math.cos(b) * step, nz = z + Math.sin(b) * step;
        if (Math.max(Math.abs(nx), Math.abs(nz)) > HALF - 1 || this.ground.blocked(nx, nz) || this.crowds(nx, nz) || (!leaving && Math.hypot(nx, nz) < KEEP_OUT)) continue;
        if (turn < 0) this.side = -this.side;
        this.position = vec(nx, 0, nz);
        const look = vec(Math.cos(b), 0, Math.sin(b));
        this.heading = norm(add(this.level(this.heading), look, 0.25));
        break;
      }
    }
    this.settle();
  }

  /** Whether a step would lead on to whoever lies at its post. */
  private crowds(x: number, z: number): boolean { const { post, position } = this; if (!post) return false; const d = Math.hypot(x - post.x, z - post.z); return d < BESIDE_POST && d < flat(post, position); }

  private lie(): void {
    if (this.carcass || !this.sink()) return;
    const { x, y, z } = this.position;
    this.heading = this.level(this.heading);
    this.settle();
    this.carcass = this.food.add({ id: `tick-${this.id}`, kind: 'meat', x, z, units: MEAT, raised: false }, y);
  }
}

/** One without health is dead, though its state changes only when the nestmates' turn comes. */
const outside = (h: Helper) => h.health > 0 && isOut(h.state);

const APART = 20, FAR_FROM_PLAYER = 30, LONG = 9, HOME = 20, SIDE = 90, AGAIN = secs(180), RETRY = secs(5);
/** Blades of grass on which a tick can live. */
export const suits = (m: Stem): boolean => { const r = m.points[0]; return m.length >= LONG && Math.hypot(r.x, r.z) > HOME && Math.abs(r.x) <= SIDE && Math.abs(r.z) <= SIDE; };

/** All ticks of the area. */
export class Ticks {
  all: Tick[] = [];
  killed = 0;
  killedWithHelp = 0;
  /** The one that crawls round a post, beyond the usual number; it does not come back. */
  readonly guard: Tick | null = null;
  private readonly places: Stem[];
  /** Those that `count` has just found. */
  died: readonly Tick[] = [];
  private readonly waits: number[] = [];
  private nextId = 0;

  /** @param post a place from which the others stay well away, also those that come later @param guarded whether one crawls round it */
  constructor(blades: readonly Stem[], private readonly ground: Ground, private readonly food: Food, private readonly rng: Rng, private readonly post: Vec2 | null = null, guarded = false) {
    this.places = blades.filter((m) => suits(m) && !ground.blocked(m.points[0].x, m.points[0].z));
    const order = this.shuffled();
    for (const m of order) { if (this.all.length === MOST) break; if (this.apart(m)) this.put(m); }
    if (post && guarded) this.all.push(this.guard = new Tick(this.nextId++, null, ground, food, post));
  }

  get attached(): Tick | null { return this.all.find((t) => t.state === 'attached') ?? null; }

  /** Counts those that have died, once everybody who can kill one has had its turn, so that no save falls between a death and its count. @returns how many are new */
  count(): number {
    const died = this.died = this.all.filter((t) => t.state === 'dead' && !this.counted.has(t.id));
    for (const t of died) { this.counted.add(t.id); this.killed++; if (t.helped) this.killedWithHelp++; if (t !== this.guard) this.waits.push(AGAIN); }
    return died.length;
  }

  step(p: Prey, helpers: readonly Helper[]): void {
    for (const t of this.all) t.step(p, !this.attached, helpers);
    for (const t of this.all) if (t.gone) { if (t.carcass) this.food.remove(t.carcass); this.counted.delete(t.id); }
    this.all = this.all.filter((t) => !t.gone);
    for (let i = this.waits.length - 1; i >= 0; i--) {
      if (--this.waits[i] > 0) continue;
      const m = this.shuffled().find((b) => this.apart(b) && flat(b.points[0], p.position) > FAR_FROM_PLAYER);
      if (m) { this.put(m); this.waits.splice(i, 1); } else this.waits[i] = RETRY;
    }
  }
  private readonly counted = new Set<number>();

  private put(m: Stem): void { this.all.push(new Tick(this.nextId++, m, this.ground, this.food)); }
  /** Whether a blade is far enough from the post and from all the others. */
  private apart(m: Stem): boolean { return (!this.post || flat(this.post, m.points[0]) > APART) && this.all.every((t) => t.state === 'dead' || ((!t.blade || flat(t.blade.points[0], m.points[0]) > APART) && flat(t.position, m.points[0]) > APART)); }
  private shuffled(): Stem[] {
    const a = [...this.places];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rng.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
}
