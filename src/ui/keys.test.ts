import { expect, it } from 'vitest';
import { Fresh } from './keys';

const down = (code: string, repeat = false) => ({ type: 'keydown', code, repeat }), up = (code: string) => ({ type: 'keyup', code, repeat: false });

it('takes no key that was already held: neither its repeats nor its release', () => { const f = new Fresh(); expect([down('Space', true), down('Space', true), up('Space')].map((e) => f.takes(e))).toEqual([false, false, false]); });
it('takes the same key once it is pressed anew, with its repeats and its release', () => { const f = new Fresh(); f.takes(down('ArrowUp', true)); f.takes(up('ArrowUp')); expect([down('ArrowUp'), down('ArrowUp', true), up('ArrowUp'), up('ArrowUp')].map((e) => f.takes(e))).toEqual([true, true, true, false]); });
it('forgets with every page', () => { const f = new Fresh(); f.takes(down('Enter')); f.takes(down('Space')); f.forget(); expect([down('Enter', true), up('Space'), down('Space')].map((e) => f.takes(e))).toEqual([false, false, true]); });
