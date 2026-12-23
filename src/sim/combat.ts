import { DT } from './config';
import type { Struck, Tick } from './tick';
import { add, dot, len, norm, sub, type Vec3 } from './vec';

const secs = (s: number) => Math.round(s / DT);
const BITE_REACH = 1, BITE_ANGLE = Math.cos(Math.PI / 3), LANDS = 8, NEXT = 14, DAMAGE = 8;
const SPRAY_REACH = 4, SPRAY_ANGLE = Math.cos((12 * Math.PI) / 180), SPRAY_DAMAGE = 12, SPRAY_GAP = secs(0.5), REFILL = secs(12), INSIDE = 6;
export const TANK = 3;
export type Clear = (from: Vec3, to: Vec3) => boolean;

export const headOf = (position: Vec3, heading: Vec3): Vec3 => add(position, heading, 0.4);

/** The enemy in front of the mandibles. */
export function targetOf(ticks: readonly Tick[], head: Vec3, heading: Vec3, clear: Clear): Tick | null {
  let best: Tick | null = null, least = Infinity;
  for (const t of ticks) {
    const d = sub(t.position, head), l = len(d);
    if (!t.open || l > BITE_REACH || l >= least || (l > 1e-6 && dot(norm(d), heading) < BITE_ANGLE) || !clear(head, t.position)) continue;
    best = t; least = l;
  }
  return best;
}

/** The player's weapons: mandibles and acid. */
export class Combat {
  sprays = TANK;
  /** Result of the last bite that landed, until the next tick. */
  struck: Struck = null;
  private bite = 0;
  private gap = 0;
  private filling = 0;

  /** A bite is on its way. */
  get biting(): boolean { return this.bite > 0 && this.bite <= LANDS; }
  /** From the start of a bite until the next can begin. */
  get busy(): boolean { return this.bite > 0; }
  cancel(): void { this.bite = 0; }

  stepBite(held: boolean, ticks: readonly Tick[], head: Vec3, heading: Vec3, clear: Clear): void {
    this.struck = null;
    if (this.bite && ++this.bite > NEXT) this.bite = 0;
    if (!this.bite && held && targetOf(ticks, head, heading, clear)) this.bite = 1;
    if (this.bite === LANDS + 1) this.struck = targetOf(ticks, head, heading, clear)?.bitten(head, DAMAGE) ?? null;
  }

  /** @param pressed the key went down in this tick @returns whether acid was sprayed */
  stepAcid(pressed: boolean, inside: boolean, ticks: readonly Tick[], head: Vec3, aim: Vec3, clear: Clear): boolean {
    if (this.gap > 0) this.gap--;
    if (this.sprays < TANK && (this.filling += inside ? INSIDE : 1) >= REFILL) { this.sprays++; this.filling = 0; }
    if (!pressed || this.gap > 0 || this.sprays <= 0) return false;
    this.sprays--;
    this.gap = SPRAY_GAP;
    for (const t of ticks) {
      const d = sub(t.position, head);
      if (t.open && len(d) <= SPRAY_REACH && dot(norm(d), aim) >= SPRAY_ANGLE && clear(head, t.position)) t.sprayed(SPRAY_DAMAGE);
    }
    return true;
  }
}
