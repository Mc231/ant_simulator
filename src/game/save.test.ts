import { describe, expect, it } from 'vitest';
import { FlatBody } from '../sim/fixtures';
import { landed } from '../sim/food';
import { Nest } from '../sim/nest';
import { Autosave, BROKEN_KEYS, CHAPTER_KEY, repair, SAVE_KEY, SaveBook, snapshot, type SaveData } from './save';
import { NO_INPUT, Session } from './session';

const nest = new Nest(0);
/** In the first the queen lays from the start, in the second when quest M1 says so. */
const session = (from?: SaveData, seed = 7) => new Session({ seed, body: new FlatBody(12, 0), nest, from, laying: true }), quested = (from: SaveData) => new Session({ seed: 7, body: new FlatBody(12, 0), nest, from });
const ticks = (r: Session, n: number) => { for (let i = 0; i < n; i++) r.tick(NO_INPUT); return r; };
/** A shelf in memory that can refuse to work. */
const shelf = (init: Record<string, string> = {}) => {
  const kept = new Map(Object.entries(init)), refuse = { read: false, write: [] as string[] };
  return { kept, refuse, getItem: (k: string) => { if (refuse.read) throw new Error('blocked'); return kept.get(k) ?? null; }, setItem: (k: string, v: string) => { if (refuse.write.includes(k)) throw new Error('full'); kept.set(k, v); }, removeItem: (k: string) => { if (refuse.write.includes(k)) throw new Error('blocked'); kept.delete(k); } };
};
const wrap = (data: unknown, version = 1) => JSON.stringify({ version, data });
const least = { nestmates: 12 }, plain = repair(least)!;

