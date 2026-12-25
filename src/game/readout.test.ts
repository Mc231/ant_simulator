import { describe, expect, it } from 'vitest';
import { Hints } from './hints';
import { promptOf, queenGuides, Readout, type Asked, type Shown, type Snapshot } from './readout';

const none = { ticks: false, signs: false, below: false, queen: false, trail: false, helpers: false, way: false };
/** A grown colony, above ground, where nothing matters. */
const calm: Snapshot = { seconds: 900, inside: false, smells: false, dying: false, health: 100, energy: 100, hungry: 75, ants: 20, sprays: 3, tank: 3, enemy: Infinity, quest: 'a', nettle: { errand: 'with', hurt: false, waits: false, fights: false }, told: false, alert: null, advice: null, ridden: false, lurks: false, message: false, guides: none, talks: false, notice: false, prompt: false, walked: 0, carriesFood: false, dots: 0, mouse: true };
/** Long after it was seen for the first time, and with all hints done. */
const make = () => { const r = new Readout(new Hints(['move', 'scent'], () => undefined)); for (let i = 0; i < 12; i++) r.step(1, calm); return r; };
const look = (s: Partial<Snapshot>): Shown => make().step(0, { ...calm, ...s });
const parts = (s: Shown) => (['health', 'energy', 'acid', 'colony', 'companion'] as const).filter((k) => s[k]);

describe('what is shown when (U1)', () => {
  it('nothing while nothing matters', () => { expect(look({})).toEqual({ health: false, energy: false, acid: false, colony: false, companion: false, weak: false, faint: false, hungry: false, news: false, upper: null, lower: null, words: true, hint: null }); });
  it('the body at its limits', () => {
    expect(parts(look({ health: 99 }))).toEqual(['health']); expect([look({ health: 30 }).weak, look({ health: 29 }).weak]).toEqual([false, true]);
    expect(parts(look({ energy: 76 }))).toEqual([]); expect(parts(look({ energy: 75 }))).toEqual(['energy']); expect([look({ energy: 76 }).hungry, look({ energy: 75 }).hungry, look({ energy: 30 }).faint, look({ energy: 29 }).faint]).toEqual([false, true, false, true]);
    expect(parts(look({ sprays: 2 }))).toEqual(['acid']); expect(parts(look({ enemy: 6.01 }))).toEqual([]); expect(parts(look({ enemy: 6 }))).toEqual(['health', 'acid']);
  });
  it('the body in the first 60 s, all of it with F, the colony in the nest', () => {
    expect(parts(look({ seconds: 59.9 }))).toEqual(['health', 'energy', 'acid']); expect(parts(look({ seconds: 60 }))).toEqual([]);
    expect(parts(look({ smells: true }))).toEqual(['health', 'energy', 'acid', 'colony', 'companion']); expect(parts(look({ smells: true, nettle: { ...calm.nettle, errand: 'home' } }))).not.toContain('companion'); expect(parts(look({ inside: true }))).toEqual(['colony']);
  });
  it('the colony for 4 s after an ant more or less, but not at the first look', () => {
    for (const ants of [21, 19]) { const r = make(), s = { ...calm, ants }; expect(r.step(0, s).colony).toBe(true); expect(r.step(3.9, s).colony).toBe(true); expect(r.step(0.2, s).colony).toBe(false); }
    const r = make(); r.forget(); expect(r.step(0, { ...calm, ants: 1 }).colony).toBe(false); expect(new Readout(new Hints([], () => undefined)).step(0, calm).colony).toBe(false);
  });
  it('the quest as news for 4 s', () => { const r = make(), s = { ...calm, quest: 'b' }; expect(r.step(0, s).news).toBe(true); expect(r.step(3.9, s).news).toBe(true); expect(r.step(0.2, s).news).toBe(false); });
  it('Nettle when she is hurt, waits, fights, is down, or was told something', () => {
    for (const n of [{ hurt: true }, { waits: true }, { fights: true }, { errand: 'down' }]) expect(look({ nettle: { ...calm.nettle, ...n } }).companion).toBe(true);
    expect(look({ nettle: { errand: 'home', hurt: true, waits: true, fights: false } }).companion).toBe(false);
    const r = make(); expect(r.step(0, { ...calm, told: true }).companion).toBe(true); expect(r.step(3.9, calm).companion).toBe(true); expect(r.step(0.2, calm).companion).toBe(false);
  });
});

