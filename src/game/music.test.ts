import { describe, expect, it } from 'vitest';
import { AHEAD, FIRST, GAP, Music, PLAYS, PULSE, RESTS, rough, STYLES, type Mood, type Tone } from './music';

/** All tones up to a time, asked for in steps of the given lengths, one after the other. */
const play = (m: Music, until: number, mood: Mood | ((t: number) => Mood) = 'calm', cuts: readonly number[] = [0.1], from = 0): Tone[] => {
  const all: Tone[] = [];
  for (let t = from, i = 0; t < until - 1e-9; i++) { t = Math.min(until, t + cuts[i % cuts.length]); all.push(...m.until(t, typeof mood === 'string' ? mood : mood(t)).map((x) => ({ ...x }))); }
  return all;
};
/** Playing parts: tones with less than a minute of silence between them. */
const parts = (all: readonly Tone[]) => { const out: { from: number; until: number; tones: Tone[] }[] = []; for (const t of all) { const p = out.at(-1); if (p && t.at < p.until + RESTS[0] - 1) { p.tones.push(t); p.until = Math.max(p.until, t.at + t.length); } else out.push({ from: t.at, until: t.at + t.length, tones: [t] }); } return out; };
const MINUTES = 60, QUIET = ['calm', 'home'] as const;

describe.each(QUIET)('music, %s', (mood) => {
  const all = play(new Music(7), 20 * MINUTES, mood), chords = STYLES[mood].chords.flat();
  it('is the same for the same seed, however it is asked for', () => {
    for (const cuts of [[0.1], [1], [0.017, 0.3, 0.05, 0.99]]) expect(play(new Music(7), 6 * MINUTES, mood, cuts)).toEqual(all.filter((t) => t.at < 6 * MINUTES));
    expect(play(new Music(8), 2 * MINUTES, mood)).not.toEqual(all.filter((t) => t.at < 2 * MINUTES));
  });
  it('plays 60 to 90 s and rests 60 to 150 s', () => {
    // The last one may be cut off by the end of the test.
    const whole = parts(all).slice(0, -1); expect(whole.length).toBeGreaterThanOrEqual(5); expect(whole[0].from).toBeCloseTo(FIRST);
    whole.forEach((p, i) => { expect(p.until - p.from).toBeGreaterThanOrEqual(PLAYS[0] - 1e-6); expect(p.until - p.from).toBeLessThanOrEqual(PLAYS[1] + 1e-6); if (i) { const rest = p.from - whole[i - 1].until; expect(rest).toBeGreaterThanOrEqual(RESTS[0] - 1e-6); expect(rest).toBeLessThanOrEqual(RESTS[1] + 1e-6); } });
  });
  it('has only notes of a pentatonic scale, in order, softly', () => {
    const scale = mood === 'calm' ? [0, 2, 4, 7, 9] : [0, 2, 5, 7, 9]; expect(new Set(all.map((t) => t.note % 12))).toEqual(new Set(scale));
    all.forEach((t, i) => { expect(t.mood).toBe(mood); expect(t.rise).toBeGreaterThanOrEqual(0.1); expect(t.level).toBeLessThanOrEqual(0.2); expect(t.rise + t.hold).toBeLessThan(t.length); expect(Math.abs(t.pan)).toBeLessThanOrEqual(0.35); if (i) expect(t.at).toBeGreaterThanOrEqual(all[i - 1].at); });
  });
  it('never sounds harsh: no half tones, no close low notes, no tone beside one of its chord', () => {
    const pad = (t: Tone) => t.rise > 1 && chords.includes(t.note);
    for (const seed of [7, 21, 99]) { const tones = play(new Music(seed), 10 * MINUTES, mood); for (const [i, a] of tones.entries()) for (const b of tones.slice(i + 1, i + 25)) if (b.at < a.at + a.length) { const d = Math.abs(a.note - b.note); expect(rough(a.note, b.note)).toBe(false); expect(d % 12).not.toBe(1); expect(d % 12).not.toBe(11); expect(d % 12).not.toBe(6); if (pad(a) !== pad(b)) expect([1, 2]).not.toContain(d); } }
  });
  it('does not repeat itself: no two parts in 20 minutes begin with the same 16 tones', () => { const begins = parts(all).map((p) => p.tones.slice(0, 16).map((t) => t.note).join()); expect(new Set(begins).size).toBe(begins.length); });
  it('is sparse', () => { for (const p of parts(all).slice(0, -1)) expect(p.tones.length / ((p.until - p.from) / 60)).toBeLessThan(40); });
});
it('is slower and lower in the nest', () => { const mean = (m: Mood) => { const t = play(new Music(3), 15 * MINUTES, m); return { note: t.reduce((s, x) => s + x.note, 0) / t.length, each: t.length }; }; const [calm, home] = [mean('calm'), mean('home')]; expect(home.note).toBeLessThan(calm.note - 3); expect(home.each).toBeLessThan(calm.each); });

