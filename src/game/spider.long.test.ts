import { expect, it } from 'vitest';
import { battle, STYLES, told } from './boss.fixtures';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
/** Q10: whoever does what Old Bark says wins, with most of the twelve. */
it.each([false, true])('together, Nettle there: %s', (nettle) => {
  for (const seed of SEEDS) { const f = battle(seed, STYLES.together, { nettle }); console.log(`[boss] together, seed ${seed}: ${told(f)}`); expect(f.won).toBe(true); expect(f.s).toBeGreaterThanOrEqual(45); expect(f.s).toBeLessThanOrEqual(180); expect(f.alive).toBeGreaterThanOrEqual(6); }
});
it('careless: whoever stands before it dies', () => { for (const seed of SEEDS) { const f = battle(seed, STYLES.careless); console.log(`[boss] careless, seed ${seed}: ${told(f)}`); expect(f.died).toBe(true); expect(f.won).toBe(false); } });
