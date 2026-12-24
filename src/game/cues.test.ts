import { describe, expect, it } from 'vitest';
import { DT } from '../sim/config';
import { FlatBody, grass, OPEN } from '../sim/fixtures';
import { Gait, stepRate, type Footing, type Frame, type Leg, type Touch } from '../sim/gait';
import type { TickState } from '../sim/tick';
import { vec, type Vec3 } from '../sim/vec';
import { ANT, CALMS, Cues, CUES, EVENTS, fades, LAST, LEVEL, PAST, PITCH, STEP, TAPS, TICK, type Cue, type CueId, type Snapshot, type Where } from './cues';
import { company } from './company.fixtures';
import { LINES } from './lines';
import { NO_INPUT, Session, type GameEvent, type Heard } from './session';

type Scene = { -readonly [K in keyof Snapshot]: Snapshot[K] };
/** Somebody at the origin who looks along -z, so that +x is on the right. */
const world = (more: Partial<Scene> = {}): Scene => ({ position: vec(0, 0, 0), health: 100, inside: false, depth: 0, dying: false, ended: false, right: vec(1, 0, 0), ants: 13, scent: 0, nestmates: [], nettle: { away: true, inside: false, who: { position: vec(50, 0, 50), speed: 0 } }, soil: () => 0, enemies: [], heard: [], battle: false, ...more });
const steps = (c: Cues, s: Scene, n: number, each?: (i: number) => void): Cue[] => { const all: Cue[] = []; for (let i = 0; i < n; i++) { each?.(i); all.push(...c.step(s)); s.heard = []; } return all; };
const hear = (heard: Heard[], more: Partial<Scene> = {}) => new Cues(1).step(world({ heard, ...more })).map((c) => ({ ...c }));
const count = (all: Cue[], id: CueId) => all.filter((c) => c.id === id).length;

describe('events', () => {
  it('have a sound, or stand in the list of silent ones', () => {
    const silent: GameEvent[] = ['laid', 'freed', 'boss-lost', 'march-late'];
    for (const id of Object.keys(EVENTS) as GameEvent[]) { const all = hear([{ id }]); if (silent.includes(id)) expect(all).toEqual([]); else { expect(all).toHaveLength(1); expect(CUES).toContain(all[0].id); expect(all[0].pan).toBe(0); expect(all[0].level).toBeGreaterThan(0.2); } }
  });
  it('of a quest are heard once in a step, both kinds', () => { expect(hear([{ id: 'quest-done' }, { id: 'quest-new' }, { id: 'quest-new' }]).map((c) => c.id)).toEqual(['quest-done', 'quest-new']); expect(count(steps(new Cues(1), world(), 2, () => undefined), 'quest-new')).toBe(0); });
  it.each<[GameEvent, number]>([['born', 1], ['nestmate-deliver', 2]])('%s is heard at most once in %d s', (id, rest) => {
    const c = new Cues(1), s = world(), at: number[] = []; for (let i = 0; i < 200; i++) { s.heard = [{ id }, { id }]; if (c.step(s).length) at.push(i); }
    expect(at.slice(0, 3)).toEqual([0, rest * 30, rest * 60]); expect(hear([{ id }, { id }])).toHaveLength(1);
  });
  it('a delivery of a nestmate is a quarter as loud', () => { expect(hear([{ id: 'deliver' }])[0].level).toBe(1); expect(hear([{ id: 'nestmate-deliver', at: vec(0, 0, 0) }])[0].level).toBe(0.25); });
  it('talk with a pitch for each character', () => {
    const p = (who: keyof typeof TAPS) => hear([{ id: 'talk', who }])[0].pitch; expect(new Set((Object.keys(TAPS) as (keyof typeof TAPS)[]).map(p)).size).toBe(4);
    expect(hear([{ id: 'waits', who: 'nettle' }])[0].pitch).toBeLessThan(hear([{ id: 'comes', who: 'nettle' }])[0].pitch); expect(hear([{ id: 'nettle-bite', who: 'nettle' }])[0].pitch).toBeLessThan(1 + PITCH);
  });
});

