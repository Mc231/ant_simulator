import { add, dot, len, lerp, scale, sub, vec, type Vec3 } from './vec';

export type NodeId = 'E' | 'J1' | 'G' | 'J2' | 'S' | 'J3' | 'N' | 'Q' | 'D';
/** Rooms and junctions; heights are relative to the soil at the entrance. The order settles ties between equally long ways. */
export const NODES: Record<NodeId, { at: Vec3; half?: Vec3 }> = {
  E: { at: vec(0, 1.5, 0) },
  J1: { at: vec(1, -5, 1), half: vec(1.2, 1.2, 1.2) },
  G: { at: vec(5, -6, -2), half: vec(2.4, 1.3, 2) },
  J2: { at: vec(-4, -9, 3), half: vec(1.2, 1.2, 1.2) },
  S: { at: vec(-10, -11, -2), half: vec(4, 1.8, 3.2) },
  J3: { at: vec(3, -13, 6), half: vec(1.2, 1.2, 1.2) },
  N: { at: vec(10, -14, 9), half: vec(3.6, 1.6, 3) },
  Q: { at: vec(-2, -20, 11), half: vec(4, 2.2, 3.6) },
  D: { at: vec(12, -10, -9), half: vec(1.4, 1.4, 1.4) },
};
export const NODE_IDS = Object.keys(NODES) as NodeId[];
/** Ends and the bow of the curve between them. */
export const TUNNELS: readonly (readonly [NodeId, NodeId, Vec3])[] = [
  ['E', 'J1', vec(0.6, 0, -0.4)], ['J1', 'G', vec(0, -0.5, -0.8)], ['J1', 'J2', vec(-0.5, 0.8, 1.5)], ['J2', 'S', vec(0, -0.8, 1.5)], ['J2', 'J3', vec(0, -1, 2)],
  ['J3', 'N', vec(0, -0.8, -1.5)], ['J3', 'Q', vec(2, 0, 1)], ['G', 'D', vec(1.5, 0, 0)], ['S', 'Q', vec(-3, -1, 1)],
];
const WIDE = 0.8, NARROW = 0.65, PIECES = 16, RELIEF = 0.05;
export const STORE_REACH = 2.5;
/** Half axes of room D at every stage of digging (chapter-1 §4); the last is the finished second nursery. */
export const DUG: readonly Vec3[] = [NODES.D.half!, vec(1.9, 1.4, 1.9), vec(2.4, 1.5, 2.4), vec(3, 1.6, 2.8)];
/** Depth of the body below the soil at which an ant counts as inside, and as outside again. */
const GO_IN = 0.7, GO_OUT = 0.5, PLACED = 0.6;

export interface Tunnel { from: NodeId; to: NodeId; points: Vec3[]; radius: number[]; length: number; middle: Vec3; around: number }

/** Low lumps in the walls. */
const relief = (p: Vec3) => RELIEF * 0.5 * (Math.sin(p.x * 3.1 + p.y * 1.7) * Math.sin(p.z * 2.9 - p.y * 2.3) + Math.sin(p.x * 6.3 - p.z * 4.1 + 1) * Math.sin(p.y * 5.7 + p.z * 2.2));

/** Distance from the middle of a room as a share of the way to its wall. @param q from the middle @param h half axes */
const share = (q: Vec3, h: Vec3) => Math.hypot(q.x / h.x, q.y / h.y, q.z / h.z);
/** Distance to the smooth wall of a room, negative inside. */
function toWall(q: Vec3, h: Vec3): number {
  const a = share(q, h), g = Math.hypot(q.x / h.x ** 2, q.y / h.y ** 2, q.z / h.z ** 2);
  return g < 1e-6 ? -Math.min(h.x, h.y, h.z) : (a * (a - 1)) / g;
}

/** The labyrinth under the mound. @param y0 height of the soil at the entrance */
export class Nest {
  /** How far room D is dug, 0 to 3. Everything here follows it. The room only grows, so nobody is ever caught in a wall. */
  digStage = 0;
  readonly tunnels: Tunnel[];
  private readonly next: Record<NodeId, Partial<Record<NodeId, NodeId>>>;
  private readonly far: Record<NodeId, Record<NodeId, number>>;

