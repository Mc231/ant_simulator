import { describe, expect, it } from 'vitest';
import { FlatBody } from '../sim/fixtures';
import { STANCE } from '../sim/locomotion';
import { Nest, type NodeId } from '../sim/nest';
import { add, dot, len, norm, sub, vec, type Vec3 } from '../sim/vec';
import { standing } from '../sim/walkway';
import { starOf, wayOf } from './goals';
import { repair } from './save';
import { NO_INPUT, Session } from './session';
import { guideLine, LineLight, LINE_POINTS, LINE_STEP, postsOf, signsNear } from './signs';

const nest = new Nest(0), at = (n: NodeId, dx = 0.3) => add(nest.floor(n, dx, 0), vec(0, 0.155, 0));
const game = (quests: object, p: Vec3, more: object = {}) => { const body = new FlatBody(), run = new Session({ seed: 1, body, nest, from: repair({ nestmates: 12, quests, ...more })! }); body.position = p; run.tick(NO_INPUT); return run; };

describe('signs', () => {
  it('stand at every mouth beyond which something lies, and say what', () => {
    expect(postsOf(nest, 'J1').map((p) => p.signs.join(''))).toEqual(['E', 'SNQ']); expect(postsOf(nest, 'J2').map((p) => p.signs.join('')).sort()).toEqual(['E', 'NQ', 'S']); expect(postsOf(nest, 'J3').map((p) => p.signs.join('')).sort()).toEqual(['N', 'Q', 'SE'].sort()); expect(postsOf(nest, 'D').map((p) => p.signs.join(''))).toEqual(['SNQE']);
    for (const p of postsOf(nest, 'J2')) { expect(len(p.into)).toBeCloseTo(1); expect(dot(p.into, norm(sub(p.at, nest.at('J2'))))).toBeGreaterThan(0.8); expect(nest.distance(add(p.at, p.into, 2))).toBeLessThan(0); }
  });
  it('are taken from around the player', () => { const all = signsNear(nest, nest.at('Q'), 3); expect(all).toHaveLength(3); expect(all.slice(0, 2).every((p) => len(sub(p.at, nest.at('Q'))) < 5)).toBe(true); });
});