describe('places', () => {
  it('are heard from their side, and more quietly from afar', () => {
    const at = (x: number, y: number, z: number) => hear([{ id: 'tick-dead', at: vec(x, y, z) }])[0];
    expect(at(3, 0, 0).pan).toBeCloseTo(1); expect(at(-3, 0, 0).pan).toBeCloseTo(-1); expect(at(0, 0, -3).pan).toBeCloseTo(0); expect(at(2, 0, 2).pan).toBeCloseTo(Math.SQRT1_2); expect(at(0, 0, 0)).toMatchObject({ pan: 0, level: 1 });
    expect(at(2, 0, 0).level).toBeCloseTo(0.5); expect(at(0, 4, 0).level).toBeCloseTo(0.2); expect(fades(6)).toBeCloseTo(0.1);
    // What Longshadow does is heard across the whole fight, and its breath before it can be seen.
    const far = (id: GameEvent) => hear([{ id, at: { x: 10, y: 0, z: 0 } }])[0]; expect(far('boss-lifts')).toMatchObject({ id: 'boss-hiss', level: 0.5 }); expect(far('boss-lifts').pan).toBeCloseTo(1); expect(far('breath').level).toBeGreaterThan(0.3); expect(far('strike').level).toBeLessThan(0.06);
    expect(hear([{ id: 'tick-dead', at: vec(3, 0, 0) }], { right: vec(0, 0, 1) })[0].pan).toBeCloseTo(0);
  });
});

describe('chance', () => {
  it.each<GameEvent>(['bite', 'strike', 'clank'])('%s varies within its range, and not the same way twice', (id) => {
    const c = new Cues(3), s = world(), all: Cue[] = []; for (let i = 0; i < 300; i++) { s.heard = [{ id }]; all.push(...c.step(s)); }
    const p = all.map((x) => x.pitch), l = all.map((x) => x.level); expect(Math.min(...p)).toBeGreaterThanOrEqual(1 - PITCH); expect(Math.max(...p)).toBeLessThanOrEqual(1 + PITCH); expect(Math.max(...p) - Math.min(...p)).toBeGreaterThan(0.2);
    expect(Math.min(...l)).toBeGreaterThanOrEqual(1 - LEVEL); expect(Math.max(...l)).toBeLessThanOrEqual(1 + LEVEL); expect(Math.max(...l) - Math.min(...l)).toBeGreaterThan(0.35); expect(new Set(p).size).toBeGreaterThan(290);
  });
  it('leaves the others as they are', () => { expect(hear([{ id: 'drop' }])[0]).toEqual({ id: 'drop', level: 1, pan: 0, pitch: 1 }); });
});

describe('heart', () => {
  it('beats twice a second below 30, louder towards 0, and only in the living', () => {
    const beats = (health: number, more: Partial<Scene> = {}) => steps(new Cues(1), world({ health, ...more }), 150).filter((c) => c.id === 'heart');
    expect(beats(30)).toHaveLength(0); expect(beats(29)).toHaveLength(10); expect(beats(2)[0].level).toBeGreaterThan(beats(20)[0].level + 0.3); expect(beats(0)).toHaveLength(0); expect(beats(10, { dying: true })).toHaveLength(0); expect(beats(10, { ended: true })).toHaveLength(0);
    const c = new Cues(1), s = world({ health: 10 }); steps(c, s, 3); s.health = 50; steps(c, s, 1); s.health = 10; expect(count(steps(c, s, 1), 'heart')).toBe(1);
  });
});

