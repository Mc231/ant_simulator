import { cellCentre, cellOf, GRID, type Obstacle, type Vec2 } from './config';

/** Room that a trail leaves beside obstacles: they fill whole cells. */
const BESIDE = 1.2;

/** Walking distance to the nest around obstacles, and the way there, computed once per level. */
export class HomeField {
  readonly dist = new Float32Array(GRID * GRID).fill(Infinity);
  readonly blocked = new Uint8Array(GRID * GRID);

  constructor(private readonly obstacles: readonly Obstacle[]) {
    for (let c = 0; c < this.blocked.length; c++) {
      const p = cellCentre(c);
      if (obstacles.some((o) => Math.hypot(p.x - o.x, p.z - o.z) < o.r)) this.blocked[c] = 1;
    }
    // Dijkstra with a bucket queue; cells next to the origin start with their straight-line distance.
    const buckets: number[][] = [];
    const push = (c: number, d: number) => { if (d < this.dist[c]) { this.dist[c] = d; (buckets[Math.floor(d * 4)] ??= []).push(c); } };
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) push(cellOf(x, z), Math.SQRT1_2);
    for (let b = 0; b < buckets.length; b++) for (const c of buckets[b] ?? []) {
      if (Math.floor(this.dist[c] * 4) !== b) continue;
      this.around(c, (n, step) => push(n, this.dist[c] + step));
    }
  }

  /** Visits free neighbours; diagonals may not cut a blocked corner. */
  around(cell: number, visit: (neighbour: number, step: number) => void): void {
    const x = cell % GRID, z = Math.floor(cell / GRID);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, nz = z + dz;
      if ((!dx && !dz) || nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
      const n = nz * GRID + nx;
      if (this.blocked[n] || (dx && dz && (this.blocked[z * GRID + nx] || this.blocked[nz * GRID + x]))) continue;
      visit(n, dx && dz ? Math.SQRT2 : 1);
    }
  }

  at(x: number, z: number): number { return this.dist[cellOf(x, z)]; }
  isBlocked(x: number, z: number): boolean { return this.blocked[cellOf(x, z)] === 1; }

  /** Whether an obstacle is so near that ants on a trail there would run into it. */
  isTight(x: number, z: number): boolean { return this.obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + BESIDE); }

  /** Unit direction home. In the open it points straight at the nest; near obstacles it follows the grid. */
  direction(p: Vec2): Vec2 {
    const here = this.at(p.x, p.z), straight = Math.hypot(p.x, p.z) || 1;
    if (this.open(p, { x: 0, z: 0 })) return { x: -p.x / straight, z: -p.z / straight };
    let best = here, tx = 0, tz = 0;
    this.around(cellOf(p.x, p.z), (n) => { if (this.dist[n] < best) { best = this.dist[n]; const c = cellCentre(n); tx = c.x; tz = c.z; } });
    const d = Math.hypot(tx - p.x, tz - p.z) || 1;
    return { x: (tx - p.x) / d, z: (tz - p.z) / d };
  }

  /** Whether no obstacle lies on the straight line between two places. @param reach looks only that far along it */
  open(p: Vec2, q: Vec2, reach = Infinity): boolean {
    const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) * 2);
    for (let i = 0; i < Math.min(n, reach * 2); i++) if (this.isBlocked(p.x * (1 - i / n) + q.x * (i / n), p.z * (1 - i / n) + q.z * (i / n))) return false;
    return true;
  }
}
