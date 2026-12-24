import { DT } from './config';
import { STANCE } from './locomotion';
import { gradient, NODE_IDS, type Nest, type NodeId } from './nest';
import { fromAxis, queenBody } from './queen';
import { add, cross, dot, flatten, len, lerp, norm, rotate, scale, sub, UP, vec, type Vec3 } from './vec';

/** Somebody who walks through the nest by themselves, on floors, walls and ceilings. */
export interface Walker {
  /** Middle of the body, at standing height off the wall. */
  position: Vec3; heading: Vec3;
  /** Away from the wall it stands on. */
  up: Vec3;
  /** Units per second; 0 while it stands. */
  speed: number;
}
/** A point to walk by, how near counts as reached, and in a tunnel its direction there. */
export interface Mark { at: Vec3; near: number; along: Vec3 | null }
/** `wall`: away from the wall below it right now; `up` follows that smoothly. */
export interface Stroll { who: Walker; wall: Vec3; way: Mark[] }

/** Points to walk by hang this high over the floor, so that they draw a walker up out of a tunnel that ends in it. */
export const LIFT = 0.5;
/** They go round the middle of a room, where the queen, the nurse and the food are, on a ring at this share of its size. The queen needs more room. */
const ring = (room: NodeId) => (room === 'Q' ? 0.73 : 0.65), BEND = (20 * Math.PI) / 180;
/** Those who meet pass on different sides: how far from the bottom of a tunnel they walk. */
const LANE = 0.6;
/** From here on they mind the player, and the distance they try to keep in a room. */
const MINDS = 6, SHY = 1.5;
/** A way that comes nearer than this to the line through the queen goes round her. */
const ROUND_HER = 1.1;

const turn = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
/** The difference between two angles, the short way round. */
export const between = (from: number, to: number): number => turn(to - from);

export function angleOf(nest: Nest, room: NodeId, p: Vec3): number { const h = nest.half(room)!, q = sub(p, nest.at(room)); return Math.atan2(q.z / h.z, q.x / h.x); }
export function onRing(nest: Nest, room: NodeId, a: number): Vec3 { const h = nest.half(room)!; return nest.floor(room, h.x * ring(room) * Math.cos(a), h.z * ring(room) * Math.sin(a)); }

/** Round the ring of a room the short way. */
export function round(nest: Nest, room: NodeId, from: number, to: number): Mark[] {
  const by = between(from, to), n = Math.max(1, Math.ceil(Math.abs(by) / BEND));
  return Array.from({ length: n }, (_, i) => ({ at: add(onRing(nest, room, from + (by * (i + 1)) / n), UP, LIFT), near: 0.8, along: null }));
}

/** Points in a tunnel as marks with its direction at each of them. */
export const marksIn = (points: readonly Vec3[]): Mark[] =>
  points.map((p, k) => ({ at: p, near: 1, along: points.length < 2 ? null : norm(sub(points[Math.min(k + 1, points.length - 1)], points[Math.min(k, points.length - 2)])) }));

/** The nearest standing place on the wall beside a point, looking along `ahead`. */
export function standing(nest: Nest, p: Vec3, ahead: Vec3): Walker {
  const d = (q: Vec3) => nest.distance(q), out = gradient(d, p, 0.05), up = scale(out, -1);
  return { position: add(p, out, -STANCE - d(p)), up, heading: norm(flatten(ahead, up)), speed: 0 };
}

/**
 * The shortest way from any place in the nest to a room, as marks for a walker: by the mouths of the tunnels, not through
 * the middle of the rooms, and round the queen.
 * @param end where to go in that room; without it the way ends at its mouth, or for the entrance in the open
 */
