import { describe, expect, it } from 'vitest';
import { Nest } from '../sim/nest';
import { vec } from '../sim/vec';
import { dangerAt, level, MapView, marksOf, names, placeName, REACH, RIM, toRim, wayFor, type Dangers, type Place, type Rank } from './minimap';

const UP = vec(0, 1, 0), O = { x: 0, z: 0 };
const facing = (x: number, z: number, up = UP) => { const m = new MapView(); m.update(0, vec(x, 0, z), up); return m; };
const close = (a: { x: number; y: number }, x: number, y: number) => { expect(a.x).toBeCloseTo(x); expect(a.y).toBeCloseTo(y); };

describe('map view', () => {
  it('puts what is ahead at the top and what is on the right on the right', () => {
    const m = facing(0, -1); close(m.project({ x: 0, z: -10 }, O, 20), 0, -0.5); close(m.project({ x: 10, z: 0 }, O, 20), 0.5, 0);
    const e = facing(1, 0); close(e.project({ x: 10, z: 0 }, O, 20), 0, -0.5); close(e.project({ x: 5, z: 12 }, { x: 5, z: 2 }, 20), 0.5, 0);
  });
  it('swaps the sides on a ceiling, and not back and forth on a wall', () => {
    const m = facing(0, -1, vec(0, -1, 0)); close(m.project({ x: 10, z: 0 }, O, 20), -0.5, 0); close(m.project({ x: 0, z: -10 }, O, 20), 0, -0.5);
    m.update(1, vec(0, 0, -1), vec(1, 0, 0)); expect(m.mirrored).toBe(true); m.update(1, vec(0, 0, -1), UP); expect(m.mirrored).toBe(false); m.update(1, vec(0, 0, -1), vec(1, 0, 0)); expect(m.mirrored).toBe(false);
  });
  it('keeps still while looking straight down a shaft, and turns the short way round', () => {
    const m = facing(-1, 0.1), a = m.angle; m.update(1, vec(0.1, -0.99, 0), UP); expect(m.angle).toBe(a);
    m.update(0.05, vec(-1, 0, -0.1), UP); expect(m.angle).toBeGreaterThan(a); expect(m.angle - a).toBeLessThan(0.2);
  });
});
it('moves far places to the rim', () => { expect(toRim({ x: 3, y: 4 }, 0.9)).toEqual({ x: expect.closeTo(0.54), y: expect.closeTo(0.72), outside: true }); expect(toRim({ x: 0.3, y: 0 })).toEqual({ x: 0.3, y: 0, outside: false }); });
it('tells higher rooms from lower ones', () => { expect([level(vec(0, 5, 0), vec(0, 0, 0)), level(vec(0, -5, 0), vec(0, 0, 0)), level(vec(0, 1, 0), vec(0, 0, 0))]).toEqual(['▲', '▼', '']); });
describe('way', () => {
  const nest = new Nest(2), at = { nest, inside: true, carrying: null, hungry: false };
  it('leads home from outside', () => { const w = wayFor({ ...at, inside: false, position: vec(30, 5, 40), carrying: 'seed' }); expect(w).toMatchObject({ goal: 'nest', label: 'Nest' }); expect(w.distance).toBeCloseTo(50); });
  it('leads out of the nest, or to the store with food or hunger', () => {
    const position = nest.at('Q'), out = wayFor({ ...at, position }); expect(out.label).toBe('Exit'); expect(out.points.at(-1)).toEqual(nest.at('E')); expect(out.distance).toBeCloseTo(nest.between('Q', 'E'));
    for (const o of [{ carrying: 'meat' as const }, { hungry: true }]) { const w = wayFor({ ...at, position, ...o }); expect(w.label).toBe('Store'); expect(w.distance).toBeCloseTo(nest.between('Q', 'S')); }
  });
});

it('names every room, tunnel and junction for whoever is there (W5)', () => {
  const nest = new Nest(2), here = (n: Parameters<Nest['at']>[0]) => placeName(nest, nest.at(n)); expect((['G', 'S', 'Q', 'N', 'D', 'J1', 'J2', 'J3'] as const).map(here)).toEqual(['Guard room', 'Store', "Queen's room", 'Nursery', 'New room', 'Tunnel', 'Tunnel', 'Tunnel']);
  for (const t of nest.tunnels) { expect(placeName(nest, t.middle)).toBe(t.from === 'E' ? 'Entrance' : 'Tunnel'); const wall = { ...t.middle, y: t.middle.y - 0.5 }; expect(placeName(nest, wall)).toBe(t.from === 'E' ? 'Entrance' : 'Tunnel'); }
  expect(placeName(nest, vec(0, 1.3, 0))).toBe('Entrance'); expect(placeName(nest, vec(0, -5, 14))).toBe('Tunnel');
});