describe('one word at a time', () => {
  const guides = { ticks: true, signs: true, below: true, queen: true, trail: true, helpers: true, way: true };
  it('above, by rank', () => {
    const s: Partial<Snapshot> = { alert: 'lifts', ridden: true, advice: 'alone', lurks: true, message: true, guides };
    const order: string[] = [], drop = [{ alert: null }, { ridden: false }, { advice: null }, { lurks: false }, { message: false }]; let now = s; for (const d of drop) { order.push(look(now).upper!); now = { ...now, ...d }; } expect(order).toEqual(['alert', 'ridden', 'warns', 'lurks', 'message']);
    expect(look({ ...now, advice: 'behind' }).upper).toBe('advises'); expect(look({ ...now, advice: 'breathes', message: true }).upper).toBe('message');
    for (const g of ['ticks', 'signs', 'below', 'queen', 'trail', 'helpers', 'way'] as const) { expect(look(now).upper).toBe(g); now = { ...now, guides: { ...now.guides!, [g]: false } }; } expect(look(now).upper).toBeNull();
  });
  it('a guide comes back after a message, and danger as long as it holds', () => { const r = make(), g = { ...calm, guides: { ...none, queen: true } }; expect(['queen', 'message', 'queen', 'lurks', 'queen']).toEqual([g, { ...g, message: true }, g, { ...g, lurks: true, message: true }, g].map((s) => r.step(1, s).upper)); });
  it('while the queen waits: the way to her, only the trail to a chosen goal, nothing beside her', () => {
    const said = (waits: boolean, beside: boolean, chose: boolean) => look({ guides: { ...none, ...queenGuides({ waits, beside, chose }) } }).upper;
    expect([said(true, false, false), said(true, false, true)]).toEqual(['queen', 'trail']); expect([said(true, true, false), said(true, true, true), said(false, false, false), said(false, false, true)]).toEqual([null, null, null, null]);
  });
  it('below: dying, notice, prompt', () => { const s = { dying: true, notice: true, prompt: true }; expect(look({ ...s, guides }).lower).toBe('dying'); expect(look({ ...s, guides }).upper).toBeNull(); expect(look({ ...s, dying: false }).lower).toBe('notice'); expect(look({ prompt: true }).lower).toBe('prompt'); });
  it('while somebody talks only alert and danger stand there', () => {
    const s: Partial<Snapshot> = { talks: true, message: true, guides, notice: true, prompt: true, health: 20, energy: 20, sprays: 0, enemy: 3, seconds: 1, smells: true, advice: 'behind' }, r = look(s);
    expect([r.upper, r.lower, r.words, r.hint]).toEqual([null, null, false, null]); expect(parts(r)).toEqual(['colony']); expect(look({ ...s, alert: 'held' }).upper).toBe('alert'); expect(look({ ...s, lurks: true }).upper).toBe('lurks'); expect(look({ ...s, dying: true }).lower).toBe('dying');
  });
  it('hints stand still behind a talk, in a fight and while dying', () => { const r = new Readout(new Hints([], () => undefined)); expect(r.step(1, calm).hint).toBe('move'); expect(r.step(1, { ...calm, talks: true }).hint).toBeNull(); expect(r.step(1, { ...calm, dying: true }).hint).toBeNull(); for (const f of [{ ridden: true }, { alert: 'leaps' }, { advice: 'behind' }] as const) expect(r.step(9, { ...calm, ...f }).hint).toBeNull(); expect(r.step(1, { ...calm, advice: 'breathes' }).hint).toBe('move'); expect(r.step(1, { ...calm, walked: 5 }).hint).toBe('menu'); });
});

it('the prompt says the first thing that the key would do', () => {
  const idle: Asked = { foe: null, held: false, carries: false, talks: false, partner: false, work: null, climbs: false, blade: false, soil: false, inside: false, nearNest: false }, ask = (a: Partial<Asked>) => promptOf({ ...idle, ...a });
  expect(ask({})).toBeNull(); expect(ask({ foe: 'tick', talks: true, partner: true })).toBe('enemy'); expect(ask({ foe: 'boss', held: true })).toBe('hold'); expect(ask({ foe: 'boss', work: 'take' })).toBeNull(); expect(ask({ foe: 'tick', carries: true, soil: true })).toBe('soil');
  expect(ask({ talks: true, partner: true, work: 'dig' })).toBeNull(); expect(ask({ partner: true, work: 'dig' })).toBe('talk'); expect(ask({ work: 'dig', climbs: true })).toBe('dig'); expect(ask({ climbs: true, blade: true })).toBe('letGo'); expect(ask({ blade: true, soil: true })).toBe('climb');
  expect(ask({ carries: true, nearNest: true })).toBe('carry'); expect(ask({ carries: true, nearNest: true, inside: true })).toBeNull(); expect(ask({ carries: true })).toBeNull();
});
