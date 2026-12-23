import { expect, it } from 'vitest';
import { Health } from './health';
import { Store } from './store';

it('gives out the most plentiful kind first, fruit before seed before meat', () => {
  const s = new Store(); expect(s.total).toBe(5); expect(Array.from({ length: 6 }, () => s.take())).toEqual(['fruit', 'seed', 'fruit', 'seed', 'meat', null]);
});
it('shows the first 60 and takes the newest of a kind', () => { const s = new Store(); s.add('fruit'); for (let i = 0; i < 80; i++) s.add('seed'); expect(s.shown).toHaveLength(60); expect(s.shown[5]).toBe('fruit'); s.take(); expect(s.total).toBe(85); expect(s.shown).toHaveLength(60); });
it('takes one hit per enemy in 0.8 s', () => {
  const h = new Health(); expect(h.hit(5, 1)).toBe(true); expect(h.hit(5, 1)).toBe(false); expect(h.hit(5, 2)).toBe(true); for (let i = 0; i < 23; i++) h.step(false, false); expect(h.hit(5, 1)).toBe(false); h.step(false, false); expect(h.hit(5, 1)).toBe(true); expect(h.value).toBe(85);
});
it('heals up to 100 but never from 0', () => { const h = new Health(); h.step(true, false); expect(h.value).toBe(100); h.lose(150); expect(h.value).toBe(0); h.step(true, false); expect(h.dead).toBe(true); });
it('pays for an egg with 1 meat and 2 of fruit and seed, and keeps 2 units', () => {
  let s = new Store(); const left = () => ['fruit', 'seed', 'meat'].map((k) => s.count(k as 'fruit')); const fill = (f: number, d: number, m: number) => { s = new Store({ fruit: f, seed: d, meat: m }); };
  expect(s.payEgg()).toBe(true); expect(left()).toEqual([1, 1, 0]); expect(s.payEgg()).toBe(false);
  fill(2, 5, 1); s.payEgg(); expect(left()).toEqual([2, 3, 0]); fill(3, 2, 1); s.payEgg(); expect(left()).toEqual([1, 2, 0]);
  for (const [f, d, m] of [[2, 1, 1], [9, 9, 0], [1, 0, 9]]) { fill(f, d, m); expect(s.affords).toBe(false); expect(s.payEgg()).toBe(false); expect(left()).toEqual([f, d, m]); }
});
it('has no limit, and lays its pile as wanted as far as the counts allow', () => {
  const big = new Store({ fruit: 6000, seed: 1, meat: Number.MAX_SAFE_INTEGER }, ['meat', 'seed', 'seed', 'fruit']);
  expect(big.shown.slice(0, 5)).toEqual(['meat', 'seed', 'fruit', 'fruit', 'fruit']); expect(big.shown).toHaveLength(60); big.add('meat'); expect(big.count('meat')).toBe(Number.MAX_SAFE_INTEGER); expect(big.take()).toBe('meat'); expect(big.shown[0]).toBe('meat');
});
it('takes from beyond the pile first, and fills a gap on it from there', () => {
  const s = new Store({ fruit: 3, seed: 58, meat: 1 }, ['meat', 'fruit', 'seed']); expect(s.shown.filter((k) => k === 'seed')).toHaveLength(56);
  const before = [...s.shown]; for (let i = 0; i < 2; i++) { expect(s.take()).toBe('seed'); expect(s.shown).toEqual(before); } expect(s.take()).toBe('seed'); expect(s.shown).toHaveLength(59);
  const t = new Store({ fruit: 40, seed: 31, meat: 1 }, ['meat', ...Array(30).fill('fruit'), ...Array(29).fill('seed')]); t.payEgg(); expect(t.total).toBe(69); expect(t.shown).toHaveLength(60); expect(t.shown[0]).toBe('fruit'); expect(t.shown.at(-1)).toBe('fruit');
});