describe('names and marks (U3)', () => {
  const R = 122, wide = (t: string) => t.length * 8, spot = (rank: Rank, name: string, x: number, z: number): Place => ({ rank, name, at: { x, z } });
  /** Places are given in shares of the radius. */
  const map = (places: Place[], high = 17, dangers?: Dangers) => { const marks = marksOf(places, ({ x, z }) => ({ x, y: z }), R), all = names(marks, wide, high, R, dangers); return { marks, all, texts: all.map((n) => n.text) }; };
  const apart = (all: ReturnType<typeof names>) => { for (const a of all) for (const b of all) if (a !== b) expect(Math.abs(a.x - b.x) >= a.halfWidth + b.halfWidth || Math.abs(a.y - b.y) >= a.halfHeight + b.halfHeight, `${a.text} on ${b.text}`).toBe(true); };
  const rooms = [spot('home', 'Exit ▲', -0.05, -0.3), spot('queen', 'Queen ▼', -0.6, -0.3), spot('nursery', 'Nursery ▼', -0.5, 0.2), spot('store', 'Store ▼', 0, -0.7), spot('other', 'New room ▼', 0.35, 0.35), spot('other', 'Guards', 0.02, -0.03)];

  it('draws every mark, nest or exit over the others and the star over all', () => {
    const { marks } = map([spot('star', 'Orsa', 0.1, 0), ...rooms, spot('other', 'Berry', 5, 0)]); expect(marks).toHaveLength(8); expect(marks.slice(-2).map((m) => m.place.rank)).toEqual(['home', 'star']);
    expect(marks.find((m) => m.place.name === 'Berry')).toMatchObject({ x: expect.closeTo(RIM * R), y: 0, outside: true, turn: 0 }); expect(map(rooms).marks.at(-1)!.place.rank).toBe('home');
  });
  it('leaves out what would touch another name or the player, by rank', () => {
    const { all, texts } = map(rooms); apart(all); expect(texts.slice(0, 2)).toEqual(['Exit ▲', 'Queen ▼']); expect(texts).toContain('Nursery ▼'); for (const n of all) { expect(Math.abs(n.x) >= n.halfWidth + 11 || Math.abs(n.y) >= n.halfHeight + 11).toBe(true); expect(n.star).toBe(false); }
    // Two in the same place: the one that matters more.
    expect(map([spot('other', 'Guards', 0.5, 0.5), spot('store', 'Store', 0.5, 0.52), spot('queen', 'Queen', 0.48, 0.51)]).texts).toEqual(['Queen', 'Store']);
  });
  it.each([['on the nest', 0.2, 0.4], ['with Orsa', -0.6, -0.3], ['at the rim', 4, 3], ['under the player', 0, 0], ['close to the edge', 0.02, 0.88]])('the star %s has its name, whole inside the circle', (_, x, z) => {
    const { all, texts } = map([...rooms.slice(1), spot('home', 'Nest', 0.2, 0.4), spot('star', 'Tall blade', x, z)]); expect(texts[0]).toBe('Tall blade'); expect(all[0].star).toBe(true); apart(all);
    for (const n of all) expect(Math.hypot(Math.abs(n.x) + n.halfWidth, Math.abs(n.y) + n.halfHeight)).toBeLessThanOrEqual(R);
    if (x === 0.2) expect(texts).not.toContain('Nest'); if (x === -0.6) expect(texts).not.toContain('Queen ▼');
  });
  it('writes the name of the star even where there is no room for it, and nothing without a name', () => { const { texts } = map([spot('star', 'A very long name', 0, 0), spot('home', '', 0.5, 0)], 90); expect(texts).toEqual(['A very long name']); expect(map([]).marks).toEqual([]); });
  it('never lets two names touch, however the map is turned', () => {
    for (let i = 0; i < 360; i += 3) { const a = (i * Math.PI) / 180, turn = (p: Place): Place => ({ ...p, at: { x: p.at.x * Math.cos(a) - p.at.z * Math.sin(a), z: p.at.x * Math.sin(a) + p.at.z * Math.cos(a) } }); for (const more of [[], [spot('star', 'Dig here', 0.35, 0.35)], [spot('star', 'Berry', 3, 1)]]) { const { all, texts, marks } = map([...rooms, ...more].map(turn)); apart(all); expect(marks).toHaveLength(6 + more.length); if (more.length) expect(texts[0]).toBe(more[0].name); } }
  });

  /** Distance from the ground of a name to a point. */
  const gap = (n: { x: number; y: number; halfWidth: number; halfHeight: number }, p: { x: number; y: number }) => Math.hypot(Math.max(0, Math.abs(n.x - p.x) - n.halfWidth), Math.max(0, Math.abs(n.y - p.y) - n.halfHeight));

  it('draws every danger whole inside the circle; a tick beyond the rim is not on the map, Longshadow always is', () => {
    for (let i = 0; i < 360; i += 15) for (const d of [0, 0.5, 0.95, 0.999]) { const m = { x: d * Math.cos(i), y: d * Math.sin(i) }; for (const kind of ['tick', 'boss'] as const) { const p = dangerAt(kind, m, R)!; expect(Math.hypot(p.x, p.y) + REACH[kind]).toBeLessThanOrEqual(R + 1e-9); if (d <= 0.5) close(p, m.x * R, m.y * R); } }
    expect(dangerAt('tick', { x: 1.01, y: 0 }, R)).toBeNull(); close(dangerAt('boss', { x: 0, y: -7 }, R)!, 0, REACH.boss - R);
  });
  it('gives no name that could be read as that of Longshadow', () => {
    // As in the first picture of the read-out: the seeds lie just behind it, and their name stood beside it.
    const seeds = spot('other', 'Seeds', -0.95, -0.72), behind = dangerAt('boss', { x: -0.88, y: -0.8 }, R)!; expect(map([seeds]).texts).toEqual(['Seeds']); expect(map([seeds], 17, { ticks: [], boss: behind }).texts).toEqual([]);
    let named = 0;
    for (let i = 0; i < 360; i += 5) for (const d of [0.2, 0.5, 0.8, 3]) {
      const a = (i * Math.PI) / 180, boss = dangerAt('boss', { x: d * Math.cos(a), y: d * Math.sin(a) }, R)!, { marks, all } = map([...rooms, spot('other', 'Berry', 0.7, -0.4), spot('other', 'Seeds', -2, 1)], 17, { ticks: [], boss });
      for (const n of all) { named++; const own = marks.find((m) => m.place.name === n.text)!; expect(gap(n, boss) - REACH.boss).toBeGreaterThan(gap(n, own) - 7); expect(Math.abs(n.x - boss.x) >= n.halfWidth + REACH.boss || Math.abs(n.y - boss.y) >= n.halfHeight + REACH.boss).toBe(true); }
    }
    expect(named).toBeGreaterThan(500);
  });
  it('the star on its back has its name beside the legs', () => {
    for (const [x, z] of [[0.4, 0.3], [-0.5, 0.2], [3, 1], [0, -4]]) { const boss = dangerAt('boss', { x, y: z }, R)!, { all } = map([spot('star', 'Hollow', x, z)], 17, { ticks: [], boss }); expect(all).toHaveLength(1); expect(Math.abs(all[0].x - boss.x) >= all[0].halfWidth + REACH.boss || Math.abs(all[0].y - boss.y) >= all[0].halfHeight + REACH.boss, `${x} ${z}`).toBe(true); }
  });
  it('a name goes to another side when ticks lie there, and is left out if there is no place without one', () => {
    const berry = [spot('other', 'Berry', 0.5, 0.4)], [free] = map(berry).all, tick = { x: free.x, y: free.y }, [moved] = map(berry, 17, { ticks: [tick], boss: null }).all; expect(moved.y).not.toBeCloseTo(free.y); expect(gap(moved, tick)).toBeGreaterThan(0);
    const [round] = map(berry, 17, { ticks: [tick, { x: moved.x, y: moved.y }], boss: null }).all; expect(gap(round, tick)).toBeGreaterThan(8); expect(gap(round, moved)).toBeGreaterThan(8);
    const all = Array.from({ length: 400 }, (_, i) => ({ x: (i % 20) * 13 - 123, y: Math.floor(i / 20) * 13 - 123 })); expect(map(berry, 17, { ticks: all, boss: null }).all).toEqual([]); expect(map([spot('star', 'Old Bark', 0.5, 0.4)], 17, { ticks: all, boss: null }).texts).toEqual(['Old Bark']);
  });
  it('no tick lies on the name of the star, wherever the star, the nest and three ticks are (U7)', () => {
    let covered = 0, looks = 0, strange = 0;
    for (let i = 0; i < 4000; i++) {
      const at = (k: number, most: number) => { const a = i * 0.7548 * k * 6.283, d = Math.sqrt((i * 0.5698 * k) % 1) * most; return { x: d * Math.cos(a), y: d * Math.sin(a) }; }, s = at(1, 1.3), h = at(1.7, 1.2), ticks = [at(2.3, 0.9), at(3.1, 0.9), at(4.7, 0.9)].map((t) => dangerAt('tick', t, R)!);
      const [star] = map([spot('star', 'Old Bark', s.x, s.y), spot('home', 'Nest', h.x, h.y)], 17, { ticks, boss: null }).all; looks++; expect(star.star).toBe(true);
      if (ticks.some((t) => Math.abs(star.x - t.x) < star.halfWidth + 8.5 && Math.abs(star.y - t.y) < star.halfHeight + 8.5)) covered++;
      // It would seem to name the tick that is nearer to it than the star (look review 2, M14).
      const own = toRim(s, RIM - 0.06), mark = { x: own.x * R, y: own.y * R }; if (ticks.some((t) => gap(star, t) <= gap(star, mark))) strange++;
    }
    expect(looks).toBe(4000); expect(covered).toBe(0); 
    // 460 before that rule. In what is left star, nest, player and ticks leave no such place: four times as many directions and twice as many distances still leave 92.
    expect(strange).toBeLessThanOrEqual(120);
  });
});
