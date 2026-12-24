import { describe, expect, it } from 'vitest';
import { LAYOUT } from '../sim/config';
import { FlatBody, grass } from '../sim/fixtures';
import { HomeField } from '../sim/flow';
import { lookouts } from '../sim/lookouts';
import { Nest } from '../sim/nest';
import { Rng } from '../sim/rng';
import type { Stem } from '../sim/stems';
import { vec } from '../sim/vec';
import { starAt, starOf, wayOf } from './goals';
import { QUESTS, type QuestDef, type QuestId, type QuestState } from './quest-data';
import { freshQuests, Quests, repairQuests, type QuestRecord } from './quests';
import { repair } from './save';
import { NO_INPUT, Session } from './session';

/** All quests as they will be when every slice is built. */
const WHOLE: readonly QuestDef[] = QUESTS.map((q) => ({ ...q, made: true }));
const record = (states: Partial<Record<QuestId, QuestState>>, more: Partial<QuestRecord> = {}): QuestRecord => { const f = freshQuests(); return { ...f, ...more, quests: { ...f.quests, ...states } }; };
const fulfil = (q: Quests, id: QuestId) => { q.turn(id); q.reach(id, 99); q.turn(id); };

describe('states', () => {
  it('go from open to done, and only then the next ones open', () => {
    const q = new Quests(undefined, WHOLE); expect(q.state).toMatchObject({ M1: 'open', M2: 'closed', S1: 'closed', S2: 'closed' }); q.add('M1'); expect(q.count('M1')).toBe(0); q.turn('M2'); expect(q.state.M2).toBe('closed');
    q.turn('M1'); expect(q.state.M1).toBe('active'); q.turn('M1'); expect(q.state.M1).toBe('active'); q.add('M1', 4); expect([q.count('M1'), q.state.M1]).toEqual([4, 'active']); q.add('M1', 3); expect([q.count('M1'), q.state.M1]).toEqual([5, 'ready']); q.add('M1'); expect(q.count('M1')).toBe(5);
    expect(q.has('laying')).toBe(false); q.turn('M1'); expect(q.has('laying')).toBe(true); expect(q.state).toMatchObject({ M1: 'done', M2: 'open', M3: 'closed', S1: 'open', S2: 'open' }); q.turn('M1'); expect(q.state.M1).toBe('done');
    expect(q.news.map((n) => n.id + n.state)).toEqual(['M1active', 'M1ready', 'M1done', 'M2open', 'S1open', 'S2open']);
  });
  it('lead through the whole chapter', () => { const q = new Quests(undefined, WHOLE); for (const id of ['M1', 'M2', 'M3', 'M4'] as const) { expect(q.state[id]).toBe('open'); fulfil(q, id); } expect(q.has('end')).toBe(true); expect(q.sideDone).toBe(0); fulfil(q, 'S1'); expect(q.sideDone).toBe(1); });
  it('never offer a quest that cannot be finished yet', () => { const q = new Quests(undefined, QUESTS.map((d) => ({ ...d, made: d.id !== 'M4' }))); fulfil(q, 'M1'); expect(q.state).toMatchObject({ M2: 'open', S2: 'open' }); expect(q.tracked).toBe('M2'); fulfil(q, 'M2'); expect(q.has('places')).toBe(true); expect(q.tracked).toBe('M3'); fulfil(q, 'M3'); expect(q.has('helpers')).toBe(true); expect(q.state.M4).toBe('closed'); expect(q.tracked).toBe('S1'); });
  it('count a change once', () => { const q = new Quests(); q.turn('M1'); const n = q.changes; q.add('M1', 0); q.reach('M1', 0); expect(q.changes).toBe(n); q.add('M1'); expect(q.changes).toBe(n + 1); });
  it('count each blade of S2 once, and only while it is asked for', () => {
    const q = new Quests(); expect(q.climb(0)).toBe(false); fulfil(q, 'M1'); fulfil(q, 'M2'); q.turn('S2'); expect([q.climb(1), q.climb(1), q.hasClimbed(1), q.hasClimbed(0)]).toEqual([true, false, true, false]); expect(q.count('S2')).toBe(1); q.climb(0); q.climb(2); expect(q.state.S2).toBe('ready'); q.turn('S2'); expect(q.has('reach')).toBe(true); expect(q.tracked).toBe('M3');
  });
});

