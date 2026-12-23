import { expect, it } from 'vitest';
import { FlatBody } from '../sim/fixtures';
import { NO_INPUT, Session } from './session';

const play = (seed: number) => {
  const r = new Session({ seed, body: new FlatBody(17, -23) });
  for (let i = 0; i < 18000; i++) r.tick({ ...NO_INPUT, bite: i < 40, scent: i > 40 && i < 400, move: i > 40 && Math.hypot(r.body.position.x, r.body.position.z) > 3 ? { x: -17, y: 0, z: 23 } : NO_INPUT.move });
  return r.hash();
};
it('replays identically for the same seed and inputs, and differs for another seed', () => {
  const a = play(1); expect(play(1)).toBe(a); expect(play(2)).not.toBe(a);
});
