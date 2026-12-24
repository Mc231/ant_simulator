import { describe, expect, it } from 'vitest';
import { FlatBody } from '../sim/fixtures';
import { STANCE } from '../sim/locomotion';
import { Nest, type NodeId } from '../sim/nest';
import { add, len, sub, vec, type Vec3 } from '../sim/vec';
import { standing } from '../sim/walkway';
import { aimOf, starOf, wayOf } from './goals';
import { repair } from './save';
import { NO_INPUT, Session } from './session';
import { goalKey, guideLine, LINE_POINTS, Trail } from './signs';

const game = (quests: object, p: (n: Nest) => Vec3, more: object = {}) => { const nest = new Nest(0), body = new FlatBody(), run = new Session({ seed: 1, body, nest, from: repair({ nestmates: 0, quests, ...more })! }); body.position = p(nest); run.tick(NO_INPUT); return { run, body, nest }; };
const at = (n: NodeId, dx = 0.3, dz = 0) => (nest: Nest) => add(nest.floor(n, dx, dz), vec(0, STANCE, 0));

describe('the piece that the star is with (W1)', () => {
  const piece = (x: number, id: number) => ({ x, y: 0, z: 0, id, kind: 'meat' as const, inside: false, from: vec(x, 0, 0), time: 1, flight: 0 });
  it('is kept until another is nearer by more than 3, or it is gone: meat', () => {
    const { run, body } = game({ M1: 'done', M2: 'done', M3: 'active' }, () => vec(0, 0, 0)), x = () => starOf(run)!.at.x; run.food.loose.push(piece(10, 1), piece(-12, 2)); expect(x()).toBe(10); run.tick(NO_INPUT);
    body.position = vec(-2.4, 0, 0); expect(x()).toBe(10); run.tick(NO_INPUT); expect(x()).toBe(10); body.position = vec(-2.6, 0, 0); expect(x()).toBe(-12); run.tick(NO_INPUT); body.position = vec(0, 0, 0); expect(x()).toBe(-12);
    run.food.loose.splice(1, 1); expect(x()).toBe(10);
  });
  it('and soil', () => {
    const { run, body } = game({ M1: 'done', M2: 'active' }, () => vec(0, 0, 0), { loads: 8 }), x = () => starOf(run)!.at.x; run.digging.wall = 0; run.digging.loose.push(piece(10, 1), piece(-12, 2)); expect(x()).toBe(10); run.tick(NO_INPUT); body.position = vec(-2.4, 0, 0); expect(x()).toBe(10); body.position = vec(-3, 0, 0); expect(x()).toBe(-12);
  });
});

describe('one goal for line, map and caption (W4)', () => {
  it('whatever is chosen, tracked, carried or needed', () => {
    for (const quests of [{ M1: 'open' }, { M1: 'active' }, { M1: 'done', M2: 'active' }, { M1: 'done', M2: 'done', M3: 'ready' }, { M1: 'done', M2: 'done', M3: 'done', M4: 'done', S1: 'done', S2: 'done' }]) for (const from of ['S', 'Q', 'N', 'G'] as const) for (const load of [null, 'seed'] as const) for (let presses = 0, { run, nest } = game(quests, at(from, 0.6, 2.4), { load }); presses < 5; presses++, run.tick({ ...NO_INPUT, choose: true })) {
      const way = wayOf(run, starOf(run)), aim = aimOf(run), { choice } = run.destination, name = `${JSON.stringify(quests)} ${from} ${load} ${choice}`;
      if (choice) { expect(way.goal, name).toBe(choice); expect(way.label, name).toBe(aim!.label); } expect(goalKey(run).startsWith(way.goal), name).toBe(true);
      const line = guideLine(run), end = line[line.length - 1], left = (p: Vec3) => nest.path(p, way.goal as NodeId).reduce((n, q, i, a) => n + (i ? len(sub(q, a[i - 1])) : 0), 0);
      if (line.length < LINE_POINTS && way.goal !== 'E') expect(nest.inRoom(way.goal as NodeId, add(end, vec(0, 0.3, 0))), name).toBe(true); else if (from !== way.goal) expect(left(end), name).toBeLessThan(left(run.body.position));
    }
  });
});

describe('the line (W3)', () => {
  it('comes into the queen\'s room down its side and not along the ceiling, and ends before her', () => {
    for (const from of ['J3', 'S'] as const) { const { run, nest } = game({ M1: 'open' }, at(from)), t = nest.tunnels.find((u) => u.from === from && u.to === 'Q')!; run.body.position = standing(nest, add(t.points[13], vec(0, -0.3, 0)), vec(1, 0, 0)).position; const line = guideLine(run), orsa = starOf(run)!.at, end = line[line.length - 1]; expect(line.length).toBeLessThan(LINE_POINTS); expect(len(sub(end, orsa))).toBeLessThan(1.6); expect(end.y).toBeLessThan(nest.at('Q').y - 1); }
  });
  it('is worked out again only after some way, for another goal or in a larger nest', () => {
    const { run, body, nest } = game({ M1: 'open' }, at('G')), trail = new Trail(), a = trail.update(run); expect(trail.update(run)).toBe(a); body.position = add(body.position, vec(0.3, 0, 0)); expect(trail.update(run)).toBe(a); body.position = add(body.position, vec(0.1, 0, 0)); const b = trail.update(run); expect(b).not.toBe(a);
    run.tick({ ...NO_INPUT, choose: true }); const c = trail.update(run); expect(c).not.toBe(b); nest.digStage = 1; expect(trail.update(run)).not.toBe(c); expect(trail.update(game({ M1: 'open' }, at('G')).run)).not.toBe(c);
  });
});