describe('repair', () => {
  it('fills every missing field with its default', () => {
    expect(plain).toEqual({
      seed: 1, playS: 0, gapS: 0, longestGapS: 0, store: { fruit: 0, seed: 0, meat: 0, pile: [] }, nestmates: 12, brood: [], eggTimer: 0, energy: 100, health: 100,
      sources: { F1: { left: 12, empty: 0 }, F2: { left: 14, empty: 0 }, F3: { left: 20, empty: 0 } }, counters: { births: 0, deaths: 0, playerDeliveries: 0, nestmateDeliveries: 0, ticksKilled: 0, ticksKilledWithHelp: 0, chapterSeen: false }, loose: [], carried: [], load: null, end: null,
      quests: { M1: 'open', M2: 'closed', M3: 'closed', M4: 'closed', S1: 'closed', S2: 'closed' }, m1Units: 0, loads: 0, s2: [false, false, false], s1Step: 'searching', s1TickDead: false,
    });
  });
  it('gives the default to fields of the wrong type', () => {
    expect(repair({ ...least, seed: '5', playS: null, gapS: [], longestGapS: NaN, store: 'x', brood: 4, loose: 'x', carried: 7, load: 3, eggTimer: {}, energy: true, health: '3', sources: [1], counters: 7 })).toEqual(plain);
    expect(repair({ ...least, store: { fruit: 'a', pile: 'b' }, brood: [3, null, { age: 'x' }, {}], sources: { F1: 3, F2: { left: 'x', empty: 'y' } }, counters: { births: '1' } })).toEqual(plain);
  });
  it('brings numbers into range and rounds down where whole ones are asked for', () => {
    const low = repair({ quests: {}, m1Units: -1, seed: -3, playS: -1, gapS: -1, longestGapS: -5, store: { fruit: -1, seed: -2, meat: -3 }, nestmates: -4, brood: [{ age: -9 }], eggTimer: -1, energy: -1, health: -1, sources: { F1: { left: -1, empty: -7 } }, counters: { births: -1 } })!;
    expect(low).toEqual({ ...plain, seed: 0, nestmates: 0, brood: [{ age: 0 }], energy: 0, health: 20, sources: { ...plain.sources, F1: { left: 0, empty: 0 } } });
    const text = '{"seed":1e999,"playS":1e999,"gapS":2.5,"longestGapS":1e9,"store":{"fruit":2.9,"seed":1e300,"meat":1e999},"nestmates":1e999,"eggTimer":99,"energy":100.5,"health":55.5,"sources":{"F1":{"left":99},"F2":{"left":0,"empty":9999},"F3":{"left":7.7,"empty":50}},"counters":{"deaths":3.9}}';
    const high = repair(JSON.parse(text))!;
    expect(high).toMatchObject({ seed: 2 ** 32 - 1, playS: 1e7, gapS: 2.5, longestGapS: 1e7, nestmates: 59, eggTimer: 30, energy: 100, health: 55.5, sources: { F1: { left: 12, empty: 0 }, F2: { left: 0, empty: 3600 }, F3: { left: 7, empty: 0 } }, counters: { deaths: 3 } });
    expect([high.store.fruit, high.store.seed, high.store.meat, high.store.pile.length]).toEqual([2, 2 ** 53 - 1, 2 ** 53 - 1, 60]);
  });
  it('fits the step of S1 to the state of the quest', () => {
    const s1 = (S1: string, s1Step?: unknown, s1TickDead?: unknown) => { const d = repair({ ...least, quests: { M1: 'done', S1 }, s1Step, s1TickDead })!; expect(repair(d)).toEqual(d); return [d.quests.S1, d.s1Step, d.s1TickDead]; };
    expect(s1('open')).toEqual(['open', 'searching', false]); expect(s1('open', 'freed', true)).toEqual(['open', 'searching', true]); expect(s1('active', 'searching', false)).toEqual(['active', 'searching', false]); expect(s1('active', 'searching', true)).toEqual(['active', 'searching', true]); expect(s1('active', 'freed', false)).toEqual(['active', 'freed', true]); expect(s1('active', 'home')).toEqual(['ready', 'home', true]);
    expect(s1('ready', 'searching')).toEqual(['ready', 'home', true]); expect(s1('done')).toEqual(['done', 'home', true]); expect(s1('active', 'x', 'yes')).toEqual(['active', 'searching', false]); expect(s1('active', 7, 1)).toEqual(['active', 'searching', false]);
  });
  it('comes back in every step of S1 as it was saved', () => {
    for (const [S1, s1Step, s1TickDead] of [['open', 'searching', false], ['open', 'searching', true], ['active', 'searching', false], ['active', 'searching', true], ['active', 'freed', true], ['ready', 'home', true], ['done', 'home', true]] as const) {
      const d = repair({ ...least, quests: { M1: 'done', S1 }, s1Step, s1TickDead })!, run = quested(d); expect(snapshot(run)).toMatchObject({ quests: { S1 }, s1Step, s1TickDead }); expect(run.enemy.guard !== null).toBe(!s1TickDead);
      expect(run.nettle.errand).toBe(S1 === 'done' ? 'with' : s1Step === 'searching' ? 'stuck' : 'home');
    }
  });
  it('lets the counts decide about the pile', () => {
    const pile = (store: object) => repair({ ...least, store })!.store.pile;
    expect(pile({ fruit: 1, seed: 1, meat: 1, pile: ['meat', 'stone', 'fruit', 'fruit', 3] })).toEqual(['meat', 'fruit', 'seed']); expect(pile({ meat: 1, fruit: 2 })).toEqual(['fruit', 'fruit', 'meat']);
    expect(pile({ fruit: 100, meat: 9, pile: ['meat'] })).toEqual(['meat', ...Array<string>(59).fill('fruit')]);
  });
  it('sorts the brood and cuts it to its places and to 60 with all ants, youngest first', () => {
    const brood = [5, 500, 40, 31.9, 7].map((age) => ({ age }));
    expect(repair({ ...least, brood })!.brood.map((b) => b.age)).toEqual([240, 40, 31, 7]); expect(repair({ nestmates: 57, brood })!.brood.map((b) => b.age)).toEqual([240, 40]);
  });
  it.each([[58, 58, 1], [59, 59, 0], [60, 59, 0]])('keeps to 60 ants with the player: %i nestmates and ripe cocoons', (nestmates, kept, young) => {
    const d = repair({ nestmates, brood: [{ age: 240 }, { age: 240 }] })!; expect([d.nestmates, d.brood.length]).toEqual([kept, young]); expect(repair(d)).toEqual(d);
    const run = session(d); for (let i = 0; i < 300; i++) { run.tick(NO_INPUT); expect(run.ants + run.brood.young.length).toBeLessThanOrEqual(60); } expect(run.ants).toBe(60); expect(repair(snapshot(run))).toEqual(snapshot(run));
  });
  it('changes nothing when done again', () => { for (const v of [least, { nestmates: 59.5, brood: [{ age: 3 }], gapS: 9, store: { fruit: 80, pile: ['fruit'] }, sources: { F1: { left: 0, empty: 9 } } }]) { const once = repair(v); expect(repair(once)).toEqual(once); expect(repair(JSON.parse(JSON.stringify(once)))).toEqual(once); } });
  it('rejects only what has no number of nestmates', () => { for (const v of [null, 3, 'x', [], {}, { nestmates: '12' }, { nestmates: null }]) expect(repair(v)).toBeNull(); expect(repair({ nestmates: 0 })).not.toBeNull(); });
});

