import { DT } from './config';
import { STANCE } from './locomotion';
import { gradient, NODES, type Nest, type NodeId } from './nest';
import type { Rng } from './rng';
import { add, cross, dot, flatten, len, lerp, norm, rotate, scale, sub, UP, vec, type Vec3 } from './vec';

/** A worker that only belongs to the picture: never counted, called, hurt or taken over. */
export interface Caretaker {
  /** Middle of the body, at standing height off the wall. */
  position: Vec3; heading: Vec3;
  /** Away from the wall it stands on. */
  up: Vec3;
  /** Units per second; 0 while it stands. */
  speed: number;
}

export const CREW = 6, PACE = 3;
/** Rooms they work in. */
export const HAUNTS: readonly NodeId[] = ['S', 'Q', 'N', 'G'];
const STAND_MIN = 2, STAND_MAX = 5;
/** They go round the middle of a room, where the queen, the nurse and the food are, on a ring at this share of its size. The queen needs more room. */
const ring = (room: NodeId) => (room === 'Q' ? 0.73 : 0.65), SPOTS = 24, BEND = (20 * Math.PI) / 180;
/** Points to walk by hang this high over the floor, so that they draw a walker up out of a tunnel that ends in it. */
const LIFT = 0.5;
/** Angle that a standing place keeps from a tunnel, and distance from brood and from each other. */
const MOUTH = (50 * Math.PI) / 180, APART = 1.2;
/** Those who meet pass on different sides: how far from the bottom of a tunnel they walk. */
const LANE = 0.6;
/** From here on they mind the player, and the distance they try to keep in a room. */
const MINDS = 6, SHY = 1.5;

interface Spot { room: NodeId; angle: number; at: Vec3 }
/** A point to walk by, how near counts as reached, and in a tunnel its direction there. */
interface Mark { at: Vec3; near: number; along: Vec3 | null }
/** `wall`: away from the wall below it right now; `up` follows that smoothly. */
interface Walk { who: Caretaker; wall: Vec3; spot: Spot; way: Mark[]; wait: number }

const turn = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

/** The caretakers, walking between the rooms on floors and walls. */
export class Caretakers {
  readonly all: readonly Caretaker[];
  private readonly walks: Walk[];
  private readonly spots: Spot[];

  /** @param brood places that stay free */
  constructor(private readonly nest: Nest, private readonly rng: Rng, brood: readonly Vec3[]) {
    this.spots = HAUNTS.flatMap((room) => {
      const mouths = nest.mouths(room).map((m) => this.angleOf(room, m[0]));
      return Array.from({ length: SPOTS }, (_, i) => (i / SPOTS) * 2 * Math.PI).filter((a) => mouths.every((m) => Math.abs(turn(a - m)) > MOUTH))
        .map((angle) => ({ room, angle, at: this.onRing(room, angle) })).filter((s) => brood.every((b) => len(sub(b, s.at)) > APART));
    });
    this.walks = [];
    for (let i = 0; i < CREW; i++) {
      const spot = this.choose([HAUNTS[i % HAUNTS.length]]), up = scale(gradient((p) => nest.distance(p), add(spot.at, UP, STANCE), 0.05), -1), inward = sub(nest.at(spot.room), spot.at);
      this.walks.push({ who: { position: add(spot.at, up, STANCE), heading: norm(flatten(inward, up)), up, speed: 0 }, wall: up, spot, way: [], wait: this.pause() });
    }
    this.all = this.walks.map((w) => w.who);
  }

  step(player: Vec3): void {
    for (const w of this.walks) {
      if (w.way.length) { this.walk(w, player); continue; }
      if (--w.wait > 0) continue;
      const to = this.choose(HAUNTS.filter((r) => r !== w.spot.room));
      w.way = this.wayTo(w.spot, to);
      w.spot = to;
    }
  }

  /** Numbers for the fingerprint of the session. */
  get state(): number[] { return this.walks.flatMap((w) => [w.who.position.x, w.who.position.y, w.who.position.z, w.wait, w.way.length]); }

  private pause(): number { return Math.round((STAND_MIN + this.rng.next() * (STAND_MAX - STAND_MIN)) / DT); }

