import { STANCE } from '../sim/locomotion';
import { NODE_IDS, type Nest, type NodeId } from '../sim/nest';
import { add, len, norm, sub, type Vec3 } from '../sim/vec';
import { marksTo, standing, walked } from '../sim/walkway';
import { starOf, wayOf } from './goals';
import type { Session } from './session';

/** What a sign can say, in the order in which the signs of one mouth follow each other into the tunnel. */
export const SIGNS = ['S', 'N', 'Q', 'E'] as const;
export type Sign = (typeof SIGNS)[number];
/** A mouth of a tunnel, the direction into it, and what lies that way. */
export interface Post { at: Vec3; into: Vec3; signs: Sign[] }

/** A sign reaches so far into its tunnel (colony spec §4.4). */
export const SIGN_LENGTH = 2;
/** Points of the line lie this far apart, and it is so long at most. */
export const LINE_STEP = 0.6, LINE_POINTS = 24;
const PACE = 9, EACH = 2;
/** The line stops so far from its goal: before somebody, or the pile in the store, which take up room themselves, and at a place on the floor. */
const BEFORE = 1, AT = 0.3;

/** The signs at the mouths of one room or junction. Rooms have them too: from inside one sees what lies beyond each tunnel. */
export function postsOf(nest: Nest, node: NodeId): Post[] {
  const doors = nest.tunnels.filter((t) => t.from === node || t.to === node), mouths = nest.mouths(node);
  return doors.map((t, i) => ({ at: mouths[i][0], into: norm(sub(mouths[i][Math.min(2, mouths[i].length - 1)], mouths[i][0])), signs: nest.signs(node, t.from === node ? t.to : t.from) as Sign[] })).filter((p) => p.signs.length);
}

/** The signs around a place, nearest first, at most `most`. */
export function signsNear(nest: Nest, p: Vec3, most: number): Post[] {
  return NODE_IDS.filter((n) => nest.half(n)).flatMap((n) => postsOf(nest, n)).sort((a, b) => len(sub(a.at, p)) - len(sub(b.at, p))).slice(0, most);
}

/**
 * The line that leads the player through the nest: where an ant would walk from here to the goal of the star, on floors and
 * up the walls, as points on the wall. Empty above ground.
 */
export function guideLine(run: Session): Vec3[] {
  const { nest, body } = run;
  if (!nest || !run.inside) return [];
  // Inside, the way always leads to a room or the entrance.
  const star = starOf(run), goal = wayOf(run, star).goal as NodeId;
  const p = body.position, end = goal === 'E' ? undefined : star?.room === goal ? star.at : nest.floor(goal, 0, 0);
  const from = standing(nest, p, run.heading), there = nest.inRoom(goal, p) && end;
  const stop = goal === 'S' || !star || run.dialogue.people.some((q) => q.at === star.at) ? BEFORE : AT;
  const steps = walked(nest, from, there ? [{ at: there, near: 0.15, along: null }] : marksTo(nest, p, goal, end), PACE, LINE_POINTS * EACH, (q) => q.y > nest.y0 || (!!end && len(sub(q, end)) < stop));
  return steps.filter((_, i) => i % EACH === 0).map((w) => add(w.position, w.up, -STANCE));
}
