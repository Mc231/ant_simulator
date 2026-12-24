import { expect, it } from 'vitest';
import { Save, type RunRecord } from './storage';
const mem = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
const wrap = (data: unknown, version = 1) => JSON.stringify({ version, data });
const D = { quality: 'high', sensitivity: 1, invertY: false, volume: 70, music: 60, muted: false, reducedMotion: false, autoCamera: true };
const run = (n: number): RunRecord => ({ result: 'won', reason: null, durationS: n, firstPlayerDeliveryS: 40, playerDeliveries: 5, nestmateDeliveries: 25, avgFps: 60, low1Fps: 50, quality: 'high', renderWidth: 2560, renderHeight: 1440, ticksKilled: 2, ticksKilledWithHelp: 1, deaths: 3, deathsFirst600S: 1 });

it('starts with the defaults and the system motion preference', () => { expect(new Save(mem()).settings).toEqual(D); expect(new Save(null, true).settings.reducedMotion).toBe(true); });
it('keeps settings between visits', () => { const m = mem(), s = { ...D, quality: 'low', volume: 0, music: 25, muted: true } as const; new Save(m).settings = s; expect(new Save(m).settings).toEqual(s); });
it('replaces only the fields that are wrong', () => { expect(new Save(mem({ 'ant.settings': wrap({ quality: 'ultra', sensitivity: 9, invertY: 'x', volume: 20 }) })).settings).toEqual({ ...D, volume: 20 }); });
it.each([[{ music: 101 }], [{ music: -1 }], [{ music: '40' }], [{ music: null }], [{ muted: 'yes' }], [{ muted: 1 }]])('checks music and mute like the rest: %j', (bad) => { expect(new Save(mem({ 'ant.settings': wrap({ volume: 20, sensitivity: 2, ...bad }) })).settings).toEqual({ ...D, volume: 20, sensitivity: 2 }); });
it('takes settings from before there was music, and the ends of its range', () => { const old = { quality: 'low', sensitivity: 2, invertY: true, volume: 30, reducedMotion: true, autoCamera: false }; expect(new Save(mem({ 'ant.settings': wrap(old) })).settings).toEqual({ ...old, music: 60, muted: false }); for (const music of [0, 100]) expect(new Save(mem({ 'ant.settings': wrap({ music }) })).settings.music).toBe(music); });
it.each(['{', '5', 'null', wrap({ volume: 3 }, 9), wrap([1])])('ignores unreadable data %s', (t) => { expect(new Save(mem({ 'ant.settings': t, 'ant.runs': t, 'ant.hints': t, 'ant.firstRun': t })).settings).toEqual(D); });
it('goes on for the session when storage fails', () => {
  const bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } }, s = new Save(bad);
  expect(s.settings).toEqual(D); s.settings = { ...D, volume: 5, quality: 'low', music: 10, muted: true }; expect(s.settings).toMatchObject({ volume: 5, music: 10, muted: true });
});
it('keeps the last 20 runs', () => { const m = mem(), s = new Save(m); for (let i = 1; i <= 25; i++) s.addRun(run(i)); expect(new Save(m).runs.map((r) => r.durationS)).toEqual(Array.from({ length: 20 }, (_, i) => i + 6)); });
it('repairs damaged records', () => { const s = new Save(mem({ 'ant.runs': wrap([{ result: 'lost', reason: 'dusk', firstPlayerDeliveryS: -1 }, 3, {}]) })); expect(s.runs).toHaveLength(2); expect(s.runs[0]).toMatchObject({ result: 'lost', reason: 'dusk', firstPlayerDeliveryS: null, avgFps: null }); expect(s.runs[1].result).toBe('abandoned'); });
it('stores the first run apart from the others', () => { const m = mem(), s = new Save(m); expect(s.firstRun).toBeNull(); s.firstRun = run(1); s.addRun(run(2)); expect(new Save(m).firstRun?.durationS).toBe(1); });
it('stores finished hints', () => { const m = mem(); new Save(m).hintsDone = ['move']; expect(new Save(m).hintsDone).toEqual(['move']); expect(new Save(mem()).hintsDone).toEqual([]); });

it('reads records from before the colony next to new ones, and leaves settings and hints alone', () => {
  const kept = new Map<string, string>([['ant.runs', JSON.stringify({ version: 1, data: [{ result: 'won', reason: null, durationS: 500 }, { result: 'lost', reason: 'dusk' }, { result: 'ended', deaths: 41, ticksKilled: 3 }] })], ['ant.hints', JSON.stringify({ version: 1, data: ['move'] })]]);
  const s = new Save({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } });
  expect(s.runs.map((r) => [r.result, r.reason, r.deaths, r.ticksKilled])).toEqual([['won', null, null, null], ['lost', 'dusk', null, null], ['ended', null, 41, 3]]);
  s.addRun(s.runs[2]); expect(s.runs).toHaveLength(4); expect(s.runs[0].result).toBe('won'); expect(s.hintsDone).toEqual(['move']);
});
