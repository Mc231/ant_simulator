import { expect, it } from 'vitest';
import { Hints } from './hints';
const p = { walked: 0, carrying: false, deposits: 0, deliveries: 0 };
it('shows the hints one by one and stores each finished one', () => {
  let saved: string[] = []; const h = new Hints([], (d) => { saved = d; });
  expect(h.update({ ...p, carrying: true })).toBe('move'); expect(h.update({ ...p, walked: 5 })).toBe('berry'); expect(saved).toEqual(['move']);
  expect(h.update({ ...p, carrying: true })).toBe('scent'); expect(h.update({ ...p, deposits: 9 })).toBe('scent'); expect(h.update({ ...p, deposits: 10 })).toBe('deliver');
  expect(h.update({ ...p, deliveries: 1 })).toBeNull(); expect(h.update(p)).toBeNull(); expect(new Hints(saved, () => undefined).current).toBeNull();
});