describe('the clock of the music', () => {
  it('may stand still, and gives nothing twice', () => { const m = new Music(1), all = play(m, 10); expect(all.length).toBeGreaterThan(3); expect(m.until(10, 'calm')).toHaveLength(0); expect(m.until(9, 'danger')).toHaveLength(0); expect(m.drops).toBe(false); expect([...all, ...play(m, 60, 'calm', [0.1], 10)]).toEqual(play(new Music(1), 60)); });
  it('leaves out what was missed after a gap, and keeps to the plan', () => {
    const whole = play(new Music(1), 60), m = new Music(1); play(m, 10); const at = 10 + GAP + 20, first = m.until(at, 'calm').map((t) => ({ ...t })); expect([...first, ...play(m, 60, 'calm', [0.1], at)]).toEqual(whole.filter((t) => t.at >= at - AHEAD));
    // Over a whole rest as well.
    const far = new Music(1), long = play(new Music(1), 15 * MINUTES); play(far, 5); far.until(500, 'calm'); expect(play(far, 15 * MINUTES, 'calm', [0.1], 500)).toEqual(long.filter((t) => t.at >= 500));
  });
});

describe('danger', () => {
  /** A playing part of the plan, and the rest after it. */
  const plan = parts(play(new Music(5), 10 * MINUTES)), play1 = plan[1], rest = plan[1].until;
  it.each([['in a playing part', play1.from + 20], ['in a rest', rest + 20]])('%s: only a low pulse, at once; afterwards the same plan as without it', (_, at) => {
    const whole = play(new Music(5), 10 * MINUTES), till = at + 8, all = play(new Music(5), 10 * MINUTES, (t) => (t > at && t <= till ? 'danger' : 'calm')), pulse = all.filter((t) => t.mood === 'danger');
    expect(pulse[0].at - at).toBeLessThan(0.11); expect(pulse).toHaveLength(Math.ceil(8 / PULSE.every)); expect(Math.max(...pulse.map((t) => t.note))).toBeLessThan(50); pulse.slice(1).forEach((t, i) => { expect(t.at - pulse[i].at).toBeCloseTo(PULSE.every); });
    // Whatever began in those seconds is missing, and nothing else.
    expect(all.filter((t) => t.mood === 'calm')).toEqual(whole.filter((t) => t.at <= at - 0.1 || t.at >= till + 0.1 || all.some((a) => a.at === t.at && a.mood === 'calm')));
    expect(all.some((t) => t.mood === 'calm' && t.at > at + 0.1 && t.at < till - 0.1)).toBe(false);
    const back = all.find((t) => t.mood === 'calm' && t.at > till)!; expect(whole).toContainEqual(back); expect(back).toEqual(whole.find((t) => t.at >= till - 1e-6));
  });
  it('drops what was given but has not begun, once, and only when it begins', () => { const m = new Music(5), said: [Mood, boolean][] = []; let t = 0; for (const mood of ['calm', 'danger', 'danger', 'home', 'danger', 'calm'] as const) { m.until(t += 0.1, mood); said.push([mood, m.drops]); } expect(said).toEqual([['calm', false], ['danger', true], ['danger', false], ['home', false], ['danger', true], ['calm', false]]); });
  it('changes its note now and then, and is no loop', () => { const all = play(new Music(2), 90, 'danger'), notes = all.map((t) => t.note), rows: number[] = []; notes.forEach((n, i) => { if (n === notes[i - 1]) rows[rows.length - 1]++; else rows.push(1); }); expect(new Set(notes)).toEqual(new Set(PULSE.notes)); for (const n of rows.slice(0, -1)) { expect(n).toBeGreaterThanOrEqual(PULSE.row[0]); expect(n).toBeLessThanOrEqual(PULSE.row[1]); } expect(new Set(rows.slice(0, -1)).size).toBeGreaterThan(1); });
  it('that comes back at once goes on in its pace', () => { const m = new Music(2), a = play(m, 5, 'danger'), c = play(m, 5.2, 'calm', [0.1], 5), b = play(m, 9, 'danger', [0.1], 5.2); expect(c.every((t) => t.mood === 'calm')).toBe(true); expect(b[0].at - a.at(-1)!.at).toBeGreaterThanOrEqual(PULSE.every - 1e-6); });
});

it('goes from outside into the nest within one plan', () => { const all = play(new Music(4), 50, (t) => (t < 25 ? 'calm' : 'home')); expect(all.filter((t) => t.mood === 'calm')).toEqual(play(new Music(4), 50).filter((t) => t.at < 24.9)); expect(all.filter((t) => t.mood === 'home')).toEqual(play(new Music(4), 50, 'home').filter((t) => t.at >= 24.9)); });
