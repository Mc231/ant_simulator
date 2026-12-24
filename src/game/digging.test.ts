import { describe, expect, it } from 'vitest';
import { LAYOUT } from '../sim/config';
import { LOADS } from '../sim/dig';
import { FlatBody } from '../sim/fixtures';
import { HomeField } from '../sim/flow';
import { Nest, type NodeId } from '../sim/nest';
import { LOAD } from '../sim/nestmates';
import { add, vec } from '../sim/vec';
import { starAt, starOf, wayOf } from './goals';
import type { QuestState } from './quest-data';
import { Autosave, repair, snapshot, type SaveData } from './save';
import { NO_INPUT, Session, type PlayerInput } from './session';

const nest = new Nest(0), home = new HomeField(LAYOUT.obstacles), HOLD = { ...NO_INPUT, bite: true }, DROP = { ...NO_INPUT, drop: true }, CALL = { ...NO_INPUT, alarm: true };
const make = (M2: QuestState = 'active', loads = 0, more: object = {}, from?: SaveData) => {
  const body = new FlatBody(12, 0), run = new Session({ seed: 1, body, nest, home, from: from ?? repair({ nestmates: 15, quests: { M1: 'done', M2 }, loads, store: { fruit: 9, meat: 5 }, ...more })! });
  const inside = (n: NodeId) => { body.position = add(nest.floor(n, 0.3, 0), vec(0, 0.155, 0)); }, outside = (x = 9) => { body.position = vec(x, 0.1, 0); };
  const ticks = (n: number, i: PlayerInput = NO_INPUT) => { const e: string[] = []; for (let k = 0; k < n; k++) { run.tick(i); e.push(...run.events); expect(run.digging.wall + run.colony.diggers + run.digging.loose.length + run.digging.dumped + (run.mandibles.carrying === 'soil' ? 1 : 0)).toBe(LOADS); } return e; };
  return { run, body, inside, outside, ticks };
};

describe('quest M2', () => {
  it('is done load by load: dig, carry out, drop', () => {
    const { run, inside, outside, ticks } = make('active', 2); inside('D'); ticks(1); expect(run.prompt).toBe('dig'); expect(starOf(run)).toMatchObject({ label: 'Dig here', room: 'D' }); expect(ticks(44, HOLD)).toEqual([]); expect(ticks(1, HOLD)).toEqual(['dig']); expect([run.mandibles.carrying, run.soilTo]).toEqual(['soil', 'out']);
    expect(wayOf(run, starOf(run))).toMatchObject({ goal: 'E', label: 'Exit' }); run.energy.value = 20; expect(wayOf(run, starOf(run)).goal).toBe('E'); expect(starAt(run, starOf(run)!)).toEqual(nest.at('E'));
    outside(3); ticks(1); expect(run.soilTo).toBe('farther'); expect(starOf(run)).toMatchObject({ label: 'Soil heap' }); outside(); ticks(1); expect(run.soilTo).toBe('here'); expect(run.gap).toBeGreaterThan(0);
    expect(ticks(1, DROP)).toEqual(['dump', 'grown']); expect([run.quests.count('M2'), nest.digStage, run.gap, run.soilTo]).toEqual([3, 1, 0, null]);
  });
  it('says what is wrong when soil is dropped too near, and leads to it when it is the last', () => {
    const { run, body, inside, outside, ticks } = make('active', 8); inside('D'); ticks(45, HOLD); outside(3); expect(ticks(1, DROP)).toEqual(['drop']); expect([run.notice, run.quests.count('M2')]).toEqual(['near', 8]); expect(starOf(run)).toMatchObject({ label: 'Soil', room: undefined });
    body.position = { ...run.digging.loose[0] }; ticks(1); expect(ticks(1, HOLD)).toEqual(['pickup']); inside('S'); ticks(1); ticks(1, DROP); expect(run.notice).toBe('near'); expect(starOf(run)).toMatchObject({ label: 'Soil', room: 'S' });
    inside('D'); ticks(1); expect(run.prompt).toBeNull(); ticks(70); ticks(1, HOLD); expect(run.notice).toBe('no-soil'); ticks(70); expect(run.notice).toBeNull(); ticks(1, CALL); expect(run.notice).toBe('no-soil');
  });
  it('ends with a second nursery that brood and caretakers use', () => {
    const { run, body, inside, outside, ticks } = make('active', 8); inside('D'); ticks(45, HOLD); outside(); expect(ticks(1, DROP)).toEqual(['dump', 'grown']); expect(run.quests.state.M2).toBe('ready'); expect(starOf(run)).toMatchObject({ label: 'Tilly' }); inside('D'); ticks(1); expect(run.prompt).toBeNull(); ticks(5, HOLD); expect(run.notice).toBeNull();
    body.position = add(run.dialogue.people.find((p) => p.who === 'tilly')!.at, vec(1, 0, 0)); const said: string[] = []; for (let i = 0; i < 20 && run.quests.state.M2 !== 'done'; i++) { ticks(1); said.push(...ticks(1, HOLD)); } expect(said).toContain('quest-done'); expect(run.brood.second).toBe(true);
    let there = 0; run.store.add('meat'); for (let i = 0; i < 40; i++) { run.store.add('meat'); run.store.add('fruit'); run.store.add('seed'); } for (let i = 0; i < 6000; i++) { run.tick(NO_INPUT); if (run.caretakers.all.some((c) => nest.inRoom('D', c.position))) there++; } expect(there).toBeGreaterThan(100); expect(run.brood.young.some((y) => y.place >= 4)).toBe(true);
  });
  it('asks for nothing before it begins and after it is over', () => { for (const s of ['open', 'done'] as const) { const { run, inside, ticks } = make(s); inside('D'); expect(ticks(60, HOLD)).toEqual([]); expect(ticks(1, CALL)).toEqual([]); expect([run.prompt, run.notice, run.colony.diggers, run.callWait]).toEqual([null, null, 0, 0]); } });
});

