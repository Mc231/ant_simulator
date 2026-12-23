import { describe, expect, it } from 'vitest';
import { box, Boxes, FLOOR, type Box } from './fixtures';
import { Locomotion, STANCE } from './locomotion';
import { len, sub, vec, type Vec3 } from './vec';

const make = (boxes: Box[], at = vec(0, STANCE, 0), heading = vec(1, 0, 0)) => new Locomotion(new Boxes(boxes), at, heading);
const run = (l: Locomotion, n: number, move: Vec3 | 'ahead', speed = 5) => { for (let i = 0; i < n; i++) l.step(move === 'ahead' ? l.heading : move, speed); };
const until = (l: Locomotion, done: () => boolean, max = 600) => { let i = 0; for (; i < max && !done(); i++) l.step(l.heading, 5); expect(i, JSON.stringify(l)).toBeLessThan(max); return i; };
const X = vec(1, 0, 0), STILL = vec(0, 0, 0);

describe('on the ground', () => {
  it.each([[5], [9], [3.5]])('reaches %i units per second in 0.15 s', (v) => {
    const l = make([FLOOR]); run(l, 2, X, v); expect(l.speed).toBeLessThan(v); run(l, 3, X, v); expect(l.speed).toBeCloseTo(v);
    const x = l.position.x; run(l, 30, X, v); expect(l.position.x - x).toBeCloseTo(v, 3); expect(l.position.y).toBeCloseTo(STANCE, 5);
    run(l, 5, STILL, v); expect(l.speed).toBe(0);
  });
  it('slows evenly from a sprint to a walk', () => { const l = make([FLOOR]); run(l, 10, X, 9); run(l, 1, X, 5); expect(l.speed).toBeGreaterThan(5); expect(l.speed).toBeLessThan(9); run(l, 5, X, 5); expect(l.speed).toBe(5); });
  it('turns at 360 degrees a second and walks head first', () => {
    const l = make([FLOOR]); run(l, 7, vec(-1, 0, 0.001)); expect(Math.acos(l.heading.x) * 180 / Math.PI).toBeCloseTo(84, 0); run(l, 9, vec(-1, 0, 0)); expect(l.heading.x).toBeCloseTo(-1, 3);
  });
  it('is no faster diagonally', () => { const l = make([FLOOR]); run(l, 60, vec(1, 0, 1)); const p = l.position; run(l, 30, vec(1, 0, 1)); expect(len(sub(l.position, p))).toBeCloseTo(5, 3); });
  it('steps sideways and backwards while it faces the view', () => {
    const l = make([FLOOR]); for (let i = 0; i < 30; i++) l.step(vec(0, 0, 1), 5, X); expect(l.heading.x).toBeCloseTo(1); expect(l.position.z).toBeGreaterThan(4); expect(Math.abs(l.position.x)).toBeLessThan(0.01);
    for (let i = 0; i < 30; i++) l.step(vec(-1, 0, 0), 5, X); expect(l.heading.x).toBeCloseTo(1); expect(l.position.x).toBeLessThan(-4);
    for (let i = 0; i < 4; i++) l.step(STILL, 5, vec(0, 0, -1)); expect(l.heading.z).toBeCloseTo(-1);
  });
  it('backs up a wall', () => { const l = make([FLOOR, box(-9, 0, -20, -3, 6, 20)]); for (let i = 0; i < 40; i++) l.step(l.up.y > 0.7 ? vec(-1, 0, 0) : vec(0, 1, 0), 5, l.heading); expect(l.position.y).toBeGreaterThan(1.5); expect(l.falling).toBe(false); });
  it('stops at the border of the area', () => { const l = make([FLOOR], vec(98, STANCE, 0)); run(l, 60, X); expect(l.position.x).toBe(99.5); expect(l.falling).toBe(false); });
  it('walks over a low step without a jump', () => {
    const l = make([FLOOR, box(2, 0, -5, 9, 0.1, 5)]); let jump = 0;
    for (let i = 0; i < 40; i++) { const p = l.position; l.step(X, 5); jump = Math.max(jump, len(sub(l.position, p))); }
    expect(l.position.y).toBeCloseTo(0.1 + STANCE, 2); expect(jump).toBeLessThan(0.25);
  });
});