describe('tracking', () => {
  it('turns to a new main quest and to one that can be ended, and goes round with the key', () => {
    const q = new Quests(undefined, WHOLE); expect(q.tracked).toBe('M1'); q.next(); expect(q.tracked).toBe('M1'); fulfil(q, 'M1'); expect(q.tracked).toBe('M2'); q.next(); expect(q.tracked).toBe('S1'); q.next(); expect(q.tracked).toBe('S2'); q.next(); expect(q.tracked).toBe('M2');
    q.turn('S2'); q.reach('S2', 3); expect(q.tracked).toBe('S2'); q.turn('S2'); expect(q.tracked).toBe('M2');
  });
  it('begins after loading with what can be ended, else with the main quest', () => { expect(new Quests(record({ M1: 'done', M2: 'active', S2: 'ready' }), WHOLE).tracked).toBe('S2'); expect(new Quests(record({ M1: 'done', M2: 'active', S1: 'active' }), WHOLE).tracked).toBe('M2'); });
  it('has nothing to track when all is done', () => { const q = new Quests(record({ M1: 'done', M2: 'done', M3: 'done', M4: 'done', S1: 'done', S2: 'done' })); expect(q.tracked).toBeNull(); q.next(); expect(q.tracked).toBeNull(); });
});

describe('repair', () => {
  const states = (d: QuestRecord, table = WHOLE) => { const once = repairQuests(d, table); expect(repairQuests(once, table)).toEqual(once); return once; };
  it('closes every main quest after the first that is not done, even done ones', () => { expect(states(record({ M1: 'active', M2: 'done', M3: 'done', M4: 'ready' })).quests).toMatchObject({ M1: 'active', M2: 'closed', M3: 'closed', M4: 'closed' }); expect(states(record({ M1: 'done', M2: 'active', M3: 'active' })).quests).toMatchObject({ M2: 'active', M3: 'closed' }); });
  it('opens what should be open', () => { expect(states(record({ M1: 'done' })).quests).toEqual({ M1: 'done', M2: 'open', M3: 'closed', M4: 'closed', S1: 'open', S2: 'open' }); expect(states(record({ M1: 'closed' })).quests.M1).toBe('open'); });
  it('makes an active quest ready whose goal is reached, and leaves a done one done', () => {
    expect(states(record({ M1: 'active' }, { m1Units: 5 })).quests.M1).toBe('ready'); expect(states(record({ M1: 'done', S2: 'active' }, { s2: [true, true, true] })).quests.S2).toBe('ready'); expect(states(record({ M1: 'done', S2: 'done' }))).toMatchObject({ quests: { S2: 'done' }, m1Units: 5, s2: [true, true, true] }); expect(states(record({ M1: 'open' }, { m1Units: 3, s2: [true, false, false] }))).toMatchObject({ m1Units: 0, s2: [false, false, false] });
  });
  it('closes quests that are not made yet; they open by themselves once they are', () => { const now = states(record({ M1: 'done', M2: 'done', M3: 'active', S1: 'done' }), QUESTS.map((d) => ({ ...d, made: d.id !== 'M3' && d.id !== 'S1' && d.made }))); expect(now.quests).toMatchObject({ M2: 'done', M3: 'closed', S1: 'closed', S2: 'open' }); expect(states(now).quests).toMatchObject({ M3: 'open', S1: 'open' }); });
  it('fits the loads to quest M2', () => {
    const loads = (state: QuestState, n: number) => { const d = states(record({ M1: 'done', M2: state }, { loads: n })); return [d.quests.M2, d.loads]; };
    expect(loads('open', 5)).toEqual(['open', 0]); expect(loads('active', 5)).toEqual(['active', 5]); expect(loads('active', 9)).toEqual(['ready', 9]); expect(loads('ready', 0)).toEqual(['ready', 9]); expect(loads('done', 3)).toEqual(['done', 9]); expect(states(record({ M1: 'active', M2: 'active' }, { loads: 7 }))).toMatchObject({ quests: { M2: 'closed' }, loads: 0 }); expect(new Quests(record({ M1: 'done', M2: 'active' }, { loads: 7 })).record.loads).toBe(7);
  });
});