describe('round trip', () => {
  const rich = () => {
    const r = ticks(session(), 460); r.store.add('meat'); r.brood.layFree(2, 13); ticks(r, 1000); r.energy.value = 61.5; r.health.value = 44; r.playerDeliveries = 9; r.colony.deliveries = 4; r.enemy.killed = 3; r.enemy.killedWithHelp = 1; r.deaths = 1; r.colony.losses = 2;
    [r.food.sources[0].left, r.food.sources[1].left, r.food.sources[2].left] = [0, 7, 20]; return ticks(r, 40);
  };
  it('gives the same save again', () => {
    const r = rich(), a = snapshot(r), b = session(a); expect(snapshot(b)).toEqual(a); expect(a).toMatchObject({ seed: 7, nestmates: 12, eggTimer: 15, sources: { F1: { left: 0, empty: 40 }, F2: { left: 7, empty: 0 }, F3: { left: 20, empty: 0 } }, counters: { deaths: 3, playerDeliveries: 9 } });
    expect(a.brood).toEqual([{ age: 35 }, { age: 34 }, { age: 34 }]); expect(b.brood.young.map((y) => [y.stage, y.place])).toEqual([['egg', 0], ['egg', 1], ['egg', 2]]); expect(b.ticks).toBe(1500); expect(b.gap).toBe(r.gap);
  });
  it('begins in the guard room with a third of the nestmates out, all healthy', () => {
    const b = session(repair({ nestmates: 23, health: 31 })!), of = (s: string) => b.colony.ants.filter((a) => a.state === s);
    expect(b.body.position).toEqual(nest.at('G')); expect(b.inside).toBe(true); expect([of('searching').length, of('idle').length, of('unborn').length]).toEqual([7, 16, 37]); expect(b.health.value).toBe(31); expect(b.ants).toBe(24);
    expect(Math.hypot(of('searching')[3].x, of('searching')[3].z)).toBeCloseTo(8); expect(b.colony.ants.every((a) => a.health === 20)).toBe(true); expect(b.savable).toBe(false);
  });
  it('is deterministic after loading, and goes on with other random numbers than at the start', () => {
    const a = snapshot(rich()), run = (d: SaveData) => ticks(session(structuredClone(d)), 600).hash();
    expect(run(a)).toBe(run(a)); expect(run({ ...a, playS: a.playS + 1 })).not.toBe(run(a)); expect(run({ ...a, seed: 8 })).not.toBe(run(a));
  });
  it('keeps every age of the young, up to the ripe one that waits', () => {
    const d = repair({ nestmates: 5, brood: [{ age: 240 }, { age: 180 }, { age: 179 }, { age: 60 }] })!, b = session(d); expect(b.brood.young.map((y) => [y.stage, y.time])).toEqual([['cocoon', 1800], ['cocoon', 0], ['larva', 3570], ['larva', 0]]); expect(snapshot(b).brood).toEqual(d.brood); b.tick(NO_INPUT); expect(b.events).toContain('born'); expect(b.births).toBe(1);
  });
  it('goes on waiting for the free egg of a starving colony', () => {
    const poor = (eggTimer: number) => session(repair({ nestmates: 0, eggTimer })!); const b = poor(20); expect(b.ants).toBe(1); expect(snapshot(b).eggTimer).toBeCloseTo(20); ticks(b, 299); expect(b.brood.young).toHaveLength(0); b.tick(NO_INPUT); expect(b.brood.young).toHaveLength(1);
    const c = poor(30); c.tick(NO_INPUT); expect(c.brood.young).toHaveLength(1);
  });
  it('keeps loose food where it lies, and lets everybody go on with what is being carried', () => {
    const r = session(), at = (l: { kind: string; x: number; z: number }) => [l.kind, Math.round(l.x), Math.round(l.z)]; r.food.drop({ x: -64, y: 1.3, z: -48 }, 'meat'); r.food.drop(nest.at('Q'), 'seed'); ticks(r, 60); r.food.drop({ x: 30, y: 9, z: 4 }, 'fruit');
    Object.assign(r.colony.ants[0], { state: 'returning', carrying: 'meat', x: 50, z: 5 }); r.mandibles.carrying = 'seed'; r.tick(NO_INPUT); const a = snapshot(r), b = session(JSON.parse(JSON.stringify(a)) as SaveData);
    expect(b.food.loose.map(at)).toEqual(r.food.loose.map(at)); expect(b.food.loose.map((l) => l.inside)).toEqual([false, true, false]); const [c] = b.colony.ants; expect([c.state, c.carrying, Math.round(c.x), Math.round(c.z), Math.cos(c.heading) < -0.9]).toEqual(['returning', 'meat', 50, 5, true]); expect(b.body.position).toEqual(nest.at('G')); expect(b.food.loose.every(landed)).toBe(true); expect(b.mandibles.carrying).toBe('seed'); expect(snapshot(b)).toEqual(a); expect(snapshot(session(snapshot(b)))).toEqual(snapshot(b));
  });
  it('never loses what is being carried, however much lies there and however often it is loaded', () => {
    const r = session(), carriers = r.colony.ants.slice(0, 12); for (let i = 0; i < 40; i++) r.food.drop({ x: 30 + (i % 8), y: 0, z: 20 + Math.floor(i / 8) }, 'seed', true);
    carriers.forEach((a, i) => Object.assign(a, { state: 'returning', carrying: i % 2 ? 'meat' : 'fruit', x: 20 + i * 4, z: 5 })); r.mandibles.carrying = 'meat'; r.tick(NO_INPUT);
    const all = (s: Session) => [...s.food.loose.map((l) => l.kind), ...s.colony.ants.flatMap((a) => a.carrying ?? []), ...(s.mandibles.carrying ? [s.mandibles.carrying] : [])].sort(), before = all(r); expect(before).toHaveLength(53);
    let b = r; for (let i = 0; i < 3; i++) { b = session(JSON.parse(JSON.stringify(snapshot(b))) as SaveData); expect(all(b)).toEqual(before); b.tick(NO_INPUT); expect(all(b)).toEqual(before); }
  });
  it('makes valid loads of whatever is there, one for each nestmate at most, and begins in the nest where nobody can stand', () => {
    const d = repair({ nestmates: 2, load: 'soil', carried: [{ kind: 'soil', x: 1, z: 1 }, { kind: 'meat', x: 1 }, 4, { kind: 'meat', x: 900, z: 3 }, { kind: 'seed', x: 24, z: -9 }, { kind: 'fruit', x: 3, z: 3 }] })!; expect([d.carried, d.load]).toEqual([[{ kind: 'meat', x: 100, z: 3 }, { kind: 'seed', x: 24, z: -9 }], null]); expect(repair(d)).toEqual(d);
    const b = session(d); expect(b.colony.ants.slice(0, 2).map((a) => [a.state, a.carrying, a.x, a.z])).toEqual([['returning', 'meat', 100, 3], ['returning', 'seed', 0, 0]]); b.tick(NO_INPUT); expect(b.store.count('seed')).toBe(1); ticks(b, 1500); expect(b.store.count('meat')).toBe(1);
  });
  it('makes valid pieces of whatever is there, at most the newest 40', () => {
    const loose = [{ kind: 'stone', x: 1, z: 1 }, { kind: 'meat', x: 1 }, 3, { kind: 'meat', x: 900, z: -900 }, { kind: 'seed', x: 30, y: 'low', z: 30 }], d = repair({ ...least, loose })!; expect(d.loose).toEqual([{ kind: 'meat', x: 100, y: 1000, z: -100 }, { kind: 'seed', x: 30, y: 1000, z: 30 }]); expect(repair(d)).toEqual(d);
    const [, seed] = session(d).food.loose; expect(seed.y).toBeCloseTo(0.1); expect(seed.inside).toBe(false); expect(repair({ ...least, loose: Array.from({ length: 50 }, (_, x) => ({ kind: 'meat', x, z: 0 })) })!.loose.map((l) => l.x)).toEqual(Array.from({ length: 40 }, (_, i) => i + 10));
  });
  it('loads a save from before the brood grew more slowly: its ages keep their seconds', () => {
    const { loose, ...old } = plain; expect(loose).toEqual([]); const s = shelf({ [SAVE_KEY]: wrap({ ...old, brood: [{ age: 100 }, { age: 35 }] }) }), read = new SaveBook(s).read(); expect(read.kind).toBe('colony'); if (read.kind !== 'colony') return;
    const b = session(read.data); expect(b.brood.young.map((y) => [y.stage, y.time])).toEqual([['larva', 1200], ['egg', 1050]]); expect(b.food.loose).toEqual([]); expect(snapshot(b).brood).toEqual([{ age: 100 }, { age: 35 }]);
  });
  it('keeps a store of 6000', () => { const d = repair({ nestmates: 1, store: { fruit: 1000, seed: 5000, meat: 0 } })!, b = session(d); expect(b.store.total).toBe(6000); expect(snapshot(b)).toEqual(d); });
});

