import { expect, it } from 'vitest';
import { DT } from '../sim/config';
import { act, course, forest, type Course } from './growth.fixtures';

it.each([1, 2, 3])('from the first second to the end of M3 with a player who fetches Nettle too, seed %i', (seed) => {
  const run = forest(seed, undefined, true), marks: Course = { m1: 0, m2: 0, m2Done: 0, s1: 0, fetched: 0, m3: 0 }; let deaths = 0;
  for (const a of course(run, marks)) { act(run, a); if (run.events.includes('die')) deaths++; if (run.ticks > 40 * 60 * 30) break; }
  console.log(`[course] seed ${seed}: ${Object.entries(marks).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ')}; longest gap ${(run.longestGap * DT).toFixed(0)}, deaths ${deaths}, ants ${run.ants}`);
  expect(run.quests.state).toMatchObject({ M1: 'done', M2: 'done', S1: 'done', M3: 'done', M4: 'closed' }); expect(run.colony.called).toBe(8); expect(run.nettle.errand).toBe('with');
  expect(run.longestGap * DT).toBeLessThan(300); expect(deaths).toBe(0); expect(marks.m3).toBeLessThan(25 * 60);
});