  constructor(readonly y0 = 0) {
    this.tunnels = TUNNELS.map(([from, to, bow]) => {
      const a = this.at(from), b = this.at(to), m = add(lerp(a, b, 0.5), bow), points: Vec3[] = [], radius: number[] = [];
      for (let i = 0; i <= PIECES; i++) { const t = i / PIECES; points.push(lerp(lerp(a, m, t), lerp(m, b, t), t)); radius.push(NARROW + (WIDE - NARROW) * (2 * t - 1) ** 2); }
      let length = 0;
      for (let i = 1; i <= PIECES; i++) length += len(sub(points[i], points[i - 1]));
      const middle = points[PIECES / 2];
      return { from, to, points, radius, length, middle, around: Math.max(...points.map((p) => len(sub(p, middle)))) + WIDE };
    });
    const all = <T>(f: (n: NodeId) => T) => Object.fromEntries(NODE_IDS.map((n) => [n, f(n)])) as Record<NodeId, T>;
    // Shortest ways between all rooms.
    this.far = all((a) => all((b) => (a === b ? 0 : Infinity)));
    this.next = all(() => ({}));
    for (const t of this.tunnels) for (const [a, b] of [[t.from, t.to], [t.to, t.from]] as const) { this.far[a][b] = t.length; this.next[a][b] = b; }
    for (const k of NODE_IDS) for (const a of NODE_IDS) for (const b of NODE_IDS) {
      const d = this.far[a][k] + this.far[k][b];
      if (d < this.far[a][b]) { this.far[a][b] = d; this.next[a][b] = this.next[a][k]; }
    }
  }

  /** Half axes of a room as it is now. */
  half(n: NodeId): Vec3 | undefined { return n === 'D' ? DUG[this.digStage] : NODES[n].half; }

  at(n: NodeId): Vec3 { return add(NODES[n].at, vec(0, this.y0, 0)); }

  /** Distance to the wall: negative inside the nest, positive in the soil. */
  distance(p: Vec3): number {
    let d = Infinity;
    for (const n of NODE_IDS) {
      const h = this.half(n);
      if (!h) continue;
      d = Math.min(d, toWall(sub(p, this.at(n)), h));
    }
    for (const t of this.tunnels) {
      if (len(sub(p, t.middle)) - t.around > d) continue;
      for (let i = 0; i < PIECES; i++) {
        const a = t.points[i], s = sub(t.points[i + 1], a), k = Math.min(1, Math.max(0, dot(sub(p, a), s) / dot(s, s)));
        d = Math.min(d, len(sub(p, add(a, s, k))) - (t.radius[i] + (t.radius[i + 1] - t.radius[i]) * k));
      }
    }
    return d + (Math.abs(d) < 1 ? relief(p) : 0);
  }

  /** Length of the shortest way. */
  between(a: NodeId, b: NodeId): number { return this.far[a][b]; }

  /** Rooms passed on the shortest way, both ends included. */
  route(a: NodeId, b: NodeId): NodeId[] {
    const way = [a];
    while (way[way.length - 1] !== b) way.push(this.next[way[way.length - 1]][b]!);
    return way;
  }

  /** Which of the signposted places lie that way from a junction. */
  signs(at: NodeId, towards: NodeId): NodeId[] { return (['S', 'N', 'Q', 'E'] as const).filter((goal) => goal !== at && this.route(at, goal)[1] === towards); }

  /** Shortest way along the tunnels from any place inside, as points to walk by. */
  path(p: Vec3, goal: NodeId): Vec3[] {
    // In a room only the tunnels that end there count: another may pass near behind the wall.
    const room = NODE_IDS.find((n) => this.inRoom(n, p)), near = this.tunnels.filter((t) => !room || t.from === room || t.to === room);
    let best = { t: near[0], i: 0, d: Infinity };
    for (const t of near) t.points.forEach((q, i) => { const d = len(sub(q, p)); if (d < best.d) best = { t, i, d }; });
    const { t, i } = best, share = i / PIECES;
    const back = share * t.length + this.far[t.from][goal], on = (1 - share) * t.length + this.far[t.to][goal];
    const first = back < on ? t.points.slice(0, i + 1).reverse() : t.points.slice(i), rooms = this.route(back < on ? t.from : t.to, goal);
    const rest = rooms.slice(1).flatMap((n, k) => {
      const u = this.tunnels.find((v) => (v.from === rooms[k] && v.to === n) || (v.to === rooms[k] && v.from === n))!;
      return (u.from === rooms[k] ? u.points : [...u.points].reverse()).slice(1);
    });
    return [...first, ...rest];
  }