describe('quests', () => {
  const of = (quests: unknown, more: object = {}) => repair({ ...least, quests, ...more })!, STATES = ['open', 'active', 'ready', 'done'];
  it('reads states and counts of any kind', () => {
    for (const q of [{}, { M1: 'maybe', S2: 3 }, { M1: 'closed' }]) expect(of(q).quests).toEqual(plain.quests); expect(of('x', { m1Units: '3', s2: 'yes' })).toEqual(plain);
    expect(of({ M1: 'active' }, { m1Units: 3.9 }).m1Units).toBe(3); expect(of({ M1: 'active' }, { m1Units: -2 }).m1Units).toBe(0); expect(of({ M1: 'active' }, { m1Units: 77 }).quests.M1).toBe('ready'); expect(of({ M1: 'done', S2: 'active' }, { s2: [true, 1, 'yes', true] }).s2).toEqual([true, false, false]);
  });
  it('gives the same again in every state and with every count, and no reward', () => {
    const all = [...STATES.map((M1) => of({ M1 })), ...[0, 2, 4].map((m1Units) => of({ M1: 'active' }, { m1Units })), ...STATES.map((S2) => of({ M1: 'done', S2 })), ...[[true, false, false], [true, false, true]].map((s2) => of({ M1: 'done', S2: 'active' }, { s2 }))];
    for (const d of all) { expect(repair(d)).toEqual(d); const run = quested(d); expect(snapshot(run)).toEqual(d); expect(snapshot(quested(snapshot(run)))).toEqual(d); expect(run.brood.laying).toBe(d.quests.M1 === 'done'); run.tick(NO_INPUT); expect(run.brood.young).toHaveLength(0); expect(run.quests.news).toEqual([]); }
  });
  it('from before there were any: a colony that has grown or lived on food keeps its laying queen, another begins with M1', () => {
    for (const more of [{ brood: [{ age: 3 }] }, { counters: { births: 1 } }, { counters: { playerDeliveries: 2, nestmateDeliveries: 3 } }]) { const d = repair({ ...least, ...more })!; expect(d.quests).toMatchObject({ M1: 'done', S2: 'open' }); expect(repair(d)).toEqual(d); const run = quested(d); expect(run.brood.laying).toBe(true); expect(run.quests.news).toEqual([]); }
    expect(repair({ ...least, counters: { playerDeliveries: 4 } })!.quests.M1).toBe('open'); expect(of({}, { counters: { births: 9 } }).quests.M1).toBe('open');
  });
  it('are counted as progress and are a reason to save', () => {
    const run = quested(of({ M1: 'open' })), written: SaveData[] = [], auto = new Autosave({ write: (d) => { written.push(d); return true; } }, run); run.tick(NO_INPUT); expect(auto.step()).toBeNull(); run.tick(NO_INPUT); expect(run.gap).toBe(2);
    run.tick(NO_INPUT); run.quests.turn('M1'); expect(auto.step()).toBe(true); run.tick(NO_INPUT); expect(auto.step()).toBeNull(); run.quests.add('M1', 2); expect(auto.step()).toBe(true); expect(written.map((d) => [d.quests.M1, d.m1Units])).toEqual([['active', 0], ['active', 2]]);
  });
  it('done on the side are told in the figures', () => { const s = shelf(); new SaveBook(s).write(of({ M1: 'done', S2: 'done' })); expect(JSON.parse(s.kept.get(CHAPTER_KEY)!).data.sideDone).toBe(1); });
});

