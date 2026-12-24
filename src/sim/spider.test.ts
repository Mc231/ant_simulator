import { describe, expect, it } from 'vitest';
import { Combat, targetOf } from './combat';
import { DT } from './config';
import { ELDER, HEALTH, LEGS, RING, Spider, type Fighter, type Victim } from './spider';
import { add, len, norm, sub, vec, type Vec3 } from './vec';

const X = vec(1, 0, 0), free = () => true, secs = (s: number) => Math.round(s / DT);
interface Hurt extends Victim { lost: number }
const victim = (kind: Victim['kind'], x: number, z: number, more: Partial<Victim> = {}): Hurt => { const v: Hurt = { kind, x, z, sought: true, lost: 0, lose: (n) => { v.lost += n; }, ...more }; return v; };
/** Awake at the origin, looking along +x. */
const make = (blocked = (x: number) => x > 900) => { const b = new Spider({ x: 0, z: 0 }, { soil: () => 0, blocked }); b.wake(); return b; };
const run = (b: Spider, n: number, v: readonly Victim[] = [], f: readonly Fighter[] = []) => { const events: string[] = []; for (let i = 0; i < n; i++) { b.begin(); b.step(v, f); events.push(...b.events); } return events; };
/** Stand at so many leg places. */
const at = (b: Spider, n: number, first = 0): Fighter[] => b.legs.slice(first, first + n).map((l, i) => ({ id: i + first, x: l.x, z: l.z }));
/** In the hold of all eight. */
const held = () => { const b = make(), f = at(b, 8); expect(run(b, 1, [], f)).toContain('boss-held'); return { b, f }; };
const head = (b: Spider) => b.parts[1].at, belly = (b: Spider) => b.parts[0].at;

describe('body', () => {
  it('has eight leg places on a circle, beginning beside its front, and they turn with it', () => {
    const b = make(); expect(b.legs).toHaveLength(LEGS); b.legs.forEach((l, i) => { expect(Math.hypot(l.x, l.z)).toBeCloseTo(RING); expect(Math.atan2(l.z, l.x)).toBeCloseTo(((i < 4 ? i : i - 8) + 0.5) * (Math.PI / 4)); });
    run(b, 5, [victim('player', 0, 9)]); expect(b.heading.z).toBeGreaterThan(0.2); expect(b.legs[0].z / RING).toBeGreaterThan(Math.sin(Math.PI / 8));
  });
  it('pushes others out sideways, and nobody while it flies or is eaten', () => {
    const b = make(); let p = { x: -0.8, z: 0.1 }; for (let i = 0; i < 10; i++) p = b.shove(p) ?? p; expect(b.shove(p)).toBeNull(); expect(Math.hypot(p.x + 0.9, p.z)).toBeGreaterThan(0.78); expect(b.shove({ x: -0.89, z: 0 })).not.toBeNull(); expect(b.shove({ x: b.legs[0].x, z: b.legs[0].z })).toBeNull();
    b.health = 0; b.height = 1; run(b, 1); expect(b.shove({ x: -0.8, z: 0.1 })).toBeNull(); const c = make(); c.bury(); expect([c.gone, c.dead, c.open]).toEqual([true, true, false]); expect(c.shove({ x: -0.8, z: 0.1 })).toBeNull();
  });
  it('keeps the player farther away than the others, and nobody while it flies', () => {
    const b = make(); b.solid.forEach((c, i) => { expect(b.wide[i].a).toEqual(c.a); expect(b.wide[i].radius).toBeGreaterThan(c.radius + 0.3); }); expect(b.wide[0].radius).toBeCloseTo(1.2);
    const v = victim('player', 6, 0); b.health = 100; run(b, secs(1.4), [v]); expect(b.height).toBeGreaterThan(0); expect(b.wide.map((c) => c.radius)).toEqual([0, 0]); run(b, 20); expect(b.wide[1].radius).toBeGreaterThan(0.9); b.bury(); expect(b.wide.map((c) => c.radius)).toEqual([0, 0]);
  });
  it('is bitten at its nearest ball, and sprayed at the one that is aimed at', () => {
    const b = make(), all = [b]; expect(targetOf(all, vec(-2.5, 0.2, 0), X, free)).toBe(b); expect(targetOf(all, vec(-2.7, 0.2, 0), X, free)).toBeNull(); expect(targetOf(all, vec(-2.5, 0.2, 0), vec(-1, 0, 0), free)).toBeNull(); expect(targetOf(all, vec(-0.9, 0.5, 0), vec(-1, 0, 0), free)).toBe(b); expect(targetOf(all, vec(-2.5, 0.2, 0), X, () => false)).toBeNull();
    const spray = (from: Vec3, to: Vec3) => { const c = make(); new Combat().stepAcid(true, false, [c], from, norm(sub(to, from)), free); return [HEALTH - c.health, c.blind]; };
    expect(spray(vec(3, 0.2, 0), head(b))).toEqual([12, true]); expect(spray(vec(-3, 0.2, 0), belly(b))).toEqual([12, false]); expect(spray(vec(0, 0.2, 3), head(b))).toEqual([12, true]); expect(spray(vec(0, 0.2, 3), belly(b))).toEqual([12, false]);
    // Near its edge counts, past it does not, and nothing farther than 4.
    expect(spray(vec(3, 0.2, 0), vec(0.6, 0.5, 1))).toEqual([12, true]); expect(spray(vec(3, 0.2, 0), vec(0.6, 0.5, 1.5))).toEqual([0, false]); expect(spray(vec(5.2, 0.2, 0), head(b))).toEqual([0, false]);
  });
});

