import type { FoodKind } from './config';

export const KINDS: readonly FoodKind[] = ['fruit', 'seed', 'meat'];
export const PILE = 60;
/** What an egg costs, and what the queen never touches. */
const EGG = { meat: 1, plants: 2 }, RESERVE = 2;

export type Counts = Record<FoodKind, number>;
const START: readonly FoodKind[] = ['fruit', 'fruit', 'seed', 'seed', 'meat'];
const countOf = (units: readonly FoodKind[], k: FoodKind) => units.filter((u) => u === k).length;

/** A pile that fits the counts: what is too much of a kind goes from its end, gaps are filled with fruit, then seed, then meat. */
export function pileOf(counts: Counts, wanted: readonly FoodKind[]): FoodKind[] {
  const left = { ...counts }, pile = wanted.slice(0, PILE).filter((k) => left[k]-- > 0);
  for (const k of KINDS) for (let n = counts[k] - countOf(pile, k); n > 0 && pile.length < PILE; n--) pile.push(k);
  return pile;
}

/** The food store of the colony: how much there is of each kind, and how the visible pile is laid. */
export class Store {
  private counts: Counts;
  private pile: FoodKind[];

  constructor(counts?: Counts, pile: readonly FoodKind[] = START) {
    this.counts = counts ? { ...counts } : { fruit: countOf(START, 'fruit'), seed: countOf(START, 'seed'), meat: countOf(START, 'meat') };
    this.pile = pileOf(this.counts, pile);
  }

  get total(): number { return this.counts.fruit + this.counts.seed + this.counts.meat; }
  count(k: FoodKind): number { return this.counts[k]; }
  add(k: FoodKind): void {
    this.counts[k] = Math.min(Number.MAX_SAFE_INTEGER, this.counts[k] + 1);
    if (this.pile.length < PILE) this.pile.push(k);
  }

  /** Takes a unit of the kind there is most of; null if there is none. */
  take(): FoodKind | null {
    if (!this.total) return null;
    const k = KINDS.reduce((a, b) => (this.count(b) > this.count(a) ? b : a));
    this.remove(k);
    return k;
  }

  /** The newest of a kind goes first: what lies beyond the pile, then the last one on it, whose gap is filled up from beyond. */
  private remove(k: FoodKind): void {
    this.counts[k]--;
    if (this.counts[k] >= countOf(this.pile, k)) return;
    this.pile.splice(this.pile.lastIndexOf(k), 1);
    this.pile = pileOf(this.counts, this.pile);
  }

  /** Whether an egg can be paid without touching the last units. */
  get affords(): boolean { return this.count('meat') >= EGG.meat && this.count('fruit') + this.count('seed') >= EGG.plants && this.total - EGG.meat - EGG.plants >= RESERVE; }

  /** Takes out what an egg costs: the meat, then piece by piece of fruit and seed the kind there is more of. */
  payEgg(): boolean {
    if (!this.affords) return false;
    for (let i = 0; i < EGG.meat; i++) this.remove('meat');
    for (let i = 0; i < EGG.plants; i++) this.remove(this.count('seed') > this.count('fruit') ? 'seed' : 'fruit');
    return true;
  }

  /** What lies on the pile. */
  get shown(): readonly FoodKind[] { return this.pile; }
}