describe('the hands', () => {
  it('soil is no food: the store does not take it, and nobody eats it', () => { const { run, inside, ticks } = make(); inside('D'); ticks(45, HOLD); inside('S'); const n = run.store.total; run.energy.value = 20; expect(ticks(30, HOLD)).toEqual([]); expect(run.store.total).toBe(n); expect([run.mandibles.carrying, run.playerDeliveries]).toEqual(['soil', 0]); ticks(1, DROP); expect(run.food.loose).toHaveLength(0); });
  it('an enemy that hurts ends the digging', () => { const { run, inside, ticks } = make(); inside('D'); ticks(40, HOLD); run['wound'](1); ticks(5, HOLD); expect(run.mandibles.carrying).toBeNull(); ticks(39, HOLD); expect(run.mandibles.carrying).toBeNull(); ticks(1, HOLD); expect(run.mandibles.carrying).toBe('soil'); });
  it('whoever dies with soil lets it fall there', () => { const { run, inside, ticks } = make(); inside('D'); ticks(45, HOLD); run.health.value = 0; expect(ticks(1)).toEqual(['die']); expect(run.digging.loose).toHaveLength(1); expect(run.digging.loose[0].inside).toBe(true); expect(run.food.loose).toHaveLength(0); });
  it('food on the old floor falls on to the new one', () => { const { run, inside, ticks } = make('active', 8); inside('D'); run.food.drop(add(nest.floor('D', 0, 0), vec(0, 0.4, 0)), 'meat', true); const { y } = run.food.loose[0]; run.digging.take(); run.digging.finish(); run['grown'](); expect(nest.digStage).toBe(3); expect(run.food.loose[0].y).toBeLessThan(y); ticks(40); expect(run.food.loose[0].inside).toBe(true); });
});

describe('the call for help', () => {
  it('brings four to dig in the nest, and is an alarm outside; both share the wait of 15 s', () => {
    const { run, inside, outside, ticks } = make(); inside('G'); expect(ticks(1, CALL)).toEqual(['help']); expect(run.colony.diggers).toBe(4); outside(); expect(ticks(1, CALL)).toEqual([]); ticks(450); expect(ticks(1, CALL)).toEqual(['alarm']);
    expect(ticks(LOAD)).toContain('grown'); expect(run.quests.count('M2')).toBeGreaterThanOrEqual(4);
  });
  it('says when nobody is free, and can be tried again at once', () => { const { run, inside, ticks } = make(); for (const a of run.colony.ants) if (a.state === 'idle') a.state = 'resting'; inside('D'); expect(ticks(1, CALL)).toEqual([]); expect([run.notice, run.callWait]).toEqual(['nobody', 0]); const b = make(); b.inside('D'); b.ticks(1, CALL); b.ticks(449); expect(b.run.colony.diggers).toBe(4); b.ticks(1, CALL); expect(b.run.notice).toBe('enough'); });
});

describe('saving', () => {
  it('keeps the dumped loads; all other soil is in the wall again', () => {
    const { run, inside, outside, ticks } = make('active', 2); inside('D'); ticks(1, CALL); ticks(45, HOLD); const d = snapshot(run); expect([d.loads, d.loose]).toEqual([2, []]); outside(); ticks(1, DROP); inside('D'); ticks(45, HOLD); ticks(1, DROP); const e = snapshot(run); expect([e.loads, e.loose, e.load]).toEqual([3, [], null]);
    const again = make('active', 0, {}, e); expect([again.run.digging.wall, again.run.digging.dumped, again.run.digging.heap.length, nest.digStage, again.run.quests.count('M2')]).toEqual([6, 3, 3, 1, 3]); expect(repair(e)).toEqual(e);
  });
  it('happens after every load', () => { const { run, inside, outside, ticks } = make('active', 1), book: SaveData[] = [], auto = new Autosave({ write: (d) => { book.push(d); return true; } }, run); inside('D'); ticks(45, HOLD); outside(); auto.step(); expect(book).toHaveLength(0); ticks(1, DROP); auto.step(); expect(book.map((d) => d.loads)).toEqual([2]); });
  it('of any origin gives loads that fit, also from when 12 were asked for', () => { const of = (loads: unknown, M2: QuestState = 'active') => { const d = repair({ nestmates: 5, quests: { M1: 'done', M2 }, loads })!; return [d.quests.M2, d.loads]; }; for (const x of [undefined, 'x', -3, NaN]) expect(of(x)).toEqual(['active', 0]); expect(of(3.7)).toEqual(['active', 3]); for (const more of [9, 10, 12, 99]) expect(of(more)).toEqual(['ready', 9]); expect(of(8)).toEqual(['active', 8]); expect(of(2, 'open')).toEqual(['open', 0]); expect(of(0, 'done')).toEqual(['done', 9]); expect(of(12, 'done')).toEqual(['done', 9]); });
  it('of a finished quest loads the whole second nursery', () => { const { run } = make('done'); expect([nest.digStage, run.brood.second, run.digging.wall]).toEqual([3, true, 0]); make(); expect(nest.digStage).toBe(0); });
});
