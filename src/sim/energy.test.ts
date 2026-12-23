import { expect, it } from 'vitest';
import { Energy } from './energy';
const run = (e: Energy, s: number, ...a: Parameters<Energy['step']>) => { for (let i = 0; i < s * 30; i++) e.step(...a); };

it.each([['idle', 0.15], ['walk', 0.25], ['sprint', 0.6]] as const)('drains while %s', (effort, rate) => {
  const e = new Energy(); run(e, 20, effort); expect(e.value).toBeCloseTo(100 - 20 * rate, 6);
});
it('gains 50 from a meal, up to 100', () => { const e = new Energy(); e.value = 20; e.eat(); expect(e.value).toBe(70); e.eat(); expect(e.value).toBe(100); });
it('is tired at 20 and stops at 0', () => {
  const e = new Energy(); e.value = 20.01; expect(e.tired).toBe(false); e.value = 20; expect(e.tired).toBe(true);
  run(e, 40, 'sprint'); expect(e.value).toBe(0);
});
