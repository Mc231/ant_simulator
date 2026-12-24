import { expect, it } from 'vitest';
import { battle, STYLES, type Fought } from './boss.fixtures';

const share = (all: Fought[]) => all.filter((f) => f.won).length / all.length, seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
/** Not part of the criteria: who reacts late and forgets things wins too, and a beginner more often than not, so that the second try is enough. */
it('an average player wins, a beginner in most fights', () => {
  const average = seeds(10).map((s) => battle(s, STYLES.average)), novice = seeds(20).map((s) => battle(s, STYLES.novice)); console.log(`[boss] average won ${share(average)}, beginner ${share(novice)}`);
  expect(share(average)).toBeGreaterThanOrEqual(0.8); expect(share(novice)).toBeGreaterThanOrEqual(0.5); expect(share(novice)).toBeLessThan(1);
});