  /** Direction of the tunnel at a place, from its first room to its second; null in rooms and outside. */
  along(p: Vec3): Vec3 | null { return this.axis(p)?.along ?? null; }

  /** The middle of the tunnel beside a place, its direction there, and which it is; null in rooms and outside. */
  axis(p: Vec3): { at: Vec3; along: Vec3; tunnel: Tunnel } | null {
    for (const n of NODE_IDS) { if (this.inRoom(n, p)) return null; }
    let best: ReturnType<Nest['axis']> = null, least = Infinity;
    for (const t of this.tunnels) for (let i = 0; i < PIECES; i++) {
      const a = t.points[i], s = sub(t.points[i + 1], a), k = Math.min(1, Math.max(0, dot(sub(p, a), s) / dot(s, s))), d = len(sub(p, add(a, s, k))) - t.radius[i];
      if (d < least) { least = d; best = { at: add(a, s, k), along: scale(s, 1 / len(s)), tunnel: t }; }
    }
    return least < 0.1 ? best : null;
  }

  inRoom(n: NodeId, p: Vec3, half = this.half(n)): boolean { return !!half && share(sub(p, this.at(n)), half) < 1; }

  /** Point on the floor of a room, beside its middle. @param half size of the room, if it is not today's */
  floor(n: NodeId, dx: number, dz: number, half = this.half(n)!): Vec3 {
    const c = this.at(n), at = (y: number) => vec(c.x + dx, c.y + y, c.z + dz);
    let hollow = 0, soil = -half.y - 2 * RELIEF;
    for (let i = 0; i < 24; i++) { const y = (hollow + soil) / 2, p = at(y); if (toWall(sub(p, c), half) + relief(p) < 0) hollow = y; else soil = y; }
    return at(hollow);
  }

  /** Whether the wall at a place belongs to room D or its half of the tunnel to it: all that changes while it is dug (chapter-1 §4). */
  isDug(p: Vec3): boolean { const t = this.tunnels.find((v) => v.to === 'D')!, half = PIECES / 2, mid = t.points[half]; return dot(sub(p, mid), sub(t.points[half + 1], t.points[half - 1])) > 0 && len(sub(p, this.at('D'))) < len(sub(mid, this.at('D'))) + 1.5; }

  /** Points of every tunnel that ends in a room, from the wall of the room on. */
  mouths(n: NodeId, half = this.half(n)): Vec3[][] {
    return this.tunnels.filter((t) => t.from === n || t.to === n).map((t) => (t.from === n ? t.points : [...t.points].reverse()).filter((p) => !this.inRoom(n, p, half)));
  }

  /** The room or junction whose middle is nearest. */
  nearest(p: Vec3): NodeId { return NODE_IDS.reduce((a, b) => (len(sub(p, this.at(b))) < len(sub(p, this.at(a))) ? b : a)); }

  inStore(p: Vec3): boolean { return len(sub(p, this.at('S'))) <= STORE_REACH; }
}

/** Whether an ant is inside; keeps its value between the two limits. @param depth of the body below the soil */
export const isInside = (depth: number, before?: boolean): boolean => (before === undefined ? depth >= PLACED : depth >= GO_IN || (before && depth > GO_OUT));

/** Unit direction in which the distance grows fastest. */
export function gradient(f: (p: Vec3) => number, p: Vec3, e: number): Vec3 {
  const g = vec(f(add(p, vec(e, 0, 0))) - f(add(p, vec(-e, 0, 0))), f(add(p, vec(0, e, 0))) - f(add(p, vec(0, -e, 0))), f(add(p, vec(0, 0, e))) - f(add(p, vec(0, 0, -e))));
  return scale(g, 1 / (len(g) || 1));
}
