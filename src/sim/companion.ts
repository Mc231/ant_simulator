import type { Clear } from './combat';
import { DT, HALF, type Vec2 } from './config';
import { STANCE } from './locomotion';
import { isInside, type Nest, type NodeId } from './nest';
import { fromAxis, type Capsule } from './queen';
import type { Spider } from './spider';
import type { Helper, Tick } from './tick';
import { add, angleTo, cross, dot, flatten, len, norm, rotate, scale, sub, UP, vec, type Vec3 } from './vec';
import { marksIn, marksTo, standing, stride, towardsSide, tread, walked, type Mark, type Surface, type Walker } from './walkway';

/** Where Nettle lies until somebody frees her (chapter-1 §5, S1), and the stone beside it. */
export const LOST = { x: 41, z: 26 }, BIG_STONE = { x: 34, z: 30 };
/**
 * What she does. `stuck`: lies at her place; `limping`: follows home slowly; `home`: stands beside the scout; `with`: goes
 * with the player and fights; `down`: hurt, on her way home or there.
 */
export type Errand = 'stuck' | 'limping' | 'home' | 'with' | 'down';
export const ERRANDS: readonly Errand[] = ['stuck', 'limping', 'home', 'with', 'down'];

/** Whom she follows. */
export interface Lead {
  position: Vec3; up: Vec3; inside: boolean; alive: boolean;
  /** Stands where she can go too: not on a blade, on the branch or in the air. */
  grounded: boolean;
  /** Where the picture is taken from and where it looks. She comes and goes only where that does not show. */
  eye: Vec3; aim: Vec3;
}
/** The world as she needs it. */
export interface Paths {
  nest?: Nest; soil(x: number, z: number): number;
  /** Something solid stands on the ground there. */
  blocked(x: number, z: number): boolean;
  /** Direction home round everything. */
  way(p: Vec2): Vec2;
  /** Bodies above ground to go round. */
  solid: readonly Capsule[];
  clear: Clear;
}

const secs = (s: number) => Math.round(s / DT);
export const HEALTH = 60;
const HEAL = 2, DOWN = secs(120), FASTEST = 9.5, LIMP = 3, HURT = 3.5;
/** Follows this far behind; too far off; unable to come for so long. */
const BEHIND = 1.2, LOSES = 15, LATE = secs(3), WAITS = 10, SEES = 8;
/** Fighting: how far from the player and from a place where she waits, how near she goes, and how she bites. */
const AROUND = 5, GUARDS = 1.5, CLOSE = 0.62, BITES = 0.85, EACH = secs(0.8), SOFT = 6;
/** The boss: how far from the middle of its belly she stands, from how near she bites, and what a bite does: as much as a nestmate in that time. */
const BESIDE_BELLY = 0.95, GNAWS = 1.25, GNAW = EACH * DT;
/** The hole of the nest: nobody walks across it. Near it, and in the nest, she goes exactly where the player went. */
const HOLE = 1.3;
/** Marks on the player's way: how far apart, and how many. */
const APART = 0.35, MOST = 170;
/** Half the width that she keeps free beside a wall, and how near the player may come before she makes room. */
const WIDE = 0.35, ROOM = 0.8;
/** How far round a tunnel from the player's own way she walks, in radians. */
const ROUND = 2;
const flat = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
const level = (v: Vec3) => vec(v.x, 0, v.z);
/** Turns tried when the straight way is closed, on the side she began with. */
const TURNS = [0, 0.4, 0.8, 1.2, 1.6, 2.1, -0.4, -0.8, -1.2, -1.6, -2.1];

interface Print { at: Vec3; up: Vec3 }
type Body = Pick<Walker, 'position' | 'heading' | 'up'>;