describe('ticks nearby', () => {
  const tick = (id: number, x: number, state: TickState = 'crawling') => ({ id, state, position: vec(x, 0, 0) });
  it('scrape every 1.2 s in every state but two', () => {
    for (const state of ['waiting', 'dropping', 'crawling', 'climbing', 'flipped'] as const) expect(count(steps(new Cues(1), world({ enemies: [tick(1, 3, state)] }), 180), 'tick-near')).toBe(5);
    for (const state of ['attached', 'dead'] as const) expect(steps(new Cues(1), world({ enemies: [tick(1, 3, state)] }), 60)).toEqual([]);
    expect(steps(new Cues(1), world({ enemies: [tick(4, -3)] }), 1)[0]).toMatchObject({ key: 'tick-near:4', pan: -1 });
  });
  it('are heard from 6 on, at most the two nearest, of equals the first', () => {
    const ids = (...e: ReturnType<typeof tick>[]) => steps(new Cues(1), world({ enemies: e }), 1).map((c) => c.key);
    expect(ids(tick(1, 6.01))).toEqual([]); expect(ids(tick(1, 6))).toHaveLength(1); expect(ids(tick(1, 5), tick(2, 3), tick(3, 4), tick(4, 1))).toEqual(['tick-near:4', 'tick-near:2']); expect(ids(tick(1, 3), tick(2, -3), tick(3, 3))).toEqual(['tick-near:1', 'tick-near:2']);
  });
  it.each<[string, (t: ReturnType<typeof tick>, s: Scene) => void]>([['dies', (t) => { t.state = 'dead'; }], ['holds on', (t) => { t.state = 'attached'; }], ['is too far', (t) => { t.position = vec(TICK.lost + 0.01, 0, 0); }], ['is gone', (_, s) => { s.enemies = []; }]])('end when one %s', (_, change) => {
    const c = new Cues(1), t = tick(1, 3), s = world({ enemies: [t] }); steps(c, s, 5); expect(c.over).toEqual([]); change(t, s); expect(steps(c, s, 1)).toEqual([]); expect(c.over).toEqual(['tick-near:1']); steps(c, s, 1); expect(c.over).toEqual([]);
  });
  it('go on between 6 and 6.5, but do not begin anew', () => { const c = new Cues(1), t = tick(1, 3), s = world({ enemies: [t] }); steps(c, s, 1); t.position = vec(6.3, 0, 0); expect(steps(c, s, 90)).toEqual([]); expect(c.over).toEqual([]); t.position = vec(5.9, 0, 0); expect(steps(c, s, 1)).toHaveLength(1); });
});

describe('ants nearby', () => {
  const run = (list: { state: string; x: number; z: number }[], n = 54, more: Partial<Scene> = {}, moves = 0.13) => { const s = world({ nestmates: list, ...more }); return steps(new Cues(1), s, n + 1, (i) => { for (const a of list) a.z += i % 2 ? moves : -moves; }).filter((c) => c.id === 'ant-near'); };
  it('step every 0.18 s while they walk above ground', () => {
    expect(Math.abs(run([{ state: 'searching', x: 2, z: 0 }]).length - 10.5)).toBeLessThan(1); expect(run([{ state: 'searching', x: 2, z: 0 }], 54, {}, 0)).toHaveLength(0);
    for (const state of ['idle', 'resting', 'digging', 'dead', 'unborn']) expect(run([{ state, x: 2, z: 0 }])).toHaveLength(0);
    expect(run([{ state: 'searching', x: 2, z: 0 }], 54, { inside: true })).toHaveLength(0); expect(run([{ state: 'searching', x: 2, z: 0 }], 54, {}, 1.5)).toHaveLength(0);
  });
  it('are at most the four nearest within 4, as far as they really are', () => {
    const at = (x: number) => ({ state: 'returning', x, z: 0 }), pans = run([at(3.5), at(-1), at(1.5), at(3), at(2), at(2.5)], 5).map((c) => c.level); expect(pans).toHaveLength(ANT.most); expect(Math.min(...pans)).toBeGreaterThan(fades(2.6) * (1 - LEVEL));
    expect(run([at(4.1)])).toHaveLength(0); expect(run([at(3)], 54, { soil: () => 3 })).toHaveLength(0); expect(run([at(-2)])[0].pan).toBeLessThan(-0.9);
    // Of two at the same distance the first; the fifth is not heard.
    const same = Array.from({ length: 5 }, (_, i) => ({ state: 'lost', x: i === 4 ? -2 : 2, z: 0 })); expect(run(same, 3).every((c) => c.pan > 0)).toBe(true);
  });
  it('and Nettle, by how fast she walks, but not while she is away or below', () => {
    const her = (more: object, speed = 5) => count(steps(new Cues(1), world({ nettle: { away: false, inside: false, ...more, who: { position: vec(1, 0, 0), speed } } }), 55), 'ant-near');
    expect(Math.abs(her({}) - 10.5)).toBeLessThan(1); expect(her({}, 0)).toBe(0); expect(her({ away: true })).toBe(0); expect(her({ inside: true })).toBe(0);
  });
});

