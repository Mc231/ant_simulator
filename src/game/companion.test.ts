import { describe, expect, it } from 'vitest';
import { LOST } from '../sim/companion';
import { grass } from '../sim/fixtures';
import { Rng } from '../sim/rng';
import type { Tick } from '../sim/tick';
import { len, norm, rotate, sub, UP, vec, type Vec3 } from '../sim/vec';
import { company, hills } from './company.fixtures';
import { NO_INPUT } from './session';

const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const ROOMS = ['Q', 'N', 'G', 'D', 'S', 'E', 'J1', 'J2', 'J3'] as const;
/** Far away, for the ticks. */
const TUFTS = [grass(-60, -60), grass(-60, 60), grass(70, 70), grass(70, -70), grass(-20, 80), grass(-90, 0)];
/** Puts a tick on the ground, looking away. */
const set = (t: Tick, x: number, z: number, more: object = {}) => Object.assign(t, { state: 'crawling', position: vec(x, hills(x, z) + 0.15, z), heading: vec(1, 0, 0), up: UP, health: 30, ...more });
/** Her at the quest: freed and searched for. */
const quest = (more: object = {}) => company({ quests: { M1: 'done', M2: 'open', S1: 'active' }, ...more });

describe('following', () => {
  it.each([[1, false], [2, true]])('through every room, on the walls and through the entrance, seed %i, sprinting %s', (seed, sprint) => {
    const c = company(), r = new Rng(seed); c.rest(1);
    for (let k = 0; k < 22; k++) {
      const goal = ROOMS[Math.floor(r.next() * 9)]; c.reset(); expect(c.to(goal, sprint), goal).not.toBeNull(); expect(c.seen.leaps).toBe(0); expect(c.seen.gap).toBeLessThan(sprint ? 7 : 2.6); expect(c.seen.off).toBeLessThan(0.2); expect(c.seen.jump).toBeLessThan(0.75);
      // She stands still beside a player who stands still.
      c.rest(2); c.reset(); c.rest(1); expect(c.seen.moved).toBeLessThan(0.02); expect(c.seen.near).toBeGreaterThan(0.6);
      if (goal === 'E') for (const [x, z] of [[5, -5], [-6, 3], [0, -2]] as const) expect(c.over(x, z, sprint), `${x}, ${z}`).not.toBeNull();
    }
  });
  it('stays behind and beside in the open, and steps up beside a player who rests', () => {
    const c = company(); c.go(10, -12); c.rest(1); let d = vec(1, 0, 0);
    for (let i = 0; i < 300; i++) { d = rotate(d, UP, 0.03); c.look(d); c.tick({ move: d }); if (i > 60) { const v = sub(c.her.who.position, c.walk.position); expect(len(v)).toBeLessThan(2.2); expect(len(v)).toBeGreaterThan(0.6); expect(v.x * d.x + v.z * d.z).toBeLessThan(0.6); } }
    c.rest(4); c.reset(); c.rest(2); expect(c.seen.moved).toBeLessThan(0.02); const v = sub(c.her.who.position, c.walk.position); expect(len(v)).toBeCloseTo(1.2, 0); expect(v.x * d.x + v.z * d.z).toBeGreaterThan(0.2);
  });
  it('does the same again with the same seed', () => { const go = () => { const c = company(); c.to('S'); c.over(4, -4); c.tick({ wait: true }); c.over(8, 6); return [c.run.hash(), ...c.her.numbers]; }; expect(go()).toEqual(go()); });
  it('makes room in a tunnel for a player who turns round', () => {
    for (const s of [false, true]) { const c = company(); c.to('J1', s); c.reset(); expect(c.to('E', s)).not.toBeNull(); expect(c.seen.near).toBeGreaterThan(0.25); expect(c.seen.shown).toBe(0); }
  });
  it('waits at the foot of a blade, and does not reappear meanwhile', () => {
    const c = company({}, [grass(14, -10, 30)]); c.go(12, -10); c.rest(2); Object.defineProperty(c.body, 'stem', { get: () => grass(14, -10, 30) }); const foot = { ...c.walk.position }; c.reset();
    c.body.step = () => {}; Object.defineProperty(c.body, 'position', { get: () => ({ ...foot, y: 26 }) }); c.rest(6); expect(c.seen.leaps).toBe(0); expect(flat(c.her.who.position, foot)).toBeLessThan(2);
  });
});

