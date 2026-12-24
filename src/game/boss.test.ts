import { describe, expect, it } from 'vitest';
import { LAYOUT } from '../sim/config';
import { grass } from '../sim/fixtures';
import { HomeField } from '../sim/flow';
import { ELDER_HEALTH, MARCHERS } from '../sim/march';
import { HEALTH, LEASH } from '../sim/spider';
import { len, norm, sub, vec, type Vec3 } from '../sim/vec';
import { finish, fighter, ready, STYLES } from './boss.fixtures';
import { company } from './company.fixtures';
import { huntOf, starOf } from './goals';
import { BARK } from './people';
import { Autosave, repair, snapshot, type SaveData } from './save';

const { hollow } = LAYOUT, flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
type Ready = ReturnType<typeof ready>;
const marching = (c: Ready) => c.run.colony.ants.filter((a) => a.state === 'marching');
/** Puts the player beside the hollow and everybody of the march near it, and begins the fight. */
const meet = (c: Ready, d = 9) => {
  c.go(hollow.x + d + 1.5, hollow.z); marching(c).forEach((a, i) => { a.x = hollow.x + d + 2 + (i % 3); a.z = hollow.z - 3 + i * 0.6; }); if (c.run.march.state !== 'none') c.run.march.elder.put({ x: hollow.x + d + 1, z: hollow.z + 2 }, vec(-1, 0, 0));
  c.look(vec(-1, 0, 0)); for (let i = 0; i < 90 && c.run.battle !== 'on'; i++) c.tick({ move: vec(-1, 0, 0) }); expect(c.run.battle).toBe('on');
};
const lines = (c: Ready) => { const all: string[] = []; for (let i = 0; i < 12; i++) { c.look(norm(vec(c.bark.at.x - c.walk.position.x, 0, c.bark.at.z - c.walk.position.z))); c.tick({ bite: true }); const l = c.run.dialogue.box?.line; c.tick(); if (!l) break; all.push(l); } return all; };
const beside = (c: Ready) => { c.go(c.bark.at.x + 0.7, c.bark.at.z + 0.9); c.look(norm(sub(c.bark.at, c.walk.position))); c.tick(); };

describe('the hollow', () => {
  it('has room for the fight, and an open way leads there from the nest', () => {
    const home = new HomeField(LAYOUT.obstacles); for (const o of LAYOUT.obstacles) expect(flat(o, hollow) - o.r).toBeGreaterThan(LEASH + 6); expect(Math.max(Math.abs(hollow.x), Math.abs(hollow.z)) + LEASH + 6).toBeLessThan(100);
    for (let a = 0; a < 6.3; a += 0.1) for (const r of [0, 7, 14, 20]) expect(home.at(hollow.x + r * Math.cos(a), hollow.z + r * Math.sin(a))).toBeLessThan(130);
  });
  it('has no ticks near it', () => { const blades = [grass(hollow.x + 5, hollow.z), grass(hollow.x, hollow.z - 19), grass(hollow.x, hollow.z - 21)]; for (let seed = 1; seed < 4; seed++) { const { run } = company({}, blades, seed); expect(run.enemy.all.filter((t) => t.blade).map((t) => t.blade)).toEqual([blades[2]]); } });
});

describe('before the quest', () => {
  const asleep = (M4: string) => { const c = company({ quests: { M1: 'done', M2: 'done', M3: 'done', M4 } }); return c; };
  it('it sleeps, breathes for whoever comes near, and cannot be hurt', () => {
    const c = asleep('open'), { run } = c; c.go(hollow.x + 18.4, hollow.z); c.tick(); expect(run.drums).toBe(false); c.go(hollow.x + 17, hollow.z); let n = 0; for (let i = 0; i < 270; i++) { c.tick(); n += run.events.filter((e) => e === 'breath').length; } expect(n).toBe(3); expect(run.drums).toBe(true);
    c.go(hollow.x + 1.8, hollow.z); c.look(vec(-1, 0, 0)); c.tick({ bite: true, acid: true }); c.rest(1, { bite: true }); expect(run.target).toBeNull(); expect(run.boss.health).toBe(HEALTH); expect(run.boss.state).toBe('sleeping'); expect(run.battle).toBe('none'); expect(run.health.value).toBe(100);
    c.look(vec(-1, 0, 0)); c.rest(2, { move: vec(-1, 0, 0) }); for (const p of run.boss.solid) expect(flat(p.a, c.walk.position)).toBeGreaterThan(p.radius - 0.05);
  });
  it('it is dead and gone in a colony that has beaten it', () => { for (const M4 of ['ready', 'done']) { const { run } = asleep(M4); expect([run.boss.dead, run.boss.gone, run.drums]).toEqual([true, true, false]); expect(run.food.sources).toHaveLength(3); } });
});

