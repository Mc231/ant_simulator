import { describe, expect, it } from 'vitest';
import { Nest } from '../sim/nest';
import { vec } from '../sim/vec';
import { level, MapView, toRim, wayFor } from './minimap';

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
