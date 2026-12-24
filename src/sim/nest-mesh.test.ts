import { expect, it } from 'vitest';
import { Nest } from './nest';
import { nestShape, type NestShape } from './nest-mesh';
import { cross, dot, sub, vec } from './vec';

const soil = (x: number, z: number) => 0.9 * Math.exp(-(x * x + z * z) / 5.8), nest = new Nest(soil(1.2, 0)), whole = nestShape(nest, soil);

it('builds closed walls that face the inside, end at the soil and lie where the ants walk', () => {
  const { position: p, normal, index } = whole;
  const at = (i: number) => vec(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), edges = new Map<string, number>();
  expect(index.length / 3).toBeGreaterThan(40000); expect(index.length / 3).toBeLessThan(400000);
  let off = 0, high = 0, wrong = 0, rim = 0;
  for (let i = 0; i < p.length / 3; i++) { const q = at(i), top = soil(q.x, q.z); if (q.y > top + 1e-6) high++; if (q.y < top - 0.2) off = Math.max(off, Math.abs(nest.distance(q))); }
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]], n = cross(sub(at(b), at(a)), sub(at(c), at(a)));
    if (at(a).y < 0 && dot(n, vec(normal[a * 3], normal[a * 3 + 1], normal[a * 3 + 2])) < 0) wrong++;
    for (const [u, v] of [[a, b], [b, c], [c, a]]) { const k = u < v ? `${u},${v}` : `${v},${u}`; edges.set(k, (edges.get(k) ?? 0) + 1); }
  }
  // Every open edge belongs to the rim of the entrance and touches the soil.
  for (const [k, count] of edges) if (count === 1) { rim++; for (const i of k.split(',')) { const q = at(Number(i)); expect(soil(q.x, q.z) - q.y).toBeLessThan(0.1); expect(Math.hypot(q.x, q.z)).toBeLessThan(1.5); } }
  expect(rim).toBeGreaterThan(20); expect(high).toBe(0); expect(off).toBeLessThan(0.05); expect(wrong / (index.length / 3)).toBeLessThan(0.002);
});

it('cuts room D out in every stage, so that it fits the rest without a gap', () => {
  const rest = nestShape(nest, soil, 'rest'), D = nest.at('D'), key = (s: NestShape, i: number) => [0, 1, 2].map((k) => s.position[i * 3 + k].toFixed(4)).join();
  /** Open edges below the entrance, as pairs of places. */
  const open = (s: NestShape) => {
    const seen = new Map<number, number>(), n = s.position.length / 3, below = (i: number) => s.position[i * 3 + 1] < -3;
    for (let t = 0; t < s.index.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = s.index[t + a], v = s.index[t + b], k = Math.min(u, v) * n + Math.max(u, v); seen.set(k, (seen.get(k) ?? 0) + 1); }
    return [...seen].filter(([k, c]) => c === 1 && below(k % n)).map(([k]) => [key(s, Math.floor(k / n)), key(s, k % n)].sort().join('|')).sort();
  };
  const cut = open(rest); expect(cut.length).toBeGreaterThan(20); let last = 0, first = 0;
  for (const stage of [0, 1, 2, 3]) {
    nest.digStage = stage; const dug = nestShape(nest, soil, 'dug'); expect(open(dug)).toEqual(cut); expect(dug.index.length).toBeGreaterThan(last); last = dug.index.length; first ||= last; let off = 0, near = 0;
    for (let i = 0; i < dug.position.length / 3; i++) { const q = vec(dug.position[i * 3], dug.position[i * 3 + 1], dug.position[i * 3 + 2]); off = Math.max(off, Math.abs(nest.distance(q))); if (Math.hypot(q.x - D.x, q.z - D.z) < nest.half('D')!.x * 1.1) near++; } expect(off).toBeLessThan(0.05); expect(near).toBeGreaterThan(500);
  }
  nest.digStage = 0; expect(rest.index.length + first).toBe(whole.index.length);
});
