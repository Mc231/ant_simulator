import { describe, expect, it } from 'vitest';
import { HomeField } from './flow';
import { Digging, HEAP, LOADS, stageOf } from './dig';
import { Diggers } from './diggers';
import { landed, Food, Mandibles } from './food';
import { STANCE } from './locomotion';
import { DUG, Nest } from './nest';
import { Colony, DIG_CREW, LOAD } from './nestmates';
import { restingPlace } from './rest';
import { Rng } from './rng';
import { ScentField } from './scent';
import { add, len, sub, vec } from './vec';

const nest = new Nest(0), home = new HomeField([]), soil = () => 0;
const site = (dumped = 0) => new Digging(dumped, nest, soil, (p, lying, zone) => restingPlace(p, { home, soil, nest }, lying, zone));
const crew = (d: Digging, idle = 10) => { const c = new Colony(home, new ScentField(), new Food([]), new Rng(1), undefined, { searching: 0, idle }); c.site = d; return c; };
const at = (c: Colony) => c.ants.filter((a) => a.state === 'digging');
/** Every load is in exactly one place. */
const whole = (d: Digging, c?: Colony, m?: Mandibles) => { expect(d.wall + (c ? c.diggers : 0) + (m?.carrying === 'soil' ? 1 : 0) + d.loose.length + d.dumped).toBe(LOADS); expect(nest.digStage).toBe(stageOf(d.dumped)); };
const HOLD = { bite: true, drop: false, moving: false }, REST = { bite: false, drop: false, moving: false }, DROP = { ...REST, drop: true };
const D = nest.at('D'), wall = () => add(nest.floor('D', 0, 0), vec(0, STANCE, 0)), OUTSIDE = vec(9, STANCE, 0);

describe('room D', () => {
  it('grows after 4, 8 and 12 loads and never else', () => {
    const d = site(), sizes = [nest.half('D')!.x]; for (let i = 1; i <= LOADS; i++) { d.step(); expect(d.take()).toBe(true); expect(d.putDown(OUTSIDE)).toBe(true); expect(d.grew).toBe(i % 4 === 0); sizes.push(nest.half('D')!.x); whole(d); }
    expect(sizes).toEqual([1.4, 1.4, 1.4, 1.4, 1.9, 1.9, 1.9, 1.9, 2.4, 2.4, 2.4, 2.4, 3]); expect(nest.half('D')).toEqual(DUG[3]); expect(d.take()).toBe(false); d.step(); expect(d.grew).toBe(false);
  });
  it('is as large as its loads say, also for the next colony in the same nest', () => { site(9); expect(nest.digStage).toBe(2); site(); expect(nest.digStage).toBe(0); });
  it('is dug from within 0.9 of its wall', () => { const d = site(12); expect(d.diggable(wall())).toBe(true); expect(d.diggable(D)).toBe(false); expect(d.diggable(add(D, vec(0, -5, 0)))).toBe(false); expect(d.diggable(add(nest.floor('G', 0, 0), vec(0, 0.2, 0)))).toBe(false); });
});

