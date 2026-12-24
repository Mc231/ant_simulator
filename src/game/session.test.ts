import { describe, expect, it } from 'vitest';
import { cellOf } from '../sim/config';
import { FlatBody, OPEN } from '../sim/fixtures';
import { FixedClock } from './clock';
import { Nest } from '../sim/nest';
import { grass } from '../sim/fixtures';
import { UP, vec } from '../sim/vec';
import { NO_INPUT, Session, type PlayerInput } from './session';

const make = (x = 0, z = 0) => new Session({ seed: 1, body: new FlatBody(x, z), layout: OPEN, laying: false });
const go = (x: number, z = 0, more: Partial<PlayerInput> = {}): PlayerInput => ({ ...NO_INPUT, move: { x, y: 0, z }, ...more });
const ticks = (r: Session, n: number, i: PlayerInput = NO_INPUT) => { for (let k = 0; k < n; k++) r.tick(i); };

const nest = new Nest(0), store = nest.at('S');
/** In the middle of the food store, where the soil is at height 0. */
const inStore = () => { const body = new FlatBody(store.x, store.z); body.position = { ...store }; return new Session({ seed: 1, body, layout: OPEN, nest, laying: false }); };
const press = (r: Session) => { r.tick({ ...NO_INPUT, bite: true }); const e = [...r.events]; r.tick(NO_INPUT); return e; };

describe('store', () => {
  it('has no end at dusk or at 30 units', () => { const r = make(50); r.ticks = 17999; for (let i = 0; i < 40; i++) r.store.add('seed'); ticks(r, 5); expect(r.ended).toBe(false); expect(r.store.total).toBe(45); });
  it('takes the piece only in the store room, not at the entrance', () => {
    const r = inStore(); r.body.position = { x: 0, y: 0, z: 0 }; r.mandibles.carrying = 'seed'; r.tick(NO_INPUT); expect(r.store.total).toBe(5); expect(r.inside).toBe(false);
    r.body.position = { ...nest.at('Q') }; r.tick(NO_INPUT); expect(r.inside).toBe(true); expect(r.playerDeliveries).toBe(0);
    r.body.position = { ...store }; r.tick(NO_INPUT); expect(r.events).toEqual(['deliver']); expect(r.store.count('seed')).toBe(3); expect(r.mandibles.carrying).toBeNull(); expect(r.firstPlayerDeliveryS).toBeCloseTo(r.seconds);
  });
  it('feeds a hungry ant, one unit per press', () => {
    const r = inStore(); expect(press(r)).toEqual([]); expect(r.notice).toBe('full'); expect(r.prompt).toBeNull(); ticks(r, 60); expect(r.notice).toBeNull();
    r.energy.value = 20; expect(r.prompt).toBe('eat'); ticks(r, 20, { ...NO_INPUT, bite: true }); expect(r.store.total).toBe(4); expect(r.energy.value).toBeCloseTo(69.9, 1);
    r.tick(NO_INPUT); while (r.store.take()); expect(press(r)).toEqual([]); expect(r.notice).toBe('empty');
  });
  it('picks up a piece on the floor before eating', () => { const r = inStore(); r.body.position.y -= 1.5; r.energy.value = 20; r.food.drop(store, 'meat'); expect(press(r)).toEqual(['pickup', 'deliver']); expect(r.energy.value).toBeLessThan(21); });
});

describe('death', () => {
  const starve = (r: Session) => { r.energy.value = 0; r.health.value = 0.01; r.tick(NO_INPUT); };
  it('starves at 2 per second and heals at 2 per second in the nest', () => {
    const r = make(50); r.energy.value = 0; ticks(r, 30); expect(r.health.value).toBeCloseTo(98); const n = inStore(); n.health.value = 50; ticks(n, 30); expect(n.health.value).toBeCloseTo(52); n.energy.value = 0; ticks(n, 30); expect(n.health.value).toBeCloseTo(50);
  });
  it('drops its load, ignores the keys for 2.5 s and goes on as a fresh ant in the guard room', () => {
    const r = inStore(); r.body.position = { x: 30, y: 0, z: 0 }; r.mandibles.carrying = 'meat'; starve(r); expect(r.events).toEqual(['die']); expect(r.food.loose[0].kind).toBe('meat'); expect(r.ants).toBe(12);
    ticks(r, 74, go(1)); expect(r.body.position.x).toBe(30); expect(r.dying).toBeGreaterThan(0); r.tick(NO_INPUT); expect(r.events).toEqual(['takeover']);
    expect([r.health.value, r.energy.value, r.deaths, r.deathsEarly, r.ants, r.inside]).toEqual([100, 100, 1, 1, 12, true]); expect(r.body.position).toEqual(nest.at('G'));
  });
  it('cannot be undone by eating or healing on the same tick', () => { const r = inStore(); r.health.value = 0; r.energy.value = 10; r.tick({ ...NO_INPUT, bite: true }); expect(r.events).toContain('die'); expect(r.health.value).toBe(0); });
  it('ends the session when no ant is left', () => {
    const r = make(50); r.ticks = 18001; while (r.colony.giveUp()); starve(r); ticks(r, 75); expect(r.events).toEqual(['ended']); expect(r.ended).toBe(true); expect(r.ants).toBe(0); expect(r.deathsEarly).toBe(0); const t = r.ticks; ticks(r, 3); expect(r.ticks).toBe(t); expect(r.events).toEqual([]);
  });
});

