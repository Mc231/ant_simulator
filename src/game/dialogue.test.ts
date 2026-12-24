import { describe, expect, it } from 'vitest';
import { FlatBody, grass, OPEN } from '../sim/fixtures';
import { Nest } from '../sim/nest';
import { add, UP, vec, type Vec3 } from '../sim/vec';
import { LINES } from './lines';
import type { QuestId, QuestState } from './quest-data';
import { repair } from './save';
import { NO_INPUT, Session } from './session';

const nest = new Nest(0), E = { ...NO_INPUT, bite: true };
const make = (quests: Partial<Record<QuestId, QuestState>> = {}, more: object = {}) => { const body = new FlatBody(), run = new Session({ seed: 1, body, nest, layout: OPEN, blades: [grass(60, 60)], from: repair({ nestmates: 12, quests, store: { fruit: 3 }, ...more })! }); const person = (who: string) => run.dialogue.people.find((p) => p.who === who)!.at; return { run, body, person }; };
const press = (r: Session) => { r.tick(E); const said = r.dialogue.box?.line ?? null; r.tick(NO_INPUT); return said; };
/** Beside somebody, so far away. */
const beside = (at: Vec3, d: number) => add(at, vec(1, 0, 0), d);
/** Presses until the box closes. @returns the lines that were shown */
const hear = (r: Session) => { const all: string[] = []; for (let l = press(r); l; l = press(r)) all.push(l); return all; };

describe('talking', () => {
  it('begins within 1.5, and 2.2 of the queen', () => {
    const { run, body, person } = make(), who = (p: Vec3) => { body.position = p; return run.partner?.who ?? null; };
    expect(who(beside(person('orsa'), 2.19))).toBe('orsa'); expect(who(beside(person('orsa'), 2.21))).toBeNull(); expect(who(beside(person('tilly'), 1.49))).toBe('tilly'); expect(who(beside(person('tilly'), 1.51))).toBeNull(); expect(who(beside(person('bark'), 1.49))).toBe('bark'); expect(press(run)).toBe('bark.idle'); expect(run.partner).toBeNull();
    expect(person('orsa').y - nest.floor('Q', 0, 0).y).toBeCloseTo(0.5); expect(person('bark')).toEqual(vec(2.6, 0.155, 3));
  });
  it('goes on with every new press, and only the last line begins the quest', () => {
    const { run, body, person } = make(); body.position = beside(person('orsa'), 1.8); for (let i = 0; i < 20; i++) run.tick(E); expect(run.dialogue.box?.line).toBe('m1.start.1'); run.tick(NO_INPUT); expect(run.dialogue.closes).toBe(false); expect(press(run)).toBe('m1.start.2'); expect(run.dialogue.closes).toBe(false); expect(press(run)).toBe('m1.start.3'); expect(run.dialogue.closes).toBe(true); expect(run.quests.state.M1).toBe('open'); expect(press(run)).toBeNull(); expect(run.dialogue.closes).toBe(false); expect(run.quests.state.M1).toBe('active'); expect(hear(run)).toEqual(['m1.wait']); expect(run.dialogue.silent).toBe(false);
  });
  it('is closed by walking away and begins anew', () => {
    const { run, body, person } = make(), at = person('orsa'); body.position = beside(at, 2); press(run); press(run); body.position = beside(at, 2.5); run.tick(NO_INPUT); expect(run.dialogue.box).not.toBeNull(); body.position = beside(at, 2.52); run.tick(NO_INPUT); expect(run.dialogue.box).toBeNull(); expect(run.quests.state.M1).toBe('open'); body.position = beside(at, 2); expect(press(run)).toBe('m1.start.1');
  });
  it('is closed by an enemy that hurts, not by hunger, and by death', () => {
    const { run, body, person } = make(); body.position = beside(person('bark'), 1); run.energy.value = 0; run.health.value = 50; press(run); run.tick(NO_INPUT); expect(run.health.value).toBeLessThan(50); expect(run.dialogue.box).not.toBeNull();
    // Ticks keep away from the mound: he stands far from it here.
    run.dialogue.close(); run.march.elder.put({ x: 30, z: 0 }, vec(1, 0, 0)); run.tick(NO_INPUT); body.position = vec(31, 0, 0); expect(press(run)).toBe('bark.idle');
    const t = run.enemy.all[0]; t.state = 'attached'; run.tick(NO_INPUT); expect(run.dialogue.box).toBeNull(); t.state = 'dead'; expect(press(run)).toBe('bark.idle'); run.health.value = 0; run.tick(NO_INPUT); expect(run.events).toContain('die'); expect(run.dialogue.box).toBeNull(); expect(run.partner).toBeNull();
  });
  it('does not mind what the ant carries, and tells who hears it', () => { const { run, body, person } = make(); body.position = beside(person('tilly'), 1); run.mandibles.carrying = 'seed'; run.tick(E); expect(run.events).toEqual(['talk']); expect(run.dialogue.box?.line).toBe('tilly.idle'); expect(run.mandibles.carrying).toBe('seed'); });
});

