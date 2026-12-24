import { expect, it } from 'vitest';
import { extras, troupe } from '../game/title-scene';
import type { World } from '../sim/locomotion';
import { cross, dot, norm, sub, type Vec3 } from '../sim/vec';
import { overNest, type View } from './standing';

const flat = { terrain: () => 0 } as unknown as World;
/** Where a place on the ground stands in a wide window: 0 at its left edge, 1 at its right one. */
const share = (v: View, x: number, z: number): number => {
  const ahead: Vec3 = norm(sub(v.target, v.position)), right = norm(cross(ahead, v.up)), p = sub({ x, y: 0.1, z }, v.position);
  return 0.5 + dot(p, right) / dot(p, ahead) / (2 * Math.tan((v.fov * Math.PI) / 360) * (16 / 9));
};

/** The middle of an ant between these is seen: the shade of the page is thinner than half from 48% on, and at 98% half of the ant is still there. */
const FROM = 0.48, TO = 0.98;
it.each([1, 13, 20, 24, 30, 40, 60])('behind the main menu at least two walkers are in view at every moment, with a colony of %i (L14)', (ants) => {
  const list = troupe(60), eyes: View[] = [overNest(flat, 0, true)], least = { searching: 99, returning: 99 }; let most = 0;
  // The eye has a clock of its own, so that any place of it may meet any moment: over so long it comes everywhere on its way.
  for (let t = 0; t < 1200; t += 13) eyes.push(overNest(flat, t, false));
  // Longer than either lane takes to begin anew. Each of the two always has somebody in view, so it does not matter how they meet.
  for (let t = 0; t < 400; t += 0.1) {
    extras(t, ants, list);
    const walk = list.slice(1).filter((a) => a.state !== 'unborn');
    for (const v of eyes) {
      const seen = walk.filter((a) => { const s = share(v, a.x, a.z); return s > FROM && s < TO; });
      for (const way of ['searching', 'returning'] as const) least[way] = Math.min(least[way], seen.filter((a) => a.state === way).length);
      most = Math.max(most, seen.length);
    }
  }
  expect(least.searching).toBeGreaterThanOrEqual(1); expect(least.returning).toBeGreaterThanOrEqual(1); expect(most).toBeLessThanOrEqual(5);
});
