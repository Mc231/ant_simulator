import { expect, it } from 'vitest';
import { grow } from './growth.fixtures';

it('a colony whose player brings nothing neither grows nor dies out in 40 minutes', () => {
  for (const seed of [1, 2]) {
    const g = grow(seed, 0, true, 40);
    // What lies in the store at the start pays for one egg.
    expect(g.births).toHaveLength(1); expect(Math.max(...g.ants)).toBe(14); expect(g.ants.at(-1)).toBeGreaterThanOrEqual(10); expect(g.run.store.total).toBeLessThanOrEqual(2);
  }
});
