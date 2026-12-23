import { describe, expect, it } from 'vitest';
import { cellOf, DT, LAYOUT, type Layout } from './config';
import { HomeField } from './flow';
import { Food } from './food';
import { Colony, type Nestmate } from './nestmates';
import { Rng } from './rng';
import { ScentField } from './scent';
import { OPEN } from './fixtures';

/** The numbers of the forager spec, which most of these tests were written for. */
const FORTY = { searching: 10, idle: 30 };
const homes = new Map<Layout, HomeField>();
const homeOf = (l: Layout) => homes.get(l) ?? homes.set(l, new HomeField(l.obstacles)).get(l)!;
const world = (layout: Layout = OPEN, seed = 1, home = homeOf(layout)) => {
  const scent = new ScentField(), food = new Food(layout.sources);
  return { home, scent, food, colony: new Colony(home, scent, food, new Rng(seed), undefined, FORTY) };
};
const trail = (s: ScentField, x0: number, x1: number, v = 1, z = 0.5) => { for (let x = x0; x <= x1; x++) s.cells[cellOf(x + 0.5, z)] = v; };
/** One ant alone, with everyone else kept in the nest. */
const solo = (w: ReturnType<typeof world>, over: Partial<Nestmate>) => {
  w.colony.ants.forEach((a) => { a.state = 'resting'; a.time = -1e9; });
  return Object.assign(w.colony.ants[0], { time: 0, noScent: 0, x: 10, z: 0.5, heading: 0, carrying: null }, over) as Nestmate;
};
const steps = (w: ReturnType<typeof world>, n: number) => { for (let i = 0; i < n; i++) w.colony.step(); };
/** Runs until the ant leaves a state; fails instead of hanging when it never does. */
const leave = (w: ReturnType<typeof world>, a: Nestmate, state: Nestmate['state']) => {
  for (let i = 0; i < 6000 && a.state === state; i++) w.colony.step();
  expect(a.state, `stuck at ${a.x.toFixed(2)}, ${a.z.toFixed(2)}, heading ${a.heading.toFixed(2)}`).not.toBe(state);
};

describe('home field', () => {
  it('goes round obstacles', () => {
    const h = new HomeField([{ x: 20, z: 0, r: 8 }]);
    expect(h.at(40, 0)).toBeGreaterThan(41); expect(h.at(10, 0)).toBeCloseTo(10, -0.5); expect(h.isBlocked(20, 0)).toBe(true);
    const p = { x: 40, z: 0.5 };
    for (let i = 0; i < 1500 && Math.hypot(p.x, p.z) > 1; i++) { const d = h.direction(p); p.x += d.x * 0.1; p.z += d.z * 0.1; }
    expect(Math.hypot(p.x, p.z)).toBeLessThan(1.1);
  });
});

describe('start', () => {
  it('has 5 searching on a circle of 8 and 7 idle, and 48 places that do not exist yet', () => {
    const w = world(), c = new Colony(w.home, w.scent, w.food, new Rng(1)), n = (s: Nestmate['state']) => c.ants.filter((a) => a.state === s).length;
    expect([c.ants.length, c.alive, n('searching'), n('idle'), n('unborn')]).toEqual([60, 12, 5, 7, 48]);
  });
  it('takes other numbers: 10 and 30', () => {
    const { ants } = world().colony;
    expect(ants.filter((a) => a.state === 'searching').every((a) => Math.abs(Math.hypot(a.x, a.z) - 8) < 1e-9)).toBe(true);
    expect(ants.filter((a) => a.state === 'searching')).toHaveLength(10); expect(ants.filter((a) => a.state === 'idle')).toHaveLength(30);
  });
});

describe('searching', () => {
  it('wanders with a spread of 40 degrees after one second', () => {
    const turns: number[] = [];
    for (let s = 0; s < 400; s++) { const w = world(OPEN, s), a = solo(w, { state: 'searching', x: 8 }); steps(w, 30); turns.push((a.heading * 180) / Math.PI); }
    const sd = Math.sqrt(turns.reduce((x, t) => x + t * t, 0) / turns.length);
    expect(sd).toBeGreaterThan(36); expect(sd).toBeLessThan(44);
  });
  it('turns home at the edge of its range', () => {
    const w = world(), a = solo(w, { state: 'searching', x: 24.9 }); let far = 0;
    for (let i = 0; i < 1800; i++) { w.colony.step(); far = Math.max(far, w.home.at(a.x, a.z)); }
    expect(far).toBeLessThan(28.5);
  });
  it('starts following when it smells food scent', () => {
    const w = world(), a = solo(w, { state: 'searching' }); trail(w.scent, 5, 18); steps(w, 1); expect(a.state).toBe('following');
  });
});