describe('coming back unseen', () => {
  it('takes her behind a player who is suddenly far away, above ground and in the nest', () => {
    const c = company(); c.go(10, -12); c.rest(1); c.look(vec(1, 0, 0)); c.body.place(vec(60, hills(60, 40) + 0.155, 40)); c.reset(); c.rest(4); expect(c.seen.leaps).toBe(1); expect(c.seen.shown).toBe(0); expect(flat(c.her.who.position, c.walk.position)).toBeLessThan(3);
    c.body.place(c.nest.floor('Q', 2, 0)); c.reset(); c.rest(12); expect(c.seen.leaps).toBeGreaterThan(0); expect(c.seen.shown).toBe(0); expect(c.her.inside).toBe(true); expect(len(sub(c.her.who.position, c.walk.position))).toBeLessThan(4);
  });
  it('does not happen while the player could see it', () => {
    const c = company(); c.go(10, -12); c.rest(1); c.tick({ wait: true }); c.body.place(vec(30, hills(30, -12) + 0.155, -12)); c.look(vec(-1, 0, 0)); c.rest(1); const eye: Vec3 = vec(20, 25, -12), aim = vec(0, -1, 0);
    // From high above both places show.
    c.reset(); c.tick({ wait: true, eye, aim }); for (let i = 0; i < 20; i++) c.tick({ eye, aim }); expect(c.seen.leaps).toBe(0);
  });
});

describe('waiting', () => {
  it('begins and ends with the key; she stays however far the player goes', () => {
    const c = company(); c.go(10, -12); c.rest(3); c.tick({ wait: true }); expect(c.run.events).toContain('waits'); const at = { ...c.her.who.position }; c.over(40, -20); c.rest(4); expect(flat(at, c.her.who.position)).toBeLessThan(1);
    c.tick({ wait: true }); expect(c.run.events).toContain('comes'); c.rest(5); expect(flat(c.her.who.position, c.walk.position)).toBeLessThan(2.5);
  });
  it('is no answer of somebody who is not with the player', () => { const c = quest(); c.tick({ wait: true }); expect(c.her.waiting).toBe(false); expect(c.run.events).toEqual([]); });
  it('goes on over the death of the player; else she goes to the new ant', () => {
    for (const waits of [true, false]) { const c = company(); c.go(10, -12); c.rest(2); if (waits) c.tick({ wait: true }); const at = { ...c.her.who.position }, ants = c.run.ants; c.run.health.value = 0; for (let i = 0; i < 520; i++) c.tick(); expect(c.run.ants).toBe(ants - 1); expect(c.her.waiting).toBe(waits); if (waits) expect(flat(at, c.her.who.position)).toBeLessThan(1); else expect(len(sub(c.her.who.position, c.walk.position))).toBeLessThan(5); }
  });
});

describe('fighting', () => {
  it('goes for a tick near the player, from behind, and kills it', () => {
    const c = company({}, TUFTS); c.go(10, -12); c.rest(2); const t = set(c.run.enemy.all[0], 13, -12); let bites = 0, n = 0;
    while (t.state !== 'dead' && n++ < 900) { c.tick(); if (c.run.events.includes('nettle-bite')) bites++; c.run.health.value = 100; }
    expect(t.state).toBe('dead'); expect(bites).toBeGreaterThanOrEqual(5); expect(bites).toBeLessThan(25); expect(c.run.enemy.killedWithHelp).toBe(1);
  });
  it('leaves alone what is far from the player; waiting, only what comes near her counts', () => {
    const c = company({}, TUFTS); c.go(10, -12); c.rest(3); const t = set(c.run.enemy.all[0], 17, -12); c.tick(); expect(c.her.foe).toBeNull(); c.tick({ wait: true }); set(t, 13, -12); c.tick(); expect(c.her.foe).toBeNull(); const p = c.her.who.position; set(t, p.x + 1.2, p.z); c.tick(); expect(c.her.foe).toBe(t);
  });
  it('at 0 she calls, goes home as no target, and is back after 120 s at 60, following', () => {
    const c = company({}, TUFTS); c.go(16, -12); c.rest(2); c.tick({ wait: true }); c.her.health = 0; c.tick(); expect(c.run.events).toContain('nettle-down'); expect(c.run.dialogue.heard).toBe('nettle.down'); expect(c.her.errand).toBe('down'); expect(c.her.helper.state).toBe('idle'); c.tick({ wait: true }); expect(c.her.waiting).toBe(false);
    const ants = c.run.ants; let away = 0, back = 0; for (let i = 1; i < 4200 && !back; i++) { c.tick(); if (c.her.away) away++; if (c.run.events.includes('nettle-back')) back = i; } expect(away).toBeGreaterThan(2000); expect(back).toBeGreaterThanOrEqual(3598); expect(back).toBeLessThan(3910); expect(c.her).toMatchObject({ errand: 'with', health: 60, waiting: false, away: false }); expect(c.run.ants).toBe(ants);
  });
  it('heals in the nest, not above ground', () => { const c = company({}, TUFTS); c.go(10, -12); c.rest(1); c.her.health = 20; c.rest(2); expect(c.her.health).toBe(20); c.go(0, -3); c.rest(1); c.to('S'); c.rest(3); expect(c.her.health).toBeGreaterThan(26); });
});