describe('feet', () => {
  const touch = (...g: Footing[]): Touch[] => g.map((ground) => ({ leg: 'FL', at: vec(0, 0, 0), ground }));
  it('of one frame are one sound, on what most of them stand', () => {
    const on = (...g: Footing[]) => new Cues(1).feet(touch(...g), 1 / 60)?.ground;
    expect(on('soil', 'wood', 'wood')).toBe('wood'); expect(on('grass', 'soil')).toBe('grass'); expect(on('soil', 'grass', 'wood')).toBe('soil'); expect(on()).toBeUndefined();
    const c = new Cues(1), one = c.feet(touch('soil', 'soil', 'soil'), 1 / 60)!; expect(one.id).toBe('step'); expect(Math.abs(one.pitch - 1)).toBeLessThanOrEqual(PITCH); expect(Math.abs(one.level - 1)).toBeLessThanOrEqual(LEVEL);
  });
  it('are heard no more often than the limit, whatever comes', () => { for (const fps of [20, 60, 144]) { const c = new Cues(1); let n = 0; for (let i = 0; i < 10 * fps; i++) if (c.feet(touch('soil'), 1 / fps)) n++; expect(n).toBeLessThanOrEqual(10 / STEP + 2); expect(n).toBeGreaterThan(fps === 20 ? 190 : 200); } });
  it('change no other sound', () => { const play = (fps: number) => { const c = new Cues(5), s = world(), all: Cue[] = []; for (let i = 0; i < 60; i++) { for (let k = 0; k < fps / 30; k++) c.feet(touch('soil'), 1 / fps); s.heard = [{ id: 'bite' }]; all.push(...c.step(s)); } return all; }; expect(play(60)).toEqual(play(144)); });

  const HOME: Record<Leg, Vec3> = { FL: vec(-0.2, -0.155, 0.27), FR: vec(0.2, -0.155, 0.27), ML: vec(-0.3, -0.155, 0), MR: vec(0.3, -0.155, 0), HL: vec(-0.25, -0.155, -0.33), HR: vec(0.25, -0.155, -0.33) };
  it.each([60, 144].flatMap((fps) => [3.5, 5, 9].map((v) => [fps, v])))('of the real gait at %d frames per second and speed %d are all heard, at an even pace', (fps, v) => {
    const frame = (i: number): Frame => ({ position: vec(0, 0.155, (-i * v) / fps), up: vec(0, 1, 0), heading: vec(0, 0, -1), speed: v });
    const g = new Gait(HOME, frame(0), (p) => ({ at: vec(p.x, 0, p.z), ground: 'soil' })), c = new Cues(1); let landed = 0, heard = 0, last = -1, gap = 0;
    for (let i = 1; i < 10 * fps; i++) { g.update(1 / fps, frame(i)); const cue = c.feet(g.touched, 1 / fps); if (g.touched.length) landed++; if (cue) { heard++; if (last > 0) gap = Math.max(gap, (i - last) / fps); last = i; } }
    expect(landed).toBeGreaterThan(50); expect(heard).toBe(landed); expect(gap).toBeLessThanOrEqual(1.5 / (2 * stepRate(v)) + 1 / fps + 1e-9);
  });
});