  /** Any of the rooms, and a place in it where nobody else stands or is going. The crew is too small to fill two rooms. */
  private choose(rooms: readonly NodeId[]): Spot {
    const pick = <T>(of: readonly T[]) => of[Math.floor(this.rng.next() * of.length)];
    const free = rooms.map((r) => this.spots.filter((s) => s.room === r && this.walks.every((w) => len(sub(w.spot.at, s.at)) > APART)));
    return pick(pick(free.filter((f) => f.length)));
  }

  private angleOf(room: NodeId, p: Vec3): number { const h = NODES[room].half!, q = sub(p, this.nest.at(room)); return Math.atan2(q.z / h.z, q.x / h.x); }
  private onRing(room: NodeId, a: number): Vec3 { const h = NODES[room].half!; return this.nest.floor(room, h.x * ring(room) * Math.cos(a), h.z * ring(room) * Math.sin(a)); }

  /** Round the ring of a room the short way. */
  private round(room: NodeId, from: number, to: number): Mark[] {
    const by = turn(to - from), n = Math.max(1, Math.ceil(Math.abs(by) / BEND));
    return Array.from({ length: n }, (_, i) => ({ at: add(this.onRing(room, from + (by * (i + 1)) / n), UP, LIFT), near: 0.8, along: null }));
  }

  private wayTo(from: Spot, to: Spot): Mark[] {
    const { nest } = this, rooms = nest.route(from.room, to.room), way: Mark[] = [];
    let angle = from.angle;
    for (let i = 1; i < rooms.length; i++) {
      const a = rooms[i - 1], b = rooms[i], t = nest.tunnels.find((v) => (v.from === a && v.to === b) || (v.to === a && v.from === b))!;
      const points = (t.from === a ? t.points : [...t.points].reverse()).filter((p) => !nest.inRoom(a, p) && !nest.inRoom(b, p));
      if (HAUNTS.includes(a)) way.push(...this.round(a, angle, this.angleOf(a, points[0])));
      way.push(...points.map((p, k) => ({ at: p, near: 1, along: norm(sub(points[Math.min(k + 1, points.length - 1)], points[Math.min(k, points.length - 2)])) })));
      if (HAUNTS.includes(b)) angle = this.angleOf(b, points[points.length - 1]);
    }
    way.push(...this.round(to.room, angle, to.angle));
    Object.assign(way[way.length - 1], { at: add(to.at, UP, STANCE), near: 0.15 });
    return way;
  }

  private walk(w: Walk, player: Vec3): void {
    const { who, way } = w, p = who.position, d = (q: Vec3) => this.nest.distance(q);
    // A point counts as passed too once the walker is nearer to the next than it is itself.
    while (way.length && (len(sub(way[0].at, p)) < way[0].near || (way.length > 1 && len(sub(way[1].at, p)) < len(sub(way[1].at, way[0].at))))) way.shift();
    if (!way.length) { who.speed = 0; w.wait = this.pause(); return; }
    const { at, along } = way[0], up = w.wall, away = sub(p, player), near = len(away);
    let going = norm(flatten(sub(at, p), up));
    if (along) going = add(going, this.aside(p, at, along, player), 1.5);
    else if (near < SHY) going = add(going, norm(flatten(away, up)), 0.7 * (1 - near / SHY));
    // Straight below or above the next point there is no direction to it; then it just goes on.
    going = norm(flatten(add(going, who.heading, 0.3), up));
    const next = add(p, going, PACE * DT), out = gradient(d, next, 0.05);
    who.position = add(next, out, -STANCE - d(next));
    w.wall = scale(out, -1);
    who.up = norm(lerp(who.up, w.wall, 0.3));
    who.heading = norm(flatten(lerp(who.heading, going, 0.3), who.up));
    who.speed = PACE;
  }

  /** Which way round a tunnel it should go: to its lane near the floor, or opposite the player when that one is near. */
  private aside(p: Vec3, at: Vec3, along: Vec3, player: Vec3): Vec3 {
    const across = (v: Vec3) => flatten(v, along), side = norm(across(sub(p, at)));
    const lane = rotate(norm(across(vec(0, -1, 0))), along, LANE), minds = Math.max(0, 1 - len(sub(player, p)) / MINDS);
    const want = norm(add(lane, norm(across(sub(at, player))), 4 * minds)), off = Math.atan2(dot(cross(side, want), along), dot(side, want));
    return scale(cross(along, side), Math.max(-1, Math.min(1, off)));
  }
}