describe('player', () => {
  it('bites and carries more slowly', () => {
    const r = make(19); ticks(r, 30, { ...NO_INPUT, bite: true }); expect(r.events).toEqual(['bite']);
    r.tick(go(-1)); expect(r.body.speed).toBeCloseTo(3.5); r.tick(go(-1, 0, { sprint: true })); expect(r.body.speed).toBeCloseTo(6.3);
  });
  it('drops and picks up', () => {
    const r = make(19); ticks(r, 30, { ...NO_INPUT, bite: true }); r.tick({ ...NO_INPUT, drop: true }); expect(r.events).toEqual(['drop']);
    r.tick({ ...NO_INPUT, bite: true }); expect(r.events).toEqual(['pickup']);
  });
  it('drops from above to the ground, where a nestmate takes it once it has landed', () => {
    const r = make(50, 0.5); r.body.position.y = 9; r.mandibles.carrying = 'meat'; r.tick({ ...NO_INPUT, drop: true }); const l = r.food.loose[0]; expect(l).toMatchObject({ x: 50, y: 0.1, z: 0.5, from: { x: 50, y: 9, z: 0.5 }, inside: false }); expect(l.flight).toBe(25);
    const a = r.colony.ants[0]; Object.assign(a, { state: 'following', x: 48, z: 0.5, heading: 0 }); r.tick(NO_INPUT); expect(a.state).toBe('following'); ticks(r, 60); expect(a.carrying).toBe('meat'); expect(r.food.loose).toHaveLength(0); expect(r.events).toEqual([]); expect(r.playerDeliveries).toBe(0);
  });
  it('lays scent from the branch at its foot, where food falls', () => {
    const r = new Session({ seed: 1, body: new FlatBody(-64, -48), nest }); r.tick({ ...NO_INPUT, scent: true }); r.food.drop(r.body.position, 'meat'); const l = r.food.loose[0]; expect(r.scent.cells[cellOf(-64, -48)]).toBe(0); expect(r.scent.cells[cellOf(l.x, l.z)]).toBeGreaterThan(0.55);
  });
  it('cannot sprint when tired', () => {
    const r = make(50); r.energy.value = 20; r.tick(go(1, 0, { sprint: true })); expect(r.body.speed).toBe(5);
  });
  it('lays scent on the ground below, also from a raised place', () => {
    const r = make(50.5, 0.5); r.body.position.y = 7; r.tick({ ...NO_INPUT, scent: true }); expect(r.playerDeposits).toBe(1); expect(r.scent.cells[cellOf(50.5, 0.5)]).toBeGreaterThan(0.55);
    r.tick(NO_INPUT); r.tick({ ...NO_INPUT, scent: true }); expect(r.playerDeposits).toBe(2);
  });
  it('calls nestmates, who report their deliveries', () => {
    const r = make(19, 0.5); ticks(r, 30, { ...NO_INPUT, bite: true }); for (let i = 0; i < 3000 && r.body.position.x > 3; i++) r.tick(go(-1, 0, { scent: true }));
    let seen = false; for (let i = 0; i < 3000 && !seen; i++) { r.tick(NO_INPUT); seen = r.events.includes('nestmate-deliver'); }
    expect(seen).toBe(true); expect(r.store.total).toBe(5 + r.colony.deliveries); expect(r.store.count('fruit')).toBe(2 + r.colony.deliveries);
  });
});

describe('clock', () => {
  it('runs 30 ticks a second at 60 fps', () => { const c = new FixedClock(); let n = 0; for (let i = 0; i < 60; i++) n += c.advance(1 / 60); expect(n).toBe(30); });
  it('slows down below 6 fps instead of piling up time', () => {
    const c = new FixedClock(); let n = 0; for (let i = 0; i < 5; i++) n += c.advance(0.2); expect(n).toBe(25); expect(c.alpha).toBe(0); expect(c.advance(1 / 30)).toBe(1);
  });
  it('gives the position between ticks and forgets it on pause', () => { const c = new FixedClock(); c.advance(1 / 60); expect(c.alpha).toBeCloseTo(0.5); c.clear(); expect(c.alpha).toBe(0); });
});