describe('following', () => {
  it('joins facing away from the nest, also on a diagonal trail', () => {
    const w = world(); for (let i = 3; i < 15; i++) w.scent.cells[cellOf(i + 0.5, i + 0.5)] = 1;
    const a = solo(w, { state: 'searching', x: 8.5, z: 8.5, heading: Math.PI + Math.PI / 4 }); steps(w, 1);
    expect(a.state).toBe('following'); expect(a.heading).toBeCloseTo(Math.PI / 4, 1);
  });
  it('faces straight out when no cell around it has scent', () => {
    const w = world(), a = solo(w, { state: 'searching', x: 10.5, z: 0.5, heading: 0 });
    w.scent.cells[cellOf(12.5, 0.5)] = 1; steps(w, 1);
    expect(a.state).toBe('following'); expect(Math.cos(a.heading)).toBeGreaterThan(0.95);
  });
  it('walks at 4 to a source, bites 2 s, carries at 2.8 and lays scent', () => {
    const w = world(); trail(w.scent, 5, 20); const a = solo(w, { state: 'following' });
    steps(w, 30); expect(a.x).toBeCloseTo(14, 0);
    leave(w, a, 'following');
    expect(a.state).toBe('biting'); steps(w, 59); expect(a.state).toBe('biting'); steps(w, 1);
    expect(a.state).toBe('returning'); expect(a.carrying).toBe('fruit'); expect(w.food.sources[0].left).toBe(11);
    w.scent.cells.fill(0); steps(w, 30); const x = a.x; steps(w, 30); expect(x - a.x).toBeCloseTo(2.8, 1);
    expect(w.scent.cells[cellOf(a.x + 0.5, a.z)]).toBeGreaterThan(0.1);
    leave(w, a, 'returning');
    expect(w.colony.deliveries).toBe(1); expect(a.state).toBe('resting'); steps(w, 89); expect(a.state).toBe('resting'); steps(w, 1); expect(a.state).toBe('idle');
  });
  it('turns back without laying scent at an empty source', () => {
    const w = world(); w.food.sources[0].left = 0; trail(w.scent, 5, 20); const a = solo(w, { state: 'following', x: 18 });
    leave(w, a, 'following');
    expect(a.state).toBe('returning'); w.scent.cells.fill(0); leave(w, a, 'returning');
    expect(w.scent.cells.every((v) => v === 0)).toBe(true); expect(w.colony.deliveries).toBe(0);
  });
  it('gets nothing when another ant takes the last unit first', () => {
    const w = world(); w.food.sources[0].left = 1; const [a, b] = w.colony.ants; solo(w, {});
    for (const n of [a, b]) Object.assign(n, { state: 'biting', time: 59, source: w.food.sources[0], x: 19, z: 0 });
    w.colony.step(); expect(a.carrying).toBe('fruit'); expect(b.carrying).toBeNull(); expect(b.state).toBe('returning'); expect(w.food.sources[0].left).toBe(0);
  });
  it('gives up after 5 s without scent; searches near the nest, walks home first when far', () => {
    const w = world(), a = solo(w, { state: 'following', x: 60, z: 40 }); steps(w, 149); expect(a.state).toBe('following'); steps(w, 1); expect(a.state).toBe('lost');
    leave(w, a, 'lost');
    expect(a.state).toBe('searching'); expect(w.home.at(a.x, a.z)).toBeGreaterThan(24);
    const near = world(), b = solo(near, { state: 'lost' }); steps(near, 1); expect(b.state).toBe('searching');
  });
  it('picks a trail up again while lost, but not in the first 2 s', () => {
    const w = world(); const a = solo(w, { state: 'lost', x: 70, heading: Math.PI }); trail(w.scent, 30, 75); steps(w, 60); expect(a.state).toBe('lost'); steps(w, 1); expect(a.state).toBe('following');
  });
});

