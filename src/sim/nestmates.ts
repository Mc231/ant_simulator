import { cellCentre, DT, HALF, NEST_RADIUS, REACH, type FoodKind, type Vec2 } from './config';
import type { HomeField } from './flow';
import type { Food, Source } from './food';
import type { Rng } from './rng';
import { ScentLayer, TRAIL_THRESHOLD, type ScentField } from './scent';

export type State = 'idle' | 'searching' | 'following' | 'lost' | 'biting' | 'returning' | 'resting' | 'dead';

export interface Nestmate extends Vec2 {
  state: State;
  /** Radians; 0 looks along +x, a quarter turn along +z. */
  heading: number;
  carrying: FoodKind | null;
  /** Ticks spent in the state. */
  time: number;
  noScent: number;
  source: Source | null;
  layer: ScentLayer;
}

export const COUNT = 40;
const SPEED = 4, CARRY_SPEED = 2.8, HOME_RANGE = 25;
const SENSOR = 1.2, SENSOR_ANGLE = (40 * Math.PI) / 180;
const TURN = 2 * Math.PI * DT, WANDER = ((40 * Math.PI) / 180) * Math.sqrt(DT);
const secs = (s: number) => Math.round(s / DT);
const LOSE = secs(5), LOST_MIN = secs(2), BITE = secs(2), REST = secs(3), RECRUIT = secs(1.5);
const PERSONAL = 0.8;

const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

export class Colony {
  readonly ants: Nestmate[];
  deliveries = 0;
  /** What came in during the last tick. */
  delivered: FoodKind[] = [];
  private clock = 0;
  private readonly entrance: number[] = [];

  constructor(private readonly home: HomeField, private readonly scent: ScentField, private readonly food: Food, private readonly rng: Rng, private readonly heightAt: (x: number, z: number) => number = () => 0) {
    this.ants = Array.from({ length: COUNT }, (_, i) => {
      const out = i < 10, a = (i / 10) * 2 * Math.PI;
      return { state: out ? 'searching' : 'idle', x: out ? 8 * Math.cos(a) : 0, z: out ? 8 * Math.sin(a) : 0, heading: a, carrying: null, time: 0, noScent: 0, source: null, layer: new ScentLayer(0.15) };
    });
    home.dist.forEach((d, c) => { if (d >= 4 && d <= 6) this.entrance.push(c); });
  }

  get alive(): number { return this.ants.filter((a) => a.state !== 'dead').length; }

  /** Gives one ant away to the player: idle, else resting, else the one nearest to the nest. */
  giveUp(): boolean {
    const near = this.ants.filter((a) => a.state !== 'dead').sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    const a = this.ants.find((b) => b.state === 'idle') ?? this.ants.find((b) => b.state === 'resting') ?? near;
    if (!a) return false;
    if (a.carrying) this.food.drop({ x: a.x, y: this.heightAt(a.x, a.z), z: a.z }, a.carrying);
    a.carrying = null;
    this.enter(a, 'dead');
    return true;
  }

  step(): void {
    this.delivered = [];
    for (const a of this.ants) { a.time++; this[a.state](a); }
    if (++this.clock % RECRUIT === 0) this.recruit();
  }

  private enter(a: Nestmate, state: State): void { a.state = state; a.time = 0; a.noScent = 0; }

  private recruit(): void {
    const ant = this.ants.find((a) => a.state === 'idle');
    if (!ant) return;
    let best = -1, v = TRAIL_THRESHOLD;
    for (const c of this.entrance) if (this.scent.cells[c] > v || (best < 0 && this.scent.cells[c] >= v)) { best = c; v = this.scent.cells[c]; }
    if (best < 0) return;
    Object.assign(ant, cellCentre(best));
    this.follow(ant);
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

  protected dead(): void { /* no longer part of the colony */ }

  protected idle(): void { /* waits in the nest for recruitment */ }

  protected searching(a: Nestmate): void {
    if (this.sense(a).value >= TRAIL_THRESHOLD) { this.follow(a); return; }
    a.heading += this.rng.normal() * WANDER;
    if (this.home.at(a.x, a.z) >= HOME_RANGE) this.turnTo(a, this.home.direction(a));
    this.walk(a, SPEED);
  }

  protected following(a: Nestmate): void {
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
    if (a.time > LOST_MIN && this.sense(a).value >= TRAIL_THRESHOLD) { this.follow(a); return; }
    if (this.home.at(a.x, a.z) <= HOME_RANGE) { this.enter(a, 'searching'); return; }
    this.turnTo(a, this.home.direction(a));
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

  protected resting(a: Nestmate): void { if (a.time >= REST) this.enter(a, 'idle'); }

  private turnTo(a: Nestmate, d: Vec2): void {
    a.heading += Math.max(-TURN, Math.min(TURN, wrap(Math.atan2(d.z, d.x) - a.heading)));
  }

  /** One step ahead, round obstacles and past other ants. */
  private walk(a: Nestmate, speed: number): void {
    const step = speed * DT;
    // Lean away from the nearest ant in front.
    for (const b of this.ants) {
      if (b === a || b.state === 'idle' || b.state === 'resting' || b.state === 'dead') continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= PERSONAL) continue;
      const side = wrap(Math.atan2(dz, dx) - a.heading);
      if (Math.abs(side) < Math.PI / 2) { this.shift(a, a.heading + (side > 0 ? -1 : 1) * (Math.PI / 2), step * 0.5 * (1 - d / PERSONAL)); break; }
    }
    // Try straight on, then ever wider to both sides.
    for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.4, -2.4]) if (this.shift(a, a.heading + turn, step)) { a.heading += turn; return; }
    a.heading += Math.PI / 2;
  }

  private shift(a: Nestmate, heading: number, step: number): boolean {
    const x = a.x + Math.cos(heading) * step, z = a.z + Math.sin(heading) * step, edge = HALF - 0.01;
    if (Math.abs(x) > edge || Math.abs(z) > edge || this.home.isBlocked(x, z)) return false;
    a.x = x; a.z = z;
    return true;
  }
}
