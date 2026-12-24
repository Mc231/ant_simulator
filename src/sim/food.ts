import { DT, REACH, type FoodKind, type SourceDef } from './config';
import type { Rest } from './rest';
import { lerp, type Vec3 } from './vec';

export interface Source extends SourceDef { y: number; left: number; /** Ticks since it became empty. */ empty: number; /** Does not grow back. */ once?: boolean }
/** What mandibles can hold: food, or soil from digging, which is never food. */
export type Load = FoodKind | 'soil';
/** Something loose, at the place where it lies or will come to rest. */
export interface Loose extends Vec3 {
  id: number;
  /** On a floor of the nest, where nestmates leave it. */
  inside: boolean;
  /** Where it was let go, ticks since then, and how many the fall takes. */
  from: Vec3; time: number; flight: number;
}
/** A loose piece of food. */
export interface Piece extends Loose { kind: FoodKind }
export const landed = (p: Loose): boolean => p.time >= p.flight;

const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const BITE_SECONDS = 1;
const REFILL = Math.round(120 / DT), AWAY = 40;
export const MOST_LOOSE = 40;
const BITE_TICKS = Math.round(BITE_SECONDS / DT);
export const DIG_SECONDS = 1.5;
const DIG_TICKS = Math.round(DIG_SECONDS / DT);
/** Seconds in the air: at least, per cm, at most. How high the arc is, per cm across and down. */
const FLIGHT = { least: 0.2, each: 0.07, most: 1 }, ARC = { across: 0.35, down: 0.25 };

/** Where a piece is to be seen, for the picture. @param alpha part of the next tick that has passed */
export function flying(p: Loose, alpha = 0): Vec3 {
  if (landed(p)) return p;
  const t = Math.min(1, (p.time + alpha) / p.flight), at = lerp(p.from, p, t), high = ARC.across * Math.hypot(p.x - p.from.x, p.z - p.from.z) + ARC.down * Math.abs(p.y - p.from.y);
  return { ...at, y: at.y + 4 * high * t * (1 - t) };
}

/** Something that was let go at `p` and falls to its place. @param lies it is there already */
export function falling(p: Vec3, { at, inside }: Rest, id: number, lies = false): Loose {
  const far = dist(at, p), flight = lies ? 0 : Math.round(Math.min(FLIGHT.most, FLIGHT.least + FLIGHT.each * far) / DT);
  return { x: at.x, y: at.y, z: at.z, id, inside, from: { x: p.x, y: p.y, z: p.z }, time: 0, flight };
}
/** One tick of everything that falls. */
export const fall = (all: readonly Loose[]): void => { for (const l of all) if (!landed(l)) l.time++; };
/** The nearest in reach; of equally near ones the oldest. */
export function nearestOf<T extends Loose>(all: readonly T[], p: Vec3): T | undefined {
  let best: T | undefined, d = REACH;
  for (const l of all) { const k = dist(l, p); if (k < d || (k === d && !best)) { best = l; d = k; } }
  return best;
}
/** The floor has moved away below some of them: they fall on to where it is now. */
export function resettle(all: Loose[], moved: (p: Vec3) => boolean, rest: (p: Vec3, lying: readonly Vec3[]) => Rest): void {
  all.forEach((l, i) => {
    if (!moved(l)) return;
    const to = rest(l, all.filter((o) => o !== l));
    if (dist(to.at, l) > 0.02) all[i] = { ...l, ...falling(flying(l), to, l.id) };
  });
}

/** The food sources and the pieces the player has dropped. */
export class Food {
  readonly sources: Source[];
  readonly loose: Piece[] = [];
  private nextId = 0;

  /** @param heightOf height of the ground or branch at a source @param rest where a piece that is let go comes to rest */
  constructor(defs: SourceDef[], heightOf: (d: SourceDef) => number = () => 0, private readonly rest: (p: Vec3, lying: readonly Vec3[]) => Rest = (p) => ({ at: p, inside: false })) {
    this.sources = defs.map((d) => ({ ...d, y: heightOf(d), left: d.units, empty: 0 }));
  }

  /** A source that is there only once, such as a dead enemy. */
  add(d: SourceDef, y: number): Source {
    const s: Source = { ...d, y, left: d.units, empty: 0, once: true };
    this.sources.push(s);
    return s;
  }

  remove(s: Source): void { s.left = 0; this.sources.splice(this.sources.indexOf(s), 1); }

  /** Takes one unit if there is one. */
  take(s: Source): boolean {
    if (s.left <= 0) return false;
    s.left -= 1;
    return true;
  }