describe('the line', () => {
  it('leads from every room towards the goal of the star, on the walls, without gaps', () => {
    for (const [quests, more] of [[{ M1: 'open' }, {}], [{ M1: 'active' }, {}], [{ M1: 'done' }, {}], [{ M1: 'done', M2: 'active' }, {}], [{ M1: 'done', M2: 'active' }, { loads: 8 }]] as const) for (const room of ['S', 'Q', 'N', 'D', 'G'] as const) {
      const run = game(quests, at(room, 0.9), more), { goal } = wayOf(run, starOf(run)), line = guideLine(run), end = line[line.length - 1]; expect(line.length).toBeLessThanOrEqual(LINE_POINTS); expect(len(sub(line[0], run.body.position))).toBeLessThan(0.3);
      line.slice(1).forEach((p, i) => { expect(len(sub(p, line[i]))).toBeLessThan(LINE_STEP * 1.4); expect(Math.abs(nest.distance(p))).toBeLessThan(0.12); });
      // It really gets nearer, as an ant walks.
      const left = (p: Vec3) => nest.path(p, goal as NodeId).reduce((n, q, i, a) => n + (i ? len(sub(q, a[i - 1])) : 0), 0); if (room !== goal) { expect(line.length).toBeGreaterThan(3); if (line.length === LINE_POINTS) expect(left(end)).toBeLessThan(left(line[0]) - 6); }
    }
  });
  it('leads the player out with soil, and to the store with food', () => { const run = game({ M1: 'done', M2: 'active' }, at('D')); run.mandibles.carrying = 'soil'; const out = guideLine(run); expect(wayOf(run, starOf(run)).goal).toBe('E'); expect(nest.inRoom('G', out[out.length - 1]) || len(sub(out[out.length - 1], nest.at('G'))) < 6).toBe(true); const m1 = game({ M1: 'active' }, at('G')); m1.mandibles.carrying = 'seed'; expect(wayOf(m1, starOf(m1)).goal).toBe('S'); expect(guideLine(m1)).toHaveLength(LINE_POINTS); });
  it('ends at whoever or whatever the star marks in the room itself', () => { const run = game({ M1: 'open' }, add(nest.at('Q'), vec(2.5, -1, 1.5))), line = guideLine(run), orsa = starOf(run)!.at; expect(line.length).toBeLessThan(8); expect(len(sub(line[line.length - 1], orsa))).toBeLessThan(1.6); });
  it('ends in room D where one can dig, at every stage and from everywhere in the room', () => {
    for (const loads of [0, 3, 6, 8]) for (const [n, from] of [['G', null], ['D', 0], ['D', 1.5], ['D', 3], ['D', 4.5]] as const) {
      const run = game({ M1: 'done', M2: 'active' }, at('G'), { loads }), h = nest.half('D')!, star = starOf(run)!; if (from !== null) { run.body.position = add(nest.floor('D', h.x * 0.6 * Math.cos(from), h.z * 0.6 * Math.sin(from)), vec(0, STANCE, 0)); run.tick(NO_INPUT); }
      const line = guideLine(run), name = `${loads} loads, from ${n} ${from}`, end = line[line.length - 1], w = standing(nest, end, vec(1, 0, 0)).position;
      expect(Math.abs(nest.distance(star.at)), name).toBeLessThan(0.05); expect(run.digging.diggable(standing(nest, star.at, vec(1, 0, 0)).position), name).toBe(true);
      expect(line.length, name).toBeLessThan(LINE_POINTS); expect(run.digging.diggable(w), name).toBe(true); expect(len(sub(end, star.at)), name).toBeLessThan(0.9);
    }
  });
  it('ends in the store for whoever brings food there for a quest', () => {
    for (const quests of [{ M1: 'active' }, { M1: 'done', M2: 'done', M3: 'active' }]) for (const from of [0, 1.5, 3, 4.5]) {
      const run = game(quests, at('S')), h = nest.half('S')!; run.mandibles.carrying = 'meat'; run.body.position = add(nest.floor('S', h.x * 0.6 * Math.cos(from), h.z * 0.6 * Math.sin(from)), vec(0, STANCE, 0));
      const line = guideLine(run); expect(line.length).toBeLessThan(LINE_POINTS); expect(len(sub(line[line.length - 1], starOf(run)!.at))).toBeLessThan(1.6);
    }
  });
  it('is not there above ground, nor without a nest', () => { expect(guideLine(game({ M1: 'open' }, vec(12, 0, 0)))).toEqual([]); const r = new Session({ seed: 1, body: new FlatBody() }); r.inside = true; expect(guideLine(r)).toEqual([]); });
  it('leads out without a star, and to the store with food', () => { const all = { M1: 'done', M2: 'done', M3: 'done', M4: 'done', S1: 'done', S2: 'done' }, run = game(all, at('D')); expect(starOf(run)).toBeNull(); expect(guideLine(run)).toHaveLength(LINE_POINTS); run.mandibles.carrying = 'seed'; expect(wayOf(run, null).goal).toBe('S'); run.body.position = at('S', 1.5); const line = guideLine(run); expect(len(sub(line[line.length - 1], nest.floor('S', 0, 0)))).toBeLessThan(1.6); });
  it('ends at the top of the shaft', () => { const run = game({ M1: 'active' }, add(nest.at('J1'), vec(0, -0.6, 0))), line = guideLine(run); expect(line.length).toBeLessThan(LINE_POINTS); expect(line[line.length - 1].y).toBeGreaterThan(-1); });
});

describe('how strongly the line shows (nest-way §2.1)', () => {
  const steps = (l: LineLight, n: number, on: boolean, smells = 0, still = false) => { let v = 0; for (let i = 0; i < n; i++) v = l.step(0.05, on, smells, still); return v; };
  it('is 0.6 without the key and all with it', () => { const l = new LineLight(); expect(steps(l, 20, true)).toBeCloseTo(0.6); expect(steps(l, 1, true, 0.5)).toBeCloseTo(0.8); expect(steps(l, 1, true, 1)).toBeCloseTo(1); });
  it('comes and goes in half a second, and stands still with the game', () => { const l = new LineLight(); expect(steps(l, 5, true)).toBeCloseTo(0.3); expect(steps(l, 5, true)).toBeCloseTo(0.6); expect(l.step(0, false, 0, false)).toBeCloseTo(0.6); expect(steps(l, 5, false)).toBeCloseTo(0.3); expect(steps(l, 6, false)).toBe(0); expect(steps(l, 1, false, 1)).toBe(0); });
  it('is there or not at once with reduced motion', () => { const l = new LineLight(); expect(l.step(0.01, true, 0, true)).toBeCloseTo(0.6); expect(l.step(0.01, false, 1, true)).toBe(0); });
});