describe('digging with the mandibles', () => {
  const hands = () => { const d = site(), m = new Mandibles(), f = new Food([]); return { d, m, f, step: (i = HOLD, p = wall()) => { d.step(); m.step(f, p, i, d); whole(d, undefined, m); } }; };
  it('takes a load after 1.5 s', () => { const { d, m, step } = hands(); step(REST); expect(m.prompt).toBe('dig'); for (let i = 0; i < 44; i++) step(); expect(m.carrying).toBeNull(); expect(m.prompt).toBe('digging'); expect(m.progress).toBeCloseTo(44 / 45); step(); expect([m.carrying, m.did, d.wall]).toEqual(['soil', 'dig', 11]); step(); expect(m.did).toBeNull(); });
  it('starts again after letting go, moving or being hurt', () => { const { m, step } = hands(); for (const stop of [() => step(REST), () => step({ ...HOLD, moving: true }), () => m.cancel()]) { for (let i = 0; i < 40; i++) step(); stop(); expect(m.progress).toBe(0); } for (let i = 0; i < 44; i++) step(); expect(m.carrying).toBeNull(); step(); expect(m.carrying).toBe('soil'); });
  it('counts what is dropped at least 5 from the entrance, and leaves the rest to be picked up', () => {
    const { d, m, step } = hands(), carry = () => { step(REST); for (let i = 0; i < 45; i++) step(); }; carry(); step(DROP, vec(5, STANCE, 0)); expect([m.did, d.dumped, d.heap.length]).toEqual(['dump', 1, 1]);
    carry(); step(DROP, vec(4.9, STANCE, 0)); expect([m.did, d.dumped, d.loose.length]).toEqual(['drop', 1, 1]); expect(Math.hypot(d.loose[0].x, d.loose[0].z)).toBeGreaterThan(1.5); const l = { ...d.loose[0] }; step(REST, l); expect(m.prompt).toBe('pickup'); step(HOLD, l); expect([m.carrying, m.did, d.loose.length]).toEqual(['soil', 'pickup', 0]);
    // On the floor of the store it is only soil.
    step(DROP, nest.at('S')); expect(d.loose[0].inside).toBe(true); for (let i = 0; i < 40; i++) step(REST); expect(landed(d.loose[0])).toBe(true); expect(d.dumped).toBe(1);
  });
  it('says so when nothing is left', () => { const { d, m, step } = hands(); while (d.take()); d.dumped = 12; nest.digStage = 3; step(REST); expect(m.prompt).toBeNull(); step(); expect([m.did, m.prompt]).toEqual(['refused', null]); step(); expect(m.did).toBeNull(); site(); });
  it('picks up the nearer of food and soil, and bites food before it digs', () => {
    const { d, m, f, step } = hands(), p = wall(); d.take(); d.lose(p); f.drop(add(p, vec(0.6, 0, 0)), 'meat', true); step(REST); step(); expect(m.carrying).toBe('soil'); step(DROP); step(REST); d.loose[0].x += 1; step(HOLD, add(p, vec(0.5, 0, 0))); expect(m.carrying).toBe('meat'); step({ ...DROP }, nest.at('S')); step(REST);
    d.loose[0].x -= 40; f.add({ id: 'x', kind: 'seed', x: p.x, z: p.z, units: 3, raised: false }, p.y); step(REST); expect(m.prompt).toBe('take');
  });
  it('drops soil where there is no site any more', () => { const m = new Mandibles(); m.carrying = 'soil'; m.step(new Food([]), D, DROP); expect([m.did, m.carrying]).toEqual(['drop', null]); });
  it('lets loose soil fall on to the new floor', () => { const d = site(11); d.take(); const p = nest.floor('D', 0, 0); d.lose(add(p, vec(0, 0.3, 0))); for (let i = 0; i < 40; i++) d.step(); const { y: low, id } = d.loose[0]; nest.digStage = 3; d.settle(() => false); expect(d.loose[0].y).toBe(low); d.settle((q) => nest.inRoom('D', q)); expect(d.loose[0].y).toBeLessThan(low - 0.05); expect(d.loose[0].id).toBe(id); expect(d.state).toHaveLength(7); site(); });
});

