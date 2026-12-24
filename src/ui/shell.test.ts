import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { repair, SAVE_KEY, SaveBook, type SaveData } from '../game/save';
import { NO_INPUT, Session } from '../game/session';
import type { Save } from '../game/storage';
import type { Controls } from '../input/controls';
import { FlatBody } from '../sim/fixtures';
import { Nest } from '../sim/nest';
import type { Actions } from './menu';
import type { Standing } from './pages';
import { Shell } from './shell';
import { NOTE } from './texts';

/** What the pages and the read-out were asked to show. */
const seen = vi.hoisted(() => ({ on: null as unknown, open: [] as unknown[], page: '', told: [] as unknown[], shown: false, failed: [] as string[] }));
vi.mock('./dom', () => ({ h: () => ({ remove: () => { /* nothing */ } }) }));
vi.mock('./notices', () => ({ showFailure: (kind: string) => { seen.failed.push(kind); } }));
vi.mock('./hud', () => ({ Hud: class { set shown(on: boolean) { seen.shown = on; } tick() { /* nothing */ } forget() { /* nothing */ } refused() { /* nothing */ } tell(t: unknown) { seen.told.push(t); } } }));
vi.mock('./menu', () => ({ Menu: class { constructor(on: unknown) { seen.on = on; } sync() { /* nothing */ } open(s: unknown) { seen.open.push(s); seen.page = 'start'; } close() { seen.page = ''; } finish() { seen.page = 'chapter'; } end() { seen.page = 'ended'; } } }));

const nest = new Nest(0), plain = repair({ nestmates: 12 })!, wrap = (d: SaveData) => JSON.stringify({ version: 1, data: d });
const shelf = (d?: SaveData) => { const kept = new Map<string, string>(d ? [[SAVE_KEY, wrap(d)]] : []); return { kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } }; };
const make = (d?: SaveData) => {
  let run: Session;
  const store = shelf(d), book = new SaveBook(store), reading = book.read(), begin = (from?: SaveData): Session => (run = new Session({ seed: 7, body: new FlatBody(12, 0), nest, from }));
  run = begin(reading.kind === 'colony' ? reading.data : undefined);
  const controls = { active: false, lock: () => Promise.resolve(true) } as unknown as Controls, settings = { settings: { reducedMotion: false, muted: false }, hintsDone: ['saved'] } as unknown as Save;
  const shell = new Shell({ settings, controls, book, reading, run, begin });
  return { shell, store, controls, on: seen.on as Actions, get run() { return run; }, go: (n: number) => { for (let i = 0; i < n; i++) { run.tick(NO_INPUT); shell.tick(); } }, start: () => seen.open.at(-1) as Standing, lies: () => (store.kept.has(SAVE_KEY) ? (JSON.parse(store.kept.get(SAVE_KEY)!) as { data: SaveData }).data : null), other: (more: Partial<SaveData>) => { store.kept.set(SAVE_KEY, wrap({ ...plain, ...more })); } };
};
beforeEach(() => { Object.assign(seen, { on: null, open: [], page: '', told: [], shown: false, failed: [] }); vi.stubGlobal('addEventListener', () => { /* nothing */ }); vi.stubGlobal('document', { documentElement: { toggleAttribute: () => { /* nothing */ } }, body: { append: () => { /* nothing */ } }, addEventListener: () => { /* nothing */ }, visibilityState: 'visible' }); });
afterEach(() => { vi.unstubAllGlobals(); });
/** The last ant dies, and its page opens. */
const dies = (m: ReturnType<typeof make>) => { Object.defineProperty(m.run, 'ended', { get: () => true }); for (let i = 0; i < 91; i++) m.shell.tick(); expect(seen.page).toBe('ended'); };

describe('another window has saved (R4-2)', () => {
  it('Continue on the main menu goes on with the newer colony, and saves it', () => { const m = make(plain); m.shell.ready(); m.other({ playS: 500 }); m.on.proceed(); expect(m.shell.state).toBe('play'); expect(m.run.seconds).toBeGreaterThanOrEqual(500); m.go(3); m.controls.onLeave(); expect(m.lies()!.playS).toBeGreaterThan(500); expect(m.start().note).toBe(''); });
  it('Continue finds a broken save instead: no play, a note, and no Continue any more', () => { const m = make(plain); m.shell.ready(); m.store.kept.set(SAVE_KEY, 'x'); m.on.proceed(); expect(m.shell.state).toBe('title'); expect(m.start()).toMatchObject({ colony: null, title: true, note: NOTE.broken }); m.on.proceed(); });
  it('in play nothing of it is touched, and it is told once in play and on every pause', () => {
    const m = make(plain); m.shell.ready(); m.on.proceed(); m.go(2); m.other({ playS: 900 }); m.go(1900); expect(m.lies()!.playS).toBe(900); expect(seen.told).toEqual([{ text: NOTE.other }]);
    for (let i = 0; i < 2; i++) { m.controls.onLeave(); expect(m.start()).toMatchObject({ title: false, note: NOTE.otherPaused }); expect(m.lies()!.playS).toBe(900); m.on.proceed(); expect(m.shell.state).toBe('play'); m.go(1); }
  });
  it('a new colony asks about it first, and may replace it then', () => { const m = make(); m.shell.ready(); expect(m.on.ask()).toBeNull(); m.other({ playS: 900 }); expect(m.on.ask()).toBe('other'); m.on.fresh(); m.go(2); m.controls.onLeave(); expect(m.lies()!.playS).toBeLessThan(1); expect(m.on.ask()).toBe('replace'); });
  it('Start again after the colony has died out keeps it and offers it', () => { const m = make(plain); m.shell.ready(); m.on.proceed(); m.go(2); m.other({ playS: 900, nestmates: 20 }); dies(m); m.on.again(); expect(m.lies()!.playS).toBe(900); expect(m.start()).toMatchObject({ title: true, note: NOTE.kept, colony: { ants: 21 } }); m.on.proceed(); expect(m.run.ants).toBe(21); });
  it('without one Start again deletes, as before', () => { const m = make(plain); m.shell.ready(); m.on.proceed(); m.go(2); dies(m); m.on.again(); expect(m.lies()).toBeNull(); expect(m.start()).toMatchObject({ colony: null, title: true, note: '' }); });
});

it('the choice on the page of the chapter is saved at once (R4-1)', () => { const m = make(repair({ nestmates: 12, quests: { M1: 'done', M2: 'done', M3: 'done', M4: 'done' } })!); m.shell.ready(); m.on.proceed(); m.go(1); expect(seen.page).toBe('chapter'); m.on.leave(); expect(m.lies()!.counters.chapterSeen).toBe(true); });

describe('lost graphics (R4-3, R4-13)', () => {
  it('before the first pictures: no page opens behind the fault', () => { const m = make(plain); m.shell.graphicsLost(); m.shell.ready(); expect(m.shell.state).toBe('lost'); expect(seen).toMatchObject({ page: '', open: [], failed: ['graphics'] }); });
  it('in play: it is saved, and nothing leads on from there', () => { const m = make(plain); m.shell.ready(); m.on.proceed(); m.go(3); m.shell.graphicsLost(); expect(m.lies()!.playS).toBeGreaterThan(0); m.controls.onLeave(); m.on.proceed(); m.on.leave(); m.shell.graphicsLost(); expect(m.shell.state).toBe('lost'); expect(m.controls.active).toBe(false); expect(seen).toMatchObject({ page: '', shown: false, failed: ['graphics'] }); });
});
