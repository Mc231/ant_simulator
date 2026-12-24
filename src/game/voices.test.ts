import { describe, expect, it } from 'vitest';
import type { CueId } from './cues';
import { HANDOVER, VOICES, Voices } from './voices';

/** Fills places: first unprotected ones with rising levels, then protected ones. */
const filled = (open: number, kept: number, first = 0.1) => {
  const v = new Voices(); for (let i = 0; i < Math.max(open, 0); i++) expect(v.ask('bite', first + i * 0.01, 9, 0)).toMatchObject({ replaces: false });
  for (let i = 0; i < kept; i++) expect(v.ask('alarm', 1, 9, 0)).toMatchObject({ replaces: false });
  expect(v.busy(0)).toBe(open + kept); return v;
};
const ask = (v: Voices, id: CueId, level: number, now = 1, seconds = 9) => { const t = v.ask(id, level, seconds, now); expect(v.busy(now)).toBeLessThanOrEqual(VOICES); return t; };

describe('a free place', () => {
  it('goes to anybody at once', () => { expect(ask(filled(3, 0), 'step', 0.01)).toEqual({ place: 3, from: 1, replaces: false }); });
  it('is given again when the sound in it is over', () => { const v = new Voices(); v.ask('bite', 1, 0.5, 0); v.ask('bite', 1, 5, 0); expect(ask(v, 'bite', 1, 0.6)).toMatchObject({ place: 0, replaces: false }); expect(v.busy(0.6)).toBe(2); });
  it('is kept for the protected: 20 + 0, 20 + 3', () => { for (const k of [0, 3]) { const v = filled(20, k); expect(ask(v, 'step', 0.05)).toBeNull(); expect(ask(v, 'die', 0.05)).toMatchObject({ place: 20 + k, replaces: false }); } });
  it('is not kept for them once they fill theirs: 19 + 4', () => { expect(ask(filled(19, 4), 'step', 0.01)).toMatchObject({ place: 23, replaces: false }); });
});

describe('without a free place', () => {
  it.each([[20, 4], [19, 5], [20, 0]])('an unprotected one takes that of the quietest unprotected if it is louder: %d + %d', (open, kept) => {
    const v = filled(open, kept); expect(ask(v, 'step', 0.05)).toBeNull(); expect(ask(v, 'step', 0.1)).toBeNull();
    expect(ask(v, 'step', 0.5)).toEqual({ place: 0, from: 1 + HANDOVER, replaces: true }); expect(v.busy(1)).toBe(open + kept);
  });
  it('of two as quiet as each other the older goes', () => { const v = new Voices(); v.ask('bite', 0.2, 0.5, 0); for (let i = 1; i < 20; i++) v.ask('bite', i === 7 ? 0.1 : 0.3, 9, 0); expect(ask(v, 'bite', 0.1, 0.6)).toMatchObject({ place: 0, replaces: false }); expect(ask(v, 'bite', 0.2)).toMatchObject({ place: 7 }); });
  it.each([[20, 4], [19, 5]])('a protected one takes that of the quietest unprotected, however quiet it is: %d + %d', (open, kept) => { expect(ask(filled(open, kept), 'ended', 0.01)).toMatchObject({ place: 0, replaces: true }); });
  it('0 + 24: a protected one takes that of the oldest, an unprotected one is left out', () => { const v = filled(0, 24); expect(ask(v, 'bite', 9)).toBeNull(); expect(ask(v, 'alarm', 0.1)).toMatchObject({ place: 0, replaces: true }); expect(ask(v, 'alarm', 0.1, 1.1)).toMatchObject({ place: 1 }); });
});

describe('while one takes the place of another', () => {
  it('that place cannot be taken again, and the next quietest is looked for', () => {
    const v = filled(20, 4); expect(ask(v, 'bite', 0.105)).toMatchObject({ place: 0 }); expect(ask(v, 'bite', 0.5)).toMatchObject({ place: 1 }); expect(ask(v, 'bite', 0.5)).toMatchObject({ place: 2 });
    expect(ask(v, 'bite', 0.5, 1 + HANDOVER)).toMatchObject({ place: 0 });
  });
  it('whoever finds nothing left is left out, protected or not', () => { const v = filled(0, 24); for (let i = 0; i < 24; i++) expect(ask(v, 'die', 1)).toMatchObject({ place: i }); expect(ask(v, 'die', 1)).toBeNull(); expect(ask(v, 'bite', 1)).toBeNull(); expect(ask(v, 'die', 1, 1.1)).not.toBeNull(); });
});

it('never has more than 24, and frees the place of a sound that is ended early once it has faded', () => {
  const v = new Voices(); for (let i = 0; i < 200; i++) ask(v, (['step', 'bite', 'alarm', 'die'] as const)[i % 4], (i * 7 % 10) / 10, i / 100, 2);
  const w = filled(20, 4); w.end(5, 1, 0.2); expect(w.busy(1.1)).toBe(24); expect(w.busy(1.3)).toBe(23); expect(ask(w, 'bite', 0.01, 1.3)).toMatchObject({ place: 5, replaces: false }); w.end(5, 1, 20); w.end(6, 1, 0); expect(w.busy(1.3)).toBe(23); new Voices().end(3, 0, 1);
});
