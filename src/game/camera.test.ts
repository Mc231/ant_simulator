import { describe, expect, it } from 'vitest';
import { box, Boxes, FLOOR } from '../sim/fixtures';
import { dot, vec } from '../sim/vec';
import { FollowCamera } from './camera';
const settle = (c: FollowCamera, up = vec(0, 1, 0), w = new Boxes([FLOOR]), at = vec(0, 0.155, 0)) => { for (let i = 0; i < 240; i++) c.update(1 / 60, at, up, w); };

it('keeps its distance between 2 and 8', () => { const c = new FollowCamera(); settle(c); expect(c.actual).toBeCloseTo(3.5, 2); c.zoom(-9999); settle(c); expect(c.actual).toBeCloseTo(2, 2); c.zoom(9999); settle(c); expect(c.actual).toBeCloseTo(8, 2); });
it('stays in front of walls and above the ground', () => {
  const w = new Boxes([FLOOR, box(-5, 0, 1.5, 5, 9, 3)]), c = new FollowCamera(); settle(c, undefined, w); expect(c.position.z).toBeLessThan(1.5);
  c.look(0, -9999, 1, false); settle(c); expect(c.position.y).toBeGreaterThan(0); expect(c.pitch).toBeCloseTo(-0.1);
});
it('rises over a wall right behind the ant instead of moving into its body', () => {
  const c = new FollowCamera(); settle(c, undefined, new Boxes([FLOOR, box(-5, 0, 0.8, 5, 1.2, 3)])); expect(c.actual).toBeGreaterThan(1.6); expect(c.position.y).toBeGreaterThan(1.2);
});
it('comes close when it is boxed in, and backs off again gently', () => {
  const c = new FollowCamera(); settle(c, undefined, new Boxes([FLOOR, box(-5, 0, 0.8, 5, 9, 3), box(-5, 1, -5, 5, 9, 3)])); expect(c.actual).toBeLessThan(1.2); expect(c.position.y).toBeLessThan(1);
  const near = c.actual; c.update(1 / 60, vec(0, 0.155, 0), vec(0, 1, 0), new Boxes([FLOOR])); expect(c.actual).toBeGreaterThan(near); expect(c.actual).toBeLessThan(2); settle(c); expect(c.actual).toBeCloseTo(3.5, 2);
});
it('gives directions relative to the view', () => {
  const c = new FollowCamera(), up = vec(0, 1, 0); expect(c.direction(0, 1, up).z).toBeCloseTo(-1); expect(c.direction(1, 0, up).x).toBeCloseTo(1); expect(c.direction(0, 0, up)).toEqual(vec(0, 0, 0));
  const d = c.direction(1, 1, up); expect(dot(d, d)).toBeCloseTo(1); c.look(-Math.PI / 2 / 0.0025, 0, 1, true); expect(c.direction(0, 1, up).x).toBeCloseTo(-1);
});
it('turns with the ant onto a wall, where forward means up', () => { const c = new FollowCamera(), up = vec(0, 0, 1); expect(c.direction(0, 1, up).y).toBeCloseTo(1); settle(c, up, new Boxes([])); expect(c.forward.y).toBeCloseTo(1, 2); expect(c.position.z).toBeGreaterThan(0.5); });
it('inverts vertical mouse movement on request', () => { const a = new FollowCamera(), b = new FollowCamera(); a.look(0, 40, 2, false); b.look(0, 40, 2, true); expect(a.pitch - 0.36).toBeCloseTo(0.36 - b.pitch); });

