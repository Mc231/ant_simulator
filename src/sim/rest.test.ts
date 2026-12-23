import { describe, expect, it } from 'vitest';
import { HALF, LAYOUT } from './config';
import { HomeField } from './flow';
import { Nest } from './nest';
import { restingPlace, type Floors } from './rest';
import { vec, type Vec3 } from './vec';

const nest = new Nest(0), home = new HomeField(LAYOUT.obstacles), soil = (x: number) => x * 0.01, floors: Floors = { home, soil, nest };
const rest = (p: Vec3, lying: Vec3[] = []) => restingPlace(p, floors, lying), far = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('above ground', () => {
  it('falls straight down where nothing is in the way, from any height', () => { for (const y of [0.2, 14]) { const r = rest(vec(40.2, y, -10.3)); expect(r.at).toEqual(vec(40.2, soil(40.2) + 0.1, -10.3)); expect(r.inside).toBe(false); } });
  it('rolls off the branch, all pieces to the side towards the nest, close together', () => {
    const lying: Vec3[] = [];
    for (let i = 0; i < 20; i++) lying.push(rest(vec(-63.6, 1.3, -47.8), lying).at);
    for (const p of lying) { expect(home.at(p.x, p.z)).toBeLessThan(Infinity); expect((p.x + 64) * -0.447 + (p.z + 48) * 0.894).toBeGreaterThan(1.5); expect(Math.hypot(p.x + 64, p.z + 48)).toBeLessThan(6); }
    expect(Math.min(...lying.flatMap((p, i) => lying.slice(i + 1).map((q) => far(p, q))))).toBeGreaterThanOrEqual(0.4);
  });
  it('never ends in an obstacle, in the delivery zone or beyond the edge, wherever it is let go', () => {
    for (let x = -HALF - 2; x <= HALF + 2; x += 3.7) for (let z = -HALF - 2; z <= HALF + 2; z += 3.7) {
      const { at } = rest(vec(x, 3, z)); expect(home.at(at.x, at.z)).toBeGreaterThanOrEqual(5); expect(home.isBlocked(at.x, at.z)).toBe(false); expect(Math.max(Math.abs(at.x), Math.abs(at.z))).toBeLessThanOrEqual(HALF - 1);
      expect(rest(at).at).toEqual(at);
    }
  });
  it('gives up its place when there is no other', () => { const shut: Floors = { home: new HomeField([{ x: 0, z: 0, r: 300 }]), soil: () => 0 }; expect(restingPlace(vec(3, 1, 3), shut, []).at).toMatchObject({ x: 3, z: 3 }); });
});

describe('in the nest', () => {
  it('falls to the floor from walls and ceilings, beside what lies there, and then stays', () => {
    for (const n of ['G', 'S', 'N', 'Q', 'J3'] as const) {
      const c = nest.at(n), a = rest(vec(c.x, c.y + 0.6, c.z)), b = rest(c, [a.at]); expect(a.inside).toBe(true);
      expect(a.at.y).toBeLessThan(c.y - 0.8); expect(nest.distance(a.at)).toBeLessThan(-0.09); expect(nest.distance(a.at)).toBeGreaterThan(-0.2); expect(far(a.at, b.at)).toBeGreaterThanOrEqual(0.4); expect(rest(a.at).at).toEqual(a.at); expect(rest(b.at, [a.at]).at).toEqual(b.at);
    }
  });
  it('falls through the entrance to the first junction, and out of solid soil too', () => { const j = nest.at('J1'); for (const p of [vec(0.1, -1.2, 0.1), vec(0.5, -3, 0.4), vec(40, -8, 40)]) { const { at, inside } = rest(p); expect(inside).toBe(true); expect(Math.hypot(at.x - j.x, at.z - j.z)).toBeLessThan(1.2); expect(at.y).toBeLessThan(j.y); } });
  it('lies on another piece when a narrow place is full', () => { const p = nest.tunnels[2].middle, lying: Vec3[] = []; for (let i = 0; i < 60; i++) lying.push(rest(p, lying).at); expect(lying.every((q) => nest.distance(q) < 0)).toBe(true); });
});
