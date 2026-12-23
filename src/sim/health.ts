import { DT } from './config';

const HEAL = 2, STARVE = 2, IMMUNE = Math.round(0.8 / DT);

export class Health {
  value = 100;
  private readonly immune = new Map<number, number>();
  get dead(): boolean { return this.value <= 0; }

  /** Steady damage. Once at 0 nothing brings the ant back. */
  lose(amount: number): void { this.value = this.value - amount < 1e-9 ? 0 : this.value - amount; }

  /** A single hit; the same enemy cannot land another for 0.8 s. */
  hit(amount: number, enemy: number): boolean {
    if ((this.immune.get(enemy) ?? 0) > 0) return false;
    this.immune.set(enemy, IMMUNE);
    this.lose(amount);
    return true;
  }

  /** One tick of starving, or of healing in the nest. */
  step(inside: boolean, starving: boolean): void {
    for (const [k, t] of this.immune) this.immune.set(k, t - 1);
    if (this.dead) return;
    if (starving) this.lose(STARVE * DT);
    else if (inside) this.value = Math.min(100, this.value + HEAL * DT);
  }
}
