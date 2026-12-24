import type { Vec2 } from '../sim/config';
import { fresh, type Nestmate } from '../sim/nestmates';
import { Rng } from '../sim/rng';
import { vec } from '../sim/vec';

/**
 * Who is seen behind the main menu (docs/specs/screens.md §4.3). They are extras: the saved colony stands still meanwhile.
 * Everything here follows from the time alone, so there is nothing to keep and nothing that could go wrong for a while.
 */

/** Where the large one stands; she looks along +x, away from the nest and into the picture. */
export const SISTER = vec(8, 0, 0);
/** Seconds at which the scene begins, and at which it stands with reduced motion. */
export const POSED = 12;

/** The trail behind her, from the entrance of the nest towards the berry: fixed by eye. It begins under the shade of the page and ends outside the picture. */
const POINTS: readonly Vec2[] = [{ x: 4.25, z: 0.06 }, { x: 5.79, z: -0.42 }, { x: 6.87, z: -1.06 }, { x: 7.72, z: -1.9 }, { x: 8.4, z: -2.77 }, { x: 9, z: -3.72 }];
/** Those who meet pass each other at this distance, and followers keep at least so much from the one before them. */
export const LANES = 0.8, GAP = 1.5;
/** Units per second, out with empty jaws and home with a piece. */
const PACE = { out: 3, home: 2.8 };
/** Seconds from one walker of a lane to the next, beside the time that the first one stops: long enough to keep `GAP`, and shorter than the way through the picture, so that each lane always has somebody in view. */
const NEXT = { from: 0.56, to: 0.6 };
/** Seconds for which a walker is nowhere before it comes again. */
const AWAY = 0.1;
/** Some stop on the way and feel about: how many of them, how long, and how fast they slow down. */
const STOPS = 0.7, SHORT = 0.35, LONG = 1.6, SLOW = 0.16;
/** Where they stop, as a share of the trail from the nest: where they are seen on both sides of her, those who come home farther to the left. */
const SEEN = { out: { from: 0.53, to: 0.58 }, home: { from: 0.42, to: 0.52 } };
/** So many times each walker comes before a lane begins anew. */
const LAPS = 20;
const FEWEST = 4, MOST = 10;

/** The trail as many short pieces: where each begins, which way it goes, how far that is from its beginning. */
interface Bit extends Vec2 { heading: number; far: number }
const trail: readonly Bit[] = (() => {
  const at = (i: number) => POINTS[Math.max(0, Math.min(POINTS.length - 1, i))], bits: Bit[] = [], STEPS = 24;
  const curve = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
  let far = 0;
  for (let i = 0; i < POINTS.length - 1; i++) for (let k = 0; k < STEPS; k++) {
    const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map(at), p = { x: curve(a.x, b.x, c.x, d.x, k / STEPS), z: curve(a.z, b.z, c.z, d.z, k / STEPS) }, last = bits.at(-1);
    if (last) { const l = Math.hypot(p.x - last.x, p.z - last.z); last.heading = Math.atan2(p.z - last.z, p.x - last.x); far += l; }
    bits.push({ ...p, heading: last?.heading ?? 0, far });
  }
  return bits;
})();
const LENGTH = trail.at(-1)!.far;

/** How many walk past: a grown colony is seen at once. @param ants all of the saved colony with the player's own, 0 without a colony */
export const walkersOf = (ants: number): number => Math.max(FEWEST, Math.min(MOST, Math.round(ants / 4)));

type Way = keyof typeof PACE;
/** One way along the trail: when it begins, and the stop on it. */
interface Walk { begins: number; at: number; stays: number }

