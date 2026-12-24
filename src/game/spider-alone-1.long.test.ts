import { it } from 'vitest';
import { expectNoWinAlone } from './boss.fixtures';

it.each([1, 2, 3, 4, 5])('alone it cannot be won, seed %i', (seed) => { expectNoWinAlone(seed); });
