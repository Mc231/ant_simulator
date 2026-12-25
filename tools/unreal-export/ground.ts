import type { Vec3 } from '../../src/sim/vec';
import { Bytes } from './bytes';

/** Where the ground is drawn as a grid: half the side and the distance between knots, in hundredths, so that places are whole numbers. The first is as fine as `exact.bin`; the outer ones are those of `render/terrain.ts`, with one between them so that no ring is more than twice as coarse as the one inside it. */
export const RINGS = [{ half: 1472, step: 4 }, { half: 1600, step: 8 }, { half: 1792, step: 16 }, { half: 3584, step: 32 }, { half: 7168, step: 64 }, { half: 14336, step: 128 }] as const;
/** The upper end of the entrance: a slanting tube from a to b. */
export interface Tube { a: Vec3; b: Vec3; r: number }

/** Places of the knots of a ring in hundredths, row by row; those inside the ring before it are left out. */
export function knotsOf(ring: number): [number, number][] {
  const { half, step } = RINGS[ring], inner = ring ? RINGS[ring - 1].half : 0, out: [number, number][] = [];
  for (let z = -half; z <= half; z += step) for (let x = -half; x <= half; x += step) if (Math.max(Math.abs(x), Math.abs(z)) >= inner) out.push([x, z]);
  return out;
}

export interface GroundReport { triangles: number; patch: number; rim: number; longest: number; middle: Vec3 }
/** Every cut cell is divided so many times; its pieces are then cut along the tube. */
const PARTS = 4;

/**
 * Joins the rings, cuts the entrance out and looks whether the whole has no gaps.
 * Cells of a grid at a seam or at the hole are left out of the grid and drawn by a patch of triangles instead.
 */
