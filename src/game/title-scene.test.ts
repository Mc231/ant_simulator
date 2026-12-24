import { describe, expect, it } from 'vitest';
import { DT, LAYOUT } from '../sim/config';
import type { Nestmate } from '../sim/nestmates';
import { company } from './company.fixtures';
import { BARK } from './people';
import { extras, GAP, LANES, SISTER, troupe, walkersOf } from './title-scene';

const PLACES = 60, at = (time: number, ants: number, list = troupe(PLACES)): Nestmate[] => { extras(time, ants, list); return list; };
const walks = (list: Nestmate[]) => list.slice(1).filter((a) => a.state !== 'unborn'), far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('behind the main menu (U2)', () => {
  it('walks a number that shows how large the colony is', () => { expect([0, 1, 17, 18, 21, 22, 38, 40, 60].map(walkersOf)).toEqual([4, 4, 4, 5, 5, 6, 10, 10, 10]); });
  it('no more than that are seen, and the large one stands and is not among them', () => {
    for (const ants of [0, 18, 60]) { let most = 0; const seen = new Set<number>(); for (let t = 0; t < 120; t += 0.1) { const l = at(t, ants); expect(l).toHaveLength(PLACES); expect(l[0]).toMatchObject({ state: 'searching', x: SISTER.x, z: SISTER.z, heading: 0, carrying: null }); most = Math.max(most, walks(l).length); l.forEach((a, i) => { if (i && a.state !== 'unborn') seen.add(i); }); } expect(most).toBeLessThanOrEqual(walkersOf(ants)); expect(most).toBeGreaterThan(walkersOf(ants) / 2); expect(seen.size).toBe(walkersOf(ants)); }
  });
  it('out with empty jaws, home with a piece', () => { for (let t = 0; t < 60; t += 0.5) for (const a of walks(at(t, 60))) expect([a.state, a.carrying]).toEqual(a.state === 'returning' ? ['returning', 'fruit'] : ['searching', null]); });
  it('the same time gives the same places', () => { const l = troupe(PLACES); at(3, 60, l); at(99, 60, l); expect(walks(at(41.3, 60, l))).toEqual(walks(at(41.3, 60))); });
  it('nobody jumps, turns on the spot or comes too near', () => {
    for (const ants of [0, 24, 60]) {
      let was = at(0, ants).map((a) => ({ ...a })), least = 99, passes = 99;
      for (let i = 1; i < 60 * 30; i++) {
        const now = at(i * DT, ants), all = walks(now);
        now.forEach((a, k) => { const b = was[k]; if (k && a.state !== 'unborn' && a.state === b.state) { const d = far(a, b); expect(d).toBeLessThan(0.125); expect(Math.abs(Math.sin((a.heading - b.heading) / 2))).toBeLessThan(0.07); if (d > 0.02) expect(((a.x - b.x) * Math.cos(a.heading) + (a.z - b.z) * Math.sin(a.heading)) / d).toBeGreaterThan(0.97); } });
        for (const a of all) {
          expect(far(a, SISTER)).toBeGreaterThan(1); expect(far(a, BARK)).toBeGreaterThan(0.5); for (const o of LAYOUT.obstacles) expect(far(a, o) - o.r).toBeGreaterThan(0.5);
          for (const b of all) if (a !== b) { if (a.state === b.state) least = Math.min(least, far(a, b)); else passes = Math.min(passes, far(a, b)); }
        }
        was = now.map((a) => ({ ...a }));
      }
      expect(least).toBeGreaterThan(GAP * 0.9); expect(passes).toBeGreaterThan(LANES * 0.7);
    }
  });
  it('leaves the colony alone', () => { const { run } = company(), before = JSON.stringify([run.ticks, run.colony.ants, run.store.total, run.seconds]), l = troupe(run.colony.ants.length); for (let t = 0; t < 60; t += DT) extras(t, run.ants, l); expect(l).toHaveLength(run.colony.ants.length); expect(JSON.stringify([run.ticks, run.colony.ants, run.store.total, run.seconds])).toBe(before); });
});