describe('scene', () => {
  const PLAY: Where = { page: false, hidden: false, dying: false, ended: false, session: true };
  const at = (more: Partial<Where>, c = new Cues(1)) => { const { effects, beds, music, signals, seconds } = c.scene({ ...PLAY, ...more }); return [effects, beds, music, signals, seconds]; };
  /** One whose colony died out so long ago. */
  const ended = (seconds: number) => { const c = new Cues(1); steps(c, world({ ended: true }), Math.round(seconds / DT)); return c; };
  it('has the gains of the table', () => {
    expect(at({})).toEqual([1, 1, 1, 1, 0.5]); expect(at({ dying: true })).toEqual([0.2, 0.2, 0.2, 1, 1]); expect(at({ page: true })).toEqual([0, 0.3, 1, 0, 0.2]); expect(at({ session: false })).toEqual([0, 0.3, 1, 0, 0.2]); expect(at({ hidden: true })).toEqual([0, 0, 0, 0, 0.2]);
  });
  it('takes the lowest of two states, and goes back over the right time', () => {
    expect(at({ dying: true, page: true })).toEqual([0, 0.2, 0.2, 0, 0.2]); expect(at({ hidden: true, page: true })).toEqual([0, 0, 0, 0, 0.2]); expect(at({ ended: true, page: true }, ended(4))).toEqual([0, 0.3, 0, 0, 0.2]);
    const c = new Cues(1); at({ dying: true }, c); expect(at({}, c)[4]).toBe(1); expect(at({}, c)[4]).toBe(1); at({ page: true }, c); expect(at({}, c)[4]).toBe(0.5);
  });
  it('begins the last fade 3 s after the end; the sounds of death and going on pass it', () => { expect(at({ ended: true }, ended(LAST - 0.1))).toEqual([0.2, 0.2, 0.2, 1, 1]); expect(at({ ended: true }, ended(LAST + 0.1))).toEqual([0, 0.3, 0, 1, 2]); expect([...PAST]).toEqual(['die', 'takeover', 'ended']); });
  it('crosses from the forest to the nest with the depth', () => {
    const beds = (depth: number, ants = 13, more: Partial<Where> = {}) => { const c = new Cues(1); c.step(world({ depth, ants, scent: 0.4 })); const { forest, nest, scent, deep } = c.scene({ ...PLAY, ...more }); return [forest, nest, scent, deep].map((v) => +v.toFixed(3)); };
    expect(beds(-0.2)).toEqual([1, 0, 0.4, 0]); expect(beds(0)).toEqual([1, 0, 0.4, 0]); expect(beds(1.5, 40)).toEqual([0.5, 0.5, 0.4, 0.5]); expect(beds(3, 40)).toEqual([0, 1, 0.4, 1]); expect(beds(9, 61)).toEqual([0, 1, 0.4, 1]); expect(beds(3, 1)).toEqual([0, 0.4, 0.4, 1]); expect(beds(3, 0)).toEqual([0, 0.4, 0.4, 1]);
    expect(beds(3, 40, { session: false })).toEqual([1, 0, 0, 0]);
  });
  it('makes no sound itself, and none up for later, while the game stands still', () => {
    const c = new Cues(1), s = world({ health: 5, enemies: [{ id: 1, state: 'crawling', position: vec(2, 0, 0) }] }); steps(c, s, 3); s.heard = [{ id: 'alarm' }]; expect(count(steps(c, s, 1), 'alarm')).toBe(1);
    for (let i = 0; i < 600; i++) at({ page: true }, c); expect(at({}, c)[0]).toBe(1); expect(steps(c, s, 1)).toEqual([]);
  });
});

