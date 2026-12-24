import { it } from 'vitest';
import { expectNoWinAlone } from './boss.fixtures';

it.each([6, 7, 8, 9, 10])('alone it cannot be won, seed %i', (seed) => { expectNoWinAlone(seed); });
