import { expect, it } from 'vitest';
import { angleTo, carry, norm, rotate, towards, vec } from './vec';
it('turns, carries and measures', () => {
  expect(rotate(vec(1, 0, 0), vec(0, 1, 0), Math.PI / 2).z).toBeCloseTo(-1); expect(carry(vec(0, 0, -1), vec(0, 1, 0), vec(0, 0, 1)).y).toBeCloseTo(1);
  expect(carry(vec(1, 0, 0), vec(0, 1, 0), vec(0, 1, 0))).toEqual(vec(1, 0, 0)); expect(angleTo(vec(1, 0, 0), vec(0, 0, -1), vec(0, 1, 0))).toBeCloseTo(Math.PI / 2);
  expect(norm(vec(0, 0, 0))).toEqual(vec(0, 0, 0)); expect(towards(vec(0, 0, 0), vec(4, 0, 0), 1).x).toBe(1); expect(towards(vec(0, 0, 0), vec(0.5, 0, 0), 1).x).toBe(0.5);
});