  /** Lets go of a piece, which falls to its place. @param lies it is there already */
  drop(p: Vec3, kind: FoodKind, lies = false): void {
    this.loose.push({ ...falling(p, this.rest(p, this.loose), this.nextId++, lies), kind });
    if (this.loose.length > MOST_LOOSE) this.loose.shift();
  }

  /** The floor has moved away below some pieces. */
  settle(moved: (p: Vec3) => boolean): void { resettle(this.loose, moved, this.rest); }

  /** Pieces fall; empty sources grow back while the player is away. */
  step(player: Vec3): void {
    fall(this.loose);
    for (const s of this.sources) {
      if (s.once) continue;
      if (s.left > 0) { s.empty = 0; continue; }
      if (++s.empty >= REFILL && Math.hypot(s.x - player.x, s.z - player.z) > AWAY) s.left = s.units;
    }
  }

  pieceNear(p: Vec3): Piece | undefined { return nearestOf(this.loose, p); }

  pickUp(piece: Piece): void { this.loose.splice(this.loose.indexOf(piece), 1); }

  sourceNear(p: Vec3): Source | undefined {
    return this.sources.filter((s) => s.left > 0 && dist(s, p) <= REACH).sort((a, b) => dist(a, p) - dist(b, p))[0];
  }
}

export type Prompt = 'take' | 'biting' | 'pickup' | 'dig' | 'digging' | null;
export interface HandsInput { bite: boolean; drop: boolean; moving: boolean }
/** What mandibles did in a tick. `refused`: there is nothing left to dig. */
export type Deed = 'bite' | 'pickup' | 'drop' | 'dig' | 'dump' | 'refused' | null;
/** The soil of room D as the mandibles need it. */
export interface Soil {
  readonly loose: readonly Loose[]; readonly wall: number;
  /** Whether one can dig from a place. */
  diggable(p: Vec3): boolean;
  /** Takes a load out of the wall, if there is one. */
  take(): boolean;
  pickUp(l: Loose): void;
  /** Puts a load down. @returns whether it is out of the way there and counts */
  putDown(p: Vec3): boolean;
}

/** What the player holds and is doing with its mandibles. */
export class Mandibles {
  carrying: Load | null = null;
  prompt: Prompt = null;
  did: Deed = null;
  private ticks = 0;
  private lasts = BITE_TICKS;
  private wasHeld = false;

  /** Of the bite or the load that is being worked on, 0 to 1. */
  get progress(): number { return this.ticks / this.lasts; }

  /** @param soil only while there is something to dig */
  step(food: Food, at: Vec3, input: HandsInput, soil: Soil | null = null): void {
    const pressed = input.bite && !this.wasHeld;
    this.wasHeld = input.bite;
    this.did = null;
    if (this.carrying) {
      if (input.drop) {
        if (this.carrying === 'soil') this.did = soil?.putDown(at) ? 'dump' : 'drop';
        else { food.drop(at, this.carrying); this.did = 'drop'; }
        this.carrying = null;
      }
      this.prompt = null;
      return;
    }
    if (!this.ticks) {
      const piece = food.pieceNear(at), clod = soil && nearestOf(soil.loose, at);
      if (piece ?? clod) {
        this.prompt = 'pickup';
        if (!pressed) return;
        if (clod && (!piece || dist(clod, at) < dist(piece, at))) { soil.pickUp(clod); this.carrying = 'soil'; } else { food.pickUp(piece!); this.carrying = piece!.kind; }
        this.prompt = null; this.did = 'pickup';
        return;
      }
    }
    const source = food.sourceNear(at), digs = !source && !!soil?.diggable(at);
    if (digs && !soil!.wall) { this.cancel(); this.prompt = null; if (pressed) this.did = 'refused'; return; }
    if ((!source && !digs) || !input.bite || input.moving) { this.cancel(); this.prompt = source ? 'take' : digs ? 'dig' : null; return; }
    this.prompt = digs ? 'digging' : 'biting';
    this.lasts = digs ? DIG_TICKS : BITE_TICKS;
    if (++this.ticks < this.lasts) return;
    this.cancel();
    this.prompt = null;
    if (digs) { if (soil!.take()) { this.carrying = 'soil'; this.did = 'dig'; } } else if (food.take(source!)) { this.carrying = source!.kind; this.did = 'bite'; }
  }

  cancel(): void { this.ticks = 0; }
  reset(): void { this.ticks = 0; this.carrying = null; this.prompt = null; }
}