describe('the word to march', () => {
  it('needs twelve nestmates', () => {
    const c = ready(1, { nestmates: 11 }), { run } = c; beside(c); expect(lines(c)).toEqual(['m4.few']); expect(run.march.state).toBe('none'); expect(marching(c)).toHaveLength(0); run.colony.birth(); expect(run.colony.alive).toBe(12);
    beside(c); expect(lines(c)[0]).toBe('m4.wait'); expect(run.march.state).toBe('going'); expect(marching(c)).toHaveLength(MARCHERS); expect(run.march.elder.duty).toBe('march'); expect(starOf(run)?.label).toBe('Hollow');
  });
  it('is what the quest line asks for, until all of them march and fight (U19)', () => {
    const c = ready(1, { nestmates: 11 }), { run } = c; expect(huntOf(run)).toBe('few'); run.colony.birth(); expect(huntOf(run)).toBe('ask'); c.word(); expect(run.march.state).not.toBe('none'); expect(huntOf(run)).toBe('march'); meet(c); expect(huntOf(run)).toBe('fight');
    // Whoever goes there alone is in the fight too, whatever the colony has.
    const alone = ready(1, { nestmates: 5 }); meet(alone); expect(huntOf(alone.run)).toBe('fight');
  });
  it('comes after his story; idle ants go first, then the nearest, who drop what they carry', () => {
    const c = ready(2, { nestmates: 14 }), { run } = c, { ants } = run.colony; run.quests.state.M4 = 'open'; const idle = ants.filter((a) => a.state === 'idle').length; Object.assign(ants[0], { x: 40, z: 40 }); Object.assign(ants[1], { x: 9, z: 9, carrying: 'seed', state: 'returning' }); expect(idle).toBeLessThan(12);
    beside(c); c.tick({ bite: true }); expect(run.dialogue.box?.line).toBe('m4.start.1'); for (let i = 0; i < 5; i++) { c.tick(); c.tick({ bite: true }); } c.tick(); expect(run.quests.state.M4).toBe('active'); expect(run.march.state).toBe('none'); expect(starOf(run)?.label).toBe('Old Bark');
    Object.assign(ants[0], { x: 40, z: 40 }); beside(c); c.tick({ bite: true }); expect(run.dialogue.box?.line).toBe('m4.wait'); c.tick(); c.tick({ bite: true }); expect(run.events).toContain('march'); expect(marching(c)).toHaveLength(12); expect(ants[0].state).not.toBe('marching'); expect(marching(c).every((a) => !a.carrying)).toBe(true);
  });
  it('is given once at a time', () => { const c = ready(1); c.word(); expect(marching(c)).toHaveLength(12); expect(c.run.dialogue.word()).toEqual({ line: 'wait', calls: false }); expect(c.run.march.call(vec(0, 0, 0))).toBe(false); });
});