describe('mood', () => {
  const PLAY: Where = { page: false, hidden: false, dying: false, ended: false, session: true }, mood = (c: Cues, more: Partial<Where> = {}) => c.scene({ ...PLAY, ...more }).mood;
  const after = (more: Partial<Scene>) => { const c = new Cues(1); c.step(world(more)); return mood(c); }, tick = (state: TickState, x: number) => ({ enemies: [{ id: 1, state, position: vec(x, 0, 0) }] });
  it('is calm outside and home in the nest', () => { expect(after({})).toBe('calm'); expect(after({ inside: true })).toBe('home'); expect(mood(new Cues(1))).toBe('calm'); const c = new Cues(1); c.step(world({ inside: true })); expect(mood(c, { session: false })).toBe('calm'); });
  it.each<[TickState, boolean]>([['attached', true], ['dropping', true], ['crawling', true], ['flipped', true], ['waiting', false], ['climbing', false], ['dead', false]])('a tick nearby that is %s: danger %s', (state, is) => {
    expect(after(tick(state, 6))).toBe(is ? 'danger' : 'calm'); expect(after({ ...tick(state, 6), inside: true })).toBe(is ? 'danger' : 'home'); expect(after(tick(state, 6.01))).toBe(state === 'attached' ? 'danger' : 'calm');
  });
  it('of the events only a fight is danger, food is none', () => { for (const id of Object.keys(EVENTS) as GameEvent[]) expect(after({ heard: [{ id }] }), id).toBe(['strike', 'clank', 'spray', 'attached', 'nettle-bite', 'boss-wakes', 'boss-lifts', 'boss-strikes', 'boss-crouches', 'boss-lands', 'boss-held', 'boss-hurt', 'boss-pressed'].includes(id) ? 'danger' : 'calm'); });
  it('is danger as long as the fight with the boss lasts, wherever it is', () => { const c = new Cues(1), s = world({ battle: true }); steps(c, s, 900); expect(mood(c)).toBe('danger'); s.battle = false; steps(c, s, CALMS / DT); expect(mood(c)).toBe('calm'); });
  it('Nettle fights near the player or it is no danger', () => { const at = (x: number) => after({ heard: [{ id: 'nettle-bite', at: vec(x, 0, 0), who: 'nettle' }] }); expect(at(6)).toBe('danger'); expect(at(7)).toBe('calm'); });
  it.each([false, true])('danger ends 5 s after its last cause, inside %s', (inside) => {
    const c = new Cues(1), s = world({ inside, heard: [{ id: 'clank' }] }), n = CALMS / DT; steps(c, s, 60); s.heard = [{ id: 'strike' }]; steps(c, s, 1); steps(c, s, n - 1); expect(mood(c)).toBe('danger'); steps(c, s, 1); expect(mood(c)).toBe(inside ? 'home' : 'calm');
  });
  it('stays as it is while the game stands still', () => { const c = new Cues(1); c.step(world({ heard: [{ id: 'spray' }] })); for (let i = 0; i < 900; i++) mood(c, { page: true }); expect(mood(c)).toBe('danger'); });
});

it('the game is the same with and without it', () => {
  const play = (listens: boolean) => {
    const { run, tick, walk, view } = { ...company({ quests: { M1: 'done', M2: 'active', S1: 'done' } }), view: vec(1, 0, 0) }, cues = new Cues(run.seed); let heard = 0;
    for (let i = 0; i < 1800; i++) {
      tick({ move: vec(Math.sin(i / 70), 0, Math.cos(i / 90)), sprint: i % 300 > 200, bite: i % 40 < 20, alarm: i % 500 === 9, wait: i === 700, scent: i % 200 < 100, acid: i % 400 === 5 });
      if (!listens) continue;
      heard += cues.step({ position: walk.position, health: run.health.value, inside: run.inside, depth: 0, dying: run.dying > 0, ended: run.ended, right: view, ants: run.ants, scent: 0.5, nestmates: run.colony.ants, nettle: run.nettle, soil: () => 0, enemies: run.enemy.all, heard: run.heard, battle: false }).length;
      cues.feet([{ leg: 'FL', at: walk.position, ground: 'soil' }], 1 / 30); cues.scene({ page: false, hidden: false, dying: false, ended: false, session: true });
    }
    if (listens) expect(heard).toBeGreaterThan(10);
    return run.hash();
  };
  expect(play(true)).toBe(play(false));
});