it('a poor, small colony that is loaded before M1 is done gets no egg for food until it is, and then after 15 s', () => {
  const run = quested(repair({ nestmates: 3, quests: { M1: 'active' }, eggTimer: 7 })!); for (let i = 0; i < 9; i++) { run.store.add('meat'); run.store.add('fruit'); run.store.add('seed'); }
  ticks(run, 900); expect(run.brood.young).toHaveLength(0); expect(run.store.total).toBe(27); run.brood.laying = true; ticks(run, 449); expect(run.brood.young).toHaveLength(0); run.tick(NO_INPUT); expect(run.brood.young).toHaveLength(1);
});

describe('figures', () => {
  it('measure the time without a birth, across a reload', () => {
    const r = ticks(session(repair({ nestmates: 5, brood: [{ age: 239 }], gapS: 50, longestGapS: 60 })!), 29); expect(r.gap).toBe(1529); r.tick(NO_INPUT); expect(r.births).toBe(1); expect(r.gap).toBe(0); expect(r.longestGap).toBe(1800); ticks(r, 60);
    const again = session(snapshot(r)); ticks(again, 1800); expect(again.gap).toBe(1860); expect(again.longestGap).toBe(1860);
  });
  it('are copied from the save that was written', () => {
    const s = shelf(), book = new SaveBook(s), d = repair({ ...least, playS: 12.5, longestGapS: 4, counters: { births: 2, deaths: 1 } })!; expect(book.write(d)).toBe(true);
    expect(JSON.parse(s.kept.get(CHAPTER_KEY)!)).toEqual({ version: 1, data: { chapterDone: false, playS: 12.5, longestGapS: 4, sideDone: 0, births: 2, deaths: 1 } });
    s.refuse.write = [CHAPTER_KEY]; expect(book.write({ ...d, playS: 20 })).toBe(true); expect(JSON.parse(s.kept.get(CHAPTER_KEY)!).data.playS).toBe(12.5); s.refuse.write = [SAVE_KEY]; expect(book.write({ ...d, playS: 30 })).toBe(false); expect(JSON.parse(s.kept.get(CHAPTER_KEY)!).data.playS).toBe(12.5);
  });
});