describe('asleep', () => {
  it('cannot be hurt, attacks nobody and holds nobody', () => {
    const b = new Spider({ x: 0, z: 0 }, { soil: () => 0, blocked: () => false }), v = victim('player', 2.4, 0); expect(run(b, 300, [v], at(b, 8))).toEqual([]); expect(b.state).toBe('sleeping'); expect(v.lost).toBe(0); expect(b.open).toBe(false); expect(targetOf([b], vec(-2, 0.2, 0), X, free)).toBeNull(); expect(b.bitten(X, 8)).toBeNull(); b.sprayed(12, 0); b.gnawed(5); expect(b.health).toBe(HEALTH); expect(b.hurry()).toBe(false);
  });
  it('goes back there after a fight, whole again', () => { const b = make(); run(b, 60, [victim('player', 9, 0)]); b.sprayed(12, 0); expect(b.position.x).toBeGreaterThan(4); b.rest(); expect(b.health).toBe(HEALTH); expect(b.open).toBe(false); run(b, 400); expect(b.state).toBe('sleeping'); expect(len(b.position)).toBeLessThan(0.11); b.wake(); expect(b.state).toBe('stalking'); });
  it('lands first if the fight ends while it flies', () => { const b = make(), v = victim('player', 6, 0); b.health = 100; run(b, secs(1.4), [v]); expect(b.height).toBeGreaterThan(0); b.rest(); expect(b.state).toBe('leaping'); expect(run(b, 20)).toContain('boss-lands'); expect(v.lost).toBe(0); run(b, 400); expect(b.state).toBe('sleeping'); const c = make(); c.health = 100; run(c, secs(1.4), [v]); c.wake(); expect(c.state).toBe('leaping'); });
});

describe('stalking', () => {
  it('turns to the nearest that it seeks and stops 2.4 before it', () => { const b = make(), v = victim('player', 0, 8); run(b, 1, [v, victim('ant', 0, -8, { sought: true })]); expect(b.heading.z).toBeGreaterThan(0); expect(Math.atan2(b.heading.z, b.heading.x)).toBeCloseTo(2.2 * DT); run(b, 200, [{ ...v, high: true }]); expect(8 - b.position.z).toBeCloseTo(2.4, 1); });
  it('walks at 4, back to the hollow without anybody, and never farther than 14 from it', () => {
    const b = make(); run(b, 30, [victim('player', 9, 0)]); expect(b.position.x).toBeCloseTo(4, 1); expect(b.speed).toBeCloseTo(4); const far = victim('player', 15.9, 0); run(b, 300, [far]); expect(b.position.x).toBeLessThanOrEqual(14); expect(b.position.x).toBeGreaterThan(13); run(b, 400, [victim('player', 16.1, 0), victim('ant', b.position.x, 1, { sought: false })]); expect(len(b.position)).toBeLessThan(0.11); expect(b.state).toBe('stalking'); const c = make((x) => x > 2); run(c, 90, [victim('player', 9, 0)]); expect(c.position.x).toBeLessThanOrEqual(2);
  });
});

