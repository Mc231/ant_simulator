import { describe, expect, it } from 'vitest';
import { Spider } from '../sim/spider';
import { vec } from '../sim/vec';
import { NEAR } from './readout';
import { nearestEnemy, Nose } from './senses';

type Around = Parameters<typeof nearestEnemy>[0];
const tick = (x: number, state: 'waiting' | 'crawling' | 'dead' = 'waiting', y = 4) => ({ state, open: state !== 'dead', position: vec(x, y, 0) });
const around = (more: Partial<Around> = {}, ...all: ReturnType<typeof tick>[]): Around => ({ inside: false, dying: 0, body: { position: vec(0, 0, 0) }, enemy: { all, attached: null }, boss: { open: false, position: vec(0, 0, 0) }, ...more });

describe('the smell of a tick in the grass (R4-11)', () => {
  const at = (nose: Nose, x: number) => nose.smellsTick(around({}, tick(x)));
  it('comes nearer than 5 and is lost only from 5.6 on, however high it hangs', () => { const n = new Nose(); expect([5.3, 5, 4.99, 5.3, 5.59, 5.6, 5.3, 4.9].map((x) => at(n, x))).toEqual([false, false, true, true, true, false, false, true]); });
  it('is not there in the nest, while dying, and of one that no longer waits', () => {
    const n = new Nose(); expect(at(n, 1)).toBe(true); expect(n.smellsTick(around({ inside: true }, tick(1)))).toBe(false); expect(at(n, 5.3)).toBe(false); expect(n.smellsTick(around({ dying: 3 }, tick(1)))).toBe(false); expect(n.smellsTick(around({}, tick(1, 'crawling')))).toBe(false); expect(n.smellsTick(around())).toBe(false); expect(n.smellsTick(around({}, tick(9), tick(2)))).toBe(true);
  });
});

describe('the nearest enemy', () => {
  it('is the nearest of those that are alive; one on the back is there', () => { expect(nearestEnemy(around({}, tick(9, 'waiting', 0), tick(3, 'crawling', 4), tick(1, 'dead')))).toBe(5); expect(nearestEnemy(around({ enemy: { all: [tick(9)], attached: {} } }))).toBe(0); expect(nearestEnemy(around())).toBe(Infinity); });
  it('is Longshadow only while it is awake and alive (R4-6)', () => {
    const boss = new Spider({ x: 0, z: 0 }, { soil: () => 0, blocked: () => false }), of = () => nearestEnemy(around({ boss, body: { position: boss.position } })); expect(of()).toBe(Infinity); boss.wake(); expect(of()).toBeLessThan(NEAR); Object.assign(boss, { health: 1, state: 'held' }); boss.gnawed(5); expect(boss.dead).toBe(true); expect(boss.awake).toBe(true); expect(of()).toBe(Infinity);
  });
});