export function marksTo(nest: Nest, from: Vec3, goal: NodeId, end?: Vec3): Mark[] {
  const free = nest.path(from, goal).filter((p) => !NODE_IDS.some((n) => nest.inRoom(n, p))), way = marksIn(free), last = end && { at: end, near: 0.15, along: null }, first = way[0]?.at ?? end;
  if (!first || !nest.inRoom('Q', from)) return last ? [...way, last] : way;
  const her = queenBody(nest), steps = Array.from({ length: 12 }, (_, i) => lerp(from, first, i / 11)), near = (p: Vec3) => { const q = fromAxis(her, p); return Math.hypot(q.x, q.z); };
  // Whoever talks to her stands beside her already; only the way past her counts.
  const past = first !== end && Math.min(...steps.map(near)) < Math.min(ROUND_HER, near(from) - 0.05);
  return [...(past ? round(nest, 'Q', angleOf(nest, 'Q', from), angleOf(nest, 'Q', first)) : []), ...way, ...(last ? [last] : [])];
}

/** Something to walk on, by how far a place is from it: negative in the air, positive in the ground. */
export interface Surface { distance(p: Vec3): number }

/** One step on a surface, at standing height off it. @param going unit direction along it */
export function tread(on: Surface, w: Pick<Stroll, 'who' | 'wall'>, going: Vec3, pace: number): void {
  const { who } = w, d = (q: Vec3) => on.distance(q), next = add(who.position, going, pace * DT), out = gradient(d, next, 0.05);
  who.position = add(next, out, -STANCE - d(next));
  w.wall = scale(out, -1);
  who.up = norm(lerp(who.up, w.wall, 0.3));
  who.heading = norm(flatten(lerp(who.heading, going, 0.3), who.up));
  who.speed = pace;
}

/** One step on the way. @param player somebody to make room for @returns false once the way is at its end */
export function stride(nest: Surface, w: Stroll, pace: number, player: Vec3 | null): boolean {
  const { who, way } = w, p = who.position;
  // A point counts as passed too once the walker is nearer to the next than it is itself.
  while (way.length && (len(sub(way[0].at, p)) < way[0].near || (way.length > 1 && len(sub(way[1].at, p)) < len(sub(way[1].at, way[0].at))))) way.shift();
  if (!way.length) { who.speed = 0; return false; }
  const { at, along } = way[0], up = w.wall, away = player ? sub(p, player) : null, near = away ? len(away) : Infinity;
  let going = norm(flatten(sub(at, p), up));
  if (along) going = add(going, aside(p, at, along, player), 1.5);
  else if (away && near < SHY) going = add(going, norm(flatten(away, up)), 0.7 * (1 - near / SHY));
  // Straight below or above the next point there is no direction to it; then it just goes on.
  going = norm(flatten(add(going, who.heading, 0.3), up));
  tread(nest, w, going, pace);
  return true;
}

/** Round a tunnel towards the side `want` of its axis: a direction to add to the way along it, of length 0 to 1. @param at the axis beside `p` */
export function towardsSide(p: Vec3, at: Vec3, along: Vec3, want: Vec3): Vec3 {
  const side = norm(flatten(sub(p, at), along)), off = Math.atan2(dot(cross(side, want), along), dot(side, want));
  return scale(cross(along, side), Math.max(-1, Math.min(1, off)));
}

/** Which way round a tunnel it should go: to its lane near the floor, or opposite the player when that one is near. */
function aside(p: Vec3, at: Vec3, along: Vec3, player: Vec3 | null): Vec3 {
  const across = (v: Vec3) => flatten(v, along);
  const lane = rotate(norm(across(vec(0, -1, 0))), along, LANE), minds = player ? Math.max(0, 1 - len(sub(player, p)) / MINDS) : 0;
  return towardsSide(p, at, along, player ? norm(add(lane, norm(across(sub(at, player))), 4 * minds)) : lane);
}

/** Where somebody comes along who walks this way alone, step by step. @param most steps at most @param until ends the way early */
export function walked(nest: Nest, from: Walker, way: Mark[], pace: number, most: number, until: (p: Vec3) => boolean = () => false): Walker[] {
  const w: Stroll = { who: { ...from }, wall: from.up, way: [...way] }, all = [{ ...w.who }];
  while (all.length < most && stride(nest, w, pace, null) && !until(w.who.position)) all.push({ ...w.who });
  return all;
}
