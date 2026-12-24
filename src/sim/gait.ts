import { add, cross, flatten, len, lerp, sub, type Vec3 } from './vec';

export const LEGS = ['FL', 'FR', 'ML', 'MR', 'HL', 'HR'] as const;
export type Leg = (typeof LEGS)[number];
/** Front and hind leg of one side move with the middle leg of the other. */
export const TRIPOD: Record<Leg, 0 | 1> = { FL: 0, MR: 0, HL: 0, FR: 1, ML: 1, HR: 1 };

export interface Frame {
  position: Vec3; up: Vec3; heading: Vec3; speed: number;
  /** Direction of travel, if it is not the heading. */
  going?: Vec3;
  /** Half the width of a narrow thing the feet must hold on to. */
  grip?: number;
}
/** What a foot stands on. */
export type Footing = 'soil' | 'wood' | 'grass';
export interface Stand { at: Vec3; ground: Footing }
/** Finds the surface for a foot that wants to stand at `at`. */
export type Plant = (at: Vec3, frame: Frame) => Stand;
/** A foot that has just come down. */
export interface Touch extends Stand { leg: Leg }

/** How far the body travels while one tripod is in the air. */
export const stride = (speed: number): number => 0.26 + 0.02 * speed;
/** Full step cycles per second. */
export const stepRate = (speed: number): number => (speed > 0.05 ? Math.max(1.5, speed / (2 * stride(speed))) : 0);

const LIFT = 0.13, SETTLE_RATE = 3, RESTEP = 0.12, LOST = 1.2;
/** A standing foot stretched further than this takes an extra quick step of its own. */
const STRAIN = 0.12, HOP_SECONDS = 0.07;
const ease = (t: number) => t * t * (3 - 2 * t);

/** Decides where the six feet are. Standing feet stay exactly where they were put down. */
export class Gait {
  /** 0 to 0.5: tripod 0 in the air; 0.5 to 1: tripod 1. */
  phase = 0;
  readonly feet: Record<Leg, Vec3>;
  readonly lifted: Record<Leg, boolean>;
  /** The feet that ended their swing in the last `update`; the same list is filled anew each time. */
  readonly touched: Touch[] = [];
  private readonly from: Record<Leg, Vec3>;
  /** Progress of an extra step, 0 when there is none. */
  private readonly hop: Record<Leg, number>;
  private last: Frame;
  private resting = true;
  /** The first half-step after standing is twice as quick, so that the standing feet do not trail a whole stride. */
  private starting = false;

  /** @param home resting places of the feet relative to the body: x right, y up, z forward */
  constructor(private readonly home: Record<Leg, Vec3>, frame: Frame, private readonly plant: Plant) {
    const all = <T>(f: (l: Leg) => T) => Object.fromEntries(LEGS.map((l) => [l, f(l)])) as Record<Leg, T>;
    this.last = frame;
    this.feet = all((l) => plant(this.rest(l, frame), frame).at);
    this.from = all((l) => this.feet[l]);
    this.lifted = all(() => false);
    this.hop = all(() => 0);
  }

  private rest(l: Leg, f: Frame, forward = 0): Vec3 {
    const h = this.home[l], x = f.grip === undefined ? h.x : Math.sign(h.x) * Math.min(Math.abs(h.x), f.grip);
    return add(add(add(add(f.position, cross(f.heading, f.up), x), f.up, h.y), f.heading, h.z), f.going ?? f.heading, forward);
  }

