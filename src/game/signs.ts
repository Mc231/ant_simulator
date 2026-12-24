import { STANCE } from '../sim/locomotion';
import { NODE_IDS, type Nest, type NodeId } from '../sim/nest';
import { add, dot, len, lerp, norm, scale, sub, UP, vec, type Vec3 } from '../sim/vec';
import { marksTo, standing, walked, type Mark } from '../sim/walkway';
import { aimOf, wayOf } from './goals';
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
/** Through a room the line keeps to the lower half of its wall: how strongly it is drawn down, and how far it must go round the room for that to matter, as a cosine. */
const DOWN = 0.6, NEAR_BY = 0.5;

/**
 * The way over the wall of a room, as marks between two places at it: down the side and over the floor. Whoever only heads
 * for the next place, as `walked` does, gets on to the ceiling of the queen's room, whose tunnels end high up, and turns in circles over her.
 */
function roundRoom(nest: Nest, room: NodeId, from: Vec3, to: Vec3): Mark[] {
  const c = nest.at(room), h = nest.half(room)!, out = (p: Vec3) => { const q = sub(p, c); return norm(vec(q.x / h.x, q.y / h.y, q.z / h.z)); }, u = out(from), v = out(to);
  if (dot(u, v) > NEAR_BY) return [];
  return [0.25, 0.5, 0.75].map((t) => { const q = scale(norm(add(lerp(u, v, t), UP, -DOWN * Math.sin(Math.PI * t))), 0.85); return { at: add(c, vec(q.x * h.x, q.y * h.y, q.z * h.z)), near: 0.8, along: null }; });
}
/** The marks of `marksTo`, with the way through every room between them. */
function withRooms(nest: Nest, from: Vec3, marks: readonly Mark[]): Mark[] {
  return marks.flatMap((m, i) => {
    const before = marks[i - 1], a = before?.at ?? from, mid = lerp(a, m.at, 0.5), room = (before ? before.along : !m.along) && NODE_IDS.find((n) => nest.inRoom(n, mid));
    return room ? [...roundRoom(nest, room, a, m.at), m] : [m];
  });
}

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
 * The line that leads the player through the nest: where an ant would walk from here to the chosen goal or that of the star, on floors and
 * up the walls, as points on the wall. Empty above ground.
 */
export function guideLine(run: Session): Vec3[] {
  const { nest, body } = run;
  if (!nest || !run.inside) return [];
  // Inside, the way always leads to a room or the entrance.
  const star = aimOf(run), goal = wayOf(run, star).goal as NodeId;
  const p = body.position, end = goal === 'E' ? undefined : star?.room === goal ? star.at : nest.floor(goal, 0, 0);
  const from = standing(nest, p, run.heading), there = nest.inRoom(goal, p) && end;
  const stop = goal === 'S' || !star || run.dialogue.people.some((q) => q.at === star.at) ? BEFORE : AT;
  const steps = walked(nest, from, withRooms(nest, p, there ? [{ at: there, near: 0.15, along: null }] : marksTo(nest, p, goal, end)), PACE, LINE_POINTS * EACH, (q) => q.y > nest.y0 || (!!end && len(sub(q, end)) < stop));
  return steps.filter((_, i) => i % EACH === 0).map((w) => add(w.position, w.up, -STANCE));
}

/** Which goal the line leads to: it changes with the goal, and not while the player walks. */
export function goalKey(run: Session): string {
  const aim = aimOf(run), { goal } = wayOf(run, aim);
  return aim && aim.room === goal ? `${goal} ${aim.label} ${aim.at.x.toFixed(1)} ${aim.at.z.toFixed(1)}` : goal;
}

/** Without the key for smelling the line shows at this share of its full strength, and it comes and goes in so many seconds. */
const QUIET = 0.6, FADES = 0.5;
/** How strongly the line shows (nest-way §2.1). */
export class LineLight {
  private share = 0;

  /** Once per picture. @param on there is a line now @param smells how strongly the player smells, 0 to 1 @param still it neither comes nor goes slowly @returns its strength, 0 to 1 */
  step(dt: number, on: boolean, smells: number, still: boolean): number {
    const by = still ? 1 : dt / FADES;
    this.share = Math.max(0, Math.min(1, this.share + (on ? by : -by)));
    return this.share * (QUIET + (1 - QUIET) * smells);
  }
}

/** The line is worked out anew after so much way. */
const MOVED = 0.35;
/** The line of `guideLine`, worked out only when the player has moved, the goal has changed or the nest has grown. */
export class Trail {
  points: readonly Vec3[] = [];
  private from: Vec3 | null = null;
  private seen = '';
  private run: Session | null = null;

  /** The next look works it out anew. */
  forget(): void { this.from = null; }

  /** @param key of the goal now */
  update(run: Session, key = goalKey(run)): readonly Vec3[] {
    const { position: p } = run.body, seen = `${key} ${run.nest?.digStage}`;
    if (this.from && run === this.run && seen === this.seen && len(sub(p, this.from)) < MOVED) return this.points;
    this.run = run; this.seen = seen; this.from = p;
    return (this.points = guideLine(run));
  }
}