describe('book', () => {
  it('reads what it wrote, and nothing from an empty shelf or without one', () => {
    const s = shelf(), book = new SaveBook(s); expect(book.read()).toEqual({ kind: 'none' }); book.write(plain); expect(book.read()).toEqual({ kind: 'colony', data: plain }); expect(new SaveBook(null).read()).toEqual({ kind: 'none' }); expect(new SaveBook(null).write(plain)).toBe(false);
    expect(book.clear()).toBe(true); expect(book.read()).toEqual({ kind: 'none' }); expect(new SaveBook(null).clear()).toBe(true);
  });
  it.each(['{', '5', 'null', '[]', wrap(least, 2), wrap(null), wrap([]), wrap({}), wrap({ nestmates: 'twelve' })])('keeps a copy of the broken save %s', (text) => {
    const s = shelf({ [SAVE_KEY]: text }), book = new SaveBook(s); expect(book.read()).toEqual({ kind: 'broken', kept: true }); expect(s.kept.get(BROKEN_KEYS[0])).toBe(text); expect(s.kept.get(SAVE_KEY)).toBe(text); expect(book.write(plain)).toBe(true);
  });
  it('never replaces the first copy, replaces the second, and copies nothing twice', () => {
    const s = shelf({ [SAVE_KEY]: 'a' }), book = new SaveBook(s), copies = () => BROKEN_KEYS.map((k) => s.kept.get(k)); book.read(); book.read(); expect(copies()).toEqual(['a', undefined]);
    for (const t of ['b', 'c']) { s.kept.set(SAVE_KEY, t); expect(book.read()).toEqual({ kind: 'broken', kept: true }); expect(copies()).toEqual(['a', t]); }
  });
  it('guards a broken save that cannot be copied until the player gives it up', () => {
    const s = shelf({ [SAVE_KEY]: 'x' }), book = new SaveBook(s); s.refuse.write = [...BROKEN_KEYS]; expect(book.read()).toEqual({ kind: 'broken', kept: false }); expect(book.write(plain)).toBe(false); expect(s.kept.get(SAVE_KEY)).toBe('x'); book.giveUp(); expect(book.write(plain)).toBe(true);
    const silent = { ...shelf({ [SAVE_KEY]: 'x' }), setItem: () => { /* does nothing */ } }; expect(new SaveBook(silent).read()).toEqual({ kind: 'broken', kept: false });
  });
  it('leaves the old save as it is when writing fails, and lives with a blocked shelf', () => {
    const s = shelf({ [SAVE_KEY]: 'old' }), book = new SaveBook(s); s.refuse.write = [SAVE_KEY]; expect(book.write(plain)).toBe(false); expect(book.clear()).toBe(false); expect(s.kept.get(SAVE_KEY)).toBe('old'); s.refuse.read = true; expect(book.read()).toEqual({ kind: 'none' }); expect(book.clear()).toBe(true);
  });
  it('tells when a save is still there although nothing was said while deleting it, and the first save of another colony replaces it', () => {
    const s = shelf({ [SAVE_KEY]: 'old' }), book = new SaveBook({ ...s, removeItem: () => { /* does nothing */ } }); book.read(); expect(book.clear()).toBe(false); expect(s.kept.get(SAVE_KEY)).toBe('old'); expect(book.write(plain)).toBe(true); expect(book.read()).toEqual({ kind: 'colony', data: plain });
  });
});

