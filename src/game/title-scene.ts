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
const POINTS: readonly Vec2[] = [{ x: 2.28, z: 0.42 }, { x: 4.25, z: 0.06 }, { x: 5.79, z: -0.42 }, { x: 6.87, z: -1.06 }, { x: 7.72, z: -1.9 }, { x: 8.4, z: -2.77 }, { x: 9, z: -3.72 }];
/** Those who meet pass each other at this distance, and followers keep at least so much from the one before them. */
export const LANES = 0.8, GAP = 1.5;
/** Units per second, out with empty jaws and home with a piece. */
const PACE = { out: 3, home: 2.8 };
/** Seconds from one walker of a lane to the next, at least, and the seconds that an ant stays out of the picture on each side. */
const EACH = 0.92, AWAY = 0.35;
/** Some stop on the way and feel about: how many of them, how long, and how fast they slow down. */
const STOPS = 0.7, SHORT = 0.35, LONG = 1.6, SLOW = 0.16;
/** Where they stop, as a share of the trail from the nest: where they are seen beside her. */
const SEEN = { from: 0.52, to: 0.84 };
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

/** Always the same number, 0 to 1, for the same walk. */
const chance = (lap: number, who: number, what: number) => new Rng((lap + 1) * 7919 + who * 104729 + what * 1299709).next();

type Way = keyof typeof PACE;
/** One way along the trail: when it begins, and the stop on it. */
interface Walk { begins: number; at: number; stays: number }

/** The walks of one lane, numbered in the order in which they begin. */
class Lane {
  private readonly round: number;
  private readonly every: number;
  private readonly loose: number;
  constructor(private readonly way: Way, private readonly walkers: number) {
    // Out and home again, one after the other, for each of them.
    this.round = Math.max(walkers * EACH, 2 * (LENGTH / PACE.home + LONG + AWAY));
    this.every = this.round / walkers;
    // Nobody comes evenly, but nobody comes too near either.
    this.loose = Math.min(0.34, (1 - (GAP + 0.05) / (PACE.home * this.every)) / 2);
  }

  private begins(n: number): number { return this.every * (n + this.loose * (2 * chance(Math.floor(n / this.walkers), n, this.way === 'out' ? 1 : 2) - 1)) + (this.way === 'out' ? 0 : this.round / 2); }

  private walk(n: number): Walk {
    const begins = this.begins(n), pace = PACE[this.way], free = (pace * (this.begins(n + 1) - begins) - GAP) / pace - SLOW, dice = (k: number) => chance(n, 3 + k, this.way === 'out' ? 4 : 5), seen = SEEN.from + (SEEN.to - SEEN.from) * dice(2);
    const stays = SHORT + (LONG - SHORT) * dice(1);
    // Only whoever has nobody close behind takes the time.
    return { begins, at: (this.way === 'out' ? seen : 1 - seen) * (LENGTH / pace), stays: dice(0) < STOPS && stays < free ? stays : 0 };
  }

  /** How far one of them has come now, or null while it is not on the trail. */
  far(who: number, time: number): number | null {
    const pace = PACE[this.way], lap = Math.floor((time - (this.way === 'out' ? 0 : this.round / 2)) / this.round);
    for (const l of [lap, lap + 1]) {
      const w = this.walk(l * this.walkers + who), t = time - w.begins;
      if (t < 0) continue;
      const far = pace * (t - (w.stays ? stood(t - w.at, w.stays) : 0));
      if (far < LENGTH) return far;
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
const lanesOf = (walkers: number) => { let l = lanes.get(walkers); if (!l) lanes.set(walkers, l = { out: new Lane('out', walkers), home: new Lane('home', walkers) }); return l; };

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
  const n = walkersOf(ants), { out, home } = lanesOf(n);
  list.forEach((a, i) => {
    a.state = 'unborn'; a.carrying = null;
    if (i === 0) { Object.assign(a, { state: 'searching', x: SISTER.x, z: SISTER.z, heading: 0 }); return; }
    if (i > n) return;
    const goes = out.far(i - 1, time), comes = goes === null ? home.far(i - 1, time) : null;
    if (goes !== null) { a.state = 'searching'; put(a, 'out', goes, i); }
    else if (comes !== null) { a.state = 'returning'; a.carrying = 'fruit'; put(a, 'home', comes, i); }
  });
}