  update(dt: number, f: Frame, falling = false): void {
    this.touched.length = 0;
    if (falling || LEGS.some((l) => len(sub(this.feet[l], f.position)) > LOST)) {
      // In the air, or put somewhere else: the legs hang where they would stand.
      for (const l of LEGS) { this.feet[l] = this.from[l] = falling ? this.rest(l, f) : this.plant(this.rest(l, f), f).at; this.lifted[l] = falling; this.hop[l] = 0; }
      this.last = f; this.phase = 0; this.resting = true;
      return;
    }
    // Turning on the spot moves the feet too, about half a unit from the centre.
    const spin = dt > 0 ? (len(sub(f.heading, this.last.heading)) / dt) * 0.3 : 0, effort = Math.max(f.speed, spin);
    this.last = f;
    const off = (l: Leg) => len(flatten(sub(this.feet[l], this.rest(l, f)), f.up));
    this.relieve(dt, f, off);
    let rate = stepRate(effort);
    if (rate === 0) {
      if (this.resting) {
        const far = LEGS.find((l) => off(l) > RESTEP);
        if (!far) return;
        this.phase = TRIPOD[far] / 2;
      }
      rate = SETTLE_RATE;
    }
    const begin = Math.floor(this.phase * 2);
    if (this.resting) { this.take(begin); this.resting = false; this.starting = true; }
    this.phase += rate * dt * (this.starting ? 2 : 1);
    const now = Math.floor(this.phase * 2);
    if (now !== begin) {
      this.land(begin, f);
      this.starting = false;
      this.phase %= 1;
      if (stepRate(effort) === 0) { this.phase = (now % 2) / 2; this.resting = true; return; }
      this.take(now % 2);
    }
    const t = (this.phase * 2) % 1, group = Math.floor(this.phase * 2);
    for (const l of LEGS) if (TRIPOD[l] === group) this.feet[l] = add(lerp(this.from[l], this.target(l, f).at, ease(t)), f.up, LIFT * Math.sin(Math.PI * t));
  }

  /** Extra steps for standing feet that sharp turns and corners have pulled out of place. */
  private relieve(dt: number, f: Frame, off: (l: Leg) => number): void {
    for (const l of LEGS) {
      if (this.hop[l] === 0) {
        if (this.lifted[l] || off(l) <= stride(f.speed) / 2 + STRAIN) continue;
        this.from[l] = this.feet[l];
        this.lifted[l] = true;
      }
      this.hop[l] = Math.min(1, this.hop[l] + dt / HOP_SECONDS);
      const t = this.hop[l], to = this.target(l, f);
      if (t < 1) this.feet[l] = add(lerp(this.from[l], to.at, ease(t)), f.up, LIFT * 0.7 * Math.sin(Math.PI * t));
      else { this.hop[l] = 0; this.down(l, to); }
    }
  }

  /** Where a foot in the air will come down: half a stride ahead of its resting place. */
  private target(l: Leg, f: Frame): Stand { return this.plant(this.rest(l, f, f.speed > 0.05 ? stride(f.speed) / 2 : 0), f); }

  private take(group: number): void { for (const l of LEGS) if (TRIPOD[l] === group) { this.from[l] = this.feet[l]; this.lifted[l] = true; this.hop[l] = 0; } }
  private land(group: number, f: Frame): void { for (const l of LEGS) if (TRIPOD[l] === group) this.down(l, this.target(l, f)); }
  private down(leg: Leg, { at, ground }: Stand): void { this.feet[leg] = at; this.lifted[leg] = false; this.touched.push({ leg, at, ground }); }
}

/** Sideways and vertical swing of an antenna, each about -1 to 1. Two unrelated rhythms, so it never stops. */
export function sweep(t: number, side: -1 | 1): { across: number; lift: number } {
  const w = t * 2.6 + side * 0.9;
  return { across: 0.65 * Math.sin(w * 1.3) + 0.35 * Math.sin(w * 3.1), lift: 0.6 * Math.sin(w * 1.7) + 0.4 * Math.cos(w * 2.9) };
}

export const FEEL_RANGE = 5;

/** What the antennae point at: the hinted source, or else the nearest food within range. */
export function feelTarget<T extends Vec3 & { left: number }>(at: Vec3, sources: readonly T[], hinted?: T): T | undefined {
  if (hinted && hinted.left > 0) return hinted;
  let best: T | undefined, d = FEEL_RANGE;
  for (const s of sources) { const k = len(sub(s, at)); if (s.left > 0 && k <= d) { best = s; d = k; } }
  return best;
}
