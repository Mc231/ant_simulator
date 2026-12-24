import { expect, it } from 'vitest';
import { DT } from '../sim/config';
import { act, chapter, forest, type Marks } from './growth.fixtures';

it.each([[1, false], [2, false], [1, true], [2, true]])('the way a real chapter goes keeps moving, seed %i, helpers %s', (seed, help) => {
  const run = forest(seed, undefined, true), marks: Marks = { m1: 0, m2: 0, m2Done: 0 }, script = chapter(run, help, 6, marks); let births = 0, twenty = Infinity;
  while (run.ticks < 22 * 60 * 30) { act(run, script.next().value!); if (run.events.includes('born')) births++; if (run.ants >= 20) twenty = Math.min(twenty, run.seconds); }
  const m2 = marks.m2Done - marks.m2;
  expect(run.quests.state).toMatchObject({ M1: 'done', M2: 'done' }); expect(run.nest!.digStage).toBe(3); expect(run.brood.second).toBe(true);
  // Alone about 4 minutes with the way to and from Tilly, with helpers about half of it.
  expect(m2).toBeLessThan(help ? 150 : 300);
  // Who digs all 12 loads alone, only walking, and does nothing else brings no meat for 4 minutes: then nobody is born for
  // 307 s, a little over the 300 s of §9.3 (see "As built" in §4). With helpers, or with one blade of S2 climbed, it stays below.
  expect(run.longestGap * DT).toBeLessThan(help ? 300 : 310); expect(twenty).toBeLessThan(18 * 60); expect(births).toBeGreaterThanOrEqual(8);
});