describe('two windows with the same colony (R4-2)', () => {
  const older = { ...plain, playS: 10 }, newer = { ...plain, playS: 500 }, mine = { ...plain, playS: 20 };
  /** Both have read the older one; then the other has saved. */
  const two = () => { const s = shelf({ [SAVE_KEY]: wrap(older) }), here = new SaveBook(s), there = new SaveBook(s); here.read(); there.read(); expect(here.changed).toBe(false); expect(there.write(newer)).toBe(true); return { s, here, there, lies: () => JSON.parse(s.kept.get(SAVE_KEY)!).data.playS as number }; };
  it('neither replaces nor deletes what the other has saved, however often it tries', () => { const { s, here, lies } = two(); expect(here.changed).toBe(true); for (let i = 0; i < 2; i++) { expect(here.write(mine)).toBe(false); expect(here.clear()).toBe(false); expect(here.changed).toBe(true); } expect(lies()).toBe(500); expect(JSON.parse(s.kept.get(CHAPTER_KEY)!).data.playS).toBe(500); });
  it('goes on with the newer one after reading it again, and then it is the other that must not write', () => { const { here, there, lies } = two(); expect(here.read()).toMatchObject({ kind: 'colony', data: { playS: 500 } }); expect(here.changed).toBe(false); expect(here.write({ ...newer, playS: 510 })).toBe(true); expect(here.write({ ...newer, playS: 520 })).toBe(true); expect(there.changed).toBe(true); expect(there.write({ ...newer, playS: 501 })).toBe(false); expect(lies()).toBe(520); });
  it('replaces it once the player has agreed, but not what comes after that', () => { const { here, there, lies } = two(); here.giveUp(); expect(here.changed).toBe(false); expect(here.write(mine)).toBe(true); expect(lies()).toBe(20); there.giveUp(); here.giveUp(); expect(there.write(newer)).toBe(true); expect(here.write(mine)).toBe(false); expect(lies()).toBe(500); });
  it('does not replace a colony that was begun elsewhere where there was none', () => { const s = shelf(), here = new SaveBook(s), there = new SaveBook(s); here.read(); there.read(); there.write(newer); expect(here.changed).toBe(true); expect(here.write(mine)).toBe(false); expect(here.clear()).toBe(false); expect(s.kept.has(SAVE_KEY)).toBe(true); });
  it('writes where the other has deleted: nothing is lost there', () => { const { s, here, there } = two(); there.clear(); expect(here.changed).toBe(false); expect(here.clear()).toBe(true); expect(here.write(mine)).toBe(true); expect(s.kept.has(SAVE_KEY)).toBe(true); });
  it('keeps a copy of a save that the other has broken meanwhile, and of the guarded one replaces nothing newer', () => {
    const { s, here } = two(); s.kept.set(SAVE_KEY, 'broken'); expect(here.write(mine)).toBe(false); expect(here.read()).toEqual({ kind: 'broken', kept: true }); expect(s.kept.get(BROKEN_KEYS[0])).toBe('broken'); expect(here.write(mine)).toBe(true);
    const g = shelf({ [SAVE_KEY]: 'x' }), book = new SaveBook(g); g.refuse.write = [...BROKEN_KEYS]; book.read(); expect(book.changed).toBe(false); g.kept.set(SAVE_KEY, wrap(newer)); expect(book.changed).toBe(true); expect(book.write(mine)).toBe(false);
  });
  it('touches nothing where it cannot look, and does not take a browser that keeps nothing for another window', () => {
    const { s, here, lies } = two(); s.refuse.read = true; expect([here.changed, here.write(mine), here.clear()]).toEqual([false, false, false]); s.refuse.read = false; expect(lies()).toBe(500);
    const silent = { ...shelf({ [SAVE_KEY]: wrap(older) }), setItem: () => { /* does nothing */ } }, book = new SaveBook(silent); book.read(); expect(book.write(mine)).toBe(false); expect(book.changed).toBe(false);
  });
});