describe('recruitment', () => {
  it('sends the first idle ant to the strongest entrance cell every 1.5 s', () => {
    const w = world(); trail(w.scent, 3, 18, 0.5); w.scent.cells[cellOf(4.5, 0.5)] = 0.9;
    steps(w, 44); expect(w.colony.ants[10].state).toBe('idle'); steps(w, 1);
    expect(w.colony.ants[10]).toMatchObject({ state: 'following', x: 4.5, z: 0.5 }); expect(w.colony.ants[11].state).toBe('idle');
    steps(w, 45); expect(w.colony.ants[11].state).toBe('following');
  });
  it('needs a trail and an idle ant', () => {
    const w = world(); steps(w, 45); expect(w.colony.ants[10].state).toBe('idle');
    solo(w, { state: 'resting', time: -1e9 }); trail(w.scent, 3, 18); steps(w, 90); expect(w.colony.ants.some((a) => a.state === 'following')).toBe(false);
  });
});

describe('walking', () => {
  it('never enters obstacles or leaves the area, and passes other ants', () => {
    const w = world(LAYOUT, 3); let inside = 0;
    for (let i = 0; i < 3000; i++) { w.colony.step(); for (const a of w.colony.ants) if (w.home.isBlocked(a.x, a.z) || Math.abs(a.x) > 100 || Math.abs(a.z) > 100) inside++; }
    expect(inside).toBe(0);
  });
  it('turns round when it is walled in', () => {
    const w = world(OPEN, 1, new HomeField([])); w.home.blocked.fill(1); const a = solo(w, { state: 'searching' }); steps(w, 1); expect(a.x).toBe(10);
  });
  it('steps aside for an ant ahead, to either side', () => {
    for (const dz of [0.1, -0.1]) {
      const w = world(), a = solo(w, { state: 'following', x: 40, z: 40 }); Object.assign(w.colony.ants[1], { state: 'biting', time: -1e9, x: 40.5, z: 40 + dz });
      steps(w, 3); expect(Math.sign(a.z - 40)).toBe(-Math.sign(dz));
    }
  });
});

it('delivers nothing in 600 s without a trail', () => {
  const w = world(LAYOUT, 5); for (let i = 0; i < 600 / DT; i++) { w.colony.step(); w.scent.step(); }
  expect(w.colony.deliveries).toBe(0);
});

it('gives away an idle ant, then a resting one, then the one nearest to the nest with its load dropped', () => {
  const w = world(), c = w.colony; c.ants.slice(0, 40).forEach((a, i) => Object.assign(a, { state: 'searching', x: 50 + i, z: 0 })); Object.assign(c.ants[5], { state: 'resting' }); Object.assign(c.ants[9], { state: 'idle' });
  c.giveUp(); expect(c.ants[9].state).toBe('unborn'); c.giveUp(); expect(c.ants[5].state).toBe('unborn'); expect(c.alive).toBe(38);
  c.ants[7].x = 20; c.ants[7].carrying = 'seed'; c.giveUp(); expect(c.ants[7].state).toBe('unborn'); expect(w.food.loose[0]).toMatchObject({ x: 20, kind: 'seed' });
  const p = { ...c.ants[7] }; c.step(); expect(c.ants[7].x).toBe(p.x); while (c.giveUp()); expect(c.alive).toBe(0);
});

describe('places', () => {
  const start = () => { const w = world(), c = new Colony(w.home, w.scent, w.food, new Rng(1)); return { ...w, c }; };
  it('gives the lowest free place to a birth: idle, healthy, nothing left of the one before', () => {
    const { c, food } = start(); expect(c.birth()).toBe(true); expect(c.ants[12].state).toBe('idle'); expect(c.alive).toBe(13);
    Object.assign(c.ants[3], { carrying: 'seed', source: food.sources[0], noScent: 7, struck: 5, health: 0 }); c.step();
    expect(c.ants[3]).toMatchObject({ state: 'dead', body: true, time: 1 }); for (let i = 0; i < 598; i++) c.step(); expect(c.ants[3].state).toBe('dead'); c.birth(); expect(c.ants[13].state).toBe('idle');
    c.step(); expect(c.ants[3].state).toBe('unborn'); expect(c.birth()).toBe(true);
    expect(c.ants[3]).toMatchObject({ state: 'idle', x: 0, z: 0, heading: 0, carrying: null, time: 0, noScent: 0, source: null, health: 20, body: false, struck: 0 });
  });
  it('is full with 60, bodies included, and never runs out over many births and deaths', () => {
    const { c } = start(); while (c.birth()); expect(c.alive).toBe(60); c.ants[59].health = 0; c.step(); expect(c.alive).toBe(59); expect(c.birth()).toBe(false);
    let born = 0; for (let round = 0; round < 8; round++) { for (let i = 0; i < 10; i++) c.ants[50 + i].health = 0; for (let i = 0; i < 600; i++) c.step(); while (c.birth()) born++; expect(c.alive).toBe(60); } expect(born).toBeGreaterThan(70);
  });
  it('leaves the unborn out of alarm, recruitment and takeover', () => {
    const { c, scent } = start(); c.ants.slice(0, 12).forEach((a) => { a.state = 'resting'; a.time = -1e9; }); trail(scent, 3, 18);
    for (let i = 0; i < 90; i++) c.step(); expect(c.alarm({ x: 10, z: 0 })).toBe(0); expect(c.ants.slice(12).every((a) => a.state === 'unborn')).toBe(true);
    let n = 0; while (c.giveUp()) n++; expect(n).toBe(12);
  });
});

