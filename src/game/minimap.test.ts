import { describe, expect, it } from 'vitest';
import { Nest } from '../sim/nest';
import { vec } from '../sim/vec';
import { level, MapView, marksOf, names, RIM, toRim, wayFor, type Place, type Rank } from './minimap';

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

describe('names and marks (U3)', () => {
  const R = 122, wide = (t: string) => t.length * 8, spot = (rank: Rank, name: string, x: number, z: number): Place => ({ rank, name, at: { x, z } });
  /** Places are given in shares of the radius. */
  const map = (places: Place[], high = 17) => { const marks = marksOf(places, ({ x, z }) => ({ x, y: z }), R), all = names(marks, wide, high, R); return { marks, all, texts: all.map((n) => n.text) }; };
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
});
