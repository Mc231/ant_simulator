import { describe, expect, it } from 'vitest';
import { Boxes, FLOOR } from './fixtures';
import { Gait, LEGS, type Leg } from './gait';
import { Locomotion, STANCE } from './locomotion';
import { closest, grabbable, makeStem, outward, reachOf, spotAt, type Stem } from './stems';
import { dot, len, scale, sub, UP, vec, type Vec3 } from './vec';

/** A blade 10 high that leans over towards +x, 0.4 wide. */
const blade = (x = 1, z = 0): Stem => {
  const us = Array.from({ length: 11 }, (_, i) => i / 10);
  return makeStem(us.map((u) => vec(x + 2 * u * u, 10 * u, z)), vec(0, 0, 1), us.map((u) => 0.2 * (1 - 0.9 * u)), us.map(() => 0.02));
};
class Meadow extends Boxes { constructor(readonly grass: Stem[]) { super([FLOOR]); } stems(): Stem[] { return this.grass; } }
const make = (grass = [blade()]) => new Locomotion(new Meadow(grass), vec(0.6, STANCE, 0), vec(1, 0, 0));
const crawl = (l: Locomotion, n: number, move: Vec3, face?: Vec3) => { for (let i = 0; i < n; i++) l.step(move, 5, face); };
const DOWN = scale(UP, -1), STILL = vec(0, 0, 0);

describe('a blade of grass', () => {
  it('knows its place, faces and width along its length', () => {
    const m = blade(), p = spotAt(m, m.length / 2);
    expect(m.length).toBeGreaterThan(10); expect(p.centre.y).toBeGreaterThan(4.5); expect(p.centre.y).toBeLessThan(5.5);
    expect(dot(p.along, p.flat)).toBeCloseTo(0, 5); expect(dot(p.wide, p.flat)).toBeCloseTo(0, 5);
    expect(reachOf(p, 0)).toBeCloseTo(0.02); expect(reachOf(p, Math.PI / 2)).toBeCloseTo(p.half); expect(len(outward(p, 1))).toBeCloseTo(1);
    expect(spotAt(m, -1).centre).toEqual(m.points[0]); expect(spotAt(m, 99).centre.y).toBeCloseTo(10);
    expect(closest(m, vec(-5, 0, 0)).s).toBe(0);
  });
  it('can be grabbed only from close by and in front, the nearest first', () => {
    const near = blade(1), far = blade(1.2), p = vec(0.6, STANCE, 0), X = vec(1, 0, 0);
    expect(grabbable([far, near], p, X)).toBe(near); expect(grabbable([near, far], p, X)).toBe(near);
    expect(grabbable([near], p, vec(-1, 0, 0))).toBeNull(); expect(grabbable([blade(1.6)], p, X)).toBeNull(); expect(grabbable([blade(30)], p, X)).toBeNull();
  });
});

describe('climbing grass', () => {
  it('goes up without jumps, stops below the tip and stays there', () => {
    const l = make(); expect(l.within).not.toBeNull(); l.climb(); expect(l.within).toBeNull();
    for (let i = 0; i < 120; i++) { const p = l.position; l.step(UP, 5); expect(len(sub(l.position, p))).toBeLessThan(0.27); }
    expect(l.stem).not.toBeNull(); expect(l.position.y).toBeGreaterThan(8.5); expect(l.position.y).toBeLessThan(10); expect(l.heading.y).toBeGreaterThan(0.8);
    crawl(l, 10, STILL); const p = l.position; crawl(l, 60, STILL); expect(len(sub(l.position, p))).toBeLessThan(0.02); expect(l.falling).toBe(false);
  });
  it('climbs at walking speed', () => { const l = make(); l.climb(); crawl(l, 15, UP); const y = l.position.y; crawl(l, 30, UP); expect(l.position.y - y).toBeGreaterThan(4.3); expect(l.position.y - y).toBeLessThan(5.1); });
  it('turns head down and steps off onto the ground', () => {
    const l = make(); l.climb(); crawl(l, 40, UP); crawl(l, 20, DOWN); expect(l.heading.y).toBeLessThan(-0.8);
    for (let i = 0; i < 90 && l.stem; i++) l.step(DOWN, 5); expect(l.stem).toBeNull();
    for (let i = 0; i < 20; i++) l.step(l.up.y > 0.8 ? vec(-1, 0, 0) : DOWN, 5);
    expect(l.falling).toBe(false); expect(l.up.y).toBeGreaterThan(0.95); expect(l.position.y).toBeCloseTo(STANCE, 1);
  });
  it('backs down while it looks up', () => { const l = make(); l.climb(); crawl(l, 40, UP, UP); const y = l.position.y; crawl(l, 20, DOWN, UP); expect(l.position.y).toBeLessThan(y - 2); expect(l.heading.y).toBeGreaterThan(0.8); });
  it('goes round to the other face and settles flat on it', () => {
    const l = make(); l.climb(); crawl(l, 30, UP); const before = l.up, y = l.position.y;
    for (let i = 0; i < 24; i++) { const s = spotAt(blade(), 4).along, side = vec(l.up.y * s.z - l.up.z * s.y, l.up.z * s.x - l.up.x * s.z, l.up.x * s.y - l.up.y * s.x); l.step(side, 5, UP); }
    crawl(l, 90, STILL); expect(dot(l.up, before)).toBeLessThan(-0.9); expect(Math.abs(l.position.y - y)).toBeLessThan(0.6); expect(l.stem).not.toBeNull();
  });
  it('lets go, falls to the ground and can be placed elsewhere', () => {
    const l = make(); l.climb(); crawl(l, 60, UP); l.climb(); expect(l.falling).toBe(true); expect(l.within).toBeNull(); crawl(l, 30, STILL);
    expect(l.falling).toBe(false); expect(l.position.y).toBeCloseTo(STANCE, 1); l.climb(); expect(l.stem).toBeNull();
    const k = make(); k.climb(); k.place(vec(5, STANCE, 0), vec(1, 0, 0)); expect(k.stem).toBeNull(); expect(k.grip).toBeUndefined();
  });
  it('has nothing to grab in a world without grass', () => { const l = new Locomotion(new Boxes([FLOOR]), vec(0, STANCE, 0)); l.climb(); expect(l.stem).toBeNull(); });
  it('holds the blade with every foot', () => {
    const l = make(), m = blade(); l.climb(); crawl(l, 30, UP);
    const homes = Object.fromEntries(LEGS.map((k) => [k, vec(k[1] === 'L' ? -0.45 : 0.45, -STANCE, k[0] === 'F' ? 0.35 : k[0] === 'M' ? 0 : -0.4)])) as Record<Leg, Vec3>;
    const frame = () => ({ position: l.position, up: l.up, heading: l.heading, going: l.going, speed: l.speed, grip: l.grip });
    const g = new Gait(homes, frame(), (p) => ({ at: l.foothold(m, p), ground: 'grass' }));
    for (let i = 0; i < 40; i++) { l.step(UP, 5); g.update(1 / 30, frame()); }
    for (let i = 0; i < 40; i++) { l.step(STILL, 5); g.update(1 / 30, frame()); }
    for (const k of LEGS) { const c = closest(m, g.feet[k]); expect(c.distance).toBeLessThan(spotAt(m, c.s).half + 0.03); expect(g.lifted[k]).toBe(false); }
  });
});
