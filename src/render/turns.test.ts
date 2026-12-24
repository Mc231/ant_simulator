import { expect, it } from 'vitest';
import { Turns } from './turns';

const settled = () => new Promise((f) => setTimeout(f));
it('lets no more pictures wait than it may', async () => { const t = new Turns(2), ends: (() => void)[] = [], done = () => new Promise<void>((f) => ends.push(f)); t.take(() => 0, done); expect(t.free).toBe(true); t.take(() => 0, done); expect(t.free).toBe(false); await settled(); ends[0](); await settled(); expect(t.free).toBe(true); });
it('gives the place back after an error in the picture, on the card, and in asking it (R4-7)', async () => {
  const t = new Turns(1), fails = () => { throw new Error('picture'); };
  for (let i = 0; i < 6; i++) { expect(t.free).toBe(true); expect(() => { t.take(fails, () => Promise.resolve()); }).toThrow('picture'); await settled(); t.take(() => 0, () => Promise.reject(new Error('card'))); await settled(); t.take(() => 0, fails as never); await settled(); }
  expect(t.free).toBe(true);
});
it('begins what is late as soon as a place is free, once, unless another picture took its place', async () => {
  const t = new Turns(1), ends: (() => void)[] = [], done = () => new Promise<void>((f) => ends.push(f)); let late = 0; const begin = () => { late++; t.take(() => 0, done); };
  t.take(() => 0, done); t.next(() => { late += 100; }); t.next(begin); await settled(); expect(late).toBe(0); ends[0](); await settled(); expect(late).toBe(1); expect(t.free).toBe(false);
  ends[1](); await settled(); expect(late).toBe(1); expect(t.free).toBe(true);
  t.next(begin); t.take(() => 0, done); await settled(); ends[2](); await settled(); expect(late).toBe(1);
});