describe('what the session gives to be heard', () => {
  const make = () => new Session({ seed: 1, body: new FlatBody(50, 0), layout: OPEN, laying: false });
  it('names the place of each of two that die in one step', () => {
    const [a, b] = [vec(30, 0.1, 5), vec(-20, 0.1, 9)];
    const r = new Session({ seed: 1, body: new FlatBody(50, 0), layout: OPEN, blades: [[-60, -60], [60, 60]].map(([x, z]) => grass(x, z)) }), [s, t] = r.enemy.all;
    Object.assign(s, { state: 'dead', health: 0, position: a }); Object.assign(t, { state: 'dead', health: 0, position: b }); r.tick(NO_INPUT);
    expect(r.heard.map((h) => [h.id, Math.round(h.at!.x), Math.round(h.at!.z)])).toEqual([['tick-dead', 30, 5], ['tick-dead', -20, 9]]); expect(r.events).toEqual(['tick-dead', 'tick-dead']); r.tick(NO_INPUT); expect(r.heard).toEqual([]);
  });
  it('has every event, in the same order', () => { const r = make(); for (let i = 0; i < 40; i++) { r.tick({ ...NO_INPUT, alarm: i === 3, drop: i === 8 }); expect(r.heard.map((h) => h.id)).toEqual(r.events); } });
  it('puts the loads of helpers on the heap, and deliveries into the store', () => {
    const { run, nest } = company({ quests: { M1: 'done', M2: 'active' } }); run.body.place(nest.at('G')); run.tick(NO_INPUT); run.tick({ ...NO_INPUT, alarm: true }); expect(run.heard.map((h) => h.id)).toContain('help');
    const all: Heard[] = []; for (let i = 0; i < 620; i++) { run.tick(NO_INPUT); all.push(...run.heard); if (i === 5) Object.assign(run.colony.ants[0], { state: 'returning', carrying: 'seed', x: 3, z: 0 }); }
    const dumps = all.filter((h) => h.id === 'dump'); expect(dumps).toHaveLength(run.digging.dumped); expect(dumps.length).toBeGreaterThanOrEqual(3); expect(dumps[0].at!.x).toBeCloseTo(6.6); expect(all.find((h) => h.id === 'nestmate-deliver')!.at).toEqual(nest.at('S')); expect(all.find((h) => h.id === 'grown')!.at).toEqual(nest.at('D'));
  });
  it('knows who speaks', () => {
    const { run, nest } = company({ quests: {} }), orsa = run.dialogue.people.find((p) => p.who === 'orsa')!; run.body.place({ ...orsa.at, x: orsa.at.x + 1 }); expect(nest).toBeDefined(); let who: string | undefined;
    for (let i = 0; i < 60 && !who; i++) { run.tick({ ...NO_INPUT, bite: i % 10 === 5 }); who = run.heard.find((h) => h.id === 'talk')?.who; } expect(who).toBe('orsa'); expect(LINES['m1.start.1'].who).toBe('orsa');
  });
  it('hears a voice from where the speaker is, as far as a call carries; from farther away it is only a memory', () => {
    const { run, go, look, tick } = company({ quests: { M1: 'done', S2: 'active' } }), bark = run.dialogue.people.find((p) => p.who === 'bark')!, hears = (dx: number) => { go(bark.at.x + dx, bark.at.z); look(vec(0, 0, -1)); const { step } = run.dialogue; run.dialogue.step = (p) => { step.call(run.dialogue, p); run.dialogue.call('m4.done.1'); }; tick(); run.dialogue.step = step; return run.heard.find((h) => h.id === 'talk')!; };
    const near = hears(15); expect(near.at).toEqual(bark.at); const [cue] = hear([near], { position: run.body.position }); expect(cue.pan).toBeLessThan(-0.95); expect(cue.level).toBeLessThan(0.4); expect(cue.level).toBeGreaterThan(0.2); expect(hears(35).at).toBeUndefined(); expect(hear([{ id: 'talk', at: vec(1, 0, 0) }])[0].level).toBeGreaterThan(0.95);
  });
});
