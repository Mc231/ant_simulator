import { expect, it } from 'vitest';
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
it('keeps the eyes out of a wall in front', () => { const c = new FollowCamera(); c.switchTo('first'); settle(c, undefined, new Boxes([FLOOR, box(-5, 0, -3, 5, 5, -0.18)])); expect(c.position.z).toBeGreaterThan(-0.15); });
it('turns the eyes towards the surface on a steep climb, but not on the way down', () => {
  const look = (sign: 1 | -1) => { const c = new FollowCamera(); c.switchTo('first'); c.up = vec(0, 0, 1); c.forward = vec(0, sign, 0); settle(c, vec(0, 0, 1), new Boxes([])); return c.position.z - c.target.z; };
  expect(look(1)).toBeCloseTo(Math.sin(0.5)); expect(look(-1)).toBeCloseTo(Math.sin(0.08));
});