describe('the march', () => {
  it('follows in a loose column, Old Bark first, round what stands in the way', () => {
    const c = ready(1), { run } = c; c.word(); c.over(-12, 10); let far = 0, moved = 0, was: { x: number; z: number }; const home = run.colony.home;
    for (const [x, z] of [[-30, 14], [-40, 40]] as const) { const t = c.over(x, z); expect(t).not.toBeNull(); for (const a of marching(c)) { far = Math.max(far, flat(a, c.walk.position)); expect(home.isBlocked(a.x, a.z)).toBe(false); } }
    was = run.march.elder.who.position; for (let i = 0; i < 60; i++) { c.tick({ move: vec(-0.6, 0, 0.8) }); moved = Math.max(moved, flat(was, run.march.elder.who.position)); was = run.march.elder.who.position; }
    expect(far).toBeLessThan(14); expect(moved).toBeLessThanOrEqual(7 / 30 + 0.02); expect(flat(was, c.walk.position)).toBeLessThan(4); const b = run.march.elder; expect(flat(b.body.a, b.body.b)).toBeCloseTo(0.6); expect(flat(b.body.a, was)).toBeCloseTo(0.3); expect(c.bark.at).toBe(b.who.position); expect(run.savable).toBe(true);
    c.rest(3); const near = marching(c).map((a) => flat(a, c.walk.position)); expect(Math.max(...near)).toBeLessThan(11); expect(Math.min(...near)).toBeGreaterThan(0.6);
  });
  it('is not touched by R, and Old Bark answers whoever looks at him', () => { const c = ready(1); c.word(); c.over(-20, 8); c.rest(2, {}); c.tick({ alarm: true }); expect(c.run.events).toContain('alarm'); expect(marching(c)).toHaveLength(12); const at = c.bark.at; c.go(at.x + 0.9, at.z); const turn = (k: number) => { for (let i = 0; i < 9; i++) { c.look(norm(vec(k * (c.bark.at.x - c.walk.position.x), 0, k * (c.bark.at.z - c.walk.position.z)))); c.tick(); } }; turn(1); expect(c.run.partner?.who).toBe('bark'); turn(-1); expect(c.run.partner?.who).not.toBe('bark'); turn(1); c.tick({ bite: true }); expect(c.run.dialogue.box?.line).toBe('m4.wait'); });
  it('waits while the player is in the nest, and goes home after 240 s without a fight', () => {
    const c = ready(1), { run } = c; c.word(); c.over(-20, 8); c.over(-2, 0.6); expect(c.to('G')).not.toBeNull(); c.rest(5); expect(marching(c)).toHaveLength(12); let over = 0; for (let i = 0; i < 240 * 30; i++) { c.tick(); if (run.events.includes('march-over')) over = run.march.time; } expect(over).toBe(7200); expect(run.march.state).toBe('none'); c.rest(30); expect(run.colony.ants.some((a) => a.state === 'homing' || a.state === 'marching')).toBe(false); expect(run.march.elder.duty).toBe('post'); expect(flat(run.march.elder.who.position, BARK)).toBeLessThan(0.06);
  });
  it('goes on without the dead and without the one the player becomes', () => { const c = ready(1, { nestmates: 12 }), { run } = c; c.word(); expect(run.colony.ants.filter((a) => a.state === 'idle')).toHaveLength(0); marching(c)[0].health = 0; c.tick(); expect(marching(c)).toHaveLength(11); run.health.value = 0; c.rest(3); expect(run.events).toBeDefined(); expect(marching(c)).toHaveLength(10); expect(run.march.state).toBe('going'); });
});

describe('homing', () => {
  it('goes straight to the entrance past scent, food and calls, and rests there', () => {
    const c = ready(1), { run } = c; c.word(); run.march.end(); const homing = run.colony.ants.filter((a) => a.state === 'homing'); expect(homing).toHaveLength(12); homing.forEach((a, i) => { a.x = -20 - i; a.z = 20; }); run.food.drop(vec(-19, 0, 19), 'meat', true); run.scent.cells.fill(5);
    c.go(-14, 14); c.tick({ alarm: true }); expect(homing.every((a) => a.state === 'homing')).toBe(true); c.rest(4); expect(homing.every((a) => a.state === 'homing' && !a.carrying)).toBe(true); run.scent.cells.fill(0); c.rest(12); expect(homing.some((a) => a.state === 'homing')).toBe(false);
  });
});

