import { DT, REACH, type FoodKind, type SourceDef } from './config';
import type { Rest } from './rest';
import { lerp, type Vec3 } from './vec';

export interface Source extends SourceDef { y: number; left: number; /** Ticks since it became empty. */ empty: number; /** Does not grow back. */ once?: boolean }
/** A loose piece, at the place where it lies or will come to rest. */
export interface Piece extends Vec3 {
  id: number; kind: FoodKind;
  /** On a floor of the nest, where nestmates leave it. */
  inside: boolean;
  /** Where it was let go, ticks since then, and how many the fall takes. */
  from: Vec3; time: number; flight: number;
}
export const landed = (p: Piece): boolean => p.time >= p.flight;

const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const BITE_SECONDS = 1;
const REFILL = Math.round(120 / DT), AWAY = 40;
export const MOST_LOOSE = 40;
const BITE_TICKS = Math.round(BITE_SECONDS / DT);
/** Seconds in the air: at least, per cm, at most. How high the arc is, per cm across and down. */
const FLIGHT = { least: 0.2, each: 0.07, most: 1 }, ARC = { across: 0.35, down: 0.25 };

/** Where a piece is to be seen, for the picture. @param alpha part of the next tick that has passed */
export function flying(p: Piece, alpha = 0): Vec3 {
  if (landed(p)) return p;
  const t = Math.min(1, (p.time + alpha) / p.flight), at = lerp(p.from, p, t), high = ARC.across * Math.hypot(p.x - p.from.x, p.z - p.from.z) + ARC.down * Math.abs(p.y - p.from.y);
  return { ...at, y: at.y + 4 * high * t * (1 - t) };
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
    const { at, inside } = this.rest(p, this.loose), far = Math.hypot(at.x - p.x, at.y - p.y, at.z - p.z);
    const flight = lies ? 0 : Math.round(Math.min(FLIGHT.most, FLIGHT.least + FLIGHT.each * far) / DT);
    this.loose.push({ x: at.x, y: at.y, z: at.z, id: this.nextId++, kind, inside, from: { x: p.x, y: p.y, z: p.z }, time: 0, flight });
    if (this.loose.length > MOST_LOOSE) this.loose.shift();
  }

  /** Pieces fall; empty sources grow back while the player is away. */
  step(player: Vec3): void {
    for (const l of this.loose) if (!landed(l)) l.time++;
    for (const s of this.sources) {
      if (s.once) continue;
      if (s.left > 0) { s.empty = 0; continue; }
      if (++s.empty >= REFILL && Math.hypot(s.x - player.x, s.z - player.z) > AWAY) s.left = s.units;
    }
  }

  /** The nearest loose piece in reach; of equally near ones the oldest. */
  pieceNear(p: Vec3): Piece | undefined {
    let best: Piece | undefined, d = REACH;
    for (const l of this.loose) { const k = dist(l, p); if (k < d || (k === d && !best)) { best = l; d = k; } }
    return best;
  }

  pickUp(piece: Piece): void { this.loose.splice(this.loose.indexOf(piece), 1); }

  sourceNear(p: Vec3): Source | undefined {
    return this.sources.filter((s) => s.left > 0 && dist(s, p) <= REACH).sort((a, b) => dist(a, p) - dist(b, p))[0];
  }
}

export type Prompt = 'take' | 'biting' | 'pickup' | null;
export interface HandsInput { bite: boolean; drop: boolean; moving: boolean }

/** What the player holds and is doing with its mandibles. */
export class Mandibles {
  carrying: FoodKind | null = null;
  prompt: Prompt = null;
  private ticks = 0;
  private wasHeld = false;

  get progress(): number { return this.ticks / BITE_TICKS; }

  step(food: Food, at: Vec3, input: HandsInput): void {
    const pressed = input.bite && !this.wasHeld;
    this.wasHeld = input.bite;
    if (this.carrying) {
      if (input.drop) { food.drop(at, this.carrying); this.carrying = null; }
      this.prompt = null;
      return;
    }
    const piece = this.ticks ? undefined : food.pieceNear(at);
    if (piece) {
      this.prompt = 'pickup';
      if (pressed) { food.pickUp(piece); this.carrying = piece.kind; this.prompt = null; }
      return;
    }
    const source = food.sourceNear(at);
    if (!source || !input.bite || input.moving) { this.cancel(); this.prompt = source ? 'take' : null; return; }
    this.prompt = 'biting';
    if (++this.ticks < BITE_TICKS) return;
    this.cancel();
    this.carrying = food.take(source) ? source.kind : null;
    this.prompt = null;
  }

  cancel(): void { this.ticks = 0; }
  reset(): void { this.ticks = 0; this.carrying = null; this.prompt = null; }
}
