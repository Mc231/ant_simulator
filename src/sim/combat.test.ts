import { describe, expect, it } from 'vitest';
import { Combat, headOf, targetOf } from './combat';
import { grass } from './fixtures';
import { Food } from './food';
import { Tick, type TickState } from './tick';
import { UP, vec } from './vec';

const X = vec(1, 0, 0), HEAD = vec(0, 0.1, 0), free = () => true;
/** A tick on the ground that turns its back to whoever looks along +x. */
const tick = (id: number, x: number, z = 0, state: TickState = 'crawling', heading = X) => { const t = new Tick(id, grass(50, 50), { soil: () => 0, blocked: () => false }, new Food([])); Object.assign(t, { state, position: vec(x, 0.1, z), heading, up: UP }); return t; };
const bites = (c: Combat, n: number, held: boolean, all: Tick[], clear = free) => { for (let i = 0; i < n; i++) c.stepBite(held, all, HEAD, X, clear); };

describe('target', () => {
  it('is the nearest within 1 and 60° with a free line; the lower id of two', () => {
    const at = (...t: Tick[]) => targetOf(t, HEAD, X, free)?.id; expect(at(tick(1, 0.9), tick(2, 0.5))).toBe(2); expect(at(tick(1, 1.01))).toBeUndefined(); expect(at(tick(1, 0.5), tick(2, 0.5))).toBe(1);
    expect(at(tick(1, 0.3, 0.5))).toBe(1); expect(at(tick(1, 0.2, 0.5))).toBeUndefined(); expect(at(tick(1, 0.5, 0, 'attached'), tick(2, 0.5, 0, 'dead'))).toBeUndefined(); expect(targetOf([tick(1, 0.5)], HEAD, X, () => false)).toBeNull(); expect(at(tick(1, 0))).toBe(1);
  });
  it('is measured from the head', () => { expect(headOf(vec(1, 2, 3), X)).toEqual(vec(1.4, 2, 3)); });
});
describe('bite', () => {
  it('lands 8 ticks after it began and comes again after 14', () => { const c = new Combat(), t = tick(1, 0.5); bites(c, 8, true, [t]); expect(t.health).toBe(40); expect(c.biting).toBe(true); bites(c, 1, true, [t]); expect(t.health).toBe(32); expect(c.struck).toBe('soft'); bites(c, 13, true, [t]); expect(t.health).toBe(32); expect(c.struck).toBeNull(); bites(c, 1, true, [t]); expect(t.health).toBe(24); });
  it('goes on when the key is let go, misses who has left, and stops when cancelled', () => {
    const c = new Combat(), t = tick(1, 0.5); bites(c, 1, true, [t]); bites(c, 8, false, [t]); expect(t.health).toBe(32); bites(c, 20, false, [t]); expect(c.busy).toBe(false);
    bites(c, 1, true, [t]); t.position = vec(3, 0.1, 0); bites(c, 8, true, [t]); expect(t.health).toBe(32); expect(c.struck).toBeNull(); const d = new Combat(), u = tick(1, 0.5); bites(d, 3, true, [u]); d.cancel(); bites(d, 20, false, [u]); expect(u.health).toBe(40);
  });
  it('does little to armour', () => { const c = new Combat(), t = tick(1, 0.5, 0, 'crawling', vec(-1, 0, 0)); bites(c, 9, true, [t]); expect(t.health).toBe(39); expect(c.struck).toBe('armour'); });
  it('does not start without a target', () => { const c = new Combat(); bites(c, 3, true, []); expect(c.busy).toBe(false); });
});
describe('acid', () => {
  const spray = (c: Combat, all: Tick[], pressed = true, inside = false, clear = free) => c.stepAcid(pressed, inside, all, HEAD, X, clear);
  it('hits all within 4 and 12°, armour or not', () => { const front = vec(-1, 0, 0), all = [tick(1, 1, 0, 'crawling', front), tick(2, 3.9), tick(3, 4.1), tick(4, 2, 0.6), tick(5, 2, 0, 'attached')]; expect(spray(new Combat(), all)).toBe(true); expect(all.map((t) => t.health)).toEqual([28, 28, 40, 40, 40]); expect(all[0].state).toBe('flipped'); const t = tick(1, 1); spray(new Combat(), [t], true, false, () => false); expect(t.health).toBe(40); });
  it('needs half a second and one of three sprays', () => { const c = new Combat(); expect(spray(c, [])).toBe(true); for (let i = 0; i < 14; i++) expect(spray(c, [])).toBe(false); expect(spray(c, [])).toBe(true); for (let i = 0; i < 20; i++) spray(c, [], false); expect(spray(c, [])).toBe(true); for (let i = 0; i < 20; i++) spray(c, [], false); expect(c.sprays).toBe(0); expect(spray(c, [])).toBe(false); });
  it('fills one spray in 12 s, in 2 s inside, up to three', () => { const c = new Combat(); spray(c, []); for (let i = 0; i < 359; i++) spray(c, [], false); expect(c.sprays).toBe(2); spray(c, [], false); expect(c.sprays).toBe(3); spray(c, []); for (let i = 0; i < 60; i++) spray(c, [], false, true); expect(c.sprays).toBe(3); for (let i = 0; i < 900; i++) spray(c, [], false, true); expect(c.sprays).toBe(3); });
});
