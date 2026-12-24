import { describe, expect, it } from 'vitest';
import { STANCE } from './locomotion';
import { Nest, type NodeId } from './nest';
import { fromAxis, queenBody } from './queen';
import { add, len, sub, vec, type Vec3 } from './vec';
import { marksTo, standing, walked } from './walkway';

const nest = new Nest(0), her = queenBody(nest), on = (n: NodeId, dx = 0, dz = 0) => add(nest.floor(n, dx, dz), vec(0, STANCE, 0));
const way = (from: Vec3, goal: NodeId, end?: Vec3, until?: (p: Vec3) => boolean) => walked(nest, standing(nest, from, sub(nest.at(goal), from)), marksTo(nest, from, goal, end), 9, 600, until);

describe('walking by themselves', () => {
  it('gets from every room to every other on the walls, without jumps', () => {
    for (const a of ['S', 'Q', 'N', 'D', 'G'] as const) for (const b of ['S', 'Q', 'N', 'D', 'G'] as const) if (a !== b) {
      const end = on(b, 0.7, a === 'S' ? 0.7 : -0.7), all = way(on(a, 1, 1), b, end), last = all[all.length - 1]; expect(all.length, a + b).toBeLessThan(600); expect(len(sub(last.position, end)), a + b).toBeLessThan(0.5);
      all.slice(1).forEach((w, i) => { expect(len(sub(w.position, all[i].position))).toBeLessThan(0.45); expect(Math.abs(nest.distance(w.position) + STANCE)).toBeLessThan(0.08); });
    }
  });
  it('goes round the queen, not through her', () => { const from = add(her.a, sub(her.a, her.b), 0.4), all = way(standing(nest, from, vec(1, 0, 0)).position, 'E'); expect(Math.min(...all.filter((w) => nest.inRoom('Q', w.position)).map((w) => len(fromAxis(her, w.position))))).toBeGreaterThan(0.6); });
  it('comes out at the entrance, and ends where it is told', () => { const top = way(on('D'), 'E', undefined, (p) => p.y > 0), q = top[top.length - 1].position; expect(q.y).toBeGreaterThan(-0.5); expect(Math.hypot(q.x, q.z)).toBeLessThan(1.5); expect(way(on('D'), 'E', undefined, (p) => nest.inRoom('G', p)).length).toBeLessThan(80); });
  it('has no way to go where it is already', () => { expect(marksTo(nest, on('G'), 'G').length).toBeLessThan(2); expect(way(on('S'), 'S', on('S', 1, 1)).length).toBeLessThan(12); });
});
