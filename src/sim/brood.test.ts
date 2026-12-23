import { describe, expect, it } from 'vitest';
import { Brood } from './brood';
import { Nest } from './nest';
import { Store } from './store';
import { len, sub, vec } from './vec';

const nest = new Nest(2);
const make = (laying = true, food = 60) => { const store = new Store(); for (let i = 0; i < food; i++) store.add((['meat', 'fruit', 'seed'] as const)[i % 3]); return { store, brood: new Brood(nest, store, laying) }; };
const yes = () => true, no = () => false;
const steps = (b: Brood, n: number, ants = 13, birth = yes) => { const seen: string[] = []; for (let i = 0; i < n; i++) { b.step(ants, birth); seen.push(...b.events.map((e) => `${e.kind} ${e.id} ${e.stage}`)); } return seen; };

describe('laying', () => {
  it('lays every 15 s while a place is free, and pays each time', () => {
    const { brood, store } = make(); expect(steps(brood, 449)).toEqual([]); expect(steps(brood, 1)).toEqual(['laid 0 egg']); expect(store.total).toBe(62);
    steps(brood, 1350); expect(brood.young).toHaveLength(4); steps(brood, 900); expect(brood.young).toHaveLength(4); expect(store.total).toBe(53);
  });
  it('lays as soon as food comes when the 15 s are over', () => { const { brood, store } = make(true, 0); store.payEgg(); steps(brood, 900); expect(brood.young).toHaveLength(0); store.add('meat'); store.add('seed'); store.add('seed'); expect(steps(brood, 1)).toEqual(['laid 0 egg']); expect(store.total).toBe(2); });
  it('stops at 60 ants and brood together', () => { const { brood } = make(); steps(brood, 2000, 60); expect(brood.young).toHaveLength(0); steps(brood, 2000, 58); expect(brood.young).toHaveLength(2); });
  it('lays nothing for food until it is switched on, and then waits 15 s', () => { const { brood } = make(false); steps(brood, 2000); expect(brood.young).toHaveLength(0); brood.laying = true; steps(brood, 449); expect(brood.young).toHaveLength(0); steps(brood, 1); expect(brood.young).toHaveLength(1); });
  it('has 6 more places once the second nursery is ready', () => { const { brood } = make(false); expect(brood.layFree(9, 13)).toBe(4); brood.second = true; expect(brood.layFree(9, 13)).toBe(6); expect(brood.young.map((y) => y.place)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); });
});

describe('growing up', () => {
  it('is an egg for 60 s, a larva for 120 and a cocoon for 60', () => {
    const { brood } = make(false); brood.layFree(1, 13); const y = brood.young[0]; steps(brood, 900); expect(y).toMatchObject({ stage: 'egg', progress: 0.5 }); expect(steps(brood, 899)).toEqual([]); expect(steps(brood, 1)).toEqual(['hatched 0 larva']); expect(y.progress).toBe(0);
    expect(steps(brood, 3600)).toEqual(['hatched 0 cocoon']); expect(steps(brood, 1799)).toEqual([]); expect(steps(brood, 1)).toEqual(['born 0 cocoon']); expect(brood.young).toHaveLength(0);
  });
  it('waits in the cocoon while no ant can be added, and gives its place back after', () => {
    const { brood } = make(false); brood.layFree(2, 13); steps(brood, 7300, 13, no); expect(brood.young.map((y) => [y.stage, y.progress])).toEqual([['cocoon', 1], ['cocoon', 1]]);
    let free = 1; expect(steps(brood, 1, 13, () => free-- > 0)).toEqual(['born 0 cocoon']); brood.layFree(1, 13); expect(brood.young.map((y) => y.place)).toEqual([1, 0]);
  });
  it('hatches the oldest at once when it is needed', () => { const { brood } = make(false); expect(brood.hatchOldest()).toBe(false); brood.layFree(2, 1); expect(brood.hatchOldest()).toBe(true); expect(brood.young.map((y) => y.id)).toEqual([1]); expect(brood.events.at(-1)?.kind).toBe('born'); });
});

describe('safety net', () => {
  const poor = (laying = true) => { const m = make(laying, 0); m.store.payEgg(); return m; };
  it('gives a free egg after 30 s to fewer than 5 ants without brood and food, also before the quest', () => {
    for (const laying of [true, false]) { const { brood, store } = poor(laying); steps(brood, 899, 4); expect(brood.young).toHaveLength(0); expect(steps(brood, 1, 4)).toEqual(['laid 0 egg']); expect(store.total).toBe(2); steps(brood, 1800, 4); expect(brood.young).toHaveLength(1); }
  });
  it('does not work with 5 ants or with food, and begins anew each time', () => {
    const a = poor().brood; steps(a, 2000, 5); expect(a.young).toHaveLength(0); steps(a, 800, 4); steps(a, 1, 5); steps(a, 800, 4); expect(a.young).toHaveLength(0);
    const b = make(false).brood; steps(b, 2000, 1); expect(b.young).toHaveLength(0);
  });
});

it('lies on the floor, 0.5 to 0.9 apart, clear of the middle and of the tunnels', () => {
  const { places } = make().brood; expect(places).toHaveLength(10); expect(make().brood.places).toEqual(places);
  const rooms = [['N', places.slice(0, 4), undefined], ['D', places.slice(4), vec(3, 1.6, 2.8)]] as const;
  for (const [room, of, half] of rooms) of.forEach((p) => {
    const c = nest.at(room), next = Math.min(...of.filter((q) => q !== p).map((q) => len(sub(p, q))));
    expect(next).toBeGreaterThanOrEqual(0.5); expect(next).toBeLessThanOrEqual(0.9); expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThan(1); expect(p.y).toBeLessThan(c.y - 1);
    for (const m of nest.mouths(room, half)) expect(len(sub(m[0], p))).toBeGreaterThan(2);
    if (room === 'N') expect(nest.distance(p)).toBeCloseTo(0, 3);
  });
});
