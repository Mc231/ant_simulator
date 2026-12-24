import { expect, it } from 'vitest';
import { allWays, judge } from './nest-way.fixtures';

it.each([['along', 0], ['along', 3], ['away', 0], ['away', 3], ['orsa', 0], ['orsa', 3]] as const)('the key ahead alone leads there, sprinting: %s, room D at stage %i (W3)', (kind, stage) => {
  const { ways, lost, factor, over, most, hangs } = judge(allWays(kind, true, stage));
  console.log(`[nest-way] sprint ${kind} ${stage}: ${ways} ways, ${ways - lost.length} arrived, factor ${factor.toFixed(2)}, upside down ${(over * 100).toFixed(1)}% (at most ${most.toFixed(2)} s), hangs ${hangs.toFixed(2)} s`);
  expect(ways).toBe({ along: 60, away: 25, orsa: 20 }[kind]); expect(lost).toEqual([]); expect(factor).toBeLessThanOrEqual(1.5); expect(over).toBeLessThanOrEqual(0.05); expect(most).toBeLessThan(0.5); expect(hangs).toBeLessThanOrEqual(2);
});