describe('a second march', () => {
  /** A march that has just been given up, its ants so far from home. */
  const over = (nestmates: number, far: number) => {
    const c = ready(1, { nestmates }), { run } = c; c.word(); const homing = marching(c); run.march.end(); homing.forEach((a, i) => { a.x = -far; a.z = far + i * 0.3; }); run.march.elder.put(BARK, vec(-1, 0, 0)); c.tick(); expect(homing).toHaveLength(12); return { c, run, homing };
  };
  it('waits for those who are on their way home, and says so', () => {
    const { c, run, homing } = over(19, 40); beside(c); expect(lines(c)[0]).toBe('m4.wait'); expect(run.march.state).toBe('none'); expect(homing.every((a) => a.state === 'homing')).toBe(true);
    beside(c); let told = 0; for (let i = 0; i < 4; i++) { c.tick({ bite: true }); told += Number(run.events.includes('march-late')); c.tick(); } expect(told).toBeGreaterThan(0); expect(run.march.elder.duty).not.toBe('march');
    c.rest(25); expect(homing.some((a) => a.state === 'homing')).toBe(false); beside(c); lines(c); expect(run.march.state).toBe('going'); expect(marching(c)).toHaveLength(MARCHERS);
  });
  it('takes only those who are free', () => { const { c, run, homing } = over(26, 60); beside(c); lines(c); expect(run.march.state).toBe('going'); expect(marching(c)).toHaveLength(MARCHERS); expect(homing.some((a) => a.state === 'marching')).toBe(false); });
  it('is refused with too few of them alive, wherever they are', () => { const { c, run } = over(12, 40); run.colony.ants.find((a) => a.state === 'homing')!.health = 0; c.tick(); beside(c); expect(lines(c)).toContain('m4.few'); expect(run.events).not.toContain('march-late'); expect(run.march.state).toBe('none'); });
});

