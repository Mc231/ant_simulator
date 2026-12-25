import { describe, expect, it } from 'vitest';
import { STANCE } from '../sim/locomotion';
import type { NodeId } from '../sim/nest';
import { FlatBody } from '../sim/fixtures';
import { add, dot, len, norm, scale, sub, vec, type Vec3 } from '../sim/vec';
import { aimOf, starOf, wayOf } from './goals';
import { along, shift } from './heading';
import { placeIn, walker } from './nest-way.fixtures';
import { NO_INPUT, Session } from './session';

const DONE = { M1: 'done', M2: 'done', M3: 'done', M4: 'done', S1: 'done', S2: 'done' };
/** Somebody who stands still in a room, and only presses the key for the goal. */
const chooser = (room: NodeId, quests: object = DONE) => {
  const w = walker({ quests }), { run, nest } = w, stand = (p: Vec3) => { w.put(add(p, vec(0, STANCE, 0)), vec(1, 0, 0)); }, goal = () => wayOf(run, starOf(run)).goal;
  stand(room === 'E' ? nest.at('J1') : nest.floor(room, 1, 1));
  w.tick();
  return { ...w, stand, goal, press: () => { w.tick({ choose: true }); return run.destination.choice; } };
};

describe('choosing a goal (W1)', () => {
  it('goes through exit, store, queen and nursery and back to the star', () => { const c = chooser('J3', { M1: 'done', M2: 'active' }); expect(c.goal()).toBe('D'); expect([c.press(), c.press(), c.press(), c.press(), c.press(), c.press()]).toEqual(['E', 'S', 'Q', 'N', null, 'E']); });
  it('leaves out where the star is and where the player stands', () => {
    const c = chooser('S', { M1: 'open' }); expect(c.goal()).toBe('Q'); expect([c.press(), c.press(), c.press()]).toEqual(['E', 'N', null]);
    const out = chooser('N'); expect(starOf(out.run)).toBeNull(); expect(out.goal()).toBe('E'); expect([out.press(), out.press(), out.press()]).toEqual(['S', 'Q', null]);
  });
  it('names the room, and its person stands at the end', () => {
    const c = chooser('G'), aim = () => aimOf(c.run)!; c.press(); expect(aim()).toMatchObject({ label: 'Store', room: 'S' }); c.press(); expect(aim()).toMatchObject({ label: 'Queen', room: 'Q', at: c.run.dialogue.people.find((p) => p.who === 'orsa')!.at }); c.press(); expect(aim()).toMatchObject({ label: 'Nursery', room: 'N' });
    const d = chooser('G', { M1: 'open' }); d.press(); expect(aimOf(d.run)).toMatchObject({ label: 'Exit', room: 'E' });
  });
  it('has no effect above ground, without a nest, in a talk, while digging or biting, with a tick on the back, and in death', () => {
    const up = chooser('G'); up.walk.place(vec(9, up.world.terrain(9, 0) + STANCE, 0), vec(1, 0, 0)); up.tick(); expect(up.run.inside).toBe(false); expect(up.press()).toBeNull();
    const none = new Session({ seed: 1, body: new FlatBody() }); none.inside = true; none.destination.next(none); expect(none.destination.choice).toBeNull();
    const busy = (set: (c: ReturnType<typeof chooser>) => void) => { const c = chooser('G'); set(c); c.run.destination.next(c.run); return c.run.destination.choice; };
    expect(busy(() => undefined)).toBe('S'); expect(busy(({ run }) => { run.dialogue.box = { person: run.dialogue.people[0], line: 'm1.start.1' }; })).toBeNull();
    for (const prompt of ['digging', 'biting'] as const) expect(busy(({ run }) => { run.mandibles.prompt = prompt; })).toBeNull();
    expect(busy(({ run }) => { Object.defineProperty(run.combat, 'biting', { value: true }); })).toBeNull(); expect(busy(({ run }) => { Object.defineProperty(run.enemy, 'attached', { value: {} }); })).toBeNull();
    const dead = chooser('G'); dead.run.health.value = 0; dead.tick(); expect(dead.run.dying).toBeGreaterThan(0); expect(dead.press()).toBeNull();
  });
  it('ends on arrival: within talking reach, in the store, outside', () => {
    const c = chooser('G'); c.press(); c.stand(c.nest.floor('S', 3.2, 0)); c.tick(); expect(c.run.destination.choice).toBe('S'); c.stand(c.nest.floor('S', 0.5, 0)); c.tick(); expect(c.run.destination.choice).toBeNull();
    c.stand(c.nest.floor('G', 1, 1)); c.press(); expect(c.press()).toBe('Q'); c.stand(c.nest.floor('Q', 0, 2.7)); c.tick(); expect(c.run.destination.choice).toBe('Q'); c.stand(c.nest.floor('Q', 0, 1.9)); c.tick(); expect(c.run.destination.choice).toBeNull();
    c.stand(c.nest.floor('G', 1, 1)); c.press(); c.press(); expect(c.press()).toBe('N'); c.stand(c.nest.floor('N', 2, 0)); c.tick(); expect(c.run.destination.choice).toBe('N'); c.stand(c.nest.floor('N', 1.2, 0)); c.tick(); expect(c.run.destination.choice).toBeNull();
    const out = chooser('G', { M1: 'open' }); expect(out.press()).toBe('E'); out.walk.place(vec(9, out.world.terrain(9, 0) + STANCE, 0), vec(1, 0, 0)); out.tick(); expect(out.run.destination.choice).toBeNull();
  });
  it('ends when something is taken or let go, with the quest and its state, and at death', () => {
    const ends = (change: (c: ReturnType<typeof chooser>) => void) => { const c = chooser('G', { M1: 'done', M2: 'active' }); expect(c.press()).toBe('E'); c.tick(); expect(c.run.destination.choice).toBe('E'); change(c); c.tick(); return c.run.destination.choice === null; };
    expect(ends(() => undefined)).toBe(false); expect(ends(({ run }) => { run.mandibles.carrying = 'meat'; })).toBe(true); expect(ends(({ run }) => { run.quests.next(); })).toBe(true); expect(ends(({ run }) => { run.quests.state.M2 = 'ready'; })).toBe(true); expect(ends(({ run }) => { run.health.value = 0; })).toBe(true);
    // Another piece that lies nearer is no reason.
    expect(ends(({ run, nest }) => { run.digging.lose(nest.floor('G', 0, 0)); run.digging.wall = 0; })).toBe(false);
    const c = chooser('G'); c.run.mandibles.carrying = 'seed'; c.tick(); expect(c.press()).toBe('E'); c.tick({}, { drop: true }); expect(c.run.mandibles.carrying).toBeNull(); expect(c.run.destination.choice).toBeNull();
  });
});