it('has a fingerprint that depends on the seed and the inputs', () => {
  const play = (seed: number, input: PlayerInput) => { const r = new Session({ seed, body: new FlatBody(), layout: OPEN }); ticks(r, 60, input); return r.hash(); };
  expect(play(1, NO_INPUT)).toBe(play(1, NO_INPUT)); expect(play(2, NO_INPUT)).not.toBe(play(1, NO_INPUT)); expect(play(1, go(1))).not.toBe(play(1, NO_INPUT));
});

describe('fighting', () => {
  /** The player at (50, 0) looking along +x, and one tick on the ground. */
  const duel = (x: number, z = 0) => { const r = new Session({ seed: 1, body: new FlatBody(50, 0), layout: OPEN, blades: [grass(-60, -60)] }), t = r.enemy.all[0]; Object.assign(t, { state: 'crawling', position: vec(x, 0.1, z), heading: vec(1, 0, 0), up: UP }); return { r, t }; };
  const E = { ...NO_INPUT, bite: true };
  it('bites the enemy before anything else, until the key is let go', () => {
    const { r, t } = duel(50.9); r.food.drop(vec(50, 0, 0), 'seed'); expect(r.target).toBe(t); ticks(r, 9, E); expect(t.health).toBeLessThan(40); expect(r.events.some((e) => e === 'strike' || e === 'clank')).toBe(true); t.state = 'dead'; ticks(r, 30, E); expect(r.mandibles.carrying).toBeNull(); r.tick(NO_INPUT); r.tick(E); expect(r.mandibles.carrying).toBe('seed');
  });
  it('cannot bite with its mandibles full', () => { const { r, t } = duel(50.9); r.mandibles.carrying = 'seed'; r.tick(E); expect(r.notice).toBe('loaded'); ticks(r, 10, E); expect(t.health).toBe(40); });
  it('sprays once per press, along the view', () => { const { r, t } = duel(52); const a = { ...NO_INPUT, acid: true, aim: vec(2, 0, 0) }; r.tick(a); expect(r.events).toContain('spray'); expect(t.state).toBe('flipped'); ticks(r, 40, a); expect(r.combat.sprays).toBe(2); for (let i = 0; i < 2; i++) { ticks(r, 16); r.tick(a); } ticks(r, 16); r.tick(a); expect(r.notice).toBe('no-acid'); });
  it('is slowed and hurt by a tick on its back, and shakes it off by sprinting', () => {
    const { r, t } = duel(49.7); r.tick(NO_INPUT); expect(r.events).toContain('attached'); ticks(r, 29); expect(r.health.value).toBeCloseTo(97); r.tick(go(1)); expect(r.body.speed).toBeCloseTo(3.75); ticks(r, 45, go(1, 0, { sprint: true })); expect(t.state).toBe('flipped'); expect(r.events).toContain('shaken'); expect(r.enemy.attached).toBeNull();
  });
  it('shakes it off by letting go of a blade', () => { const { r, t } = duel(49.7), b = r.body as FlatBody; r.tick(NO_INPUT); b.stem = grass(50, 0); r.tick(NO_INPUT); b.stem = null; b.falling = true; r.tick(NO_INPUT); expect(t.state).toBe('attached'); b.falling = false; r.tick(NO_INPUT); expect(t.state).toBe('flipped'); });
  it('dies of it: the tick drops off, and the next ant has a full tank', () => { const { r, t } = duel(49.7); r.tick(NO_INPUT); r.combat.sprays = 0; r.health.value = 0.05; r.tick(NO_INPUT); expect(r.events).toContain('die'); expect(r.target).toBeNull(); r.tick(NO_INPUT); expect(t.state).toBe('crawling'); ticks(r, 75); expect(r.combat.sprays).toBe(3); expect(r.health.value).toBe(100); });
  it('calls for help once in 15 s, and not from inside', () => { const { r } = duel(80), R = { ...NO_INPUT, alarm: true }; r.tick(R); expect(r.events).toContain('alarm'); expect(r.colony.ants.filter((a) => a.state === 'helping').length).toBeGreaterThanOrEqual(3); ticks(r, 449, R); expect(r.events).not.toContain('alarm'); r.tick(R); expect(r.events).toContain('alarm'); const n = inStore(); n.tick(R); expect(n.events).toEqual([]); });
  it('does nothing more in the tick in which it dies of it', () => {
    const { r } = duel(49.7); r.tick(NO_INPUT); r.food.drop(vec(50, 0, 0), 'seed', true); r.health.value = 0.05; r.tick({ ...E, scent: true }); expect(r.events).toEqual(['die']); expect(r.food.loose).toHaveLength(1); expect(r.playerDeposits).toBe(0);
    const b = duel(49.7).r; b.tick(NO_INPUT); b.mandibles.carrying = 'meat'; b.health.value = 0.05; b.tick({ ...NO_INPUT, drop: true }); expect(b.events).toEqual(['die']); expect(b.food.loose.map((l) => l.kind)).toEqual(['meat']);
  });
  it('counts a tick that a helper has killed in that same tick', () => {
    const { r, t } = duel(70); t.state = 'flipped'; t.health = 1; Object.assign(r.colony.ants[0], { state: 'searching', x: 69.5, z: 0 }); r.body.position = vec(66, 0, 0); r.tick({ ...NO_INPUT, alarm: true });
    for (let i = 0; i < 60 && t.health > 0; i++) r.tick(NO_INPUT); expect(t.state).toBe('dead'); expect([r.enemy.killed, r.enemy.killedWithHelp]).toEqual([1, 1]); expect(r.events).toContain('tick-dead'); r.tick(NO_INPUT); expect(r.enemy.killed).toBe(1); expect(r.events).not.toContain('tick-dead');
  });
  it('knows whether the acid key is held from one ant to the next', () => {
    const A = { ...NO_INPUT, acid: true }, die = (dying: PlayerInput) => { const { r } = duel(80); r.tick(A); r.health.value = 0; r.tick(A); ticks(r, 40, A); while (r.dying) r.tick(dying); return r; };
    const r = die(NO_INPUT); r.tick(A); expect(r.events).toContain('spray'); const b = die(A); b.tick(A); expect(b.combat.sprays).toBe(3); b.tick(NO_INPUT); b.tick(A); expect(b.combat.sprays).toBe(2);
  });
  it('counts the dead and lets the player take the meat', () => { const { r, t } = duel(50.9); t.health = 1; ticks(r, 9, E); expect(r.events).toContain('tick-dead'); expect(r.enemy.killed).toBe(1); ticks(r, 3); expect(r.prompt).toBe('take'); ticks(r, 30, E); expect(r.mandibles.carrying).toBe('meat'); });
});


