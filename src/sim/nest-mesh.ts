import type { Soil } from './airworld';
import { gradient, type Nest } from './nest';
import { len, scale, sub, vec } from './vec';

export interface NestShape { position: Float32Array; normal: Float32Array; index: Uint32Array }

const CELL = 0.13, BLOCK = 8, SLACK = 0.12;
const LOW = [-15.5, -23.5, -13], SPAN = [30.5, 27, 30];

/**
 * The walls of the nest as triangles seen from inside, from the same distance function the ants walk by (surface nets).
 * Only what lies below the soil is kept; the uppermost corners sit exactly on it.
 * @param part only what changes while room D is dug, or only the rest; at the cut both have the same corners
 */
export function nestShape(nest: Nest, soil: Soil, part?: 'dug' | 'rest'): NestShape {
  const n = SPAN.map((s) => Math.ceil(s / CELL / BLOCK) * BLOCK), at = (i: number, k: number) => LOW[k] + i * CELL + (k === 1 ? nest.y0 : 0);
  const key = (i: number, j: number, k: number) => (k * n[1] + j) * n[0] + i, known = new Map<number, number>();
  const value = (i: number, j: number, k: number): number => {
    const id = key(i, j, k);
    let d = known.get(id);
    if (d === undefined) known.set(id, d = nest.distance(vec(at(i, 0), at(j, 1), at(k, 2))));
    return d;
  };
  // Blocks far from every wall are skipped, which is nearly all of them.
  const blocks: [number, number, number][] = [], reach = CELL * BLOCK * 0.9 + 0.2, D = nest.at('D');
  /** Whether the wall between two neighbours is wanted. */
  const wanted = (i: number, j: number, k: number, x: number, y: number, z: number) => !part || nest.isDug(vec(at(i + x / 2, 0), at(j + y / 2, 1), at(k + z / 2, 2))) === (part === 'dug');
  for (let k = 0; k < n[2]; k += BLOCK) for (let j = 0; j < n[1]; j += BLOCK) for (let i = 0; i < n[0]; i += BLOCK) {
    const h = BLOCK / 2, middle = vec(at(i + h, 0), at(j + h, 1), at(k + h, 2));
    if (part === 'dug' && len(sub(middle, D)) > 10) continue;
    if (Math.abs(nest.distance(middle)) < reach * 1.6) blocks.push([i, j, k]);
  }
  const position: number[] = [], normal: number[] = [], index: number[] = [], corner = new Map<number, number>(), above: boolean[] = [];
  /** One corner per cell that a wall passes through, in the middle of the crossings on its edges. */
  const cornerOf = (i: number, j: number, k: number): number => {
    const id = key(i, j, k), old = corner.get(id);
    if (old !== undefined) return old;
    const v = Array.from({ length: 8 }, (_, c) => value(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2)));
    let x = 0, y = 0, z = 0, m = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      const b = a | bit;
      if (b === a || v[a] < 0 === v[b] < 0) continue;
      const t = v[a] / (v[a] - v[b]);
      x += (a & 1) + (bit === 1 ? t : 0); y += ((a >> 1) & 1) + (bit === 2 ? t : 0); z += (a >> 2) + (bit === 4 ? t : 0); m++;
    }
    const p = vec(at(i + x / m, 0), at(j + y / m, 1), at(k + z / m, 2)), top = soil(p.x, p.z), g = scale(gradient((q) => nest.distance(q), p, 0.05), -1), made = above.length;
    above.push(p.y > top);
    position.push(p.x, Math.min(p.y, top), p.z); normal.push(g.x, g.y, g.z);
    corner.set(id, made);
    return made;
  };
  const face = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (above[a] && above[b] && above[c] && above[d]) return;
    if (flip) index.push(a, b, c, a, c, d); else index.push(a, c, b, a, d, c);
  };
  /** Whether a wall may pass a cube of `size` cells, or one cell beyond it. The distance never changes faster than the place, but for the relief. */
  const passes = (i: number, j: number, k: number, size: number) => { const h = size / 2; return Math.abs(nest.distance(vec(at(i + h, 0), at(j + h, 1), at(k + h, 2)))) < CELL * (h + 1) * 1.75 + SLACK; };
  const small = new Uint8Array((BLOCK / 2) ** 3), cube = (i: number, j: number, k: number) => ((k >> 1) * (BLOCK / 2) + (j >> 1)) * (BLOCK / 2) + (i >> 1);
  for (const [bi, bj, bk] of blocks) {
    // Within a block, smaller and smaller cubes without a wall are left out. This halves the work and changes nothing in the mesh.
    small.fill(0);
    for (let k = 0; k < BLOCK; k += 4) for (let j = 0; j < BLOCK; j += 4) for (let i = 0; i < BLOCK; i += 4) if (passes(bi + i, bj + j, bk + k, 4)) for (let c = 0; c < 8; c++) { const x = i + (c & 1) * 2, y = j + (c & 2), z = k + (c >> 2) * 2; if (passes(bi + x, bj + y, bk + z, 2)) small[cube(x, y, z)] = 1; }
    for (let k = bk; k < bk + BLOCK; k++) for (let j = bj; j < bj + BLOCK; j++) for (let i = bi; i < bi + BLOCK; i++) {
      if (!i || !j || !k || !small[cube(i - bi, j - bj, k - bk)]) continue;
      const here = value(i, j, k) < 0;
      if (value(i + 1, j, k) < 0 !== here && wanted(i, j, k, 1, 0, 0)) face(cornerOf(i, j - 1, k - 1), cornerOf(i, j, k - 1), cornerOf(i, j, k), cornerOf(i, j - 1, k), !here);
      if (value(i, j + 1, k) < 0 !== here && wanted(i, j, k, 0, 1, 0)) face(cornerOf(i - 1, j, k - 1), cornerOf(i - 1, j, k), cornerOf(i, j, k), cornerOf(i, j, k - 1), !here);
      if (value(i, j, k + 1) < 0 !== here && wanted(i, j, k, 0, 0, 1)) face(cornerOf(i - 1, j - 1, k), cornerOf(i, j - 1, k), cornerOf(i, j, k), cornerOf(i - 1, j, k), !here);
    }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), index: new Uint32Array(index) };
}