const nest = new Nest(0), home = new HomeField(LAYOUT.obstacles);
/** A forest like the real one: tufts of blades, the same in every game. */
const forest = (seed = 5): Stem[] => { const r = new Rng(seed), all: Stem[] = []; for (let x = -96; x < 100; x += 8) for (let z = -96; z < 100; z += 8) if (r.next() < 0.5) for (let i = 0; i < 9; i++) all.push(grass(x + r.next() * 5, z + r.next() * 5, 6 + r.next() * 11)); return all; };
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), free = () => false;

describe('the three blades of S2', () => {
  it('are the longest near their points, 25 apart, in no obstacle, and never have a tick, for seeds 1 to 20', () => {
    const blades = forest(), three = lookouts(blades, (x, z) => home.isBlocked(x, z)), roots = three.map((m) => m.points[0]); expect(three).toHaveLength(3);
    roots.forEach((r, i) => { expect(home.isBlocked(r.x, r.z)).toBe(false); expect(flat(r, [{ x: 30, z: 20 }, { x: -30, z: 20 }, { x: 0, z: -45 }][i])).toBeLessThanOrEqual(15); for (const o of roots.slice(0, i)) expect(flat(o, r)).toBeGreaterThanOrEqual(25); });
    for (let seed = 1; seed <= 20; seed++) { const run = new Session({ seed, body: new FlatBody(), nest, home, blades }); expect(run.blades).toEqual(three); expect(run.enemy.all).toHaveLength(7); expect(run.enemy.all.some((t) => three.includes(t.blade!))).toBe(false); }
  });
  it('are looked for farther away when none is near, and at equal length the nearer one wins, then the first', () => {
    const far = grass(60, 20, 12), a = grass(32, 20, 12), b = grass(31, 20, 12), c = grass(29, 20, 12), west = grass(-30, 20, 12), south = grass(0, -45, 12), first = (...some: Stem[]) => lookouts([...some, west, south], free)[0]; expect(first(far)).toBe(far); expect(first(a, b, c)).toBe(b); expect(first(a, far, grass(30, 20, 11))).toBe(a);
    // Too short, too near to one that is taken, or in an obstacle: then there are no three.
    expect(lookouts([], free)).toEqual([]); expect(first(grass(30, 20, 8))).toBeUndefined(); expect(first(grass(30, 20), grass(-20, 20))).toBeDefined(); expect(lookouts([a, west, south], (x) => x === 0)).toEqual([]); expect(lookouts([a, west, grass(-20, 10)], free)).toEqual([]);
  });
});

