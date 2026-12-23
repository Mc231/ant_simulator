import { describe, expect, it } from 'vitest';
import { airWorld } from './airworld';
import { Locomotion, STANCE } from './locomotion';
import { Nest, type NodeId } from './nest';
import { add, len, norm, sub, vec, type Vec3 } from './vec';

/** A mound over the nest and gentle hills around it. */
const soil = (x: number, z: number) => 0.9 * Math.exp(-(x * x + z * z) / 5.8) + 0.2 * Math.sin(x * 0.7) * Math.cos(z * 0.6);
const nest = new Nest(soil(1.2, 0)), world = airWorld(soil, nest), DOWN = vec(0, -1, 0), STILL = vec(0, 0, 0);
/** Walks by the points, towards the furthest one in sight, until the last is as near as walls and ceiling allow. */
const follow = (l: Locomotion, points: Vec3[]) => {
  const end = points[points.length - 1], near = Math.max(1, 0.5 - nest.distance(end)); let falls = 0, i = 0, n = 0;
  for (; len(sub(l.position, end)) > near && n < 900; n++) {
    // The furthest point in sight, as a player would steer.
    for (let k = i + 1; k < points.length && k < i + 6; k++) { const d = sub(points[k], l.position); if (!world.ray(l.position, norm(d), len(d))) i = k; }
    l.step(sub(points[i], l.position), 5); if (l.falling) falls++; expect(world.depth(l.position)).toBeLessThan(0.05);
  }
  expect(n, JSON.stringify([l.position, end, l.up])).toBeLessThan(900);
  return falls;
};

describe('soil and nest as one surface', () => {
  it('finds the soil outside, the hole at the entrance and walls inside', () => {
    expect(world.ray(vec(30, 5, 3), DOWN, 20)!.point.y).toBeCloseTo(soil(30, 3), 2);
    const hole = world.ray(vec(0.05, 3, 0), DOWN, 12)!; expect(hole.point.y).toBeLessThan(soil(0, 0) - 1);
    const s = nest.at('S'), up = world.ray(s, vec(0, 1, 0), 5)!, west = world.ray(s, vec(-1, 0, 0), 9)!;
    expect(up.normal.y).toBeLessThan(-0.95); expect(up.distance).toBeCloseTo(1.8, 0); expect(west.normal.x).toBeGreaterThan(0.95); expect(world.ray(s, vec(-1, 0, 0), 2)).toBeNull();
  });
  it('measures how deep a point is in the ground', () => { expect(world.depth(vec(30, soil(30, 0) - 2, 0))).toBeCloseTo(2); expect(world.depth(nest.at('Q'))).toBe(0); expect(world.depth(vec(5, 4, 5))).toBe(0); expect(airWorld(soil).depth(nest.at('Q'))).toBeGreaterThan(15); });
  it('finds the surface from just inside the ground, but only looking into it', () => { const p = vec(30, soil(30, 0) - 0.1, 0); expect(world.ray(p, DOWN, 1)!.distance).toBe(0); expect(world.ray(p, vec(0, 1, 0), 1)).toBeNull(); expect(world.ray(add(p, DOWN), DOWN, 1)).toBeNull(); });
});

describe('walking in the nest', () => {
  it('goes from the mound to every room and out again on its own feet', () => {
    const l = new Locomotion(world, vec(0, soil(0, 5) + STANCE, 5), vec(0, 0, -1)); let falls = 0;
    // To the rim first, then by the shortest ways.
    falls += follow(l, [vec(0, soil(0, 1.4), 1.4)]);
    let here: NodeId = 'E';
    for (const goal of ['S', 'Q', 'N', 'D', 'G', 'E'] as const) { falls += follow(l, nest.path(nest.at(here), goal).filter((p) => p.y < nest.y0)); here = goal; }
    for (let i = 0; i < 200 && Math.hypot(l.position.x, l.position.z) < 4; i++) { l.step(l.up.y > 0.6 && l.position.y > nest.y0 ? vec(-1, 0, 0) : vec(0, 1, 0), 5); if (l.falling) falls++; }
    expect(l.position.y).toBeGreaterThan(soil(l.position.x, l.position.z)); expect(l.up.y).toBeGreaterThan(0.9); expect(falls).toBe(0);
  });
  it('lands on the floor of a room after a fall', () => { const s = nest.at('S'), l = new Locomotion(world, s); l.falling = true; for (let i = 0; i < 20; i++) l.step(STILL, 5); expect(l.falling).toBe(false); expect(l.up.y).toBeGreaterThan(0.9); expect(world.depth(l.position)).toBe(0); });
  it('brings an ant back that ended up in the soil', () => {
    const l = new Locomotion(world, vec(20, soil(20, 0) + STANCE, 0)); for (let i = 0; i < 3; i++) l.step(STILL, 5); const p = l.position;
    l.position = vec(0, -10, 0); l.falling = true; l.step(STILL, 5); expect(l.falling).toBe(false); expect(len(sub(l.position, p))).toBeLessThan(0.01);
  });
  it('walks on the ceiling', () => {
    const s = nest.at('S'), roof = world.ray(s, vec(0, 1, 0), 5)!, l = new Locomotion(world, add(roof.point, roof.normal, STANCE)); l.up = roof.normal; l.heading = l.going = norm(vec(1, 0, 0));
    for (let i = 0; i < 12; i++) l.step(vec(1, 0, 0), 5); expect(l.falling).toBe(false); expect(l.up.y).toBeLessThan(-0.7); expect(l.position.x).toBeGreaterThan(s.x + 1);
  });
});