describe('the fight', () => {
  it('begins within 10 of the hollow, with or without a march; the tick before it is saved and none in it', () => {
    const c = ready(1), { run } = c, saved: SaveData[] = [], auto = new Autosave({ write: (d) => { saved.push(d); return true; } }, run); c.go(hollow.x + 10.4, hollow.z); c.tick(); auto.step(); const n = saved.length; c.look(vec(-1, 0, 0)); while (run.battle === 'none') { c.tick({ move: vec(-1, 0, 0) }); auto.step(); } expect(run.battle).toBe('coming'); expect(saved).toHaveLength(n + 1); expect(run.boss.state).toBe('sleeping');
    c.tick(); auto.step(); expect(run.battle).toBe('on'); expect(run.events).toContain('boss-wakes'); expect(run.boss.awake).toBe(true); expect(run.savable).toBe(false); c.rest(2); auto.step(); expect(saved).toHaveLength(n + 1); expect(run.march.fighters).toEqual([]);
    // Away for less than 5 s changes nothing.
    c.go(hollow.x + 26, hollow.z); c.rest(4.8); expect(run.battle).toBe('on'); c.go(hollow.x + 20, hollow.z); c.tick(); c.go(hollow.x + 26, hollow.z); c.rest(4.9); expect(run.battle).toBe('on'); c.rest(0.3); expect(run.battle).toBe('none'); auto.step(); expect(saved).toHaveLength(n + 2);
  });
  it('hurts the player through the strike, which ends a talk; the player bites, alone in vain', () => {
    const c = ready(1), { run } = c; meet(c); const b = run.boss; let pressed = 0; for (let i = 0; i < 240 && run.health.value === 100; i++) { const v = sub(b.position, c.walk.position); c.look(norm(vec(v.x, 0, v.z))); c.tick({ bite: true }); if (run.events.includes('boss-pressed')) pressed++; } expect(run.health.value).toBe(70); expect(run.events).toContain('boss-strikes');
    c.go(b.belly.x - 0.95 * b.heading.x, b.belly.z - 0.95 * b.heading.z); let aimed = 0; for (let i = 0; i < 60; i++) { const v = sub(b.belly, c.walk.position); c.look(norm(vec(v.x, 0, v.z))); c.tick({ bite: true }); if (run.target === b) aimed++; if (run.events.includes('boss-pressed')) pressed++; } expect(aimed).toBeGreaterThan(5); expect(pressed).toBeGreaterThan(0); expect(b.health).toBeGreaterThan(590);
  });
  it('closes an open box when it begins', () => {
    const c = ready(1), { run } = c; c.go(hollow.x + 10.4, hollow.z); c.look(vec(-1, 0, 0)); while (run.battle === 'none') c.tick({ move: vec(-1, 0, 0) });
    run.dialogue.box = { person: { ...run.dialogue.people[0], at: run.body.position }, line: 'orsa.idle' }; c.tick(); expect(run.battle).toBe('on'); expect(run.dialogue.box).toBeNull();
  });
  it('R brings them back sooner, and only then takes its 15 s', () => { const c = ready(1), { run } = c; c.word(); meet(c); c.tick({ alarm: true }); expect(run.events).not.toContain('rally'); expect(run.events).not.toContain('alarm'); expect(run.callWait).toBe(0); for (let i = 0; i < 900 && !run.boss.rests; i++) { run.health.value = 100; c.tick(); } expect(run.boss.rests).toBe(true); c.tick({ alarm: true }); expect(run.events).toContain('rally'); expect(run.callWait).toBe(450); });
  it('Old Bark and eleven others: eight hold, those who are thrown off fly and are hurt', () => {
    const c = ready(3), { run } = c; c.word(); meet(c); for (let i = 0; i < 600 && run.boss.state !== 'held'; i++) { run.health.value = 100; c.tick(); } expect(run.boss.state).toBe('held'); c.rest(2); expect(run.boss.holders).toBe(8); expect(run.boss.legs.some((l) => l.holder === -1)).toBe(true); const waits = marching(c).filter((a) => !run.boss.legs.some((l) => run.colony.ants[l.holder!] === a)); expect(waits).toHaveLength(5); for (const a of waits) expect(flat(a, run.boss.position)).toBeGreaterThan(3.3);
    const holds = run.boss.legs.filter((l) => l.holder! >= 0).map((l) => run.colony.ants[l.holder!]), before = holds.map((a) => a.health), bark = run.march.elder.health; while (!run.events.includes('boss-throws')) c.tick(); expect(holds.map((a) => a.health)).toEqual(before.map((h) => h - 2)); expect(run.march.elder.health).toBe(bark - 2); c.rest(0.3); for (const a of holds) expect(flat(a, run.boss.position)).toBeGreaterThan(2.8);
  });
  it('Old Bark sits down at 0 and is whole again at home', () => { const c = ready(1), { run } = c, { elder } = run.march; c.word(); meet(c); elder.health = 1; elder.lose(20); expect(elder.sits).toBe(true); const at = elder.who.position; c.rest(2); expect(flat(at, elder.who.position)).toBeLessThan(0.01); expect(run.march.fighters.some((f) => f.id === -1)).toBe(false); expect(run.quests.state.M4).toBe('active'); c.go(0, -30); c.rest(5.2); expect(run.battle).toBe('none'); expect(elder.duty).toBe('home'); expect(elder.sits).toBe(false); c.rest(40); expect(elder.duty).toBe('post'); expect(elder.health).toBe(ELDER_HEALTH); });
  it('Nettle bites the belly while it is held, and goes home at 0', () => {
    const c = ready(2, { nettle: true }), { run } = c; c.word(); meet(c); c.her.put('with', c.her.who.position, vec(1, 0, 0)); let bites = 0; for (let i = 0; i < 900 && bites < 3; i++) { run.health.value = 100; const v = sub(run.boss.belly, c.walk.position), d = norm(vec(v.x, 0, v.z)); c.look(d); c.tick({ move: Math.hypot(v.x, v.z) > 1.2 ? d : vec(0, 0, 0) }); if (run.events.includes('nettle-bite')) { bites++; expect(run.boss.state).toBe('held'); } } expect(bites).toBe(3); c.her.health = 0; c.tick(); expect(run.events).toContain('nettle-down');
  });
});

