import type { Vec2 } from './config';
import type { HomeField } from './flow';

/** How far the trail moves in a tick, and how far it may lag behind before it begins anew. */
const STEP = 0.4, TORN = 7;
const TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.4, -1.4, 1.55, -1.55];

/**
 * Where the scent of the player lands. Nestmates walk round the branch and the stones, so on them and right beside them the trail
 * goes along on the ground at their foot, on one side and without a gap (chapter-1 §3.1).
 */
export class Trail {
  private at: Vec2 | null = null;

  /** @param foot the place on the ground beside an obstacle where a trail begins that is started on it */
  constructor(private readonly home: HomeField, private readonly foot: (p: Vec2) => Vec2) {}

  /** One tick of laying. @param p where the player is @returns where the scent lands */
  step(p: Vec2): Vec2 {
    const tight = this.home.isTight(p.x, p.z), last = this.at, d = last ? Math.hypot(p.x - last.x, p.z - last.z) : Infinity;
    if (d > TORN) return this.at = tight ? this.foot(p) : p;
    if (!tight && d <= STEP) return this.at = p;
    return this.at = this.nearer(last!, p, Math.min(d, STEP)) ?? (tight ? last! : p);
  }

  stop(): void { this.at = null; }

  /** A step towards the player that comes nearer on free ground. */
  private nearer(from: Vec2, p: Vec2, step: number): Vec2 | null {
    const way = Math.atan2(p.z - from.z, p.x - from.x), d = Math.hypot(p.x - from.x, p.z - from.z);
    for (const t of TURNS) {
      const to = { x: from.x + Math.cos(way + t) * step, z: from.z + Math.sin(way + t) * step };
      if (!this.home.isTight(to.x, to.z) && Math.hypot(p.x - to.x, p.z - to.z) < d) return to;
    }
    return null;
  }
}