/** Nettle: lost, brought home, and then beside the player. She is none of the colony's ants. */
export class Companion {
  errand: Errand = 'stuck';
  /** Told to wait where she is. */
  waiting = false;
  health = HEALTH;
  readonly who: Walker = { position: vec(0, 0, 0), heading: vec(0, 0, 1), up: UP, speed: 0 };
  /** Where she was one tick ago, for the picture. */
  before: Body = this.who;
  inside = false;
  /** In the nest to recover, where nobody meets her. */
  away = false;
  /** Ticks since her last bite. */
  struck = EACH;
  /** The enemy that she goes for. */
  foe: Tick | null = null;
  /** She has fallen to 0 health in this tick. */
  fell = false;
  /** She was put somewhere else in this tick, unseen. */
  leapt = false;
  /** Ticks spent on this errand. */
  time = 0;
  /** Away from the wall below her right now. */
  wall: Vec3 = UP;
  /** Her way down the shaft when she is hurt. */
  way: Mark[] = [];
  private readonly floor: Surface;
  /** Where the player went, and the next mark for her. */
  private trail: Print[] = [];
  private mark = 0;
  /** The player: last place she could go to, its speed, its smoothed direction, and how long it has stood. */
  private lead: Vec3 | null = null;
  private last: Vec3 | null = null;
  private went: Vec3 = vec(0, 0, 0);
  private pace = 0;
  private travel: Vec3 = vec(0, 0, -1);
  private stood = 0;
  /** Which side of the player she keeps, which way round obstacles she goes, and where she stands beside a resting player. */
  private side = 1;
  private round = 1;
  private spot: Vec3 | null = null;
  /** The furthest mark she has come to, ticks without a further one, and up to which mark she goes from mark to mark. */
  private best = 0;
  private stuckFor = 0;
  private exact = -1;
  private late = 0;
  private gap = 0;
  private goes = false;
  private boss: Spider | null = null;

  constructor(private readonly paths: Paths) {
    const { nest, soil } = paths;
    this.floor = { distance: (p) => { const over = soil(p.x, p.z) - p.y; return nest && Math.hypot(p.x, p.z) < 24 ? Math.min(over, nest.distance(p)) : over; } };
  }

  /** Puts her somewhere. @param p on the ground, or in the nest near a wall @param ahead where she looks */
  put(errand: Errand, p: Vec3, ahead: Vec3, up = UP): void {
    this.enter(errand);
    this.stand(p, ahead, up);
    this.before = { ...this.who };
    this.forget(); this.last = null;
    this.away = false;
  }

  /** On the surface nearest to a place. */
  private stand(p: Vec3, ahead: Vec3, up: Vec3): void {
    Object.assign(this.who, { position: p, up, heading: norm(flatten(ahead, up)), speed: 0 });
    this.wall = up;
    for (let i = 0; i < 6; i++) tread(this.floor, this, this.who.heading, 0);
    this.who.up = this.wall; this.who.heading = norm(flatten(ahead, this.wall));
    this.inside = isInside(this.depth);
    this.leapt = true; this.late = 0; this.spot = null;
  }

  enter(errand: Errand): void { this.errand = errand; this.time = 0; this.waiting = false; this.foe = null; this.late = 0; }

  private forget(marks: Print[] = []): void { this.trail = marks; this.mark = this.best = this.stuckFor = 0; this.exact = -1; }

  private get depth(): number { const p = this.who.position; return this.paths.nest ? this.paths.soil(p.x, p.z) - p.y : 0; }

  /** What enemies see of her. */
  get helper(): Helper { const { x, z } = this.who.position; return { x, z, state: this.errand !== 'with' || this.inside ? 'idle' : this.foe ? 'helping' : 'searching', health: this.health }; }
  /** To be met above ground. */
  get out(): boolean { return !this.inside && !this.away; }

  /** Tells her to wait, or to come. @returns whether she listens */
  tell(): boolean {
    if (this.errand !== 'with') return false;
    this.waiting = !this.waiting; this.spot = null; this.late = 0;
    return true;
  }

  /** One tick. @param enemies what crawls about above ground @param boss while it is fought */
  step(lead: Lead, enemies: readonly Tick[], boss: Spider | null = null): void {
    this.boss = boss;
    this.before = { position: this.who.position, heading: this.who.heading, up: this.who.up };
    this.fell = this.leapt = false;
    this.time++; this.struck++;
    this.watch(lead);
    if (this.errand === 'with') {
      if (this.health <= 0) { this.enter('down'); this.fell = true; } else if (this.inside) this.health = Math.min(HEALTH, this.health + HEAL * DT);
    }
    this.goes = false;
    this[this.errand](lead, enemies);
    if (!this.goes) this.who.speed = 0;
    this.inside = isInside(this.depth, this.inside);
  }

