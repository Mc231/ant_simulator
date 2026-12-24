import type { Vec2 } from './config';
import type { Stem } from './stems';
import { suits } from './tick';

/** Where the three tall blades of S2 are looked for, how near to these points at first, and how far from each other. */
const POINTS: readonly Vec2[] = [{ x: 30, z: 20 }, { x: -30, z: 20 }, { x: 0, z: -45 }];
const NEAR = 15, WIDER = 5, FARTHEST = 300, APART = 25;
/** Share of its length above which the player is at the top. */
export const TOP = 0.85;
const flat = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

/** The longest blades near three points (chapter-1 §5, S2). They depend only on the forest, so they are the same in every game. @param blades in catalogue order @returns none if there are not enough for all three */
export function lookouts(blades: readonly Stem[], blocked: (x: number, z: number) => boolean): Stem[] {
  const taken: Stem[] = [], fit = blades.filter((m) => suits(m) && !blocked(m.points[0].x, m.points[0].z));
  for (const p of POINTS) {
    const far = (m: Stem) => flat(m.points[0], p), free = fit.filter((m) => taken.every((t) => flat(t.points[0], m.points[0]) >= APART));
    for (let reach = NEAR; reach <= FARTHEST; reach += WIDER) {
      const near = free.filter((m) => far(m) <= reach);
      if (!near.length) continue;
      taken.push(near.reduce((a, b) => (b.length > a.length || (b.length === a.length && far(b) < far(a)) ? b : a)));
      break;
    }
  }
  return taken.length === POINTS.length ? taken : [];
}
