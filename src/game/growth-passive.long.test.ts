import { expect, it } from 'vitest';
import { grow } from './growth.fixtures';

// Each colony is a test of its own, so that one that waits for a busy computer does not use up the time of the other.
it.each([1, 2])('a colony whose player brings nothing neither grows nor dies out in 40 minutes, seed %i', (seed) => {
  const g = grow(seed, 0, true, 40);
  // What lies in the store at the start pays for one egg.
  expect(g.births).toHaveLength(1); expect(Math.max(...g.ants)).toBe(14); expect(g.ants.at(-1)).toBeGreaterThanOrEqual(10); expect(g.run.store.total).toBeLessThanOrEqual(2);
});