  // --- What she sees of the player ---------------------------------------------------------------------------------------

  private watch(l: Lead): void {
    const before = this.last ?? l.position, went = sub(l.position, before), speed = len(went) / DT;
    this.last = l.position; this.went = scale(went, 1 / DT);
    // Whoever begins as another ant has not walked there.
    if (speed > 60) { this.forget(); this.pace = 0; this.spot = null; }
    else this.pace += ((l.grounded ? speed : 0) - this.pace) * 0.35;
    if (this.pace > 0.7) { this.stood = 0; this.spot = null; } else this.stood++;
    if (l.grounded || !this.lead) this.lead = l.position;
    if (!l.grounded) return;
    const way = level(went);
    if (len(way) > 0.02 && speed <= 60) this.travel = norm(add(this.travel, norm(way), 0.14));
    const end = this.trail.at(-1);
    if (end && len(sub(l.position, end.at)) < APART) return;
    this.trail.push({ at: l.position, up: l.up });
    if (this.trail.length > MOST) { this.trail.shift(); this.mark = Math.max(0, this.mark - 1); this.best = Math.max(0, this.best - 1); }
  }

  // --- Errands ------------------------------------------------------------------------------------------------------------

  protected stuck(): void { /* cannot move */ }

  protected limping(l: Lead): void {
    // In sight of the nest she finds the rest of the way alone, or whoever goes straight to the scout would stop her short of it.
    const p = this.who.position;
    if (Math.hypot(p.x, p.z) < SEES) { this.roam(this.beside, LIMP); return; }
    if (len(sub(l.position, this.who.position)) <= WAITS) this.follow(l, LIMP, 1);
  }

  /** Beside the scout, until somebody tells her to go out again. */
  protected home(l: Lead): void {
    const at = this.beside, d = flat(at, this.who.position);
    if (d > 0.15) this.roam(at, Math.min(LIMP, d * 4)); else this.face(sub(l.position, this.who.position), 0.05);
  }
  /** Where that is; the session tells her. */
  beside: Vec3 = vec(0, 0, 0);

  protected down(l: Lead): void {
    if (this.time >= DOWN) {
      if (!this.appear(l) && this.time < DOWN + secs(10)) return;
      if (!this.leapt) { this.stand(l.position, l.aim, l.up); }
      this.enter('with'); this.health = HEALTH; this.away = false;
      return;
    }
    if (this.away) return;
    const p = this.who.position, { nest } = this.paths;
    // Over the ground home, and then down the shaft like everybody else.
    if (!this.way.length && Math.hypot(p.x, p.z) > HOLE + 0.4 && !this.inside) { const w = this.paths.way(p); this.roam(vec(p.x + w.x, p.y, p.z + w.z), HURT); return; }
    if (!nest || this.depth > 2.5) { this.away = true; this.way = []; this.forget(); return; }
    if (!this.way.length) this.way = marksIn(nest.tunnels[0].points.filter((q) => this.paths.soil(q.x, q.z) - q.y > 0.7));
    this.goes = stride(this.floor, this, HURT, null);
  }

  protected with(l: Lead, enemies: readonly Tick[]): void {
    this.foe = this.choose(l, enemies);
    if (this.foe) { this.fight(this.foe, l); return; }
    if (this.boss?.state === 'held' && !this.inside && flat(this.boss.belly, this.waiting ? this.who.position : this.lead!) <= (this.waiting ? GUARDS : AROUND)) { this.gnaw(this.boss, l); return; }
    if (this.waiting) { this.yield(l); return; }
    // One that sits on the player is no target, but lets go when somebody stands beside.
    if (!l.inside && !this.inside && enemies.some((t) => t.state === 'attached')) { this.help(); return; }
    this.follow(l, FASTEST, BEHIND);
  }

  /** Right beside the player. */
  private help(): void {
    const p = this.who.position, to = this.lead!, d = flat(p, to);
    if (d > 0.8) this.roam(to, Math.min(FASTEST, 2 + (d - 0.7) * 6)); else this.face(sub(to, p), 0.3);
  }

