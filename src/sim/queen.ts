import type { Nest } from './nest';
import { add, dot, flatten, len, norm, scale, sub, UP, vec, type Vec3 } from './vec';

/** Height of the middle of the queen's body over the floor. */
export const QUEEN_HEIGHT = 0.5;
/** Her solid body: how far it reaches behind and in front of her middle, and how thick it is. */
const BEHIND = 1.6, AHEAD = 1.3, RADIUS = 0.7;

/** Something solid with round ends that cannot be climbed: everything nearer than `radius` to the line from `a` to `b`. One that moves is changed in place. */
export interface Capsule {
  a: Vec3; b: Vec3; radius: number;
  /** How fast it pushes out whoever is in it, in units/s; without it gently. */
  push?: number;
}

/** Where the queen looks: at the tunnel that the shortest way from the entrance comes through. */
export function queenLooks(nest: Nest): Vec3 {
  const way = nest.route('E', 'Q'), before = way[way.length - 2], door = nest.tunnels.map((t) => [t.from, t.to]).filter((ends) => ends.includes('Q')).findIndex((ends) => ends.includes(before));
  return norm(flatten(sub(nest.mouths('Q')[door][0], nest.at('Q')), UP));
}

/** The queen as something that nobody can walk through. */
export function queenBody(nest: Nest): Capsule {
  const at = add(nest.floor('Q', 0, 0), UP, QUEEN_HEIGHT), looks = queenLooks(nest);
  return { a: add(at, looks, -BEHIND), b: add(at, looks, AHEAD), radius: RADIUS };
}

/** From the nearest point of the line in a capsule to a place. */
export function fromAxis(c: Capsule, p: Vec3): Vec3 {
  const s = sub(c.b, c.a), k = Math.min(1, Math.max(0, dot(sub(p, c.a), s) / dot(s, s)));
  return sub(p, add(c.a, s, k));
}

/** How far along the surface with normal `up` a place must move to be `reach` away from the line of a capsule. */
export function wayOut(c: Capsule, p: Vec3, up: Vec3, reach: number): Vec3 {
  const q = fromAxis(c, p), side = flatten(q, up), s = len(side);
  // Right above or below the line there is no nearest side: go to one side of it.
  const axis = flatten(sub(c.b, c.a), up), out = s > 1e-3 ? scale(side, 1 / s) : norm(vec(axis.z, 0, -axis.x)), k = dot(q, out);
  return scale(out, Math.max(0, Math.sqrt(Math.max(0, k * k + reach * reach - dot(q, q))) - k));
}