describe('quest S1', () => {
  const E = { ...NO_INPUT, bite: true }, press = (c: ReturnType<typeof quest>) => { c.tick(E); c.tick(); };
  it('goes from her tick to Old Bark, step by step', () => {
    const c = quest(), { run, her } = c, guard = run.enemy.guard!; expect(run.enemy.all).toHaveLength(1); expect(her.errand).toBe('stuck'); expect(flat(her.who.position, LOST)).toBeLessThan(0.05);
    c.go(LOST.x + 3, LOST.z - 2); c.tick(); expect(run.dialogue.heard).toBe('s1.found.1'); expect(run.partner).toBeNull();
    // It goes round her and does not leave.
    c.body.place(vec(70, 1, 60)); for (let i = 0; i < 1500; i++) { c.tick(); expect(flat(guard.position, LOST)).toBeLessThan(3.1); expect(flat(her.who.position, LOST)).toBeLessThan(0.05); }
    c.go(LOST.x + 1, LOST.z); guard.health = 0; guard.state = 'dead'; c.tick(); expect(run.quests.s1TickDead).toBe(true); expect(run.dialogue.calls('nettle')).toBe(true); press(c); expect(run.dialogue.box?.line).toBe('s1.free.1'); press(c); expect(run.quests.s1Step).toBe('searching'); c.tick(E); expect(run.quests.s1Step).toBe('freed'); expect(run.events).toContain('freed'); c.tick(); expect(run.partner).toBeNull();
    // Too far ahead she stops; near the entrance she is home.
    c.go(20, 10); const at = her.who.position; c.rest(3); expect(flat(at, her.who.position)).toBe(0); c.go(LOST.x - 2, LOST.z); c.reset(); let far = 0;
    for (let i = 0; i < 1500 && run.quests.s1Step === 'freed'; i++) { const p = c.walk.position, d = norm(vec(1.5 - p.x, 0, 2 - p.z)); c.look(d); c.tick(flat(p, her.who.position) < 3 ? { move: d } : {}); far = Math.max(far, c.seen.jump); }
    expect(far).toBeLessThan(0.13); expect(c.seen.leaps).toBe(0); expect(run.quests.state.S1).toBe('ready'); expect(her.errand).toBe('home'); for (let i = 0; i < 200; i++) c.tick(); expect(flat(her.who.position, her.beside)).toBeLessThan(0.3);
    const bark = run.dialogue.people.find((q) => q.who === 'bark')!.at; c.go(bark.x + 0.9, bark.z + 0.9); c.tick(); for (let i = 0; i < 3; i++) press(c); expect(run.quests.state.S1).toBe('done'); expect(her.errand).toBe('with');
  });
  it('ends too when the player goes straight to Old Bark and stands there', () => { const c = quest(); c.run.quests.killGuard(); c.run.quests.bring('freed'); c.tick(); c.her.put('limping', vec(5.5, hills(5.5, 5) + 0.155, 5), vec(-1, 0, 0)); c.go(3.6, 4.2); c.rest(3); expect(c.run.quests.state.S1).toBe('ready'); });
  it('speaks of nothing before the quest, once her tick is dead', () => { const c = company({ quests: { M1: 'active' }, s1TickDead: true }); c.go(LOST.x + 1, LOST.z); c.tick(); c.tick(E); expect(c.run.dialogue.box?.line).toBe('nettle.idle'); expect(c.run.enemy.guard).toBeNull(); expect(c.run.quests.s1TickDead).toBe(true); });
  it('begins again where the save says', () => {
    const freed = quest({ s1Step: 'freed' }); expect(freed.her.errand).toBe('home'); freed.tick(); expect(freed.run.quests.state.S1).toBe('ready'); expect(freed.run.enemy.guard).toBeNull();
    const done = company(); expect(done.her).toMatchObject({ errand: 'with', health: 60, waiting: false }); expect(len(sub(done.her.who.position, done.walk.position))).toBeLessThan(2);
  });
});

describe('as a companion', () => {
  it('takes the key for talking only from who looks at her and has nothing else to do', () => {
    const c = company(); c.go(10, -12); c.rest(3); expect(c.run.partner).toBeNull(); const v = sub(c.her.who.position, c.walk.position); c.look(norm(vec(v.x, 0, v.z))); c.tick(); expect(c.run.partner?.who).toBe('nettle'); const at = c.walk.position; c.run.food.loose.push({ ...at, id: 9, kind: 'seed', inside: false, from: at, time: 1, flight: 0 }); c.tick(); expect(c.run.prompt).toBe('pickup'); expect(c.run.partner).toBeNull();
  });
});