it('sees through the eyes of the ant, just above its head', () => {
  const c = new FollowCamera(); c.switchTo('first'); settle(c); expect(c.position.y).toBeCloseTo(0.285); expect(c.position.z).toBeCloseTo(-0.2); expect(c.target.z).toBeLessThan(c.position.z);
  c.look(0, -9999, 1, false); settle(c); expect(c.target.y - c.position.y).toBeGreaterThan(0.9); settle(c, vec(0, 0, 1), new Boxes([])); expect(c.position.y).toBeGreaterThan(0.3);
  c.switchTo('third'); settle(c); expect(c.actual).toBeCloseTo(3.5, 2);
});
it('keeps the eyes out of a wall in front', () => { const c = new FollowCamera(); c.switchTo('first'); settle(c, undefined, new Boxes([FLOOR, box(-5, 0, -3, 5, 5, -0.18)])); expect(c.position.z).toBeGreaterThan(-0.15); expect(c.kept.z).toBeCloseTo(c.position.z + 0.2); expect(c.kept.z).toBeGreaterThan(0.05); settle(c); expect(Math.hypot(c.kept.x, c.kept.y, c.kept.z)).toBeCloseTo(0); });
it('turns the eyes towards the surface on a steep climb, but not on the way down', () => {
  const look = (sign: 1 | -1) => { const c = new FollowCamera(); c.switchTo('first'); c.up = vec(0, 0, 1); c.forward = vec(0, sign, 0); settle(c, vec(0, 0, 1), new Boxes([])); return c.position.z - c.target.z; };
  expect(look(1)).toBeCloseTo(Math.sin(0.5)); expect(look(-1)).toBeCloseTo(Math.sin(0.08));
});