describe('helpers', () => {
  it('are four at most, take a load each at once and bring it out after 20 s', () => {
    const d = site(), c = crew(d); expect(c.dig()).toBe(4); expect([c.diggers, d.wall]).toEqual([4, 8]); expect(at(c).map((a) => a.place)).toEqual([0, 1, 2, 3]); expect(c.dig()).toBe(0); whole(d, c);
    for (let i = 0; i < LOAD - 1; i++) { d.step(); c.step(); } expect(d.dumped).toBe(0); d.step(); c.step(); expect([d.dumped, d.wall, d.grew]).toEqual([4, 4, true]); whole(d, c);
    for (let i = 0; i < LOAD * 2; i++) { d.step(); c.step(); whole(d, c); } expect([d.dumped, c.diggers, nest.digStage]).toEqual([12, 0, 3]); expect(c.dig()).toBe(0);
  });
  it('are only as many as are idle, or as there are loads', () => { const d = site(), c = crew(d, 2); expect(c.dig()).toBe(2); whole(d, c); const e = site(9), many = crew(e); expect(many.dig()).toBe(3); expect(many.dig()).toBe(0); const none = crew(e); none.site = null; expect(none.dig()).toBe(0); });
  it('leave their load in the wall when they die, are taken over or called to an alarm', () => {
    const d = site(), c = crew(d, 4); c.dig(); at(c)[1].health = 0; d.step(); c.step(); expect([c.diggers, d.wall]).toEqual([3, 9]); expect(c.ants[1].body).toBe(false); whole(d, c);
    // Nobody is idle: the place of one of them is taken, then the others go to the alarm.
    expect(c.giveUp()).toBe(true); expect([c.diggers, d.wall]).toEqual([2, 10]); c.alarm({ x: 20, z: 0 }); expect([c.diggers, d.wall, c.ants.filter((a) => a.state === 'helping').length]).toEqual([0, 12, 2]); whole(d, c);
  });
  it('stay at work while enough others are idle', () => { const d = site(), c = crew(d, 7); c.dig(); c.alarm({ x: 20, z: 0 }); expect(c.diggers).toBe(4); expect(c.ants.filter((a) => a.state === 'helping')).toHaveLength(3); });
  it('and the player share the 12 loads whatever happens, for many seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rng = new Rng(seed), d = site(), c = crew(d, 8), m = new Mandibles(), f = new Food([]);
      for (let i = 0; i < 4000 && d.dumped < LOADS; i++) {
        const r = rng.next(), free = d.loose.find(landed); d.step();
        if (m.carrying) m.step(f, r < 0.5 ? OUTSIDE : r < 0.75 ? D : nest.at('S'), { ...REST, drop: r < 0.1 || (r > 0.5 && r < 0.6) || r > 0.98 }, d); else m.step(f, free && r < 0.2 ? free : wall(), { ...HOLD, bite: r > 0.02 }, d);
        if (r < 0.01) c.dig(); if (r > 0.99) c.alarm({ x: 20, z: 0 }); if (r > 0.985 && r < 0.987) c.giveUp(); if (r > 0.98 && r < 0.982) { const a = at(c)[0]; if (a) a.health = 0; }
        c.step(); whole(d, c, m);
      }
      expect(d.dumped).toBe(LOADS); expect(d.heap).toHaveLength(LOADS); expect(c.diggers).toBe(0);
    }
    site();
  });
});

it('the heap keeps out of the way of the entrance', () => { const d = site(12), n = d.heap.length; expect(n).toBe(12); for (const l of d.heap) { expect(Math.hypot(l.x, l.z)).toBeGreaterThanOrEqual(4.9); expect(Math.hypot(l.x - HEAP.x, l.z - HEAP.z)).toBeLessThan(3); expect(landed(l)).toBe(true); } site(); });

describe('helpers for whoever looks', () => {
  it('walk in from the entrance, bite at the wall and carry soil out, without jumps, within their 20 s', () => {
    const show = new Diggers(nest);
    for (const stage of [0, 2]) for (let place = 0; place < DIG_CREW; place++) {
      nest.digStage = stage; let last = show.at(place, 0), digs = 0, loaded = 0; expect(last.position.y).toBeGreaterThan(-3);
      for (let t = 1; t <= LOAD; t++) {
        const w = show.at(place, t); if (len(sub(w.position, last.position)) > 0.25) throw new Error(`place ${place} jumps at ${t}`);
        if (w.digs) { digs++; expect(nest.inRoom('D', w.position)).toBe(true); expect(-nest.distance(w.position)).toBeLessThan(0.3); } if (w.loaded) loaded++; last = w;
      }
      expect(digs).toBeGreaterThan(60); expect(loaded).toBeGreaterThan(60); expect(last.position.y).toBeGreaterThan(-1.5);
    }
    site();
  });
});
