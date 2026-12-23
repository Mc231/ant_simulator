import { expect, it } from 'vitest';
import { HomeField } from './flow';
import { grass, OPEN } from './fixtures';
import { Food } from './food';
import { Colony, type Nestmate } from './nestmates';
import { Rng } from './rng';
import { ScentField } from './scent';
import { Tick, type TickState } from './tick';
import { UP, vec } from './vec';

const home = new HomeField([]);
const world = (out: Partial<Nestmate>[] = []) => {
  const food = new Food(OPEN.sources), c = new Colony(home, new ScentField(), food, new Rng(1), undefined, { searching: 0, idle: 40 });
  c.ants.forEach((a) => { if (a.state !== 'unborn') Object.assign(a, { state: 'idle', x: 0, z: 0 }); }); out.forEach((o, i) => { Object.assign(c.ants[i], { state: 'searching' }, o); });
  return { c, food };
};
const tick = (id: number, x: number, z: number, state: TickState = 'crawling') => { const t = new Tick(id, grass(50, 50), { soil: () => 0, blocked: () => false }, new Food([])); Object.assign(t, { state, position: vec(x, 0.1, z), heading: vec(1, 0, 0), up: UP }); return t; };
const helping = (c: Colony) => c.ants.flatMap((a, i) => (a.state === 'helping' ? [i] : []));
const steps = (c: Colony, n: number) => { for (let i = 0; i < n; i++) c.step(); };

it('calls the six nearest free ones within 25', () => { const { c } = world([{ x: 24 }, { x: 26 }, { x: 3, carrying: 'seed' }, { x: 4, state: 'resting' }, { x: 5 }, { x: 6, state: 'lost' }, { x: 7, state: 'returning' }, { x: 8, state: 'following' }, { x: 9 }, { x: 10 }]); expect(c.alarm({ x: 0, z: 0 })).toBe(6); expect(helping(c)).toEqual([4, 5, 6, 7, 8, 9]); });
it('fills up to three from the nest', () => { const { c } = world([{ x: 41 }]); expect(c.alarm({ x: 40, z: 0 })).toBe(3); expect(helping(c)).toEqual([0, 1, 2]); expect(Math.hypot(c.ants[1].x, c.ants[1].z)).toBeCloseTo(4); });
it('replaces an older alarm', () => { const { c } = world(Array.from({ length: 10 }, (_, i) => ({ x: 10 + i }))); c.alarm({ x: 0, z: 0 }); c.alarm({ x: 30, z: 0 }); expect(helping(c)).toEqual([4, 5, 6, 7, 8, 9]); expect(c.ants[0].state).toBe('lost'); });
it('stops at the place, waits 3 s and goes', () => { const { c } = world([{ x: 20 }, { x: 21 }, { x: 22 }]); c.alarm({ x: 30, z: 0 }); steps(c, 60); expect(Math.hypot(c.ants[0].x - 30, c.ants[0].z)).toBeLessThanOrEqual(1); expect(helping(c)).toHaveLength(3); steps(c, 85); expect(helping(c)).toHaveLength(0); });
it('bites the nearest tick on the ground once a second, 4 from behind', () => {
  const { c } = world([{ x: 20 }]), t = tick(1, 30, 0), other = tick(2, 37, 0), high = tick(3, 29, 0, 'waiting'); c.enemies = [t, other, high]; c.ants.slice(1).forEach((a) => { a.state = 'resting'; a.time = -1e9; }); c.alarm({ x: 30, z: 0 }); steps(c, 49); expect(t.health).toBeLessThan(40); const h = t.health; steps(c, 30); expect(t.health).toBe(h - 4); expect(t.helped).toBe(true); expect([other.health, high.health]).toEqual([40, 40]);
});
it('ends after 20 s even in a fight', () => { const { c } = world([{ x: 29 }]), t = tick(1, 30, 0); c.enemies = [t]; c.alarm({ x: 30, z: 0 }); for (let i = 0; i < 598; i++) { t.health = 40; t.state = 'crawling'; c.step(); } expect(c.ants[0].state).toBe('helping'); steps(c, 2); expect(c.ants[0].state).toBe('lost'); });
it('dies at 0 health, drops its load and stays where it fell', () => { const { c, food } = world([{ x: 20, carrying: 'seed' }]); c.ants[0].health = 0; c.step(); expect(c.ants[0]).toMatchObject({ state: 'dead', body: true, x: 20, carrying: null }); expect(food.loose[0].kind).toBe('seed'); expect(c.alive).toBe(39); c.alarm({ x: 20, z: 0 }); expect(helping(c)).not.toContain(0); });
