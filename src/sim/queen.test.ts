import { describe, expect, it } from 'vitest';
import { PlayerBody } from '../game/body';
import { NO_INPUT, Session } from '../game/session';
import { airWorld } from './airworld';
import { Brood } from './brood';
import { Caretakers } from './caretakers';
import { FlatBody } from './fixtures';
import { Locomotion, STANCE } from './locomotion';
import { Nest } from './nest';
import { fromAxis, queenBody, queenLooks, wayOut } from './queen';
import { Rng } from './rng';
import { Store } from './store';
import { add, cross, dot, len, norm, scale, sub, UP, vec, type Vec3 } from './vec';

const nest = new Nest(2), world = airWorld(() => 2, nest), body = queenBody(nest), looks = queenLooks(nest), side = cross(looks, UP), middle = scale(add(body.a, body.b), 0.5);
const at = (ahead: number, aside: number): Vec3 => add(add(nest.floor('Q', 0, 0), looks, ahead), side, aside);
/** An ant on the floor of the queen's room. */
const ant = (ahead: number, aside: number) => { const walk = new Locomotion(world, vec(0, 0, 0)), b = new PlayerBody(walk, world); b.avoid([body]); b.place(add(at(ahead, aside), UP, 0.6)); return b; };
const off = (p: Vec3) => len(fromAxis(body, p));
const SPOTS = [[3, 0], [-3, 0.2], [0, 2.2], [0.3, -2.2], [2, 1.8], [-2, -1.8]] as const;

describe('the body of the queen', () => {
  it('lies along where she looks, from 1.6 behind to 1.3 in front', () => { expect(len(sub(body.a, body.b))).toBeCloseTo(2.9); expect(dot(sub(body.b, middle), looks)).toBeCloseTo(1.45); expect(body.a.y - nest.floor('Q', 0, 0).y).toBeCloseTo(0.5); expect(looks.y).toBeCloseTo(0); });

  it('cannot be entered from any side, walking or running, and throws nobody', () => {
    for (const speed of [5, 9]) for (const [x, z] of SPOTS) for (const aim of [-1.2, 0, 1]) {
      const b = ant(x, z); let near = 9;
      for (let i = 0; i < 90; i++) {
        const p = b.position; b.step(sub(add(body.a, looks, 1.6 + aim), p), speed);
        near = Math.min(near, off(b.position)); expect(off(b.position)).toBeGreaterThan(body.radius - 0.02); expect(len(sub(b.position, p))).toBeLessThan(speed / 30 + 0.13); expect(b.falling).toBe(false); expect(world.depth(b.position)).toBe(0);
      }
      expect(near).toBeLessThan(0.8);
    }
  });

  it('is slid along by whoever keeps walking the same way past her', () => {
    for (const [way, x, z] of [[1, -3.1, 0.4], [-1, 3, -0.4]] as const) { const b = ant(x, z); let past = false; for (let i = 0; i < 90 && !past; i++) { b.step(scale(looks, way), 5); past = dot(sub(b.position, middle), looks) * way > 2; } expect(past).toBe(true); }
  });

  it('lets somebody inside out slowly, also from right on top of her line', () => {
    for (const [x, z] of [[0, 0], [1.2, 0.1], [-1.5, -0.3], [0.5, 0.4]] as const) {
      const b = ant(x, z); let d = off(b.position); expect(d).toBeLessThan(0.7);
      for (let i = 0; i < 40; i++) { const p = b.position; b.step(NO_INPUT.move, 5); expect(len(sub(b.position, p))).toBeLessThan(0.3); expect(off(b.position)).toBeGreaterThan(Math.min(d, 0.7) - 0.02); d = off(b.position); }
      expect(d).toBeGreaterThan(0.68); expect(Math.abs(nest.distance(b.position) + STANCE)).toBeLessThan(0.1);
    }
    expect(wayOut(body, add(middle, UP), UP, 0.7)).toEqual(expect.objectContaining({ y: 0 }));
  });

  it('never holds anybody between her and a wall: pressing against her and then turning always leads away', () => {
    const rng = new Rng(4);
    for (const [x, z] of SPOTS) { const b = ant(x, z); for (let k = 0; k < 12; k++) { const a = rng.next() * 7, d = vec(Math.cos(a), 0, Math.sin(a)); for (let i = 0; i < 25; i++) { b.step(i < 12 ? sub(middle, b.position) : d, 9); expect(off(b.position)).toBeGreaterThan(0.67); } } const from = b.position; for (let i = 0; i < 30; i++) b.step(sub(b.position, middle), 5); expect(len(sub(b.position, from))).toBeGreaterThan(1.5); }
  });

  it('is there in every session with a nest', () => {
    const b = ant(3, 0); b.walk.solid = [];
    const r = new Session({ seed: 1, body: b, nest, soil: () => 2 }); for (let i = 0; i < 60; i++) r.tick({ ...NO_INPUT, move: norm(sub(middle, b.position)) }); expect(off(b.position)).toBeGreaterThan(0.68);
    expect(() => new Session({ seed: 1, body: new FlatBody(), nest })).not.toThrow();
  });

  it('is kept clear of by the caretakers', () => {
    const c = new Caretakers(nest, new Rng(1), new Brood(nest, new Store()).places); let least = 9;
    for (let i = 0; i < 9000; i++) { c.step(vec(0, 2, -50)); for (const a of c.all) least = Math.min(least, off(a.position)); }
    expect(least).toBeGreaterThan(1.1);
  });
});