/** The walks of one lane in the order in which they begin. Its walkers take turns, and after `LAPS` of each it begins anew. */
class Lane {
  private readonly walks: Walk[] = [];
  private readonly round: number;
  constructor(private readonly way: Way, private readonly walkers: number) {
    const pace = PACE[way], rng = new Rng(way === 'out' ? 7919 : 104729), between = (a: number, b: number) => a + (b - a) * rng.next();
    // The fewer they are the longer each has to stop, or it would have to come again before it has gone.
    const least = Math.max(0, (LENGTH / pace + AWAY - walkers * NEXT.from) / (walkers - 1));
    let begins = 0;
    for (let i = 0; i < walkers * LAPS; i++) {
      const seen = between(SEEN[way].from, SEEN[way].to), lost = Math.max(least, rng.next() < STOPS ? SLOW + between(SHORT, LONG) * between(0.4, 1) : 0);
      this.walks.push({ begins, at: (way === 'out' ? seen : 1 - seen) * (LENGTH / pace), stays: Math.max(0, lost - SLOW) });
      // Whoever comes next waits for a stop too, so that nobody walks into the one before.
      begins += Math.max(lost, 0) + between(NEXT.from, NEXT.to);
    }
    this.round = begins;
  }

  /** How far one of them has come now, or null while it is not on the trail. */
  far(who: number, time: number): number | null {
    const pace = PACE[this.way], now = ((time % this.round) + this.round) % this.round;
    for (let i = who; i < this.walks.length; i += this.walkers) {
      const w = this.walks[i];
      // Whoever began before the lane began anew may still be on its way.
      for (const t of [now - w.begins, now - w.begins + this.round]) {
        if (t < 0) continue;
        const far = pace * (t - (w.stays ? stood(t - w.at, w.stays) : 0));
        if (far < LENGTH) return far;
      }
    }
    return null;
  }
}

/** Seconds lost by a stop, so long after it has begun: slower and slower, standing, faster and faster. */
function stood(t: number, stays: number): number {
  const eased = (s: number) => (s <= 0 ? 0 : s >= SLOW ? s - SLOW / 2 : (s * s) / (2 * SLOW));
  return eased(t) - eased(t - stays - SLOW);
}

const lanes = new Map<number, Record<Way, Lane>>();
/** Those who go out are never those who come home: nobody can tell, and so nobody has to wait for the other lane. */
const lanesOf = (walkers: number) => { let l = lanes.get(walkers); if (!l) lanes.set(walkers, l = { out: new Lane('out', Math.ceil(walkers / 2)), home: new Lane('home', Math.floor(walkers / 2)) }); return l; };

/** Puts somebody on the trail. The lanes wind a little, each in its own way, and everybody keeps to the right. */
function put(a: Nestmate, way: Way, far: number, who: number): void {
  const along = way === 'out' ? far : LENGTH - far;
  let lo = 0, hi = trail.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (trail[mid].far <= along) lo = mid; else hi = mid; }
  const b = trail[lo], c = trail[hi], t = (along - b.far) / (c.far - b.far), turn = c.heading - b.heading, heading = b.heading + turn * t;
  const own = 1.3 * who, sway = 0.07 * Math.sin(along * 1.15 + own), leans = Math.atan(0.07 * 1.15 * Math.cos(along * 1.15 + own)), side = (way === 'out' ? 1 : -1) * (LANES / 2) + sway;
  a.x = b.x + (c.x - b.x) * t - Math.sin(heading) * side;
  a.z = b.z + (c.z - b.z) * t + Math.cos(heading) * side;
  a.heading = heading + leans + (way === 'out' ? 0 : Math.PI);
}

/** As many places as the colony has: the picture draws the one or the other. */
export const troupe = (places: number): Nestmate[] => Array.from({ length: places }, () => fresh('unborn'));

/**
 * Writes who stands and walks behind the main menu into `list`: first the large one, who is not counted, then the walkers.
 * @param ants all of the saved colony, 0 without one
 */
export function extras(time: number, ants: number, list: readonly Nestmate[]): void {
  const n = walkersOf(ants), { out, home } = lanesOf(n), go = Math.ceil(n / 2);
  list.forEach((a, i) => {
    a.state = 'unborn'; a.carrying = null;
    if (i === 0) { Object.assign(a, { state: 'searching', x: SISTER.x, z: SISTER.z, heading: 0 }); return; }
    if (i > n) return;
    const goes = i <= go, far = goes ? out.far(i - 1, time) : home.far(i - 1 - go, time);
    if (far === null) return;
    a.state = goes ? 'searching' : 'returning';
    if (!goes) a.carrying = 'fruit';
    put(a, goes ? 'out' : 'home', far, i);
  });
}
