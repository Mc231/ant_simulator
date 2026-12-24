import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Arrivals, FILES } from './files';
import { reached, STEPS } from './trail';

/** Heights of the ground are fetched past three.js; one scan is for the look tests only; the font comes with the style sheet. */
const ELSEWHERE = /Displacement\.jpg$|brown_mud_leaves_01|\.ttf$|OFL\.txt$/;

describe('files of the game', () => {
  it('knows each of them once', () => {
    const lock = JSON.parse(readFileSync('tools/assets/lock.json', 'utf8')) as { path: string }[], there = [...readdirSync('public').filter((f) => f.endsWith('.glb')).map((f) => `/${f}`), ...lock.map((f) => `/assets/${f.path}`).filter((f) => !ELSEWHERE.test(f))];
    expect([...FILES].sort()).toEqual(there.sort()); expect(new Set(FILES).size).toBe(FILES.length);
  });
  it('never fills the way of loading before the end, never goes back, and lacks a dot for a missing file', () => {
    for (const order of [[...FILES], [...FILES].reverse()]) {
      const files = new Arrivals(); let laid = 0, before = 0;
      order.forEach((f, i) => { const share = files.add(f); expect(share).toBeCloseTo((i + 1) / (FILES.length + 1)); laid = reached(share, laid); expect(laid).toBeGreaterThanOrEqual(before); expect(laid).toBeLessThanOrEqual(i < FILES.length - 1 ? STEPS - 2 : STEPS - 1); before = laid; });
      expect(laid).toBe(STEPS - 1); expect(reached(1, laid)).toBe(STEPS);
    }
  });
  it('counts a file once, and none that it does not know', () => { const files = new Arrivals(), one = files.add('/ant.glb'); expect(one).toBeGreaterThan(0); expect(files.add('/ant.glb')).toBe(one); expect(files.add('blob:http://localhost/1')).toBe(one); });
});
