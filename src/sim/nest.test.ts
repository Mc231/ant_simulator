import { describe, expect, it } from 'vitest';
import { gradient, isInside, Nest, NODE_IDS, NODES, type NodeId } from './nest';
import { add, len, sub, vec } from './vec';

const nest = new Nest(2);

describe('the shape of the nest', () => {
  it('has every room and tunnel hollow and soil around them', () => {
    for (const n of NODE_IDS) if (NODES[n].half) expect(nest.distance(nest.at(n))).toBeLessThan(-1);
    for (const t of nest.tunnels) t.points.forEach((p, i) => { expect(nest.distance(p)).toBeLessThanOrEqual(-t.radius[i] + 0.06); expect(t.radius[i]).toBeGreaterThanOrEqual(0.65); expect(t.radius[i]).toBeLessThanOrEqual(0.8); });
    expect(nest.distance(vec(0, -10, 0))).toBeGreaterThan(1); expect(nest.at('S').y).toBe(-9);
  });
  it.each([0, 1, 2, 3])('keeps 0.8 of soil between parts that do not meet, and 2 above all but the entrance, at stage %i', (stage) => {
    const nest = new Nest(2); nest.digStage = stage; const parts = [...nest.tunnels.map((t) => ({ ends: [t.from, t.to], balls: t.points.map((p, i) => ({ p, r: t.radius[i] })) })), ...NODE_IDS.filter((n) => NODES[n].half).map((n) => {
      const h = nest.half(n)!;
      return { ends: [n], balls: Array.from({ length: 300 }, (_, i) => { const y = 1 - (2 * i + 1) / 300, a = i * 2.39996, q = Math.sqrt(1 - y * y); return { p: add(nest.at(n), vec(h.x * q * Math.cos(a), h.y * y, h.z * q * Math.sin(a))), r: 0 }; }) };
    })];
    parts.forEach((a, i) => {
      if (!a.ends.includes('E')) for (const b of a.balls) expect(b.p.y + b.r).toBeLessThan(nest.y0 - 2);
      for (const b of parts.slice(i + 1)) if (!a.ends.some((e) => b.ends.includes(e))) for (const u of a.balls) for (const v of b.balls) if (len(sub(u.p, v.p)) - u.r - v.r < 0.95) throw new Error(`${a.ends} too close to ${b.ends}`);
    });
  });
  it('has walls whose normal points into the soil', () => { const s = nest.at('S'); expect(gradient((p) => nest.distance(p), add(s, vec(0, 1.7, 0)), 0.1).y).toBeGreaterThan(0.95); });
});

describe('finding the way', () => {
  it('connects every room by the shortest way', () => {
    for (const a of NODE_IDS) for (const b of NODE_IDS) {
      const way = nest.route(a, b); let sum = 0;
      for (let i = 1; i < way.length; i++) sum += nest.between(way[i - 1], way[i]);
      expect(sum).toBeCloseTo(nest.between(a, b), 6); expect(nest.between(a, b)).toBeCloseTo(nest.between(b, a), 6); expect(new Set(way).size).toBe(way.length);
    }
    expect(nest.route('E', 'S')).toEqual(['E', 'J1', 'J2', 'S']); expect(nest.route('S', 'Q')).toEqual(['S', 'Q']); expect(nest.route('D', 'N')).toEqual(['D', 'G', 'J1', 'J2', 'J3', 'N']);
  });
  it('puts the signs at the right mouths', () => {
    const all = (at: NodeId, to: NodeId) => nest.signs(at, to).join('');
    expect(all('J1', 'E')).toBe('E'); expect(all('J1', 'G')).toBe(''); expect(all('J1', 'J2')).toBe('SNQ');
    expect(all('J2', 'S')).toBe('S'); expect(all('J2', 'J3')).toBe('NQ'); expect(all('J2', 'J1')).toBe('E'); expect(all('J3', 'Q')).toBe('Q'); expect(all('J3', 'N')).toBe('N'); expect(all('S', 'Q')).toBe('Q');
  });
  it('leads from any place along the tunnels, the shorter way round', () => {
    const p = nest.path(add(nest.at('S'), vec(-1, 0.5, 0)), 'E'); expect(len(sub(p[0], nest.at('S')))).toBeLessThan(1); expect(p[p.length - 1]).toEqual(nest.at('E'));
    for (let i = 1; i < p.length; i++) { expect(len(sub(p[i], p[i - 1]))).toBeLessThan(1.5); expect(nest.distance(p[i])).toBeLessThan(-0.5); }
    const t = nest.tunnels[8]; expect(t.from + t.to).toBe('SQ'); expect(nest.path(t.points[2], 'S').length).toBe(3); expect(nest.path(t.points[14], 'Q').length).toBe(3); expect(nest.path(nest.at('G'), 'G').length).toBe(1);
  });
  it('leaves a room by its own tunnels, not by one behind the wall', () => { const n = new Nest(0); for (const stage of [0, 3]) { n.digStage = stage; const h = n.half('D')!; for (let a = 0; a < 6; a++) { const p = add(n.at('D'), vec(h.x * 0.9 * Math.cos(a), 0, h.z * 0.9 * Math.sin(a))); expect(n.route('D', 'E')[1]).toBe('G'); expect(len(sub(n.path(p, 'E')[0], n.at('D')))).toBeLessThan(4); } } });
  it('knows the nearest room', () => { expect(nest.nearest(add(nest.at('D'), vec(1, 0, 1)))).toBe('D'); expect(nest.nearest(vec(0, 9, 0))).toBe('E'); });
  it('knows the store', () => { expect(nest.inStore(add(nest.at('S'), vec(2.4, 0, 0)))).toBe(true); expect(nest.inStore(add(nest.at('S'), vec(2.6, 0, 0)))).toBe(false); });
});

it('switches between inside and outside with a band', () => {
  expect(isInside(0.69, false)).toBe(false); expect(isInside(0.7, false)).toBe(true); expect(isInside(0.51, true)).toBe(true); expect(isInside(0.5, true)).toBe(false);
  expect(isInside(0.6)).toBe(true); expect(isInside(0.59)).toBe(false);
});
it('knows which way a tunnel runs, but not in rooms or outside', () => {
  const n = new Nest(0), t = n.tunnels[0], d = n.along(t.points[8])!; expect(d.y).toBeLessThan(-0.9); expect(n.along(n.at('S'))).toBeNull(); expect(n.along({ x: 9, y: 0, z: 9 })).toBeNull();
});