describe('climbing', () => {
  const wall = box(3, 0, -20, 9, 6, 20);
  it('goes from the floor up a wall and over the top edge', () => {
    const l = make([FLOOR, wall]); until(l, () => l.up.x < -0.99); expect(l.position.x).toBeCloseTo(3 - STANCE, 1); expect(l.heading.y).toBeGreaterThan(0.99);
    until(l, () => l.position.y > 6 && l.up.y > 0.99); expect(l.falling).toBe(false); run(l, 10, 'ahead'); expect(l.position.y).toBeCloseTo(6 + STANCE, 1); expect(l.position.x).toBeGreaterThan(3);
  });
  it('walks round a floating slab: top, side, underside and back', () => {
    const l = make([box(-3, 10, -20, 3, 11, 20)], vec(0, 11 + STANCE, 0)); const seen: string[] = [];
    for (let i = 0; i < 400; i++) { l.step(l.heading, 5); expect(l.falling).toBe(false); const s = l.up.y > 0.95 ? 'top' : l.up.y < -0.95 ? 'under' : ''; if (s && seen.at(-1) !== s) seen.push(s); }
    expect(seen.slice(0, 4)).toEqual(['top', 'under', 'top', 'under']);
  });
  it('stays on a wall without moving', () => { const l = make([FLOOR, wall]); until(l, () => l.position.y > 3); run(l, 10, STILL); const p = l.position; run(l, 60, STILL); expect(len(sub(l.position, p))).toBeLessThan(0.01); expect(l.falling).toBe(false); });
  it('comes down a wall onto the floor', () => {
    const l = make([FLOOR, wall]); until(l, () => l.position.y > 3); for (let i = 0; i < 90 && l.up.y < 0.99; i++) l.step(l.up.x < -0.9 ? vec(0, -1, 0) : l.heading, 5);
    expect(l.up.y).toBeGreaterThan(0.95); expect(l.falling).toBe(false);
  });
  it('can turn over from a surface facing the other way', () => { const l = make([FLOOR]); l.up = vec(0.001, -1, 0); l.falling = true; run(l, 40, STILL); expect(l.up.y).toBeGreaterThan(0.99); });
});

describe('falling', () => {
  it('falls onto the surface below and holds on', () => { const l = make([FLOOR], vec(0, 8, 0)); l.step(STILL, 5); expect(l.falling).toBe(true); run(l, 10, STILL); expect(l.falling).toBe(false); expect(l.position.y).toBeCloseTo(STANCE, 2); });
  it('returns to its last hold when there is nothing below', () => {
    const l = make([box(-1, 5, -1, 1, 6, 1)], vec(0, 6 + STANCE, 0)); run(l, 1, STILL); const p = l.position; l.falling = true; l.position = vec(5, 6, 0); run(l, 10, STILL);
    expect(l.falling).toBe(false); expect(len(sub(l.position, p))).toBeLessThan(0.2);
  });
  it('returns from outside the area and after 2 s in the air', () => {
    const l = make([box(-1, 5, -1, 1, 6, 1)], vec(0, 6 + STANCE, 0)); run(l, 1, STILL); l.falling = true; l.position = vec(150, 6, 0); run(l, 1, STILL); expect(l.position.x).toBe(0);
    l.falling = true; l.position = vec(5, 1e5, 0); run(l, 70, STILL); expect(l.position.x).toBeCloseTo(0);
  });
  it('can be placed for a new run', () => { const l = make([FLOOR]); run(l, 20, X); l.place(vec(1, STANCE, 2), vec(0, 0, 1)); expect(l.speed).toBe(0); expect(l.position.z).toBe(2); });
});