  // --- Fighting -----------------------------------------------------------------------------------------------------------

  private choose(l: Lead, enemies: readonly Tick[]): Tick | null {
    if (this.inside || (l.inside && !this.waiting)) return null;
    const p = this.who.position, [centre, reach] = this.waiting ? [p, GUARDS] : [this.lead!, AROUND];
    let best: Tick | null = null, least = Infinity;
    for (const t of enemies) if (t.onGround && flat(t.position, centre) <= reach && flat(t.position, p) < least) { best = t; least = flat(t.position, p); }
    return best;
  }

  /** Goes round it to where it is soft, and bites whenever she is near enough. */
  private fight(t: Tick, l: Lead): void {
    const p = this.who.position, away = Math.atan2(p.z - t.position.z, p.x - t.position.x), rear = Math.atan2(-t.heading.z, -t.heading.x), off = rear - away;
    const turn = t.state === 'flipped' ? 0 : Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(off), Math.cos(off)))), a = away + turn;
    const at = vec(t.position.x + CLOSE * Math.cos(a), p.y, t.position.z + CLOSE * Math.sin(a)), d = flat(at, p), near = flat(t.position, p);
    if (d > 0.12 && !(this.waiting && near <= BITES)) this.roam(at, Math.min(FASTEST, d * 8)); else this.yield(l);
    if (near > 1.6) return;
    this.face(sub(t.position, p), 0.35);
    if (near > BITES || this.struck < EACH) return;
    this.struck = 0;
    t.bitten({ x: this.who.position.x, y: t.position.y, z: this.who.position.z }, SOFT, true);
  }

  /** At the belly of the boss, while others hold it. */
  private gnaw(boss: Spider, l: Lead): void {
    const p = this.who.position, { belly } = boss, off = sub(p, belly), out = len(level(off)) > 1e-3 ? norm(level(off)) : scale(boss.heading, -1);
    const at = add(belly, out, BESIDE_BELLY), d = flat(at, p), near = flat(belly, p);
    if (d > 0.12) this.roam(at, Math.min(FASTEST, d * 8)); else this.yield(l);
    if (near > 1.6) return;
    this.face(sub(belly, p), 0.35);
    if (near > GNAWS || this.struck < EACH) return;
    this.struck = 0;
    boss.gnawed(GNAW);
  }

  /** Somebody large pushes her aside. */
  shoved(to: Vec2): void { this.who.position = vec(to.x, this.paths.soil(to.x, to.z) + STANCE, to.z); }

  // --- Following ----------------------------------------------------------------------------------------------------------

  private follow(l: Lead, most: number, behind: number): void {
    const p = this.who.position, to = this.lead!, open = !this.inside && Math.hypot(p.x, p.z) > HOLE - 0.1 && !(l.inside && l.grounded) && Math.hypot(to.x, to.z) > HOLE;
    if (this.yield(l, most)) return;
    const gap = open ? this.alongside(l, most, behind) : this.behind(most, behind);
    if (most <= LIMP) { if (gap === null) { const w = this.paths.way(p); this.roam(vec(p.x + w.x, p.y, p.z + w.z), most); } return; }
    // Whoever cannot come for a while, or is too far off, takes another way.
    this.late = gap === null || (gap > 3 && this.pace < 0.7 && gap > this.gap - 0.02) ? this.late + 1 : 0;
    this.gap = gap ?? 0;
    if (l.grounded && l.alive && (len(sub(to, p)) > LOSES || this.late > LATE) && !this.shows(l, p)) this.appear(l);
  }

  /** In the open: behind and beside the player, and once that has stood for a while, at its side. @returns how far she is from there */
  private alongside(l: Lead, most: number, behind: number): number {
    const p = this.who.position, to = this.lead!, right = cross(this.travel, UP), off = dot(level(sub(p, to)), right);
    this.mark = this.trail.length - 1;
    if (Math.abs(off) > 0.5) this.side = Math.sign(off);
    const at = (back: number, aside: number) => add(add(vec(to.x, p.y, to.z), this.travel, -back), right, aside * this.side), k = behind / BEHIND;
    let slot = at(0.85 * k, 0.85 * k);
    if (this.closed(slot)) { this.side = -this.side; slot = at(0.85 * k, 0.85 * k); if (this.closed(slot)) slot = at(behind, 0); }
    if (this.pace > 0.7) {
      const back = dot(sub(slot, p), this.travel), d = flat(slot, p), pace = Math.max(0, Math.min(most, d > 3 ? most : this.pace + 3 * back));
      // Aims at a place ahead of her own, so that she does not turn to and fro on it.
      if (pace > 0.4) this.roam(d > 3 ? slot : add(slot, this.travel, 0.8 + 0.08 * this.pace), pace);
      return d;
    }
    if (!this.spot && this.stood > secs(1.2) && l.grounded && Math.hypot(to.x, to.z) > 3) {
      const ahead = norm(level(l.aim)), aside = cross(ahead, UP), s = Math.sign(dot(level(sub(p, to)), aside)) || 1;
      this.spot = [s, -s].map((k2) => add(add(vec(to.x, p.y, to.z), ahead, 0.45), aside, k2 * 1.15)).find((q) => !this.closed(q)) ?? null;
      if (most <= LIMP) this.spot = null;
    }
    const goal = this.spot ?? slot, d = flat(goal, p), far = Math.abs(flat(to, p) - behind);
    if (this.spot ? d > 0.15 : far > 0.9 || (this.goingOn && d > 0.2)) { this.goingOn = true; this.roam(goal, Math.min(most, this.spot && d < 2 ? 0.8 + d * 2.5 : d * 4)); } else { this.goingOn = false; this.face(l.aim, 0.06); }
    return d;
  }
  private goingOn = false;

  /** In the nest and at its entrance: on the player's own way, in a tunnel on another side of it. @returns how far it is, or null if she does not know it */
  private behind(most: number, behind: number): number | null {
    const p = this.who.position, { trail } = this, axis = this.inside ? this.paths.nest!.axis(p) : null;
    const here = (m: Print) => { const v = sub(m.at, p), d = len(v); return axis ? d < 1.4 && Math.abs(dot(v, axis.along)) < 0.25 : d < 0.55 && dot(m.up, this.wall) > 0.2; };
    let at = trail.length - 1;
    while (at >= this.mark && !here(trail[at])) at--;
    if (at >= this.mark) this.mark = at + 1;
    const next0 = trail[this.mark] as Print | undefined;
    if (this.mark >= this.exact && len(sub((next0 ?? { at: this.lead! }).at, p)) > 2.2) {
      // Lost it: the nearest mark that nothing stands before.
      let best = -1, least = 6;
      trail.forEach((m, i) => { const d = len(sub(m.at, p)); if (d <= least + 0.3 && this.paths.clear(p, m.at)) { best = i; least = Math.min(least, d); } });
      // Nothing in sight after a fall of the player: round the walls to the next one.
      if (best < 0 && next0 && len(sub(next0.at, p)) < 5) best = this.mark;
      if (best < 0) return null;
      this.mark = best;
    }
    // The edge of a mouth between her and it: back to where the player went round that.
    if (!axis && this.mark >= this.exact) for (let i = 0; i < 8 && this.mark > 0 && this.mark < trail.length && !this.paths.clear(p, trail[this.mark].at); i++) this.mark--;
    const next = trail[this.mark] as Print | undefined, to = this.lead!;
    if (!next) return len(sub(to, p));
    let left = len(sub(next.at, p)) + len(sub(to, trail[trail.length - 1].at));
    for (let i = this.mark + 1; i < trail.length; i++) left += len(sub(trail[i].at, trail[i - 1].at));
    // Stops with some play, so that she does not start for every small step.
    if (left < behind || (this.pace < 0.7 && !this.goingOn && left < behind + 0.6)) { this.goingOn = false; return left; }
    this.goingOn = true;
    if (this.mark > this.best) { this.best = this.mark; this.stuckFor = 0; } else if (++this.stuckFor > 5) { this.exact = Math.min(this.mark, this.best) + 6; this.stuckFor = 0; this.best = this.mark; }
    if (this.mark < this.exact && this.mark < trail.length) { this.retrace(Math.max(1.5, Math.min(most, this.pace + 3 * (left - behind)))); return left; }
    this.exact = -1;
    this.trace(Math.max(0.6, Math.min(most, (this.pace > 0.7 ? this.pace : 0.6) + 3 * (left - behind))), next);
    return left;
  }

  /** Over an edge that no wall leads round: from mark to mark, where the player has stood. */
  private retrace(pace: number): void {
    const { who, trail } = this; let p = who.position, left = pace * DT, up = this.wall;
    // Where the player fell, she jumps after it.
    const falls = this.mark > 0 && len(sub(trail[this.mark].at, trail[this.mark - 1].at)) > 0.8;
    while (left > 0 && this.mark < trail.length) {
      const m = trail[this.mark], v = sub(m.at, p), d = len(v);
      if (d > left) { p = add(p, v, left / d); up = norm(add(up, m.up, 0.35)); left = 0; } else { p = m.at; up = norm(add(up, m.up, 0.8)); left -= d; this.mark++; }
    }
    const going = flatten(sub(p, who.position), up);
    const before = this.who.up;
    who.position = p; this.wall = up;
    // The marks are some way apart: down or up to the ground between them.
    if (!falls) tread(this.floor, this, who.heading, 0);
    who.up = norm(add(before, up, 0.4)); who.speed = pace;
    who.heading = norm(flatten(add(who.heading, len(going) > 1e-4 ? norm(going) : who.heading, 0.5), who.up));
    this.goes = true;
  }

  /** One step towards the next mark. */
  private trace(pace: number, goal: Print): void {
    const { trail, mark, who: { position: p }, wall } = this, axis = this.inside ? this.paths.nest!.axis(p) : null;
    const on = sub(goal.at, mark ? trail[mark - 1].at : p), way = flatten(sub(goal.at, p), wall);
    let going = len(way) > 0.12 ? norm(way) : norm(flatten(add(way, on), wall));
    if (axis) {
      const along = scale(axis.along, dot(len(on) > 0.05 ? on : sub(goal.at, p), axis.along) < 0 ? -1 : 1);
      going = add(norm(flatten(along, wall)), towardsSide(p, axis.at, along, this.lane(p, axis, goal.at)), 1.2);
    } else if (dot(goal.up, wall) < 0.2) going = add(going, norm(flatten(on, wall)), 0.6);
    this.go(norm(flatten(add(going, this.who.heading, 0.3), wall)), pace);
  }

  /** The side of a tunnel that is hers: well round it from the player's. */
  private lane(p: Vec3, { at, along }: { at: Vec3; along: Vec3 }, his: Vec3): Vec3 {
    const across = (v: Vec3) => norm(flatten(sub(v, at), along)), side = across(his), mine = angleTo(side, across(p), along);
    return rotate(side, along, mine < 0 ? -ROUND : ROUND);
  }

  /** Makes room for a player who comes right at her or stands on her. @returns whether she did */
  private yield(l: Lead, most = FASTEST): boolean {
    const p = this.who.position, to = sub(p, l.position), { went } = this, v2 = dot(went, went);
    const t = v2 > 1 && v2 < 400 ? Math.max(0, Math.min(0.5, dot(to, went) / v2)) : 0, miss = sub(to, scale(went, t)), d = len(miss);
    if (d >= ROOM || (this.who.speed > 0.5 && t === 0 && d > ROOM * 0.7)) return false;
    const axis = this.inside ? this.paths.nest?.axis(p) : null;
    if (axis) {
      const his = add(l.position, went, t), want = this.lane(p, axis, his), aside = towardsSide(p, axis.at, axis.along, want);
      if (len(aside) < 0.2) return false;
      this.go(norm(flatten(aside, this.wall)), Math.min(most, 7));
      return true;
    }
    const side = flatten(cross(v2 > 1 ? went : this.who.heading, this.wall), this.wall), out = flatten(miss, this.wall), k = dot(out, side);
    const dir = len(out) > 0.15 && t > 0 ? out : scale(side, k < 0 ? -1 : 1);
    if (this.inside) this.go(norm(add(norm(dir), norm(flatten(to, this.wall)), 0.3)), Math.min(most, 6)); else this.roam(add(p, norm(dir)), Math.min(most, 6));
    return true;
  }

  // --- One step -----------------------------------------------------------------------------------------------------------

  private go(going: Vec3, pace: number): void { tread(this.floor, this, going, pace); this.goes = true; }

  /** Turns on the spot. */
  private face(to: Vec3, share: number): void {
    const { up, heading } = this.who, want = flatten(to, up);
    if (len(want) < 1e-3) return;
    const a = angleTo(heading, want, up);
    if (Math.abs(a) > 0.04) this.who.heading = norm(flatten(rotate(heading, up, a * share), up));
  }

  /** Whether she cannot stand there. */
  private closed(q: Vec2): boolean {
    return Math.max(Math.abs(q.x), Math.abs(q.z)) > HALF - 1 || Math.hypot(q.x, q.z) < HOLE || this.paths.blocked(q.x, q.z) || this.paths.solid.some((c) => len(fromAxis(c, vec(q.x, c.a.y, q.z))) < c.radius);
  }

  /** One step over open ground, round whatever stands there. */
  private roam(goal: Vec2, pace: number): void {
    const p = this.who.position, to = vec(goal.x - p.x, 0, goal.z - p.z), d = len(to), step = Math.min(pace, d / DT);
    if (d < 1e-3) return;
    let way = norm(to);
    // Whoever stands in something already walks straight out.
    if (!this.closed(p)) for (const turn of TURNS) {
      const w = rotate(way, UP, turn * this.round);
      if (this.closed(add(p, w, step * DT)) || (d > WIDE && this.closed(add(p, w, WIDE)))) continue;
      if (turn < 0) this.round = -this.round;
      way = w;
      break;
    }
    this.go(norm(flatten(way, this.wall)), step);
  }

  // --- Coming back unseen --------------------------------------------------------------------------------------------------

  /** Whether the player could see somebody at a place. */
  private shows(l: Lead, p: Vec3): boolean { const v = sub(p, l.eye), d = len(v); return d < 45 && dot(v, l.aim) > 0.35 * d && this.paths.clear(l.eye, p); }

  /** Goes on behind the player, where nobody looks. @returns whether there was such a place */
  private appear(l: Lead): boolean {
    const { nest, soil } = this.paths, p = l.position;
    if (!l.inside || !nest) {
      const back = scale(norm(level(l.aim)), -1);
      for (const far of [5, 6.5, 8, 10]) for (const turn of [0, 0.4, -0.4, 0.8, -0.8]) {
        const q = add(p, rotate(back, UP, turn), far), at = vec(q.x, soil(q.x, q.z) + STANCE, q.z);
        if (this.closed(at) || this.shows(l, at)) continue;
        this.stand(at, sub(p, at), UP); this.goes = true;
        return true;
      }
      return false;
    }
    // Some way back on the player's own way, else on the way out, else on that to the store.
    const own = [...this.trail].reverse(), before = (to: NodeId): Print[] => walked(nest, standing(nest, p, l.aim), marksTo(nest, p, to), 10, 60).map((w) => ({ at: w.position, up: w.up }));
    for (const way of [own, before('E'), before('S')]) {
      let gone = 0;
      for (let i = 1; i < way.length; i++) {
        gone += len(sub(way[i].at, way[i - 1].at));
        if (gone < 4 || gone > 14 || this.shows(l, way[i].at) || soil(way[i].at.x, way[i].at.z) - way[i].at.y < 1) continue;
        this.forget(way.slice(0, i).reverse());
        this.stand(way[i].at, sub(way[i - 1].at, way[i].at), way[i].up); this.goes = true;
        return true;
      }
    }
    return false;
  }

  /** For the fingerprint of the session. */
  get numbers(): number[] { const { x, y, z } = this.who.position; return [ERRANDS.indexOf(this.errand), Number(this.waiting), this.health, x, y, z, this.time]; }
}

/** A place beside somebody on the ground. */
export const besides = (at: Vec2, soil: (x: number, z: number) => number, dx: number, dz: number): Vec3 => vec(at.x + dx, soil(at.x + dx, at.z + dz) + STANCE, at.z + dz);