describe('the end of the fight', () => {
  const lost = (c: Ready) => { const { run } = c; expect(run.battle).toBe('none'); expect(run.march.state).toBe('none'); expect(run.boss.health).toBe(HEALTH); expect(run.boss.open).toBe(false); expect(run.quests.state.M4).toBe('active'); expect(run.colony.ants.some((a) => a.state === 'marching')).toBe(false); expect(run.colony.ants.some((a) => a.state === 'homing')).toBe(true); expect(run.march.elder.duty).toBe('home'); };
  it('comes with the death of the player, who hears of it from Old Bark and marches again', () => {
    const c = ready(1), { run } = c; c.word(); meet(c); run.health.value = 0; c.tick(); expect(run.events).toContain('boss-lost'); lost(c); c.rest(60); expect(run.boss.state).toBe('sleeping'); expect(run.march.elder.duty).toBe('post'); expect(run.colony.alive).toBeGreaterThanOrEqual(12); beside(c); const said: string[] = []; for (let i = 0; i < 8 && run.march.state === 'none'; i++) { c.tick({ bite: true }); if (run.dialogue.box) said.push(run.dialogue.box.line); c.tick(); } expect(said).toContain('m4.lost'); expect(marching(c)).toHaveLength(12);
  });
  /** Eight hold it, and it has so little left that one more tick of theirs kills it. */
  const held = () => { const c = ready(3), { run } = c; c.word(); meet(c); for (let i = 0; i < 600 && run.boss.holders < 8; i++) { run.health.value = 100; c.tick(); } expect(run.boss.state).toBe('held'); expect(run.boss.holders).toBe(8); run.boss.health = 0.4; return c; };
  const dies = (c: Ready) => { expect(c.run.events).toContain('die'); expect(c.run.events).toContain('boss-lost'); expect(c.run.events).not.toContain('boss-dead'); lost(c); c.tick(); expect(c.run.boss.dead).toBe(false); expect(c.run.boss.health).toBe(HEALTH); };
  it('comes in the tick in which the player starves, bleeds to death under a tick, or is struck down', () => {
    const starved = held(); starved.run.energy.value = 0; starved.run.health.value = 0.01; starved.run.energy.step = () => { starved.run.energy.value = 0; }; Object.defineProperty(starved.run.energy, 'value', { get: () => 0, set: () => { /* stays empty */ } }); starved.tick(); dies(starved);
    const ridden = held(); ridden.run.health.value = 0.01; Object.defineProperty(ridden.run.enemy, 'attached', { get: () => ({}) }); ridden.tick(); dies(ridden);
    const struck = held(); struck.run.health.value = 5; const { step } = struck.run.boss; struck.run.boss.step = (v, f) => { step.call(struck.run.boss, v, f); v.find((o) => o.kind === 'player')?.lose(30); }; struck.tick(); dies(struck);
  });
  it('is a win if both die in the same tick', () => { const c = held(); c.run.boss.health = 0.1; c.run.health.value = 0.01; Object.defineProperty(c.run.energy, 'value', { get: () => 0, set: () => { /* stays empty */ } }); c.tick(); expect(c.run.events).toEqual(expect.arrayContaining(['die', 'boss-dead'])); expect(c.run.battle).toBe('none'); expect(c.run.quests.state.M4).toBe('ready'); });
  it('comes with the way into the nest', () => { const c = ready(1), { run } = c; c.word(); meet(c); c.body.place(c.nest.at('G')); c.tick(); c.tick(); lost(c); expect(run.savable).toBe(true); });
  it('is a win when the boss dies: meat, his words, all go home, and the queen ends the chapter', () => {
    const c = ready(1), { run } = c, saved: SaveData[] = [], auto = new Autosave({ write: (d) => { saved.push(d); return true; } }, run); c.word(); meet(c); const twelve = marching(c), f = finish(c, fighter(run, STYLES.together, 1), twelve); expect(f.won).toBe(true); expect(run.events).toEqual(expect.arrayContaining(['boss-dead'])); auto.step(); expect(saved.at(-1)!.quests.M4).toBe('ready'); expect(run.dialogue.heard).toBe('m4.done.1'); expect(run.colony.ants.some((a) => a.state === 'marching')).toBe(false); expect(run.quests.tracked).toBe('M4'); expect(starOf(run)?.label).toBe('Orsa');
    const { carcass } = run.boss; expect(carcass).toMatchObject({ kind: 'meat', left: 30, once: true }); const { belly: p, heading: h } = run.boss; c.go(p.x + h.z * 1.25, p.z - h.x * 1.25); c.look(vec(-h.z, 0, h.x)); c.rest(0.5); c.rest(1.2, { bite: true }); expect(run.mandibles.carrying).toBe('meat'); carcass!.left = 0; c.tick({ drop: true }); expect(run.boss.gone).toBe(true); expect(run.food.sources).not.toContain(carcass); expect(repair(snapshot(run))).toEqual(snapshot(run));
    const orsa = run.dialogue.people.find((q) => q.who === 'orsa')!.at; c.body.place(vec(orsa.x + 2, orsa.y, orsa.z)); const said: string[] = []; for (let i = 0; i < 6 && !run.end; i++) { c.tick({ bite: true }); if (run.dialogue.box) said.push(run.dialogue.box.line); c.tick(); } expect(said).toEqual(['m4.done.2', 'm4.done.3']); expect(run.quests.state.M4).toBe('done'); expect(run.chapterEnds).toBe(true); const { end } = run; expect(end!.sideDone).toBe(1); auto.step(); expect(saved.at(-1)!.end).toEqual(end);
    c.rest(3); run.colony.losses++; expect(snapshot(run).end).toEqual(end); auto.step(); run.seeChapter(); expect(run.chapterEnds).toBe(false); expect(auto.step()).toBe(true); expect(saved.at(-1)!.counters.chapterSeen).toBe(true);
  });
  it('counts whoever is born or dies in the tick of the last line', () => {
    const c = ready(1), { run } = c; run.quests.state.M4 = 'ready'; const orsa = run.dialogue.people.find((q) => q.who === 'orsa')!.at; c.body.place(vec(orsa.x + 2, orsa.y, orsa.z)); c.tick(); c.tick({ bite: true }); c.tick(); c.tick({ bite: true }); expect(run.dialogue.box?.line).toBe('m4.done.3'); c.tick();
    run.brood.layFree(1, run.ants); Object.assign(run.brood.young[0], { stage: 'cocoon', time: 1e6 }); run.colony.ants.find((a) => a.state === 'idle')!.health = 0; const { births, lost: died } = run;
    c.tick({ bite: true }); expect(run.quests.state.M4).toBe('done'); expect(run.events).toContain('born'); expect([run.births, run.lost]).toEqual([births + 1, died + 1]); expect(run.end).toMatchObject({ births: run.births, deaths: run.lost, playS: run.seconds, longestGapS: run.longestGap / 30 }); expect(run.chapterEnds).toBe(true);
  });
  it('leaves meat that nestmates who follow a trail there bite off', () => { const c = ready(1), { run } = c; c.word(); meet(c); run.boss.health = 1; run.boss.state = 'held'; run.boss.gnawed(5); const { begin } = run.boss; run.boss.begin = () => { /* keeps the event of this test */ }; c.tick(); run.boss.begin = begin; const meat = run.boss.carcass!, a = run.colony.ants[0]; expect(meat.left).toBe(30); Object.assign(a, { x: meat.x, z: meat.z + 3, state: 'following', carrying: null }); run.scent.cells.fill(0.5); a.heading = -Math.PI / 2; for (let i = 0; i < 900 && meat.left === 30; i++) c.tick(); expect(meat.left).toBeLessThan(30); });
  it('out of his sight he says it at the next talk', () => { const c = ready(1), { run } = c; c.word(); meet(c); run.march.elder.put({ x: 0, z: 30 }, vec(1, 0, 0)); run.boss.health = 1; run.boss.state = 'held'; run.combat.sprays = 0; run.boss.gnawed(5); run.boss.begin = () => { /* keeps the event of this test */ }; c.tick(); expect(run.boss.dead).toBe(true); expect(run.dialogue.owes).toBe(true); expect(run.dialogue.calls('bark')).toBe(true); beside(c); c.tick({ bite: true }); expect(run.dialogue.box?.line).toBe('m4.done.1'); c.tick(); c.tick({ bite: true }); expect(run.dialogue.owes).toBe(false); });
});

it('the same seed and inputs give the same fight', () => { const once = () => { const c = ready(4), { run } = c; c.word(); meet(c); const act = fighter(run, STYLES.average, 4); for (let i = 0; i < 900; i++) c.tick(act((d: Vec3) => { if (len(d) > 0.01) c.look(d); })); return run.hash(); }; expect(once()).toBe(once()); });