describe('automatic camera', () => {
  const UP = vec(0, 1, 0), AT = vec(0, 0.155, 0), first = () => { const c = new FollowCamera(); c.switchTo('first'); return c; };
  const drive = (c: FollowCamera, n: number, steer = 0, w = new Boxes([FLOOR]), sprint = false, calm = false, at = AT) => { for (let i = 0; i < n; i++) c.drive(1 / 60, steer, sprint, at, UP, w, calm); };
  it('turns right with the right key, slower in a sprint, and stops when it is let go', () => {
    const a = first(), b = first(); drive(a, 30, 1); drive(b, 30, 1, undefined, true); expect(a.forward.x).toBeGreaterThan(b.forward.x); expect(b.forward.x).toBeGreaterThan(0.5);
    drive(a, 60); const f = a.forward; drive(a, 60); expect(a.forward.x).toBeCloseTo(f.x, 5); const l = first(); drive(l, 10, -1); expect(l.forward.x).toBeLessThan(0);
  });
  it('looks up at a wall, down over an edge and into a slope, level on flat ground', () => {
    const look = (w: Boxes) => { const c = first(); drive(c, 180, 0, w); return c.pitch; };
    expect(look(new Boxes([FLOOR]))).toBeCloseTo(0.08, 2); expect(look(new Boxes([FLOOR, box(-5, 0, -3, 5, 5, -1)]))).toBeLessThan(-0.1); expect(look(new Boxes([box(-5, -9, -1, 5, 0, 5)]))).toBeCloseTo(0.48, 2);
    expect(look(new Boxes([FLOOR, box(-5, 0, -1, 5, 0.01, 5), box(-5, -9, -9, 5, 0.3, -1.25)]))).toBeLessThan(0.08); expect(look(new Boxes([box(-5, -9, -1, 5, 0, 5), box(-5, -9, -9, 5, -1, -1)]))).toBeGreaterThan(0.3);
  });
  it('leaves the tilt to the mouse for a while', () => { const c = first(); c.look(0, 200, 1, false); const p = c.pitch; drive(c, 80); expect(c.pitch).toBe(p); drive(c, 200); expect(c.pitch).toBeCloseTo(0.08, 2); });
  it('opens the view in a sprint, but not with reduced motion or by hand', () => { const c = first(); drive(c, 200, 0, undefined, true); expect(c.fov).toBeCloseTo(75, 1); drive(c, 200); expect(c.fov).toBeCloseTo(68, 1); drive(c, 100, 0, undefined, true, true); expect(c.fov).toBeCloseTo(68, 1); c.auto = false; drive(c, 100, 1, undefined, true); expect(c.fov).toBeCloseTo(68, 1); expect(c.forward.x).toBe(0); });
  it('follows a tunnel both ways round, unless a key steers', () => {
    const go = (tunnel: ReturnType<typeof vec>, steer = 0) => { const c = first(); for (let i = 0; i < 120; i++) c.drive(1 / 60, i < 20 ? steer : 0, false, AT, UP, new Boxes([FLOOR]), false, i < 20 && steer ? null : tunnel); return c.forward; };
    expect(go(vec(0.6, 0, -0.8)).x).toBeCloseTo(0.6, 1); expect(go(vec(-0.6, 0, 0.8)).x).toBeCloseTo(0.6, 1); expect(go(UP).x).toBeCloseTo(0); const c = first(); drive(c, 10, -1); for (let i = 0; i < 10; i++) c.drive(1 / 60, -1, false, AT, UP, new Boxes([FLOOR]), false, vec(1, 0, -1)); expect(c.forward.x).toBeLessThan(-0.3);
  });
  it('turns after an ant that is led: at most 3 a second, 1.5 with less motion, before any tunnel, and not against a key', () => {
    const go = (n: number, calm = false, steer = 0) => { const c = first(); for (let i = 0; i < n; i++) c.drive(1 / 60, steer, false, AT, UP, new Boxes([FLOOR]), calm, vec(0, 0, 1), vec(-0.1, 0, 1)); return Math.acos(-c.forward.z); };
    expect(go(42) - go(30)).toBeCloseTo(0.6, 1); expect(go(42, true) - go(30, true)).toBeCloseTo(0.3, 1); expect(go(240)).toBeGreaterThan(3); const c = first(); for (let i = 0; i < 20; i++) c.drive(1 / 60, 1, false, AT, UP, new Boxes([FLOOR]), false, null, vec(-1, 0, 0)); expect(c.forward.x).toBeGreaterThan(0.3);
  });
  it('knows for 1.5 s that mouse or keys were used, sideways too, also when it does not turn by itself (W2)', () => {
    for (const use of [(c: FollowCamera) => { c.look(12, 0, 1, false); }, (c: FollowCamera) => { c.look(0, -12, 1, false); }, (c: FollowCamera) => { drive(c, 1, -1); }]) for (const auto of [true, false]) { const c = first(); c.auto = auto; expect(c.untouched).toBe(true); use(c); expect(c.untouched).toBe(false); drive(c, 88); expect(c.untouched).toBe(false); drive(c, 4); expect(c.untouched).toBe(true); c.look(0, 0, 1, false); expect(c.untouched).toBe(true); }
  });
  it('does not count a mouse that is only touched: 12 pixels within 0.25 s, but the view turns with each of them (W2)', () => {
    const moved = (all: [number, number][], pictures = 1) => { const c = first(); for (const [dx, dy] of all) { c.look(dx, dy, 1, false); drive(c, pictures); } return c; };
    const touched = moved([[11, 0]]); expect(touched.untouched).toBe(true); expect(touched.forward.x).toBeGreaterThan(0.02); expect(moved([[0, 11]]).pitch).toBeGreaterThan(0.1);
    expect(moved([[12, 0]]).untouched).toBe(false); expect(moved([[8, 9]]).untouched).toBe(false); expect(moved([[4, 0], [4, 0], [4, 0]], 5).untouched).toBe(false);
    // Slower than that, or to and fro in one place.
    expect(moved([[4, 0], [4, 0], [4, 0], [4, 0]], 8).untouched).toBe(true); expect(moved([[6, 0], [-6, 0], [6, 0], [-6, 0]]).untouched).toBe(true); expect(moved([[11, 0], [1, 0]], 16).untouched).toBe(true);
    // Without the automatic camera too.
    const c = first(); c.auto = false; c.look(11, 0, 1, false); drive(c, 16); c.look(11, 0, 1, false); expect(c.untouched).toBe(true);
  });
  it('smooths small bumps more than turns onto a wall', () => {
    const turn = (up: ReturnType<typeof vec>, auto: boolean) => { const c = first(); c.auto = auto; c.update(1 / 60, AT, up, new Boxes([])); return Math.hypot(c.up.x, c.up.z); }, bump = vec(0, 0.995, 0.0999), wall = vec(0, 0, 1);
    expect(turn(bump, true)).toBeLessThan(turn(bump, false) * 0.65); expect(turn(wall, true)).toBeCloseTo(turn(wall, false));
  });
});