describe('growth', () => {
  const colony = (laying = true) => new Session({ seed: 1, body: new FlatBody(50, 0), layout: OPEN, laying });
  const until = (r: Session, e: string, most: number) => { for (let i = 0; i < most; i++) { r.tick(NO_INPUT); if (r.events.includes(e as never)) return true; } return false; };
  it('begins with 13 ants, tells of eggs and births, and lets the newcomer live', () => {
    const r = colony(); expect(r.ants).toBe(13); ticks(r, 449); expect(r.brood.young).toHaveLength(0); r.tick(NO_INPUT); expect(r.events).toEqual(['laid']); expect(r.store.total).toBe(2);
    ticks(r, 7199); expect(r.ants).toBe(13); r.tick(NO_INPUT); expect(r.events).toEqual(['born']); expect(r.ants).toBe(14); expect(r.brood.young).toHaveLength(0);
  });
  it('waits for the quest when told to, whose reward is 3 free eggs', () => { const r = colony(false); ticks(r, 500); expect(r.brood.young).toHaveLength(0); expect(r.layFree(3)).toBe(3); expect(r.events).toEqual(['laid', 'laid', 'laid']); expect(r.store.total).toBe(5); expect(r.layFree(3)).toBe(1); });
  it('counts the player for the limit of 60', () => { const r = colony(false); while (r.colony.birth()); expect(r.ants).toBe(61); expect(r.layFree(1)).toBe(0); r.colony.giveUp(); expect(r.layFree(1)).toBe(0); r.colony.giveUp(); expect(r.layFree(2)).toBe(1); });
  it('goes on as the oldest of the brood when nobody else lives, and ends without any', () => {
    const r = colony(false); while (r.colony.giveUp()); r.layFree(2); r.health.value = 0; r.tick(NO_INPUT); expect(r.events).toContain('die'); expect(until(r, 'takeover', 75)).toBe(true);
    expect(r.events).toEqual(['born', 'takeover']); expect(r.brood.young.map((y) => y.id)).toEqual([1]); expect([r.ants, r.ended, r.health.value]).toEqual([1, false, 100]);
    r.brood.young.length = 0; r.health.value = 0; expect(until(r, 'ended', 76)).toBe(true); expect(r.ended).toBe(true);
  });
  it('prefers a living nestmate to the brood', () => { const r = colony(false); r.layFree(1); r.health.value = 0; expect(until(r, 'takeover', 80)).toBe(true); expect(r.events).toEqual(['takeover']); expect(r.brood.young).toHaveLength(1); expect(r.ants).toBe(12); });
  it('has brood and caretakers in its fingerprint', () => {
    const a = colony(), b = colony(); expect(a.hash()).toBe(b.hash()); b.brood.second = true; expect(a.hash()).not.toBe(b.hash()); b.brood.second = false; b.caretakers.all[0].position = vec(0, 0, 0); expect(a.hash()).not.toBe(b.hash());
  });
});
