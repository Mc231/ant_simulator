import { HALF } from './config';
import type { HomeField } from './flow';
import type { Nest } from './nest';
import { add, vec, type Vec3 } from './vec';

/** What a falling piece of food can meet (chapter-1 §3.1). */
export interface Floors { home: HomeField; soil(x: number, z: number): number; nest?: Nest }
export interface Rest { at: Vec3; /** On a floor of the nest. */ inside: boolean }

/** Outside the delivery zone; clear of the edge of the area; between two pieces; half the height of a piece. */
const ZONE = 5, EDGE = HALF - 1, APART = 0.4, LIES = 0.1;
/** Places that are tried, on a spiral: up to 22 away above ground, up to 2 in the nest. */
const TRIES = 4000, TRIES_INSIDE = 40;
/** How far the straight way home should be open, and how much farther a place counts where it is not. */
const OPEN = 20, SHUT = 4;
/** Depth below the soil that counts as in the nest, height above the first junction that counts as the entrance, step of falling. */
const DEEP = 0.5, SHAFT = 1, STEP = 0.05;

const spiral = (p: Vec3, k: number): Vec3 => { const r = 0.35 * Math.sqrt(k), a = k * 2.39996; return vec(p.x + r * Math.cos(a), p.y, p.z + r * Math.sin(a)); };
const apart = (p: Vec3, lying: readonly Vec3[]) => lying.every((l) => Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) >= APART);

/** Where a piece of food that is let go comes to rest. One that lies already stays where it is. @param lying pieces it must not lie in @param zone walking distance that it keeps from the nest */
export function restingPlace(p: Vec3, floors: Floors, lying: readonly Vec3[], zone = ZONE): Rest {
  const { home, soil, nest } = floors;
  if (nest && soil(p.x, p.z) - p.y > DEEP) return { at: inNest(p, nest, lying), inside: true };
  const start = vec(Math.min(EDGE, Math.max(-EDGE, p.x)), 0, Math.min(EDGE, Math.max(-EDGE, p.z)));
  let best = start, least = Infinity;
  for (let k = 0; k < TRIES; k++) {
    const c = spiral(start, k), d = home.at(c.x, c.z), away = Math.hypot(c.x - start.x, c.z - start.z);
    if (away >= least) break;
    if (Math.max(Math.abs(c.x), Math.abs(c.z)) > EDGE || d < zone || d === Infinity || home.isTight(c.x, c.z)) continue;
    c.y = soil(c.x, c.z) + LIES;
    if (!apart(c, lying)) continue;
    // Straight below is best, whatever lies on the way home.
    const score = away + (k === 0 || home.open(c, { x: 0, z: 0 }, OPEN) ? 0 : SHUT);
    if (score < least) { best = c; least = score; }
  }
  return { at: best, inside: false };
}

function inNest(p: Vec3, nest: Nest, lying: readonly Vec3[]): Vec3 {
  const down = (q: Vec3): Vec3 => { let at = q; for (let n = add(at, vec(0, -STEP, 0)); nest.distance(n) <= -LIES; n = add(at, vec(0, -STEP, 0))) at = n; return at; };
  const junction = nest.at('J1'), start = p.y > junction.y + SHAFT || nest.distance(p) > 0 ? junction : p;
  for (let k = 0; k < TRIES_INSIDE; k++) {
    const c = spiral(start, k);
    if (nest.distance(c) > -LIES * 0.8) continue;
    const at = down(c);
    if (apart(at, lying)) return at;
  }
  return down(start);
}
