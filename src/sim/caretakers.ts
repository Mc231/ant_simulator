import { DT } from './config';
import { STANCE } from './locomotion';
import { gradient, type Nest, type NodeId } from './nest';
import type { Rng } from './rng';
import { add, flatten, len, norm, scale, sub, UP, type Vec3 } from './vec';
import { angleOf, between, marksIn, onRing, round, stride, type Mark, type Stroll, type Walker } from './walkway';

/** A worker that only belongs to the picture: never counted, called, hurt or taken over. */
export type Caretaker = Walker;

export const CREW = 6, PACE = 3;
/** Rooms they work in; the second nursery is one more once it is there. */
export const HAUNTS: readonly NodeId[] = ['S', 'Q', 'N', 'G'];
const STAND_MIN = 2, STAND_MAX = 5, SPOTS = 24;
/** Angle that a standing place keeps from a tunnel, and distance from brood and from each other. */
const MOUTH = (50 * Math.PI) / 180, APART = 1.2;

interface Spot { room: NodeId; angle: number; at: Vec3 }
interface Walk extends Stroll { spot: Spot; wait: number }

/** The caretakers, walking between the rooms on floors and walls. */
export class Caretakers {
  readonly all: readonly Caretaker[];
  private readonly walks: Walk[];
  private haunts = HAUNTS;
  private spots: Spot[];

  /** @param brood places that stay free */
  constructor(private readonly nest: Nest, private readonly rng: Rng, private readonly brood: readonly Vec3[]) {
    this.spots = HAUNTS.flatMap((room) => this.spotsIn(room));
    this.walks = [];
    for (let i = 0; i < CREW; i++) {
      const spot = this.choose([HAUNTS[i % HAUNTS.length]]), up = scale(gradient((p) => nest.distance(p), add(spot.at, UP, STANCE), 0.05), -1), inward = sub(nest.at(spot.room), spot.at);
      this.walks.push({ who: { position: add(spot.at, up, STANCE), heading: norm(flatten(inward, up)), up, speed: 0 }, wall: up, spot, way: [], wait: this.pause() });
    }
    this.all = this.walks.map((w) => w.who);
  }

  /** They work in one more room from now on. */
  open(room: NodeId): void { if (this.haunts.includes(room)) return; this.haunts = [...this.haunts, room]; this.spots = [...this.spots, ...this.spotsIn(room)]; }

  private spotsIn(room: NodeId): Spot[] {
    const { nest } = this, mouths = nest.mouths(room).map((m) => angleOf(nest, room, m[0]));
    return Array.from({ length: SPOTS }, (_, i) => (i / SPOTS) * 2 * Math.PI).filter((a) => mouths.every((m) => Math.abs(between(m, a)) > MOUTH))
      .map((angle) => ({ room, angle, at: onRing(nest, room, angle) })).filter((s) => this.brood.every((b) => len(sub(b, s.at)) > APART));
  }

  step(player: Vec3): void {
    for (const w of this.walks) {
      if (w.way.length) { if (!stride(this.nest, w, PACE, player)) w.wait = this.pause(); continue; }
      if (--w.wait > 0) continue;
      const to = this.choose(this.haunts.filter((r) => r !== w.spot.room));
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

  private wayTo(from: Spot, to: Spot): Mark[] {
    const { nest } = this, rooms = nest.route(from.room, to.room), way: Mark[] = [];
    let angle = from.angle;
    for (let i = 1; i < rooms.length; i++) {
      const a = rooms[i - 1], b = rooms[i], t = nest.tunnels.find((v) => (v.from === a && v.to === b) || (v.to === a && v.from === b))!;
      const points = (t.from === a ? t.points : [...t.points].reverse()).filter((p) => !nest.inRoom(a, p) && !nest.inRoom(b, p));
      if (this.haunts.includes(a)) way.push(...round(nest, a, angle, angleOf(nest, a, points[0])));
      way.push(...marksIn(points));
      if (this.haunts.includes(b)) angle = angleOf(nest, b, points[points.length - 1]);
    }
    way.push(...round(nest, to.room, angle, to.angle));
    Object.assign(way[way.length - 1], { at: add(to.at, UP, STANCE), near: 0.15 });
    return way;
  }
}
