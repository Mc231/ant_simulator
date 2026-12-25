import { NODE_IDS, type Nest } from '../../src/sim/nest';
import { nestShape } from '../../src/sim/nest-mesh';
import { add, cross, dot, len, scale, sub, vec, type Vec3 } from '../../src/sim/vec';
import { Bytes } from './bytes';

/** Longest name of a piece. */
const NAME = 16;

/** The room, or the half of a tunnel, whose wall is at a place: the one that decides `Nest.distance` there. */
function ownerOf(nest: Nest, p: Vec3): string {
  let owner = '', least = Infinity; const claim = (name: string, d: number) => { if (d < least) { least = d; owner = name; } };
  for (const n of NODE_IDS) {
    const h = nest.half(n); if (!h) continue;
    const q = sub(p, nest.at(n)), a = Math.hypot(q.x / h.x, q.y / h.y, q.z / h.z), g = Math.hypot(q.x / h.x ** 2, q.y / h.y ** 2, q.z / h.z ** 2);
    claim(n, g < 1e-6 ? -Infinity : (a * (a - 1)) / g);
  }
  for (const t of nest.tunnels) for (let i = 0; i + 1 < t.points.length; i++) {
    const a = t.points[i], s = sub(t.points[i + 1], a), k = Math.min(1, Math.max(0, dot(sub(p, a), s) / dot(s, s)));
    claim(`${t.from}-${t.to}:${i < (t.points.length - 1) / 2 ? t.from : t.to}`, len(sub(p, add(a, s, k))) - (t.radius[i] + (t.radius[i + 1] - t.radius[i]) * k));
  }
  return owner;
}

export interface WallReport { pieces: number; corners: number; triangles: number }

/** The walls of the nest in pieces. At a cut both pieces have the same corners with the same normals. @param soil the ground without thatch */
export function wallsFile(nest: Nest, soil: (x: number, z: number) => number): { file: Uint8Array; report: WallReport } {
  const { position, normal, index } = nestShape(nest, soil), at = (a: Float32Array, i: number) => vec(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]), pieces = new Map<string, number[]>();
  // Two triangles are one quad of the mesh; it stays whole.
  for (let q = 0; q < index.length; q += 6) {
    const six = [...index.subarray(q, q + 6)], four = [...new Set(six)], name = ownerOf(nest, scale(four.map((i) => at(position, i)).reduce((a, b) => add(a, b)), 1 / four.length)), list = pieces.get(name);
    if (four.length !== 4) throw new Error('The mesh of the nest is not made of quads any more');
    if (list) list.push(...six); else pieces.set(name, [...six]);
  }
  const names = [...pieces.keys()].sort(), wanted = NODE_IDS.filter((n) => nest.half(n)).length + nest.tunnels.length * 2;
  if (names.length !== wanted) throw new Error(`${names.length} pieces of wall and not ${wanted}`);
  let wrong = 0, corners = 0; const table: number[][] = [], places: number[] = [], normals: number[] = [], triangles: number[] = [];
  for (const name of names) {
    const own = new Map<number, number>(), first = corners, list = pieces.get(name)!;
    table.push([first, 0, triangles.length, list.length]);
    for (const i of list) { let n = own.get(i); if (n === undefined) { own.set(i, n = own.size); corners++; const p = at(position, i), m = at(normal, i); places.push(p.x, p.y, p.z); normals.push(m.x, m.y, m.z); } triangles.push(n); }
    table[table.length - 1][1] = own.size;
    for (let t = 0; t < list.length; t += 3) { const [a, b, c] = [list[t], list[t + 1], list[t + 2]], pa = at(position, a), n = cross(sub(at(position, b), pa), sub(at(position, c), pa)); if (dot(n, add(add(at(normal, a), at(normal, b)), at(normal, c))) < 0) wrong++; }
  }
  if (wrong > index.length / 3 / 200) throw new Error(`${wrong} triangles of the walls face the soil`);
  const out = new Bytes('ANTW', 1).whole(names.length, corners, triangles.length).exact(nest.y0);
  names.forEach((n, k) => { out.text(n, NAME).whole(...table[k]); });
  return { file: out.numbers(places).numbers(normals).indices(triangles).all, report: { pieces: names.length, corners, triangles: triangles.length / 3 } };
}
