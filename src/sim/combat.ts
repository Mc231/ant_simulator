import { DT } from './config';
import type { Struck } from './tick';
import { add, dot, len, norm, sub, type Vec3 } from './vec';

const secs = (s: number) => Math.round(s / DT);
const BITE_REACH = 1, BITE_ANGLE = Math.cos(Math.PI / 3), LANDS = 8, NEXT = 14, DAMAGE = 8;
const SPRAY_REACH = 4, SPRAY_ANGLE = (12 * Math.PI) / 180, SPRAY_DAMAGE = 12, SPRAY_GAP = secs(0.5), REFILL = secs(12), INSIDE = 6;
export const TANK = 3;
export type Clear = (from: Vec3, to: Vec3) => boolean;

/** A ball of an enemy's body; what is small is a point. */
export interface Part { at: Vec3; radius: number }
/** Something that can be bitten and sprayed. */
export interface Target {
  /** Whether it can be attacked now. */
  readonly open: boolean;
  readonly parts: readonly Part[];
  /** @param from where the attacker's mandibles are */
  bitten(from: Vec3, damage: number, byNestmate?: boolean): Struck;
  /** @param part which of its parts the acid hits */
  sprayed(damage: number, part: number): void;
}
/** How far a place is from the surface of a part; 0 inside it. */
const gapTo = (p: Part, from: Vec3) => Math.max(0, len(sub(p.at, from)) - p.radius);
/** The point of a part that is nearest to a place. */
const nearest = (p: Part, from: Vec3): Vec3 => { const d = sub(p.at, from), l = len(d); return l > p.radius ? add(from, d, 1 - p.radius / l) : from; };

export const headOf = (position: Vec3, heading: Vec3): Vec3 => add(position, heading, 0.4);

/** The enemy in front of the mandibles, measured to its nearest point. */
export function targetOf<T extends Target>(targets: readonly T[], head: Vec3, heading: Vec3, clear: Clear): T | null {
  let best: T | null = null, least = Infinity;
  for (const t of targets) {
    if (!t.open) continue;
    for (const part of t.parts) {
      const l = gapTo(part, head), at = nearest(part, head);
      if (l > BITE_REACH || l >= least || (l > 1e-6 && dot(norm(sub(at, head)), heading) < BITE_ANGLE) || !clear(head, at)) continue;
      best = t; least = l;
    }
  }
  return best;
}

/** Which part of an enemy a spray hits: of those straight in its way the nearest, else the one that it misses by the least. @returns -1 for none */
function sprayedPart(t: Target, head: Vec3, aim: Vec3, clear: Clear): number {
  let best = -1, miss = Infinity, least = Infinity;
  t.parts.forEach((part, i) => {
    const l = gapTo(part, head), d = sub(part.at, head), far = len(d);
    const off = l > 0 ? Math.max(0, Math.acos(Math.max(-1, Math.min(1, dot(norm(d), aim)))) - Math.asin(part.radius / far)) : 0;
    if (l > SPRAY_REACH || off > SPRAY_ANGLE + 1e-9 || off > miss || (off === miss && l >= least) || !clear(head, nearest(part, head))) return;
    best = i; miss = off; least = l;
  });
  return best;
}

/** The player's weapons: mandibles and acid. */
export class Combat {
  sprays = TANK;
  /** Result of the last bite that landed, until the next tick. */
  struck: Struck = null;
  /** Who was bitten in it. */
  victim: Target | null = null;
  private bite = 0;
  private gap = 0;
  private filling = 0;

  /** A bite is on its way. */
  get biting(): boolean { return this.bite > 0 && this.bite <= LANDS; }
  /** From the start of a bite until the next can begin. */
  get busy(): boolean { return this.bite > 0; }
  cancel(): void { this.bite = 0; }

  stepBite(held: boolean, targets: readonly Target[], head: Vec3, heading: Vec3, clear: Clear): void {
    this.struck = null;
    if (this.bite && ++this.bite > NEXT) this.bite = 0;
    if (!this.bite && held && targetOf(targets, head, heading, clear)) this.bite = 1;
    if (this.bite === LANDS + 1) { this.victim = targetOf(targets, head, heading, clear); this.struck = this.victim?.bitten(head, DAMAGE) ?? null; }
  }

  /** @param pressed the key went down in this tick @returns whether acid was sprayed */
  stepAcid(pressed: boolean, inside: boolean, targets: readonly Target[], head: Vec3, aim: Vec3, clear: Clear): boolean {
    if (this.gap > 0) this.gap--;
    if (this.sprays < TANK && (this.filling += inside ? INSIDE : 1) >= REFILL) { this.sprays++; this.filling = 0; }
    if (!pressed || this.gap > 0 || this.sprays <= 0) return false;
    this.sprays--;
    this.gap = SPRAY_GAP;
    for (const t of targets) { const part = t.open ? sprayedPart(t, head, aim, clear) : -1; if (part >= 0) t.sprayed(SPRAY_DAMAGE, part); }
    return true;
  }
}
