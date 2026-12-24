import { describe, expect, it } from 'vitest';
import { Brood } from './brood';
import { Caretakers, HAUNTS, PACE } from './caretakers';
import { DT } from './config';
import { STANCE } from './locomotion';
import { Nest } from './nest';
import { Rng } from './rng';
import { Store } from './store';
import { add, dot, flatten, len, norm, sub, vec, type Vec3 } from './vec';

const nest = new Nest(2), { places } = new Brood(nest, new Store()), FAR = vec(0, 2, -50);
const make = (seed = 1) => new Caretakers(nest, new Rng(seed), places);
const level = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

describe('caretakers', () => {
  it('stand 2 to 5 s in the four rooms, clear of the middle, the brood and each other', () => {
    const all = make().all.map((c) => c.position); expect(all).toHaveLength(6);
    for (const r of HAUNTS) expect(all.some((p) => nest.inRoom(r, p))).toBe(true);
    all.forEach((p, i) => { all.slice(i + 1).forEach((q) => { expect(len(sub(p, q))).toBeGreaterThan(1); }); places.forEach((q) => { expect(len(sub(p, q))).toBeGreaterThan(1); }); });
  });
  it('walk at 3 on floors and walls without jumps, reach every room and never get stuck', () => {
    for (const seed of [1, 2]) {
      const c = make(seed), walking = c.all.map(() => 0), standing = c.all.map(() => 0), seen = new Set<string>(); let trips = 0;
      for (let i = 0; i < 2400; i++) {
        const before = c.all.map((a) => ({ ...a })); c.step(i % 800 < 400 ? FAR : nest.floor('Q', 1, 1));
        c.all.forEach((a, k) => {
          const b = before[k], d = len(sub(a.position, b.position));
          if (d > PACE * DT * 1.1 || Math.abs(nest.distance(a.position) + STANCE) > 0.04 || dot(a.up, b.up) < 0.85 || dot(a.heading, b.heading) < 0.8 || Math.abs(dot(a.up, a.heading)) > 1e-6) throw new Error(`caretaker ${k} at step ${i}`);
          if (a.speed) { if (!b.speed && i > 150) expect(standing[k]).toBeLessThanOrEqual(151); walking[k]++; standing[k] = 0; } else {
            standing[k]++; if (b.speed) { trips++; expect(walking[k]).toBeLessThan(600); }
            walking[k] = 0; for (const r of HAUNTS) if (nest.inRoom(r, a.position)) { seen.add(r); expect(level(a.position, nest.at(r))).toBeGreaterThan(1); }
          }
        });
      }
      expect(trips).toBeGreaterThan(20); expect(seen.size).toBe(4);
    }
  });
  it('pass the player on the other side of a tunnel', () => {
    const t = nest.tunnels[2], along = norm(sub(t.points[9], t.points[7])), down = norm(flatten(vec(0, -1, 0), along)); expect(t.from + t.to).toBe('J1J2');
    const passes = (player: Vec3) => { const c = make(), sides: number[] = []; for (let i = 0; i < 1800; i++) { c.step(player); for (const a of c.all) { const q = sub(a.position, t.middle); if (len(q) < 1 && Math.abs(dot(q, along)) < 0.1) sides.push(dot(norm(flatten(q, along)), down)); } } return sides; };
    const floor = passes(FAR), roof = passes(add(t.middle, down, 0.5)); expect(floor.length).toBeGreaterThan(5); expect(roof.length).toBeGreaterThan(5);
    expect(Math.min(...floor)).toBeGreaterThan(0.4); expect(Math.max(...roof)).toBeLessThan(-0.4);
  });
  it('make a bow round the player in a room', () => {
    // Somebody stands right in the way of the first trip.
    const free = make(), way: Vec3[] = []; for (let i = 0; i < 400; i++) { free.step(FAR); const a = free.all[0]; if (a.speed && nest.inRoom('S', a.position)) way.push(a.position); }
    const player = way[Math.floor(way.length / 2)], c = make(); let least = 9; for (let i = 0; i < 400; i++) { c.step(player); least = Math.min(least, len(sub(c.all[0].position, player))); } expect(least).toBeGreaterThan(0.1);
  });
  it('go to the second nursery too, once it is there, and round its brood', () => {
    const wide = new Nest(2); wide.digStage = 3; const c = new Caretakers(wide, new Rng(1), places); let there = 0; c.open('D'); c.open('D');
    for (let i = 0; i < 6000; i++) { c.step(FAR); for (const a of c.all) { if (Math.abs(wide.distance(a.position) + STANCE) > 0.04) throw new Error(`off the wall at ${i}`); if (!a.speed && wide.inRoom('D', a.position)) { there++; for (const q of places) expect(len(sub(a.position, q))).toBeGreaterThan(1); } } } expect(there).toBeGreaterThan(200);
  });
  it('are the same for the same seed, and others for another', () => { const run = (s: number) => { const c = make(s); for (let i = 0; i < 300; i++) c.step(FAR); return c.state.join(); }; expect(run(3)).toBe(run(3)); expect(run(3)).not.toBe(run(4)); });
});
