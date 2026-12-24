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
  it('goes in and out of room D at every stage of digging, and along its walls', () => {
    const wide = new Nest(soil(1.2, 0)), all = airWorld(soil, wide);
    for (const stage of [0, 1, 2, 3]) {
      wide.digStage = stage; const l = new Locomotion(all, add(wide.floor('G', 0, 0), vec(0, STANCE, 0))), h = wide.half('D')!; let falls = 0;
      const ring = [0, 1, 2, 3, 4].map((i) => add(wide.floor('D', h.x * 0.6 * Math.cos(i * 1.5), h.z * 0.6 * Math.sin(i * 1.5)), vec(0, STANCE, 0)));
      // Points of a tunnel that hang in the air of a room lead nowhere for somebody on its floor; the way ends at the mouth.
      const free = (points: Vec3[]) => points.filter((p) => !wide.inRoom('D', p) && !wide.inRoom('G', p)), into = free(wide.path(l.position, 'D')), out = free(wide.path(ring[4], 'G'));
      const walk = (points: Vec3[], what: string, near: number) => points.forEach((p, k) => {
        for (let i = 0; i < 90 && len(sub(l.position, p)) > near; i++) { l.step(sub(p, l.position), 5); if (l.falling) falls++; expect(wide.distance(l.position)).toBeLessThan(0); }
        expect(len(sub(l.position, p)), `stage ${stage}, ${what} ${k}`).toBeLessThanOrEqual(near);
      });
      expect(into.length).toBeGreaterThan(8); walk(into, 'way in', 1.15); walk(ring, 'floor of D', 0.5); expect(wide.inRoom('D', l.position)).toBe(true); walk(out, 'way out', 1.15); walk([add(wide.floor('G', 0, 0), vec(0, STANCE, 0))], 'middle of G', 0.5);
      expect(falls).toBe(0); expect(wide.inRoom('G', l.position)).toBe(true);
    }
  });
  it('stands on the new floor when room D grows below it', () => {
    const wide = new Nest(soil(1.2, 0)), l = new Locomotion(airWorld(soil, wide), add(wide.floor('D', 0.6, 0.4), vec(0, STANCE, 0)));
    for (const stage of [1, 2, 3]) { wide.digStage = stage; for (let i = 0; i < 30; i++) l.step(STILL, 5); expect(l.falling).toBe(false); expect(wide.distance(l.position)).toBeCloseTo(-STANCE, 1); }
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