describe('the point ahead', () => {
  const line = [vec(0, 0, 0), vec(1, 0, 0), vec(2, 0, 0), vec(2, 0, 2)];
  it('lies on the line, beginning beside the ant, also round a corner', () => { const a = along(line, vec(0.5, 0, 0.3), 1); expect(a.to.x).toBeCloseTo(1.5); expect(a.left).toBeCloseTo(3.5); const b = along(line, vec(1.5, 0, -1), 1); expect([b.to.x, b.to.z]).toEqual([2, expect.closeTo(0.5)]); });
  it('is the end where the line is shorter', () => { const a = along(line, vec(2, 0, 1.8), 1); expect(a.to).toEqual(line[3]); expect(a.left).toBeCloseTo(0.2); });
});

describe('how far the new line begins along the old one (§2.6)', () => {
  const line = [0, 0.6, 1.2, 1.8].map((x) => vec(x, 0, 0)), from = (x: number, z = 0) => line.map((p) => add(p, vec(x, 0, z)));
  it('is the true way, not whole pieces, forwards and backwards', () => { expect(shift(line, from(0.35))).toBeCloseTo(0.35 / 0.6); expect(shift(line, from(0.75, 0.1))).toBeCloseTo(1.25); expect(shift(line, from(-0.35))).toBeCloseTo(-0.35 / 0.6); expect(shift(line, from(0))).toBeCloseTo(0); });
  it('is nothing without an old or a new line, and for quite another one', () => { for (const [a, b] of [[[], line], [line, []], [[], []], [[line[0]], line], [line, from(0, 1.3)]] as const) expect(shift(a, b)).toBeCloseTo(0); });
  it('bears pieces without length', () => { expect(shift([line[0], line[0], line[1]], from(0.3))).toBeCloseTo(1.5); expect(shift([line[0], line[0]], from(0))).toBeCloseTo(0); });
});

