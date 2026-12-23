import type { FoodKind } from './config';

export const KINDS: readonly FoodKind[] = ['fruit', 'seed', 'meat'];
export const PILE = 60;
/** What an egg costs, and what the queen never touches. */
const EGG = { meat: 1, plants: 2 }, RESERVE = 2;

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
    this.remove(k);
    return k;
  }

  private remove(k: FoodKind): void { this.units.splice(this.units.lastIndexOf(k), 1); }

  /** Whether an egg can be paid without touching the last units. */
  get affords(): boolean { return this.count('meat') >= EGG.meat && this.total - this.count('meat') >= EGG.plants && this.total - EGG.meat - EGG.plants >= RESERVE; }

  /** Takes out what an egg costs: the meat, then piece by piece of fruit and seed the kind there is more of. */
  payEgg(): boolean {
    if (!this.affords) return false;
    for (let i = 0; i < EGG.meat; i++) this.remove('meat');
    for (let i = 0; i < EGG.plants; i++) this.remove(this.count('seed') > this.count('fruit') ? 'seed' : 'fruit');
    return true;
  }

  /** What lies on the pile. */
  get shown(): readonly FoodKind[] { return this.units.slice(0, PILE); }
}