describe('strike', () => {
  it('lifts for 0.9 s, hits all before it, and waits before the next', () => {
    const b = make(), all = [victim('player', 2.4, 0), victim('friend', 2.5, 0.5), victim('ant', 0.5, 3), victim('ant', 2, 2), victim('ant', 2.4, -1, { sought: false }), victim('player', 2.4, 0.1, { high: true })]; expect(run(b, 1, all)).toEqual(['boss-lifts']); const [a] = all; run(b, 26, all); expect(a.lost).toBe(0); expect(run(b, 1, all)).toEqual(['boss-strikes']); expect(b.state).toBe('striking'); expect(all.map((v) => v.lost)).toEqual([30, 20, 0, 10, 10, 0]);
    run(b, 12, all); expect(b.state).toBe('stalking'); expect(run(b, secs(1.5) - 1, [a])).toEqual([]); expect(run(b, 1, [a])).toEqual(['boss-lifts']); expect(b.moves.struck).toBe(1);
  });
  it('hits only who is still there, and does not turn meanwhile', () => { const b = make(), v = victim('player', 2.4, 0); run(b, 5, [v]); v.x = -2.4; run(b, 30, [v]); expect(v.lost).toBe(0); expect(b.heading).toEqual(X); });
  it('is broken off by acid in the face, which also keeps it from turning for 2 s', () => {
    const b = make(), v = victim('player', 2.4, 0); run(b, 5, [v]); expect(b.state).toBe('lifting'); b.begin(); b.sprayed(12, 1); expect(b.events).toEqual(['boss-blind']); expect(b.state).toBe('stalking'); const h = b.heading, side = victim('player', 0, 6); run(b, secs(2) - 1, [side]); expect(b.heading).toEqual(h); expect(b.blind).toBe(true); run(b, 2, [side]); expect(b.blind).toBe(false); expect(b.heading.z).toBeGreaterThan(0);
    const c = make(); run(c, 5, [v]); c.sprayed(12, 0); expect(c.state).toBe('lifting');
  });
});

describe('hold', () => {
  it('needs six at their places', () => { for (const [n, is] of [[5, false], [6, true]] as const) { const b = make(); run(b, 1, [], at(b, n)); expect(b.state === 'held').toBe(is); } const b = make(), off = at(b, 6).map((f) => ({ ...f, x: f.x * 1.3, z: f.z * 1.3 })); run(b, 1, [], off); expect(b.state).toBe('stalking'); expect(b.holders).toBe(0); expect(b.legs.filter((l) => l.holder !== null)).toHaveLength(6); });
  it('comes over it also while it lifts or crouches, not while it strikes or flies', () => {
    const v = [victim('player', 2.4, 0)], b = make(); run(b, 5, v); run(b, 1, v, at(b, 8)); expect(b.state).toBe('held'); const c = make(); c.health = 200; run(c, 5, v); expect(c.state).toBe('leaping'); expect(c.landing).not.toBeNull(); run(c, 1, v, at(c, 8)); expect(c.state).toBe('held'); expect(c.landing).toBeNull();
    const d = make(); run(d, 28, v); expect(d.state).toBe('striking'); run(d, 1, v, at(d, 8)); expect(d.state).toBe('striking'); const e = make(); e.health = 200; run(e, 40, v); run(e, 1, v, at(e, 8)); expect(e.state).toBe('leaping'); expect(e.legs.every((l) => l.holder === null)).toBe(true);
  });
  it('lets it be bitten: 6 by the player, 1 a second by each holder; otherwise 1 and nothing', () => {
    const { b, f } = held(); expect(b.bitten(X, 8)).toBe('soft'); expect(b.health).toBe(HEALTH - 6); run(b, 30, [], f); expect(b.health).toBeCloseTo(HEALTH - 14); b.gnawed(0.8); expect(b.health).toBeCloseTo(HEALTH - 14.8); expect(b.bitten(X, 4, true)).toBe('soft'); expect(b.health).toBeCloseTo(HEALTH - 14.8);
    const c = make(); expect(c.bitten(X, 8)).toBe('armour'); c.gnawed(5); expect(c.health).toBe(HEALTH - 1);
  });
  it('lasts 5 s without a strike, then it shakes and throws them off, and rests 6 s', () => {
    const { b, f } = held(), v = victim('player', 2.4, 0); expect(run(b, secs(5), [v], f)).toEqual([]); expect(run(b, 1, [v], f)).toEqual(['boss-shakes']); expect(run(b, 23, [v], f)).toEqual([]); b.begin(); b.step([v], f); expect(b.events).toEqual(['boss-throws']); expect([...b.thrown].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]); expect(b.rests).toBe(true); expect(v.lost).toBe(0);
    expect(b.station({ id: 3, x: 1, z: 1 }).leg).toBe(false); run(b, secs(6) - 1, [], f); expect(b.state).toBe('stalking'); run(b, 1, [], f); expect(b.state).toBe('held'); expect(b.thrown).toEqual([]);
  });
  it('ends when fewer than four are left', () => { const { b, f } = held(); run(b, 5, [], f.slice(0, 4)); expect(b.state).toBe('held'); run(b, 1, [], f.slice(0, 3)); expect(b.state).toBe('shaking'); });
  it('goes on with the next who takes a free leg, the first in the row first, each to the nearest', () => {
    const { b, f } = held(), next = [{ id: 20, x: f[2].x, z: f[2].z }, { id: 9, x: f[2].x, z: f[2].z }], now = f.filter((o) => o.id !== 2); run(b, 1, [], [...now, ...next]); expect(b.legs[2]).toMatchObject({ holder: 20, holds: true }); expect(b.station(next[1]).leg).toBe(false); expect(b.station({ id: ELDER, x: -3, z: 0 }).leg).toBe(false);
  });
  it('comes sooner when the others are called, once in a pause at most to 3 s from its start', () => { const { b, f } = held(); run(b, secs(5.8) + 1, [], f); expect(b.rests).toBe(true); run(b, 30, [], f); expect(b.hurry()).toBe(true); run(b, secs(2) - 1, [], f); expect(b.state).toBe('stalking'); run(b, 1, [], f); expect(b.state).toBe('held'); expect(b.hurry()).toBe(false); const c = held(); run(c.b, secs(5.8) + 1 + secs(4), [], c.f); expect(c.b.hurry()).toBe(true); run(c.b, 1, [], c.f); expect(c.b.state).toBe('held'); });
  it('those who wait stay 4 away and never before its front', () => { const b = make(); for (let a = -3.1; a < 3.2; a += 0.3) { const s = b.station({ id: 5, x: 6 * Math.cos(a), z: 6 * Math.sin(a) }); expect(Math.hypot(s.x, s.z)).toBeCloseTo(4); expect(Math.abs(Math.atan2(s.z, s.x))).toBeGreaterThan(1.39); } });
});

