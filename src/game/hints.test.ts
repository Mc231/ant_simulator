import { expect, it } from 'vitest';
import { HINTED, Hints, TickHint, type Progress } from './hints';
const p: Progress = { walked: 0, food: false, dots: 0, mouse: false, seen: true };
const make = (done: string[] = []) => { const saved: string[] = [], h = new Hints(done, (d) => { saved.push(...d); }); return { h, saved }; };
it('shows a new player all four, one after the other, and stores what is learned (U1)', () => {
  const { h, saved } = make(); h.refused(); expect(h.step(1, p)).toBe('mouse'); expect(h.step(0, { ...p, mouse: true })).toBe('move'); expect(h.step(1, { ...p, walked: 4.9 })).toBe('move'); expect(saved).toEqual([]);
  expect(h.step(4, { ...p, walked: 0.1 })).toBe('menu'); expect(saved).toEqual(['move']); expect(h.step(1, { ...p, food: true })).toBe('scent'); expect(h.step(1, p)).toBe('menu'); expect(h.step(1, { ...p, food: true, dots: 9 })).toBe('scent'); expect(h.step(1, { ...p, food: true, dots: 10 })).toBe('menu'); expect(saved).toEqual(['move', 'scent']);
  // It has stood there for 6 s in all.
  expect(h.step(3.9, p)).toBe('menu'); expect(h.step(1, p)).toBe('menu'); expect(h.step(1, p)).toBeNull(); expect(h.step(1, { ...p, food: true })).toBeNull(); expect(saved).toEqual(['move', 'scent']);
});
it('asks for the click for 10 s, and anew each time', () => { const { h } = make(['move', 'scent']); h.step(HINTED, p); for (let k = 0; k < 2; k++) { h.refused(); for (let i = 0; i < HINTED; i++) expect(h.step(1, p)).toBe('mouse'); expect(h.step(1, p)).toBeNull(); } });
it('counts no time in which it cannot be seen', () => { const { h } = make(['move']); h.refused(); for (let i = 0; i < 99; i++) expect(h.step(1, { ...p, seen: false })).toBeNull(); expect(h.step(1, p)).toBe('mouse'); h.step(0, { ...p, mouse: true, seen: false }); expect(h.step(1, p)).toBe('menu'); });
it('comes back with what was not learned yet', () => { expect(make(['move', 'saved', 'tick']).h.step(1, { ...p, food: true })).toBe('scent'); expect(make(['move', 'scent']).h.step(1, { ...p, food: true })).toBe('menu'); });
it('shows the tick hint once ever, for 20 s or until one dies', () => {
  let saved: string[] = []; const make = (done: string[]) => new TickHint(done, (d) => { saved = d; }), h = make(['move']);
  h.update(1, false, false, true); expect(h.showing).toBe(false); h.update(1, true, false, true); expect(h.showing).toBe(true); for (let i = 0; i < 18; i++) h.update(1, false, false, true); expect(h.showing).toBe(true); h.update(1, false, false, true); expect(h.showing).toBe(false); expect(saved).toEqual(['move', 'tick']); h.update(1, true, false, true); expect(h.showing).toBe(false);
  const k = make([]); k.update(1, true, false, true); k.update(1, true, true, true); expect(k.showing).toBe(false); const old = make(['tick']); old.update(1, true, false, true); expect(old.showing).toBe(false);
});
it('counts for the tick hint only the time in which it can be read (R4-8)', () => {
  let saved: string[] = []; const h = new TickHint([], (d) => { saved = d; }); h.update(1, true, false, false); for (let i = 0; i < 60; i++) h.update(1, false, false, false); expect(h.showing).toBe(true); expect(saved).toEqual([]);
  for (let i = 0; i < 19; i++) h.update(1, false, false, true); expect(h.showing).toBe(true); h.update(1, false, false, true); expect(h.showing).toBe(false); expect(saved).toEqual(['tick']);
});
it('tells once where the choice of the goal is: for 10 s, or until the key was pressed (W5)', () => {
  const q = { ...p, leads: true }, { h, saved } = make(['move', 'scent']); expect(h.step(1, p)).toBe('menu'); for (let i = 0; i < 9; i++) expect(h.step(1, q)).toBe('goal'); expect(h.step(5, { ...q, seen: false })).toBeNull(); expect(h.step(0, { ...q, food: true })).toBe('goal'); expect(saved).toEqual([]); expect(h.step(1, q)).toBe('goal'); expect(saved).toEqual(['goal']); expect(h.step(1, q)).toBe('menu');
  const k = make(['move', 'scent']); k.h.step(1, { ...p, chose: true, seen: false }); expect(k.saved).toEqual(['goal']); expect(k.h.step(1, q)).toBe('menu'); expect(make(['move', 'scent', 'goal']).h.step(1, q)).toBe('menu'); expect(make(['move']).h.step(1, { ...q, food: true })).toBe('scent');
});
