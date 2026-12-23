import { describe, expect, it } from 'vitest';
import { cellOf } from '../sim/config';
import { FlatBody, OPEN } from '../sim/fixtures';
import { FixedClock } from './clock';
import { NO_INPUT, Run, type PlayerInput } from './run';

const make = (x = 0, z = 0) => new Run({ seed: 1, body: new FlatBody(x, z), layout: OPEN });
const go = (x: number, z = 0, more: Partial<PlayerInput> = {}): PlayerInput => ({ ...NO_INPUT, move: { x, y: 0, z }, ...more });
const ticks = (r: Run, n: number, i: PlayerInput = NO_INPUT) => { for (let k = 0; k < n; k++) r.tick(i); };

describe('result', () => {
  it('is lost at dusk after 18,000 ticks and then stands still', () => {
    const r = make(); ticks(r, 17999); expect(r.result).toBeNull(); r.tick(NO_INPUT);
    expect([r.result, r.reason, r.seconds]).toEqual(['lost', 'dusk', expect.closeTo(600)]); expect(r.events).toContain('lost');
    r.tick(NO_INPUT); expect(r.ticks).toBe(18000); expect(r.events).toEqual([]);
  });
  it('is won the moment the store is full, even with both losses on the same tick', () => {
    const r = make(50); r.ticks = 17999; r.energy.value = 0.001; r.playerDeliveries = 30; r.tick(NO_INPUT); expect([r.result, r.reason]).toEqual(['won', null]);
  });
  it('names exhaustion before dusk', () => {
    const r = make(50); r.ticks = 17999; r.energy.value = 0.001; r.tick(NO_INPUT); expect([r.result, r.reason]).toEqual(['lost', 'exhaustion']);
  });
  it('spares an ant that reaches the nest on its last tick', () => {
    const r = make(4.1); r.energy.value = 0.001; r.tick(go(-1)); expect(r.result).toBeNull(); expect(r.energy.value).toBeGreaterThan(0.3);
  });
});

describe('player', () => {
  it('bites, carries more slowly and delivers in the nest', () => {
    const r = make(19); ticks(r, 30, { ...NO_INPUT, bite: true }); expect(r.events).toEqual(['bite']);
    r.tick(go(-1)); expect(r.body.speed).toBeCloseTo(3.5); r.tick(go(-1, 0, { sprint: true })); expect(r.body.speed).toBeCloseTo(6.3);
    for (let i = 0; i < 3000 && !r.playerDeliveries; i++) r.tick(go(-1));
    expect(r.events).toContain('deliver'); expect(r.inNest).toBe(true); expect(r.store).toBe(1); expect(r.firstPlayerDeliveryS).toBeCloseTo(r.seconds);
  });
  it('drops and picks up', () => {
    const r = make(19); ticks(r, 30, { ...NO_INPUT, bite: true }); r.tick({ ...NO_INPUT, drop: true }); expect(r.events).toEqual(['drop']);
    r.tick({ ...NO_INPUT, bite: true }); expect(r.events).toEqual(['pickup']);
  });
  it('cannot sprint when tired', () => {
    const r = make(50); r.energy.value = 20; r.tick(go(1, 0, { sprint: true })); expect(r.body.speed).toBe(5);
  });
  it('lays scent on the ground below, also from a raised place', () => {
    const r = make(50.5, 0.5); r.body.position.y = 7; r.tick({ ...NO_INPUT, scent: true }); expect(r.playerDeposits).toBe(1); expect(r.scent.cells[cellOf(50.5, 0.5)]).toBeGreaterThan(0.55);
    r.tick(NO_INPUT); r.tick({ ...NO_INPUT, scent: true }); expect(r.playerDeposits).toBe(2);
  });
  it('calls nestmates, who report their deliveries', () => {
    const r = make(19, 0.5); ticks(r, 30, { ...NO_INPUT, bite: true }); for (let i = 0; i < 3000 && !r.playerDeliveries; i++) r.tick(go(-1, 0, { scent: true }));
    let seen = false; for (let i = 0; i < 3000 && !seen; i++) { r.tick(NO_INPUT); seen = r.events.includes('nestmate-deliver'); }
    expect(seen).toBe(true); expect(r.store).toBe(r.playerDeliveries + r.colony.deliveries);
  });
});

describe('clock', () => {
  it('runs 30 ticks a second at 60 fps', () => { const c = new FixedClock(); let n = 0; for (let i = 0; i < 60; i++) n += c.advance(1 / 60); expect(n).toBe(30); });
  it('slows down below 6 fps instead of piling up time', () => {
    const c = new FixedClock(); let n = 0; for (let i = 0; i < 5; i++) n += c.advance(0.2); expect(n).toBe(25); expect(c.alpha).toBe(0); expect(c.advance(1 / 30)).toBe(1);
  });
  it('gives the position between ticks and forgets it on pause', () => { const c = new FixedClock(); c.advance(1 / 60); expect(c.alpha).toBeCloseTo(0.5); c.clear(); expect(c.alpha).toBe(0); });
});

it('has a fingerprint that depends on the seed and the inputs', () => {
  const play = (seed: number, input: PlayerInput) => { const r = new Run({ seed, body: new FlatBody(), layout: OPEN }); ticks(r, 60, input); return r.hash(); };
  expect(play(1, NO_INPUT)).toBe(play(1, NO_INPUT)); expect(play(2, NO_INPUT)).not.toBe(play(1, NO_INPUT)); expect(play(1, go(1))).not.toBe(play(1, NO_INPUT));
});