export function groundFile(heights: Float32Array[], litter: Float32Array[], tube: Tube): { file: Uint8Array; report: GroundReport } {
  const key = (x: number, z: number) => (z + 20000) * 40001 + x + 20000, height = new Map<number, number>(), mix = new Map<number, number>();
  // Where two rings meet, both have the same knots; the finer one is right.
  RINGS.forEach((_, r) => { knotsOf(r).forEach(([x, z], k) => { const id = key(x, z); if (!height.has(id)) { height.set(id, heights[r][k]); mix.set(id, litter[r][k]); } else { heights[r][k] = height.get(id)!; litter[r][k] = mix.get(id)!; } }); });

  const corners: { p: Vec3; k: number }[] = [], ids = new Map<string, number>(), triangles: number[] = [];
  const corner = (name: string, make: () => { p: Vec3; k: number }): number => { let id = ids.get(name); if (id === undefined) { ids.set(name, id = corners.length); corners.push(make()); } return id; };
  /** A place in a cell, on the two triangles that the grid would draw there. @param u, v 0 to 1 */
  const inCell = (x: number, z: number, step: number, u: number, v: number): { p: Vec3; k: number } => {
    const on = (m: Map<number, number>) => {
      const a = m.get(key(x, z))!, r = m.get(key(x + step, z))!, b = m.get(key(x, z + step))!, c = m.get(key(x + step, z + step))!;
      return u + v <= 1 ? a + (r - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (r - c) * (1 - v);
    };
    return { p: { x: (x + u * step) / 100, y: on(height), z: (z + v * step) / 100 }, k: on(mix) };
  };
  const spot = (x: number, z: number, step: number, u: number, v: number) => corner(`${x + u * step},${z + v * step}`, () => inCell(x, z, step, u, v));
  /** Triangles round the middle of a cell, whose edges may have more corners. @param edge number of parts of each edge: towards -x, +z, +x, -z */
  const fan = (x: number, z: number, step: number, edge: number[]) => {
    const round: [number, number][] = [];
    edge.forEach((n, e) => { for (let i = 0; i < n; i++) { const t = i / n; round.push(e === 0 ? [0, t] : e === 1 ? [t, 1] : e === 2 ? [1, 1 - t] : [1 - t, 0]); } });
    const middle = spot(x, z, step, 0.5, 0.5), all = round.map(([u, v]) => spot(x, z, step, u, v));
    all.forEach((c, i) => { triangles.push(middle, c, all[(i + 1) % all.length]); });
  };

  const left = RINGS.map(() => new Set<number>()), cellOf = (r: number, x: number, z: number) => { const { half, step } = RINGS[r], n = (2 * half) / step; return ((z + half) / step) * n + (x + half) / step; };
  // Seams between the rings.
  for (let r = 1; r < RINGS.length; r++) {
    const q = RINGS[r - 1].half, { step } = RINGS[r];
    for (let t = -q; t < q; t += step) for (const [x, z, edge] of [[q, t, [2, 1, 1, 1]], [-q - step, t, [1, 1, 2, 1]], [t, q, [1, 1, 1, 2]], [t, -q - step, [1, 2, 1, 1]]] as const) { left[r].add(cellOf(r, x, z)); fan(x, z, step, [...edge]); }
  }
  // The hole.
  const { step } = RINGS[0], free = (p: Vec3) => { const t = (p.y - tube.a.y) / (tube.b.y - tube.a.y); return Math.hypot(p.x - tube.a.x - (tube.b.x - tube.a.x) * t, p.z - tube.a.z - (tube.b.z - tube.a.z) * t) - tube.r; };
  const kind = new Map<string, 'cut' | 'gone'>(), AROUND = 200;
  for (let z = -AROUND; z < AROUND; z += step) for (let x = -AROUND; x < AROUND; x += step) {
    let open = 0, all = 0;
    for (let v = 0; v <= PARTS; v++) for (let u = 0; u <= PARTS; u++) { all++; if (free(inCell(x, z, step, u / PARTS, v / PARTS).p) <= 0) open++; }
    if (open) { if (Math.max(Math.abs(x), Math.abs(z)) > AROUND - 2 * step) throw new Error('The hole is larger than the place looked at'); kind.set(`${x},${z}`, open === all ? 'gone' : 'cut'); }
  }
  const crossing = (a: number, b: number): number => {
    const [i, j] = a < b ? [a, b] : [b, a], from = corners[i], to = corners[j], at = (t: number): Vec3 => ({ x: from.p.x + (to.p.x - from.p.x) * t, y: from.p.y + (to.p.y - from.p.y) * t, z: from.p.z + (to.p.z - from.p.z) * t });
    return corner(`${i}|${j}`, () => { let lo = 0, hi = 1; const open = free(from.p) <= 0; for (let n = 0; n < 30; n++) { const m = (lo + hi) / 2; if (free(at(m)) <= 0 === open) lo = m; else hi = m; } return { p: at(hi), k: from.k + (to.k - from.k) * hi }; });
  };
  const beside = [[-step, 0], [0, step], [step, 0], [0, -step]];
  for (const [name, what] of kind) {
    const [x, z] = name.split(',').map(Number); left[0].add(cellOf(0, x, z));
    if (what === 'gone') continue;
    for (const [dx, dz] of beside) if (!kind.has(`${x + dx},${z + dz}`)) {
      const cell = cellOf(0, x + dx, z + dz); if (left[0].has(cell)) continue;
      left[0].add(cell); fan(x + dx, z + dz, step, beside.map(([ex, ez]) => (kind.get(`${x + dx + ex},${z + dz + ez}`) === 'cut' ? PARTS : 1)));
    }
    for (let v = 0; v < PARTS; v++) for (let u = 0; u < PARTS; u++) {
      const at = (a: number, b: number) => spot(x, z, step, (u + a) / PARTS, (v + b) / PARTS);
      for (const t of [[at(0, 0), at(0, 1), at(1, 0)], [at(0, 1), at(1, 1), at(1, 0)]]) {
        const rest: number[] = [];
        t.forEach((c, i) => { const next = t[(i + 1) % 3], a = free(corners[c].p) > 0, b = free(corners[next].p) > 0; if (a) rest.push(c); if (a !== b) rest.push(crossing(c, next)); });
        for (let i = 2; i < rest.length; i++) triangles.push(rest[0], rest[i - 1], rest[i]);
      }
    }
  }

  // --- The file.
  const out = new Bytes('ANTG', 1).whole(RINGS.length).exact(tube.a.x, tube.a.y, tube.a.z, tube.b.x, tube.b.y, tube.b.z, tube.r);
  RINGS.forEach(({ half, step: s }, r) => { out.whole((2 * half) / s, r ? (2 * RINGS[r - 1].half) / s : 0, heights[r].length, left[r].size).exact(-half / 100, s / 100).numbers(heights[r]).shares(litter[r]).indices([...left[r]].sort((a, b) => a - b)); });
  out.whole(corners.length, triangles.length / 3).numbers(corners.flatMap(({ p }) => [p.x, p.y, p.z])).shares(corners.map((c) => c.k)).indices(triangles);
  return { file: out.all, report: { ...inspect(corners.map((c) => c.p), triangles, ids, left), patch: triangles.length / 3 } };
}

/** Puts the whole ground together as a reader of the file would, and looks for gaps: only the outer border and the rim of the hole may be open. */
function inspect(corners: Vec3[], patch: number[], ids: Map<string, number>, left: Set<number>[]): Omit<GroundReport, 'patch'> {
  const names = new Map<number, number>(), M = 1 << 21; let next = corners.length;
  const id = (x: number, z: number): number => { const k = (z + 20000) * 40001 + x + 20000; let n = names.get(k); if (n === undefined) names.set(k, n = ids.get(`${x},${z}`) ?? next++); return n; };
  /** Each side of a triangle once in its own direction; its neighbour runs along it the other way. */
  const sides = new Set<number>(); let count = 0;
  const triangle = (a: number, b: number, c: number) => { count++; for (const [u, v] of [[a, b], [b, c], [c, a]]) { const k = u * M + v; if (sides.has(k)) throw new Error('Two triangles of the ground lie on each other'); sides.add(k); } };
  const border = new Set<number>(), edge = RINGS[RINGS.length - 1].half;
  RINGS.forEach(({ half, step }, r) => {
    const n = (2 * half) / step, inner = r ? RINGS[r - 1].half : 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i * step - half, z = j * step - half;
      if (left[r].has(j * n + i) || (x >= -inner && x < inner && z >= -inner && z < inner)) continue;
      const a = id(x, z), b = id(x, z + step), c = id(x + step, z), d = id(x + step, z + step);
      triangle(a, b, c); triangle(b, d, c);
      if (edge === half) for (const [q, w] of [[x, z], [x, z + step], [x + step, z], [x + step, z + step]]) if (Math.max(Math.abs(q), Math.abs(w)) === edge) border.add(id(q, w));
    }
  });
  for (let t = 0; t < patch.length; t += 3) triangle(patch[t], patch[t + 1], patch[t + 2]);
  const open = new Map<number, number>(); let longest = 0;
  for (const k of sides) { const u = Math.floor(k / M), v = k % M; if (sides.has(v * M + u) || (border.has(u) && border.has(v))) continue; if (open.has(u)) throw new Error('The rim of the hole crosses itself'); open.set(u, v); }
  let at = [...open.keys()][0], rim = 0; const start = at, middle = { x: 0, y: 0, z: 0 };
  do { const to = open.get(at), a = corners[at], b = to === undefined ? undefined : corners[to]; if (to === undefined || !b) throw new Error('The ground has a gap'); longest = Math.max(longest, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)); middle.x += a.x; middle.y += a.y; middle.z += a.z; rim++; at = to; } while (at !== start);
  if (rim !== open.size) throw new Error(`The ground has ${open.size - rim} open edges besides the hole`);
  return { triangles: count, rim, longest, middle: { x: middle.x / rim, y: middle.y / rim, z: middle.z / rim } };
}
