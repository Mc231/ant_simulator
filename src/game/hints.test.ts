import { expect, it } from 'vitest';
import { Hints, TickHint } from './hints';
const p = { walked: 0, carrying: false, deposits: 0, deliveries: 0 };
it('shows the hints one by one and stores each finished one', () => {
  let saved: string[] = []; const h = new Hints([], (d) => { saved = d; });
  expect(h.update({ ...p, carrying: true })).toBe('move'); expect(h.update({ ...p, walked: 5 })).toBe('berry'); expect(saved).toEqual(['move']);
  expect(h.update({ ...p, carrying: true })).toBe('scent'); expect(h.update({ ...p, deposits: 9 })).toBe('scent'); expect(h.update({ ...p, deposits: 10 })).toBe('deliver');
  expect(h.update({ ...p, deliveries: 1 })).toBeNull(); expect(h.update(p)).toBeNull(); expect(new Hints(saved, () => undefined).current).toBeNull();
});
it('shows the tick hint once ever, for 20 s or until one dies', () => {
  let saved: string[] = []; const make = (done: string[]) => new TickHint(done, (d) => { saved = d; }), h = make(['move']);
  h.update(1, false, false); expect(h.showing).toBe(false); h.update(1, true, false); expect(h.showing).toBe(true); for (let i = 0; i < 18; i++) h.update(1, false, false); expect(h.showing).toBe(true); h.update(1, false, false); expect(h.showing).toBe(false); expect(saved).toEqual(['move', 'tick']); h.update(1, true, false); expect(h.showing).toBe(false);
  const k = make([]); k.update(1, true, false); k.update(1, true, true); expect(k.showing).toBe(false); const old = make(['tick']); old.update(1, true, false); expect(old.showing).toBe(false);
});