describe('in the game', () => {
  const at = (states: Partial<Record<QuestId, QuestState>>, more: object = {}) => { const body = new FlatBody(12, 0), three = [grass(30, 20, 12), grass(-30, 20, 12), grass(0, -45, 12)], run = new Session({ seed: 1, body, nest, home, blades: three, from: repair({ nestmates: 12, quests: { M1: 'done', ...states }, store: { fruit: 9, meat: 5 }, ...more })! }); body.position = vec(12, 0, 0); run.tick(NO_INPUT); return { run, body, three }; };
  it('every delivery counts for M1, and progress ends the gap', () => {
    const { run, body } = at({ M1: 'active' }); body.position = { ...nest.at('S') }; for (let i = 0; i < 4; i++) { run.mandibles.carrying = 'seed'; run.tick(NO_INPUT); expect(run.gap).toBe(0); run.tick(NO_INPUT); expect(run.gap).toBe(1); } expect(run.quests.count('M1')).toBe(4);
    body.position = vec(12, 0, 0); Object.assign(run.colony.ants[0], { state: 'returning', carrying: 'fruit', x: 1, z: 1 }); run.tick(NO_INPUT); expect(run.events).toContain('nestmate-deliver'); expect(run.quests.state.M1).toBe('ready');
  });
  it('the queen lays only after M1', () => { const { run } = at({ M1: 'active' }); for (let i = 0; i < 600; i++) run.tick(NO_INPUT); expect(run.brood.young).toHaveLength(0); const b = at({}).run; for (let i = 0; i < 600; i++) b.tick(NO_INPUT); expect(b.brood.young.length).toBeGreaterThan(0); expect(b.brood.second).toBe(false); });
  it('holding a blade above 85% climbs it, with a word of Old Bark', () => {
    const { run, body, three } = at({ S2: 'active' }); body.stem = three[1]; body.position = vec(-30, 10, 20); run.tick(NO_INPUT); expect(run.quests.count('S2')).toBe(0); body.position = vec(-30, 10.4, 20); run.tick(NO_INPUT); expect(run.quests.count('S2')).toBe(1); expect(run.dialogue.heard).toBe('s2.top'); expect(run.events).toEqual(['talk']); for (let i = 0; i < 120; i++) run.tick(NO_INPUT); expect(run.dialogue.heard).toBeNull();
    for (const i of [0, 2]) { body.stem = three[i]; body.position = { ...three[i].points[8] }; run.tick(NO_INPUT); } expect(run.quests.state.S2).toBe('ready'); expect(run.quests.record.s2).toEqual([true, true, true]);
  });
  it('the star shows who gives or ends a quest, food or the store, and the next blade', () => {
    const star = (r: Session) => { const s = starOf(r); return s && [s.label, Math.round(starAt(r, s).x), Math.round(starAt(r, s).z)]; };
    expect(star(at({ M1: 'open' }).run)).toEqual(['Orsa', 0, 0]); const m1 = at({ M1: 'active' }); expect(star(m1.run)).toEqual(['Berry', 18, -24]); m1.run.food.sources[0].left = 0; expect(star(m1.run)).toEqual(['Seeds', -33, 44]); m1.run.food.add({ id: 't', kind: 'meat', x: 20, z: 0, units: 3, raised: false }, 0); expect(star(m1.run)).toEqual(['Meat', 20, 0]); m1.run.mandibles.carrying = 'fruit'; expect(star(m1.run)).toEqual(['Store', 0, 0]);
    m1.body.position = { ...nest.at('Q') }; m1.run.tick(NO_INPUT); expect(star(m1.run)).toEqual(['Store', -10, -2]); expect(star(at({ M1: 'ready' }).run)).toEqual(['Orsa', 0, 0]); expect(star(at({}).run)).toEqual(['Tilly', 0, 0]); expect(star(at({ M2: 'done', M3: 'done', M4: 'done', S1: 'done', S2: 'open' }).run)).toEqual(['Old Bark', 3, 3]); const s2 = at({ M2: 'done', M3: 'done', M4: 'done', S1: 'done', S2: 'active' }, { s2: [true, false, false] }); expect(star(s2.run)).toEqual(['Tall blade', -30, 20]); s2.body.position = vec(0, 0, -30); expect(star(s2.run)).toEqual(['Tall blade', 0, -45]); expect(star(at({ M2: 'done', M3: 'done', M4: 'done', S1: 'done', S2: 'done' }).run)).toBeNull();
    for (const s of m1.run.food.sources) s.left = 0; m1.run.mandibles.carrying = null; expect(star(m1.run)).toBeNull(); s2.run.quests.tracked = 'M4'; s2.run.quests.state.M4 = 'active'; expect(star(s2.run)).toEqual(['Old Bark', 3, 3]); s2.run.march.state = 'going'; expect(star(s2.run)).toEqual(['Hollow', -62, 62]); s2.run.march.state = 'none'; s2.run.quests.state.M4 = 'open'; s2.run.quests.tracked = 'S1'; s2.run.quests.state.S1 = 'closed'; expect(star(s2.run)?.[0]).toBe('Old Bark');
  });
  it('the way in the nest leads to the star; with food and a star outside first to the store', () => {
    const { run, body } = at({ M1: 'open' }), way = () => wayOf(run, starOf(run)); expect(way().label).toBe('Nest'); body.position = { ...nest.at('G') }; run.tick(NO_INPUT); expect(way()).toMatchObject({ goal: 'Q', label: 'Orsa' }); run.mandibles.carrying = 'seed'; expect(way().label).toBe('Orsa');
    run.quests.turn('M1'); expect(way()).toMatchObject({ goal: 'S', label: 'Store' }); run.mandibles.carrying = null; expect(way().label).toBe('Exit'); run.energy.value = 40; expect(way().label).toBe('Store');
  });
  it('the star of M3 shows the nearest meat: the beetle, what a tick left, a loose piece; with food the store', () => {
    const { run } = at({ M2: 'done', M3: 'active' }), label = () => { const s = starOf(run); return s && [s.label, s.room ?? null]; }; expect(label()).toEqual(['Beetle', null]);
    run.food.add({ id: 't', kind: 'meat', x: 22, z: 0, units: 3, raised: false }, 0); expect(label()).toEqual(['Meat', null]); expect(starOf(run)!.at.x).toBe(22); const piece = (p: { x: number; y: number; z: number }, inside: boolean) => { run.food.loose.push({ ...p, id: 7, kind: 'meat', inside, from: p, time: 1, flight: 0 }); };
    piece(vec(14, 0, 0), false); expect(starOf(run)!.at.x).toBe(14); run.food.loose.splice(0); piece({ ...nest.at('G') }, true); expect(label()).toEqual(['Meat', 'G']); run.mandibles.carrying = 'meat'; expect(label()).toEqual(['Store', 'S']); run.mandibles.carrying = null; run.food.loose.splice(0); for (const s of run.food.sources) s.left = 0; expect(starOf(run)).toBeNull();
  });
  it('the star of S1 shows the big stone, then Nettle, then the nest', () => {
    const { run, body } = at({ M2: 'done', M3: 'done', M4: 'done', S1: 'active' }), label = () => starOf(run)!.label; expect(run.quests.tracked).toBe('S1'); expect(label()).toBe('Big stone'); body.position = vec(34, 0, 20); expect(label()).toBe('Nettle'); run.quests.killGuard(); run.quests.bring('freed'); expect(label()).toBe('Nest'); body.position = vec(20, 0, 10); expect(label()).toBe('Nettle');
  });
  it('M3 counts all ants of one moment, down too, and only more of them are progress', () => {
    const { run } = at({ M2: 'done', M3: 'active' }); expect(run.quests.count('M3')).toBe(run.ants); const n = run.ants; run.colony.ants[0].health = 0; run.gap = 50; run.tick(NO_INPUT); expect(run.quests.count('M3')).toBe(n - 1); expect(run.gap).toBeGreaterThan(50); expect(run.colony.called).toBe(6);
    run.quests.reach('M3', 20); expect(run.quests.state.M3).toBe('ready'); run.colony.ants[1].health = 0; run.tick(NO_INPUT); expect(run.quests.state.M3).toBe('ready');
    const { run: b } = at({ M2: 'done', M3: 'ready' }), tilly = b.dialogue.people.find((p) => p.who === 'tilly')!; b.body.place(vec(tilly.at.x + 1, tilly.at.y, tilly.at.z)); for (let i = 0; i < 3 && b.quests.state.M3 !== 'done'; i++) { b.tick({ ...NO_INPUT, bite: true }); b.tick(NO_INPUT); } expect(b.quests.state.M3).toBe('done'); expect(b.colony.called).toBe(8); expect(b.quests.state.M4).toBe('open'); expect(b.quests.tracked).toBe('M4'); expect(at({ M2: 'done', M3: 'done' }).run.colony.called).toBe(8);
  });
  it('S1 goes only forward, one step after the other, and only while it is asked for', () => {
    const q = new Quests(); q.bring('freed'); expect(q.s1Step).toBe('searching'); q.killGuard(); const n = q.changes; q.killGuard(); expect(q.changes).toBe(n); expect(q.frees).toBe(false); fulfil(q, 'M1'); q.turn('S1'); expect(q.frees).toBe(true); q.bring('home'); expect(q.s1Step).toBe('searching'); q.bring('freed'); q.bring('freed'); expect([q.s1Step, q.frees, q.state.S1]).toEqual(['freed', false, 'active']); q.bring('home'); expect(q.state.S1).toBe('ready'); expect(q.has('companion')).toBe(false); q.turn('S1'); expect(q.has('companion')).toBe(true);
  });
  it('the key turns to the next quest', () => { const { run } = at({ M1: 'open' }); run.quests.state.S2 = 'open'; run.tick({ ...NO_INPUT, track: true }); expect(run.quests.tracked).toBe('S2'); });
});
