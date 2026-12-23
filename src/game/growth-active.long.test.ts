import { it } from 'vitest';
import { expectGrowth } from './growth.fixtures';

it.each([1, 2, 3])('10 pieces of meat in 4 minutes give about 1 ant a minute with 4 places and twice as many with 10, seed %i', (seed) => { expectGrowth(seed, 10, [0.9, 2]); });