describe('following (W2)', () => {
  /** In a room, looking along the line to the store. */
  const ready = (room: 'G' | 'S' | 'Q' | 'N' = 'G', quests: object = { M1: 'open' }) => { const w = walker({ quests }); w.put(placeIn(w.nest, room, 1), vec(1, 0, 0)); w.tick(); return w; };
  const on = (w: ReturnType<typeof ready>) => w.follower.lead !== null;
  it('is on while only the key ahead is held', () => { const w = ready(); expect(on(w)).toBe(false); w.tick({ ahead: 1 }); expect(on(w)).toBe(true); w.tick({ ahead: 1, right: 1 }); expect(on(w)).toBe(false); w.tick({ ahead: -1 }); expect(on(w)).toBe(false); w.tick(); expect(on(w)).toBe(false); });
  it('waits 1.5 s after a steering key or the mouse, sideways alone too', () => {
    for (const k of [{ right: 1 }, { right: -1 }, { mouse: 12 }]) { const w = ready(); w.tick({ ahead: 1, ...k }); let n = 0; do { w.tick({ ahead: 1 }); n++; } while (!on(w) && n < 99); expect(n / 30).toBeGreaterThan(1.4); expect(n / 30).toBeLessThan(1.6); }
    const w = ready(); w.view.look(0, 12, 1, false); w.tick({ ahead: 1 }); expect(on(w)).toBe(false);
    const touched = ready(); touched.tick({ ahead: 1, mouse: 11 }); touched.tick({ ahead: 1 }); expect(on(touched)).toBe(true);
  });
  it('needs the automatic camera, in either view, and an ant that lives and does not fall', () => {
    const w = ready(); w.view.auto = false; w.tick({ ahead: 1 }); expect(on(w)).toBe(false); w.view.auto = true; w.view.switchTo('third'); w.tick({ ahead: 1 }); expect(on(w)).toBe(true);
    w.walk.falling = true; w.tick({ ahead: 1 }); expect(on(w)).toBe(false); const d = ready(); d.run.health.value = 0; d.tick(); d.tick({ ahead: 1 }); expect(on(d)).toBe(false);
  });
  it('is off in a talk, while digging or biting and with a tick on the back, and goes on afterwards (§2.7)', () => {
    const leads = (set: (w: ReturnType<typeof ready>) => void) => { const w = ready(); w.tick({ ahead: 1 }); expect(on(w)).toBe(true); set(w); return w.follower.step(w.run, w.view, { right: 0, ahead: 1 }) !== null; }, talk = ({ run }: ReturnType<typeof ready>) => { run.dialogue.box = { person: run.dialogue.people[0], line: 'm1.start.1' }; };
    expect(leads(() => undefined)).toBe(true); expect(leads(talk)).toBe(false); expect(leads((w) => { talk(w); w.run.dialogue.close(); })).toBe(true);
    for (const prompt of ['digging', 'biting'] as const) expect(leads(({ run }) => { run.mandibles.prompt = prompt; })).toBe(false); expect(leads(({ run }) => { run.mandibles.prompt = 'dig'; })).toBe(true);
    expect(leads(({ run }) => { Object.defineProperty(run.combat, 'biting', { value: true }); })).toBe(false); expect(leads(({ run }) => { Object.defineProperty(run.enemy, 'attached', { value: {} }); })).toBe(false);
  });
  it('keeps the line up to date while the player leads, but not in a fall, in death or above ground (§2.1)', () => {
    const w = ready(), { trail } = w.follower, begins = () => len(sub(trail.points[0], w.walk.position)); expect(trail.points.length).toBeGreaterThan(3);
    w.view.auto = false; for (let i = 0; i < 20; i++) { w.tick({ ahead: 1 }); expect(on(w)).toBe(false); expect(begins()).toBeLessThan(0.7); }
    w.tick(); const was = trail.points; w.tick({ choose: true }); expect(trail.points).not.toBe(was);
    for (const stop of [() => { w.walk.falling = true; }, () => { w.walk.falling = false; w.run.dying = 1; }, () => { w.run.dying = 0; w.run.inside = false; }]) { const last = trail.points; w.walk.place(placeIn(w.nest, 'S', 1), vec(1, 0, 0)); stop(); w.follower.keep(w.run); expect(trail.points).toBe(last); }
    w.run.inside = true; w.follower.keep(w.run); expect(begins()).toBeLessThan(0.7);
  });
  it('is not there above ground, nor without a nest', () => {
    const w = ready(); w.walk.place(vec(9, w.world.terrain(9, 0) + STANCE, 0), vec(1, 0, 0)); w.tick({ ahead: 1 }); w.tick({ ahead: 1 }); expect(on(w)).toBe(false);
    const run = new Session({ seed: 1, body: new FlatBody() }); run.tick(NO_INPUT); run.inside = true; expect(w.follower.step(run, w.view, { right: 0, ahead: 1 })).toBeNull();
  });
  it('waits for a new press after the goal has changed', () => {
    const w = ready(); w.tick({ ahead: 1 }); w.tick({ ahead: 1, choose: true }); expect(w.run.destination.choice).toBe('E'); for (let i = 0; i < 60; i++) { w.tick({ ahead: 1 }); expect(on(w)).toBe(false); }
    w.tick(); w.tick({ ahead: 1 }); expect(on(w)).toBe(true); expect(wayOf(w.run, starOf(w.run)).goal).toBe('E');
  });
  const goal = (w: ReturnType<typeof ready>) => wayOf(w.run, starOf(w.run)).goal, waits = (w: ReturnType<typeof ready>) => { for (let i = 0; i < 60; i++) { w.tick({ ahead: 1 }); expect(on(w)).toBe(false); } w.tick(); w.tick({ ahead: 1 }); expect(on(w)).toBe(true); };
  it('waits for a new press also when the choice ends on arrival and the first goal is back', () => {
    const w = ready(); w.tick({ ahead: 1 }); expect(on(w)).toBe(true); expect(goal(w)).toBe('Q'); w.tick({ ahead: 1, choose: true }); w.tick({ ahead: 1, choose: true }); expect(goal(w)).toBe('S');
    w.walk.place(add(w.nest.floor('S', 0.5, 0), vec(0, STANCE, 0)), vec(1, 0, 0)); w.tick({ ahead: 1 }); expect(w.run.destination.choice).toBeNull(); expect(goal(w)).toBe('Q'); waits(w);
  });
  it('waits for a new press after the whole round of the key, also when the player steers or falls meanwhile', () => {
    for (const falls of [false, true]) for (const right of [0, 1]) { const w = ready(); w.tick({ ahead: 1 }); expect(on(w)).toBe(true); for (let i = 0; i < 4; i++) { w.walk.falling = falls; w.tick({ ahead: 1, right, choose: true }); } w.walk.falling = false; expect(w.run.destination.choice).toBeNull(); expect(goal(w)).toBe('Q'); waits(w); }
  });
  it('waits for a new press after a talk that has changed the goal', () => {
    const w = ready('Q'), { run } = w, orsa = run.dialogue.people.find((p) => p.who === 'orsa')!.at; w.put(add(w.nest.floor('Q', 0, 1.9), vec(0, STANCE, 0)), sub(orsa, w.walk.position)); w.tick({ ahead: 1 }); expect(goal(w)).toBe('Q');
    let n = 0; for (; n < 60 && run.quests.state.M1 === 'open'; n++) { w.tick({ ahead: 1 }, { bite: n % 2 === 0 }); expect(on(w) && !!run.dialogue.box).toBe(false); }
    expect(run.quests.state.M1).toBe('active'); expect(run.dialogue.box).toBeNull(); expect(goal(w)).toBe('E'); waits(w);
  });
  it('turns the ant at once and the view after it, no faster than 3 a second', () => {
    const w = ready('Q', DONE), orsa = w.run.dialogue.people[0].at; w.put(add(w.nest.floor('Q', 1.2, 1.7), vec(0, STANCE, 0)), sub(orsa, w.walk.position)); w.view.forward = w.walk.heading;
    w.tick({ ahead: 1 }); const lead = w.follower.lead!; expect(dot(norm(sub(add(w.walk.position, w.walk.going), w.walk.position)), lead)).toBeGreaterThan(0.95);
    let was = w.view.forward, most = 0; for (let i = 0; i < 45; i++) { w.tick({ ahead: 1 }); most = Math.max(most, Math.acos(Math.min(1, dot(was, w.view.forward)))); was = w.view.forward; } expect(most * 30).toBeGreaterThan(1); expect(dot(was, w.follower.lead!)).toBeGreaterThan(0.8);
  });
  it('lets go of the ant 1 before the end, once the view has come round', () => {
    const far = () => { const w = ready('N', { M1: 'done', M2: 'done', M3: 'ready' }); w.put(add(w.nest.floor('N', 2.9, 0), vec(0, STANCE, 0)), vec(-1, 0, 0)); return w; }, w = far(); let last = Infinity; for (let i = 0; i < 90 && !(i > 3 && !on(w)); i++) { w.tick({ ahead: 1 }); if (!i) expect(on(w)).toBe(true); const { points } = w.follower.trail; last = points.slice(1).reduce((n, p, k) => n + len(sub(p, points[k])), 0); }
    expect(on(w)).toBe(false); expect(last).toBeLessThan(1.4); expect(len(sub(w.walk.position, w.run.dialogue.people.find((p) => p.who === 'tilly')!.at))).toBeLessThan(2.6);
    // With the view still elsewhere it goes straight on.
    const v = far(), away = { auto: true, untouched: true, forward: vec(1, 0, 0) }; for (let i = 0; i < 12; i++) { const lead = v.follower.step(v.run, away, { right: 0, ahead: 1 }); expect(lead?.x).toBeLessThan(-0.8); v.run.tick({ ...NO_INPUT, move: lead! }); } expect(v.follower.step(v.run, { ...away, forward: vec(-1, 0, 0) }, { right: 0, ahead: 1 })).toBeNull();
  });
  it('leaves whoever has taken the other tunnel at J2 alone there', () => {
    const w = walker(), { nest, run } = w; w.put(add(nest.floor('J2', 0, 0), vec(0, STANCE, 0)), vec(1, 0, 0)); w.tick({ choose: true }); expect(run.destination.choice).toBe('S');
    const mouth = nest.tunnels.find((t) => t.from === 'J2' && t.to === 'J3')!.points[5]; w.put(w.walk.position, sub(mouth, w.walk.position)); w.tick({ mouse: 12 });
    let free = 0; for (let i = 0; i < 120 && !nest.inRoom('J3', w.walk.position); i++) { w.tick({ ahead: 1 }); if (w.view.untouched && nest.along(w.walk.position)) free++; expect(on(w)).toBe(false); }
    expect(nest.inRoom('J3', w.walk.position)).toBe(true); expect(free).toBeGreaterThan(2);
    // Let go in the middle of the tunnel and pressed again: whoever looks away from the line walks away.
    const back = walker(), t = nest.tunnels.find((u) => u.from === 'J2' && u.to === 'J3')!, along = norm(sub(t.points[9], t.points[7])); back.put(add(t.points[8], vec(0, -0.2, 0)), along); back.tick({ choose: true }); back.put(back.walk.position, along); back.tick({ ahead: 1 }); expect(on(back)).toBe(false); back.put(back.walk.position, scale(along, -1)); back.tick({ ahead: 1 }); expect(on(back)).toBe(true);
  });
});