describe('order of the key', () => {
  it('an enemy comes first, then the open box, then a talk, then what lies there', () => {
    const { run, body, person } = make(), bark = person('bark'), t = run.enemy.all[0]; body.position = beside(bark, 1); body.heading = vec(1, 0, 0); run.food.loose.push({ ...body.position, id: 9, kind: 'seed', inside: false, from: body.position, time: 1, flight: 0 });
    Object.assign(t, { state: 'crawling', position: add(add(body.position, vec(1, 0, 0), 0.9), UP, -0.05), heading: vec(1, 0, 0), up: UP }); expect(run.target).toBe(t); expect(run.partner).toBeNull(); run.tick(E); expect(run.dialogue.box).toBeNull(); expect(run.combat.biting).toBe(true);
    // The bite that has begun is finished, even if the enemy is gone.
    Object.assign(t, { state: 'dead' }); run.tick(NO_INPUT); run.tick(E); expect(run.dialogue.box).toBeNull(); for (let i = 0; i < 20; i++) run.tick(NO_INPUT); run.tick(E); expect(run.dialogue.box?.line).toBe('bark.idle'); expect(run.mandibles.carrying).toBeNull(); for (let i = 0; i < 30; i++) run.tick(E); expect(run.mandibles.carrying).toBeNull();
    // Beyond his reach the box is still open and takes the key; after it the piece is next.
    run.tick(NO_INPUT); body.position = beside(bark, 2.2); run.tick(E); expect(run.dialogue.box).toBeNull(); expect(run.mandibles.carrying).toBeNull(); run.tick(NO_INPUT); run.tick(E); expect(run.mandibles.carrying).toBe('seed');
  });
});

describe('what is said', () => {
  const says = (who: string, quests: Partial<Record<QuestId, QuestState>>, more: object = {}) => { const m = make(quests, more); m.body.position = beside(m.person(who), 1); return hear(m.run); };
  it('follows the state of the quests, everybody for themselves', () => {
    expect(says('orsa', {})).toHaveLength(3); expect(says('orsa', { M1: 'active' })).toEqual(['m1.wait']); expect(says('orsa', { M1: 'ready' })).toEqual(['m1.done.1', 'm1.done.2']); expect(says('orsa', { M1: 'done' })).toEqual(['orsa.idle']);
    expect(says('bark', {})).toEqual(['bark.idle']); expect(says('bark', { M1: 'done' })).toEqual(['s1.start.1', 's1.start.2', 's1.start.3']); expect(says('bark', { M1: 'done', S1: 'done' })).toEqual(['s2.start.1', 's2.start.2', 's2.start.3']); expect(says('bark', { M1: 'done', S1: 'done', S2: 'active' })).toEqual(['s2.wait']); expect(says('bark', { M1: 'done', S1: 'done', S2: 'ready' })).toEqual(['s2.done.1']); expect(says('bark', { M1: 'done', S1: 'done', S2: 'done' })).toEqual(['bark.idle']); expect(says('tilly', {})).toEqual(['tilly.idle']); expect(says('tilly', { M1: 'done' })).toEqual(['m2.start.1', 'm2.start.2', 'm2.start.3', 'm2.start.4']); expect(says('tilly', { M1: 'done', M2: 'active' })).toEqual(['m2.wait']); expect(says('tilly', { M1: 'done', M2: 'ready' })[0]).toBe('m2.done.1'); expect(says('tilly', { M1: 'done', M2: 'done', M3: 'done' })).toEqual(['tilly.idle']);
  });
  it('knows the end that somebody else tells, and keeps silent without a line', () => {
    const { run, person } = make({ M1: 'done' }), { state } = run.quests; state.M4 = 'ready'; const say = (who: string): string[] => { const all: string[] = []; run.dialogue.press(person(who)); while (run.dialogue.box) { all.push(run.dialogue.box.line); run.dialogue.press(person(who)); } return all; };
    expect(say('orsa')).toEqual(['m4.done.2', 'm4.done.3']); state.M2 = 'open'; expect(say('tilly')).toHaveLength(4); expect(state.M2).toBe('active'); expect(say('tilly')).toEqual(['m2.wait']); state.S1 = 'open'; state.S2 = 'open'; expect(say('bark')[0]).toBe('s1.start.1');
  });
  it('gives the reward of M1 with the last line, once', () => {
    const { run, body, person } = make({ M1: 'ready' }); body.position = beside(person('orsa'), 2); press(run); press(run); expect(run.brood.young).toHaveLength(0); run.tick(E); expect(run.events.filter((e) => e === 'laid')).toHaveLength(3); expect(run.events).toContain('quest-done'); expect(run.events).toContain('quest-new'); expect(run.brood.laying).toBe(true); expect(run.store.total).toBe(3); run.tick(NO_INPUT); expect(hear(run)).toEqual(['orsa.idle']); expect(run.brood.young).toHaveLength(3);
  });
  it('gives more brood places for M2', () => { const { run, body, person } = make({ M1: 'done' }); run.quests.state.M2 = 'ready'; body.position = beside(person('tilly'), 1); hear(run); expect(run.brood.second).toBe(true); expect(run.quests.state.M3).toBe('open'); });
  it('greets the next ant once, but only by whom the last one spoke to', () => {
    const { run, body, person } = make({ M1: 'active' }), die = () => { run.health.value = 0; for (let i = 0; i < 80; i++) run.tick(NO_INPUT); }; body.position = beside(person('bark'), 1); die(); body.position = beside(person('bark'), 1); expect(hear(run)).toEqual(['bark.idle']);
    body.position = beside(person('orsa'), 2); hear(run); die(); body.position = beside(person('bark'), 1); expect(press(run)).toBe('bark.idle'); press(run); body.position = beside(person('orsa'), 2); expect(press(run)).toBe('orsa.again'); body.position = vec(0, 0, 0); run.tick(NO_INPUT); body.position = beside(person('orsa'), 2); expect(hear(run)).toEqual(['orsa.again']); expect(hear(run)).toEqual(['m1.wait']);
  });
  it('is all in the table', () => { for (const id of ['orsa.idle', 's2.top', 'm4.done.3'] as const) expect(LINES[id].text.length).toBeGreaterThan(0); });
});