describe('when it is saved', () => {
  const watched = (from?: SaveData) => { const run = session(from), written: SaveData[] = []; let works = true; const auto = new Autosave({ write: (d) => { if (works) written.push(d); return works; } }, run); return { run, auto, written, fail: (f: boolean) => { works = !f; }, go: (n: number) => { const said: (boolean | null)[] = []; for (let i = 0; i < n; i++) { run.tick(NO_INPUT); said.push(auto.step()); } return said; } }; };
  it('is not before the first tick, then every 30 s', () => { const w = watched(); expect(w.auto.now()).toBeNull(); w.go(899); expect(w.written).toHaveLength(0); expect(w.go(1)).toEqual([true]); w.go(900); expect(w.written.map((d) => d.playS)).toEqual([30, 60]); });
  it('is at once when asked, but not twice for the same tick', () => { const w = watched(); w.go(5); expect(w.auto.now()).toBe(true); expect(w.auto.now()).toBeNull(); w.go(899); expect(w.written).toHaveLength(1); w.go(1); expect(w.written).toHaveLength(2); });
  it('is at once when the page of the chapter was answered in the same tick (R4-1)', () => { const w = watched(repair({ ...least, quests: { M1: 'done', M2: 'done', M3: 'done', M4: 'done' } })!); w.go(1); expect(w.run.chapterEnds).toBe(true); w.auto.now(); const n = w.written.length; w.run.seeChapter(); expect(w.auto.now()).toBe(true); expect(w.written).toHaveLength(n + 1); expect(w.written.at(-1)!.counters.chapterSeen).toBe(true); expect(w.auto.now()).toBeNull(); });
  it('is at every birth and every death of a nestmate', () => { const w = watched(repair({ nestmates: 5, brood: [{ age: 239 }] })!); w.go(30); expect(w.written.map((d) => d.nestmates)).toEqual([6]); w.run.colony.ants[0].health = 0; w.go(1); expect(w.written.map((d) => [d.nestmates, d.counters.deaths])).toEqual([[6, 0], [5, 1]]); });
  it('waits with the death of the player until it goes on as another ant', () => {
    const w = watched(); w.go(5); w.run.health.value = 0; w.go(1); expect(w.run.dying).toBe(1); expect(w.auto.now()).toBeNull(); w.go(74); expect(w.written).toHaveLength(0); w.go(1); expect(w.run.events).toContain('takeover'); expect(w.written).toHaveLength(1); expect(w.written[0]).toMatchObject({ nestmates: 11, health: 100, counters: { deaths: 1 } });
  });
  it('is never after the colony has died out', () => { const w = watched(repair({ nestmates: 0 })!); w.go(1); w.run.health.value = 0; w.go(80); expect(w.run.ended).toBe(true); expect(w.auto.now()).toBeNull(); expect(w.written).toHaveLength(0); });
  it('is in the last tick before a boss fight, not during it, and again after it', () => {
    const w = watched(); w.go(10); w.run.tick(NO_INPUT); w.run.startBattle(); expect(w.auto.step()).toBe(true); expect(w.written.at(-1)!.playS).toBeCloseTo(11 / 30); w.go(1); w.run.startBattle(); expect(w.run.battle).toBe('on'); expect(w.run.savable).toBe(false); w.go(100); expect(w.auto.now()).toBeNull(); expect(w.written).toHaveLength(1);
    w.run.endBattle(); w.go(1); expect(w.written).toHaveLength(2);
  });
  it('is as soon as a fight is over', () => { const w = watched(); w.go(10); w.run.tick(NO_INPUT); w.run.startBattle(); w.auto.step(); w.run.tick(NO_INPUT); w.auto.step(); expect(w.written).toHaveLength(1); w.run.endBattle(); w.run.tick(NO_INPUT); expect(w.auto.step()).toBe(true); });
  it('says when it fails, and tries again 30 s later', () => { const w = watched(); w.fail(true); expect(w.go(900).at(-1)).toBe(false); expect(w.go(899).every((s) => s === null)).toBe(true); w.fail(false); expect(w.go(1)).toEqual([true]); });
});

describe('the end of the chapter', () => {
  const all = { M1: 'done', M2: 'done', M3: 'done' }, over = (more: object = {}, M4 = 'done') => repair({ ...least, playS: 900, gapS: 5, longestGapS: 210, quests: { ...all, M4, S2: 'done' }, counters: { births: 30, deaths: 4, chapterSeen: true }, ...more })!, end = { playS: 800, longestGapS: 200, sideDone: 1, births: 25, deaths: 3 };
  it('has figures only when M4 is done, by default the present ones', () => {
    for (const M4 of ['open', 'active', 'ready']) { const d = over({ end }, M4); expect([d.end, d.counters.chapterSeen, d.quests.M4]).toEqual([null, false, M4]); expect(repair(d)).toEqual(d); }
    expect(over().end).toEqual({ playS: 900, longestGapS: 210, sideDone: 1, births: 30, deaths: 4 }); expect(over({ end }).end).toEqual(end); expect(over({ end: 'x' }).end!.playS).toBe(900); expect(over({ end: { ...end, playS: -4, sideDone: 7, births: 2.7 } }).end).toEqual({ ...end, playS: 0, births: 2 }); expect(over({ end }).counters.chapterSeen).toBe(true);
  });
  it.each(['open', 'active', 'ready', 'done'])('M4 %s comes back as it was saved, and gives nothing twice', (M4) => {
    const d = over({ end }, M4), run = quested(d); expect(snapshot(run)).toEqual({ ...d, sources: snapshot(run).sources }); expect(run.boss.dead).toBe(M4 === 'ready' || M4 === 'done'); expect(run.march.state).toBe('none'); expect(run.chapterEnds).toBe(false); ticks(run, 60); expect(run.quests.state.M4).toBe(M4); expect(snapshot(run).end).toEqual(M4 === 'done' ? end : null); expect(quested(over({ end, counters: {} })).chapterEnds).toBe(true);
  });
  it('is told in the figures and does not change by playing on', () => { const s = shelf(), d = over({ end }); new SaveBook(s).write(d); expect(JSON.parse(s.kept.get(CHAPTER_KEY)!).data).toEqual({ chapterDone: true, ...end }); const again = new SaveBook(s); again.read(); expect(again.write({ ...d, playS: 5000 })).toBe(true); expect(JSON.parse(s.kept.get(CHAPTER_KEY)!).data).toEqual({ chapterDone: true, ...end }); });
});
