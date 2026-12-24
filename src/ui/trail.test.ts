import { describe, expect, it } from 'vitest';
import { reached, STEPS, trailAcross, trailTo } from './trail';

const gaps = (p: { x: number; y: number }[]) => p.slice(1).map((q, i) => Math.hypot(q.x - p[i].x, q.y - p[i].y));

describe('the way of loading', () => {
  it('has 24 dots, of which as many are reached as files are there, never fewer than before (U16)', () => {
    let laid = 0; expect([0, 0.5, 0.4, 1].map((share) => (laid = reached(share, laid)))).toEqual([0, 12, 12, 24]);
    expect(reached(0.999, 0)).toBe(23); expect(reached(7, 0)).toBe(STEPS); expect(trailAcross()).toHaveLength(STEPS);
  });
  it('goes from left to right without two dots touching', () => { const d = trailAcross(); for (const g of gaps(d)) expect(g).toBeGreaterThan(12); expect(d.every((p, i) => !i || p.x > d[i - 1].x)).toBe(true); expect(Math.max(...d.map((p) => p.x + p.r))).toBeLessThan(396); });
});

describe('the trail to a choice', () => {
  it.each([22, 40, 70, 150, 330, 480])('over a height of %i stays beside the words, evenly but not like a ruler, and ends at the drop', (h) => {
    const { dots, drop } = trailTo(100, 100 + h), all = [...dots, drop];
    expect(dots.length).toBeGreaterThanOrEqual(h < 30 ? 1 : 2); expect(drop).toMatchObject({ x: 27, y: 100 + h }); expect(Math.abs(drop.turn)).toBeLessThan(35);
    // The words begin at 48, the window 90 to the left of them.
    for (const p of all) { expect(p.x).toBeGreaterThan(-8); expect(p.x).toBeLessThan(40); expect(p.y).toBeGreaterThan(97); expect(p.y).toBeLessThan(102 + h); }
    for (const g of gaps(dots)) { expect(g).toBeGreaterThan(8); expect(g).toBeLessThan(16); }
    // The drop is 9.5 long at its tail: no dot lies on it.
    expect(gaps(all).at(-1)).toBeGreaterThan(13);
    expect(new Set(dots.map((p) => p.r)).size).toBe(dots.length); expect(dots[0].strength).toBeLessThan(1);
  });
  it('is the same every time', () => { expect(trailTo(10, 200)).toEqual(trailTo(10, 200)); });
});
