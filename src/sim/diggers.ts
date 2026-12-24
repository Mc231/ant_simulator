import { DT } from './config';
import type { Nest } from './nest';
import { DIG_CREW, LOAD } from './nestmates';
import { add, flatten, norm, scale, sub, UP, vec, type Vec3 } from './vec';
import { marksTo, standing, walked, type Walker } from './walkway';

/** A helper at work, for the picture. */
export interface Digger extends Walker { /** Bites at the wall. */ digs: boolean; /** Has soil in its mandibles. */ loaded: boolean }

/** They hurry in, and walk out with their load a little slower. Seconds they pull at the wall before they go. */
const PACE_IN = 5.5, PACE_OUT = 4.5;
/** Where they stand in room D, as angles from its far side, and how far out. */
const PLACES = [-0.55, 0.55, -1.5, 1.5], NEAR_WALL = 0.74;
const LONGEST = 12 / DT;

/** Way in and way out of each place, for the room as it is dug now. */
interface Trip { in: Walker[]; out: Walker[] }

/**
 * Where the helpers are during the 20 s that a load takes them: from the entrance to their place at the wall, digging,
 * and out again. The rules only count the time (§4); this is for whoever looks.
 */
export class Diggers {
  private stage = -1;
  private trips: Trip[] = [];

  constructor(private readonly nest: Nest) {}

  /** @param place 0 to 3 @param time ticks since it began with this load */
  at(place: number, time: number): Digger {
    if (this.stage !== this.nest.digStage) { this.stage = this.nest.digStage; this.trips = Array.from({ length: DIG_CREW }, (_, i) => this.trip(i)); }
    const { in: come, out: go } = this.trips[place], leaves = LOAD - go.length;
    if (time < come.length) return { ...come[Math.floor(time)], digs: false, loaded: false };
    if (time >= leaves) return { ...go[Math.min(go.length - 1, Math.floor(time - leaves))], digs: false, loaded: true };
    // At the wall: it turns to it, and round again before it goes.
    const at = come[come.length - 1], { nest } = this, wall = norm(flatten(sub(at.position, nest.at('D')), at.up));
    return { position: at.position, up: at.up, heading: wall, speed: 0, digs: true, loaded: false };
  }

  private trip(place: number): Trip {
    const { nest } = this, door = nest.tunnels[0].points[3], h = nest.half('D')!, mouth = sub(nest.mouths('D')[0][0], nest.at('D'));
    const a = Math.atan2(-mouth.z, -mouth.x) + PLACES[place], spot = add(nest.floor('D', h.x * NEAR_WALL * Math.cos(a), h.z * NEAR_WALL * Math.sin(a)), UP, 0.15);
    const out = (p: Vec3) => p.y > nest.y0 - 0.1, begin = standing(nest, add(door, sideOf(place), 0.3), vec(0, -1, 0));
    const come = walked(nest, begin, marksTo(nest, begin.position, 'D', spot), PACE_IN, LONGEST), last = come[come.length - 1];
    return { in: come, out: walked(nest, { ...last, heading: scale(last.heading, -1) }, marksTo(nest, last.position, 'E'), PACE_OUT, LONGEST, out) };
  }
}

/** So that they do not come down the shaft in single file. */
const sideOf = (place: number): Vec3 => vec(Math.cos(place * 1.6), 0, Math.sin(place * 1.6));