describe('leap', () => {
  it('comes at 400 health or less: crouches 1.2 s, flies, and hurts who is where it lands', () => {
    const b = make(), v = victim('player', 8, 0), near = victim('ant', 8, 1.9), off = victim('friend', 8, 2.1); b.health = 401; run(b, 1, [v]); expect(b.state).toBe('stalking'); b.health = 399; expect(run(b, 1, [v])).toEqual(['boss-crouches']); const all = [v, near, off]; expect(b.landing).toMatchObject({ x: 8, z: 0 }); expect(run(b, secs(1.2), all)).toEqual(['boss-leaps']); run(b, 7, all); expect(b.height).toBeGreaterThan(2); expect(run(b, 8, all)).toEqual(['boss-lands']); expect(b.position.x).toBeCloseTo(8); expect(all.map((o) => o.lost)).toEqual([40, 10, 0]); expect([b.height, b.landing, b.moves.leapt]).toEqual([0, null, 1]);
    b.health = 100; const to = [victim('player', 9, 0)]; run(b, secs(9) - 2); expect(run(b, 1, to)).toEqual([]); expect(run(b, 1, to)).toEqual(['boss-crouches']);
  });
  it('lands where the target was, inside the circle', () => { const b = make(); b.health = 100; const v = victim('player', 15.5, 0); run(b, 1, [v]); expect(b.landing!.x).toBeCloseTo(14); v.x = 0; run(b, 60, []); expect(b.position.x).toBeCloseTo(14); expect(v.lost).toBe(0); });
  it('needs a target', () => { const b = make(); b.health = 100; run(b, 60); expect(b.state).toBe('stalking'); });
});

describe('health', () => {
  it('comes back by 5 a second until the first hold, and 20 s after one', () => {
    const b = make(); b.health = 500; run(b, 30); expect(b.health).toBeCloseTo(505); run(b, 3000); expect(b.health).toBe(HEALTH); const { b: c, f } = held(); run(c, secs(5.8) + 1, [], f); const h = c.health; run(c, secs(20) - 1); expect(c.health).toBe(h); run(c, 30); expect(c.health).toBeGreaterThan(h + 4.5);
  });
  it('is lost from any state; dead it lies still for good', () => { const { b, f } = held(); b.health = 5; b.begin(); b.bitten(X, 8); expect(b.events).toEqual(['boss-dead']); expect([b.state, b.health, b.holders]).toEqual(['dead', 0, 0]); run(b, 100, [victim('player', 1, 0)], f); b.wake(); b.rest(); expect(b.state).toBe('dead'); expect(b.seconds).toBeGreaterThan(3); const c = make(); c.health = 10; run(c, 40, [victim('player', 6, 0)]); expect(c.height).toBeGreaterThan(0); c.health = 10; c.sprayed(12, 0); expect([c.state, c.height]).toEqual(['dead', 0]); expect(add(c.belly, X, 0.9).x).toBeCloseTo(c.position.x); expect(c.numbers).toHaveLength(20); });
});
