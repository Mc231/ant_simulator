import { describe, expect, it } from 'vitest';
import { DT, type SourceDef } from '../sim/config';
import { Boxes, FlatBody, FLOOR } from '../sim/fixtures';
import { HomeField } from '../sim/flow';
import { Food } from '../sim/food';
import { Locomotion, STANCE } from '../sim/locomotion';
import { Nest } from '../sim/nest';
import { Colony, isOut, type Nestmate } from '../sim/nestmates';
import { fromAxis, type Capsule } from '../sim/queen';
import { Rng } from '../sim/rng';
import { ScentField, ScentLayer } from '../sim/scent';
import { add, len, scale, sub, vec } from '../sim/vec';
import { PlayerBody } from './body';
import { BARK, barkBody, inReach, peopleOf } from './people';
import { Session } from './session';

const body = barkBody(() => 0), home = new HomeField([]), nest = new Nest(0), off = (p: { x: number; z: number }) => len(fromAxis(body, vec(p.x, body.a.y, p.z))), OUT = Math.atan2(BARK.z, BARK.x);
/** A source 22 away in some direction from the entrance, seen from Old Bark's. */
const colony = (seed: number, turn: number, solid: readonly Capsule[] = [body]) => {
  const at: SourceDef = { id: 'A', kind: 'fruit', x: 22 * Math.cos(OUT + turn), z: 22 * Math.sin(OUT + turn), units: 999, raised: false }, scent = new ScentField(), c = new Colony(home, scent, new Food([at]), new Rng(seed), undefined, { searching: 5, idle: 20 });
  c.solid = solid; return { c, scent, at };
};

describe('Old Bark and the nestmates', () => {
  it('they go round him, bring as much home as without him, and hardly take longer', () => {
    /** Two minutes of a trail that leads past him. */
    const work = (solid: readonly Capsule[]) => {
      let trips = 0, ticks = 0, near = Infinity;
      for (const turn of [-0.15, 0, 0.1]) for (const seed of [1, 2]) {
        const { c, scent, at } = colony(seed, turn, solid), layer = new ScentLayer(0.6); for (let k = 22; k > 3.5; k -= 0.1) layer.lay(scent, (at.x * k) / 22, (at.z * k) / 22);
        const since = new Map<Nestmate, number>();
        for (let i = 0; i < 120 / DT; i++) { c.step(); scent.step(); for (const a of c.ants) { if (isOut(a.state)) near = Math.min(near, off(a)); if (a.state === 'returning') since.set(a, (since.get(a) ?? 0) + 1); else if (since.has(a)) { ticks += since.get(a)!; trips++; since.delete(a); } } }
        // Nobody is on its way home for much longer than the way takes.
        for (const t of since.values()) expect(t).toBeLessThan(9 / DT);
      }
      return { near, trips, each: ticks / trips };
    };
    const with_ = work([body]), without = work([]); expect(without.near).toBeLessThan(0.1); expect(with_.near).toBeGreaterThan(body.radius - 0.01); expect(with_.trips).toBeGreaterThan(without.trips * 0.95); expect(with_.each).toBeLessThan(without.each * 1.05);
  });
  it('those who come out of the nest where he stands begin beside him', () => {
    const { c } = colony(1, 0); expect(c.alarm({ x: BARK.x * 6, z: BARK.z * 6 })).toBeGreaterThan(2); for (const a of c.ants) if (a.state === 'helping') expect(off(a)).toBeGreaterThan(body.radius - 1e-6);
    const b = colony(1, 0); for (const a of b.c.ants) if (a.state === 'searching') a.state = 'unborn'; b.scent.cells.fill(0); for (let x = 2; x < 5; x++) for (let z = 2; z < 5; z++) new ScentLayer(1).lay(b.scent, x + 0.5, z + 0.5); for (let i = 0; i < 46; i++) b.c.step(); const out = b.c.ants.filter((a) => isOut(a.state)); expect(out.length).toBeGreaterThan(0); for (const a of out) expect(off(a)).toBeGreaterThan(body.radius - 0.01);
  });
  it('let out whoever is in him, whichever way it looks', () => { for (let k = 0; k < 8; k++) { const { c } = colony(1, 0), a = c.ants[0]; c.ants.slice(1).forEach((o) => { o.state = 'unborn'; }); Object.assign(a, { state: 'searching', x: BARK.x + 0.1, z: BARK.z, heading: k }); for (let i = 0; i < 20; i++) c.step(); expect(off(a)).toBeGreaterThan(body.radius - 0.01); } });
});

describe('Old Bark and the player', () => {
  const player = (x: number, z: number) => { const world = new Boxes([FLOOR]), b = new PlayerBody(new Locomotion(world, vec(0, 0, 0)), world); b.avoid([body]); b.place(vec(x, 1, z)); return b; }, at = vec(BARK.x, STANCE, BARK.z), bark = peopleOf(nest, () => 0).find((p) => p.who === 'bark')!;
  it('stop at him from every side, near enough to talk, and get away again', () => {
    for (let k = 0; k < 12; k++) {
      const way = vec(Math.cos(k / 2), 0, Math.sin(k / 2)), from = add(at, way, 3), b = player(from.x, from.z); for (let i = 0; i < 40; i++) { b.step(sub(at, b.position), 9); expect(off(b.position)).toBeGreaterThan(body.radius - 0.02); }
      expect(inReach(bark, b.position)).toBe(true); for (let i = 0; i < 30; i++) b.step(sub(b.position, at), 5); expect(len(sub(b.position, at))).toBeGreaterThan(2.5);
    }
  });
  it('go past him when they keep walking to the entrance', () => { for (const aside of [-0.4, -0.1, 0.1, 0.4]) { const b = player(BARK.x * 2.2 + aside, BARK.z * 2.2 - aside), home = norm2(b.position); for (let i = 0; i < 60; i++) b.step(scale(home, -1), 5); expect(Math.hypot(b.position.x, b.position.z)).toBeLessThan(3.5); } });
  it('is solid in every session, beside the nest and not in it', () => {
    let solid: readonly Capsule[] = []; const b = Object.assign(new FlatBody(), { avoid: (s: readonly Capsule[]) => { solid = s; } }), run = new Session({ seed: 1, body: b, nest }); expect(solid).toHaveLength(4); expect(solid[1]).toEqual(body); expect(run.colony.solid).toEqual([body, ...run.boss.solid]); for (const p of [body.a, body.b]) expect(nest.distance(p)).toBeGreaterThan(body.radius + 1);
    expect(new Session({ seed: 1, body: b }).colony.solid).toHaveLength(3); expect(solid).toHaveLength(3);
  });
});
/** The way from the entrance to a place. */
function norm2(p: { x: number; z: number }) { const l = Math.hypot(p.x, p.z); return vec(p.x / l, 0, p.z / l); }