describe('loose food', () => {
  const lay = (w: ReturnType<typeof world>, x: number, z = 0.5, kind: 'meat' | 'seed' = 'meat') => { w.food.drop({ x, y: 0, z }, kind, true); return w.food.loose.at(-1)!; };
  it.each(['searching', 'following', 'lost'] as const)('is fetched by one that is %s, brought home and marked with scent', (state) => {
    const w = world(), a = solo(w, { state, x: 30, heading: 0 }), l = lay(w, 30, 4.2); steps(w, 1); expect(a.state).toBe('fetching'); expect(a.piece).toBe(l);
    leave(w, a, 'fetching'); expect([a.state, a.carrying, w.food.loose.length]).toEqual(['returning', 'meat', 0]); steps(w, 30); expect(w.scent.sample(a.x, a.z)).toBeGreaterThan(0.05); leave(w, a, 'returning'); expect(w.colony.deliveries).toBe(1); expect(w.colony.delivered).toEqual(['meat']);
  });
  it('is left alone while it falls, in the nest, beyond 4, and behind an obstacle', () => {
    const w = world(), a = solo(w, { state: 'following', x: 30, heading: 0 }), l = lay(w, 31), looks = () => { Object.assign(a, { state: 'following', x: 30, z: 0.5, noScent: 0 }); steps(w, 1); return a.state; };
    l.flight = 5; expect(looks()).toBe('following'); l.flight = 0; l.inside = true; expect(looks()).toBe('following'); l.inside = false; expect(looks()).toBe('fetching'); l.x = 34.2; expect(looks()).toBe('following');
    const wall: Layout = { sources: [], obstacles: [{ x: 32, z: 0.5, r: 1 }] }, v = world(wall), b = solo(v, { state: 'following', x: 30 }); lay(v, 33.9); steps(v, 1); expect(b.state).toBe('following');
  });
  it('is shared out: each goes for the nearest that nobody is after', () => {
    const w = world(), a = solo(w, { state: 'searching', x: 30 }), b = Object.assign(w.colony.ants[1], { state: 'searching', time: 0, x: 30, z: 1.5 }); const near = lay(w, 31), next = lay(w, 32); steps(w, 1); expect([a.piece, b.piece]).toEqual([near, next]);
    for (let i = 0; i < 200 && w.food.loose.length; i++) steps(w, 1); expect([a.carrying, b.carrying]).toEqual(['meat', 'meat']);
  });
  it('is followed no longer when the player was faster, or when it cannot be reached', () => {
    const w = world(), a = solo(w, { state: 'searching', x: 30 }), l = lay(w, 33); steps(w, 2); w.food.pickUp(l); steps(w, 1); expect(a.state).toBe('following'); expect(a.carrying).toBeNull();
    lay(w, 33); steps(w, 1); expect(a.state).toBe('fetching'); a.time = 180; steps(w, 1); expect(a.state).toBe('returning'); expect(a.carrying).toBeNull(); expect(w.food.loose).toHaveLength(1);
  });
  it('stays there when the ant is called away or dies, for another one', () => {
    const w = world(), a = solo(w, { state: 'searching', x: 30 }), l = lay(w, 33); steps(w, 1); expect(w.colony.alarm({ x: 30, z: 5 })).toBeGreaterThan(0); expect(a.state).toBe('helping'); expect(w.food.loose).toEqual([l]);
    a.health = 0; steps(w, 1); const b = Object.assign(w.colony.ants[1], { state: 'searching', time: 0, x: 32, z: 0.5 }); steps(w, 1); expect(b.piece).toBe(l);
  });
});
