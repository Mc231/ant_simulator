import type { FoodKind } from './config';

export const KINDS: readonly FoodKind[] = ['fruit', 'seed', 'meat'];
export const PILE = 60;

/** The food store of the colony. */
export class Store {
  /** Every unit in the order it came in. */
  readonly units: FoodKind[] = ['fruit', 'fruit', 'seed', 'seed', 'meat'];

  get total(): number { return this.units.length; }
  count(k: FoodKind): number { return this.units.filter((u) => u === k).length; }
  add(k: FoodKind): void { this.units.push(k); }

  /** Takes a unit of the kind there is most of, the newest first; null if there is none. */
  take(): FoodKind | null {
    if (!this.units.length) return null;
    const k = KINDS.reduce((a, b) => (this.count(b) > this.count(a) ? b : a));
    this.units.splice(this.units.lastIndexOf(k), 1);
    return k;
  }

  /** What lies on the pile. */
  get shown(): readonly FoodKind[] { return this.units.slice(0, PILE); }
}
