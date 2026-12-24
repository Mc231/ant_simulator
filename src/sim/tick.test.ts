import { describe, expect, it } from 'vitest';
import { DT } from './config';
import { grass } from './fixtures';
import { Food } from './food';
import { Rng } from './rng';
import { suits, Tick, Ticks, type Ground, type Helper, type Prey } from './tick';
import { add, len, sub, UP, vec } from './vec';

const ground: Ground = { soil: () => 0, blocked: () => false }, X = vec(1, 0, 0);
const prey = (x: number, z: number, over: Partial<Prey> = {}): Prey => ({ position: vec(x, 0.155, z), heading: X, up: UP, stem: null, onGround: true, inside: false, alive: true, landed: false, sprinting: 0, ...over });
const AWAY = prey(-80, -80);
const make = (x = 40, z = 0, g = ground) => { const food = new Food([]); return { food, t: new Tick(1, grass(x, z), g, food) }; };
const run = (t: Tick, p: Prey, n: number, free = true, helpers: Helper[] = []) => { for (let i = 0; i < n; i++) t.step(p, free, helpers); };
/** A tick on the ground at a place, looking along +x. */
const crawler = (x = 40, z = 0, g = ground) => { const m = make(-60, 60, g); m.t.state = 'crawling'; m.t.position = vec(x, 0.1, z); m.t.heading = X; m.t.up = UP; return m; };
const helper = (x: number, z: number, state = 'helping'): Helper => ({ x, z, state, health: 20 });

describe('waiting', () => {
  it('sits at 85% of its blade, head down', () => { const { t } = make(); expect(t.position.y).toBeCloseTo(8.5); expect(t.heading.y).toBeCloseTo(-1); run(t, AWAY, 300); expect(t.state).toBe('waiting'); });
  it('lets go above a player within 1.2 on the ground, not above one that climbs elsewhere, is inside or dead', () => {
    for (const o of [{ onGround: false }, { inside: true }, { alive: false }]) { const { t } = make(); run(t, prey(40, 0, o), 3); expect(t.state).toBe('waiting'); }
    const { t } = make(); run(t, prey(41.3, 0), 1); expect(t.state).toBe('waiting'); run(t, prey(41.1, 0), 1); expect(t.state).toBe('dropping');
  });
  it('lets go for a player within 2.5 on the same blade', () => {
    const { t } = make(), on = (y: number) => prey(40, 0.2, { stem: t.blade, onGround: false, position: vec(40, y, 0.2) });
    run(t, on(5.9), 1); expect(t.state).toBe('waiting'); run(t, on(6.1), 1); expect(t.state).toBe('dropping');
  });
});
describe('dropping', () => {
  it('lands on a player below, and only if nobody sits there', () => {
    const { t } = make(); run(t, prey(40.2, 0), 8); expect(t.state).toBe('attached'); const b = make().t; run(b, prey(40.2, 0), 8, false); expect(b.state).toBe('crawling'); expect(b.position.y).toBeCloseTo(0.1);
  });
  it('misses one that is 1.1 away', () => { const { t } = make(); run(t, prey(41.1, 0), 8); expect(t.state).toBe('crawling'); });
});
describe('attached', () => {
  const riding = () => { const m = make(); m.t.enter('attached'); return m.t; };
  it('stays on the back and cannot be hurt', () => { const t = riding(); run(t, prey(50, 5), 60); expect(len(sub(t.position, vec(50, 0.155, 5)))).toBeLessThan(0.3); expect(t.open).toBe(false); expect(t.bitten(vec(50, 0, 5), 8)).toBeNull(); t.sprayed(12); expect(t.health).toBe(40); });
  it.each([['a long sprint', { sprinting: 45 }], ['a fall from a blade', { landed: true }]])('is shaken off by %s', (_, o) => {
    const t = riding(); run(t, prey(50, 0, { sprinting: 44 }), 1); expect(t.state).toBe('attached'); run(t, prey(50, 0, o), 1); expect(t.state).toBe('flipped'); expect(t.position.x).toBeCloseTo(49.2); expect(t.position.y).toBeCloseTo(0.1);
  });
  it('is pulled off by a nestmate beside the player for one second without a break', () => {
    const t = riding(), p = prey(50, 0), near = [helper(50.9, 0, 'searching')]; run(t, p, 29, false, near); run(t, p, 1, false, [helper(52, 0)]); run(t, p, 29, false, near); run(t, p, 1, false, [helper(50, 0, 'idle')]);
    expect(t.state).toBe('attached'); run(t, p, 30, false, near); expect(t.state).toBe('flipped');
  });
  it('lets go of a dead player and near the entrance', () => { for (const p of [prey(50, 0, { alive: false }), prey(5.9, 0), prey(1, 0, { inside: true })]) { const t = riding(); run(t, p, 1); expect(t.state).toBe('crawling'); } });
});
describe('crawling', () => {
  it('follows at 1.6 per second and gets on from behind', () => {
    const { t } = crawler(), p = prey(44, 0); run(t, p, 30); expect(t.position.x).toBeCloseTo(41.6); run(t, p, 60); expect(t.state).toBe('attached');
  });
  it('goes round to the back when it meets the head, and waits while another one is on', () => {
    const { t } = crawler(42, 0), p = prey(40, 0, { heading: X }); let front = false;
    for (let i = 0; i < 90 && t.state === 'crawling'; i++) { t.step(p, true, []); if (t.state === 'crawling' && len(sub(t.position, p.position)) < 0.4 && t.position.x > 40.3) front = true; }
    expect(front).toBe(true); expect(t.state).toBe('attached'); const b = crawler(39.8, 0).t; run(b, p, 60, false); expect(b.state).toBe('crawling');
  });
  it('goes back to its blade and up when the player is gone', () => { const { t } = make(); t.state = 'crawling'; t.position = vec(42, 0.1, 0); run(t, AWAY, 60); expect(t.state).toBe('climbing'); expect(t.heading.y).toBeCloseTo(1); run(t, AWAY, 200); expect(t.state).toBe('waiting'); expect(t.position.y).toBeCloseTo(8.5); });
  it('stops at the edge of the circle round the entrance', () => { const { t } = crawler(7, 0); run(t, prey(1, 0), 120); expect(Math.hypot(t.position.x, t.position.z)).toBeGreaterThanOrEqual(6); expect(t.state).toBe('crawling'); });
  it('walks out of the circle first and does not get on meanwhile', () => { const { t } = crawler(3, 0), p = prey(3.2, 0); run(t, p, 1); expect(t.state).toBe('crawling'); run(t, p, 60); expect(Math.hypot(t.position.x, t.position.z)).toBeGreaterThanOrEqual(6); const o = crawler(0, 0).t; run(o, AWAY, 120); expect(o.position.x).toBeGreaterThan(5.9); });
  it('goes round an obstacle', () => { const g = { soil: () => 0, blocked: (x: number, z: number) => Math.hypot(x - 42, z) < 1 }, { t } = crawler(40, 0.1, g); run(t, prey(44.5, 0), 150); expect(t.state).toBe('attached'); });
  it('stays put when there is no way at all', () => { const { t } = crawler(40, 0, { soil: () => 0, blocked: () => true }); run(t, prey(44, 0), 5); expect(t.position.x).toBe(40); });
  it('bites a helper once in two seconds, others not', () => { const { t } = crawler(), h = helper(40, 0.5), o = helper(40, 0.5, 'searching'); t.position = vec(40, 0.1, 0); for (let i = 0; i < 61; i++) { h.x = o.x = t.position.x; h.z = o.z = t.position.z; t.step(AWAY, true, [o, h]); } expect(h.health).toBe(10); expect(o.health).toBe(20); });
});
describe('a helper without health', () => {
  it('is bitten by nobody any more', () => {
    const a = crawler().t, b = crawler().t, h = { ...helper(40, 0.3), health: 5 }, next = helper(40, 0.3); a.step(AWAY, true, [h, next]); expect(h.health).toBe(0); b.step(AWAY, true, [h, next]); expect(next.health).toBe(15);
  });
  it('pulls no tick off', () => { const { t } = make(); t.enter('attached'); run(t, prey(50, 0), 40, false, [{ ...helper(50.5, 0), health: 0 }]); expect(t.state).toBe('attached'); });
});
describe('armour', () => {
  it('is soft only within 50° of straight behind', () => {
    const { t } = crawler(), from = (deg: number) => t.softTo(add(t.position, vec(-Math.cos((deg * Math.PI) / 180), 0.4, Math.sin((deg * Math.PI) / 180))));
    expect([0, 49, -49, 51, -51, 90, 180].map(from)).toEqual([true, true, true, false, false, false, false]);
  });
  it('lets 1 through, and turns over at the third bite within 3 s', () => {
    const { t } = crawler(), front = vec(41, 0.1, 0), bite = () => t.bitten(front, 8); expect(bite()).toBe('armour'); run(t, AWAY, 91); t.position = vec(40, 0.1, 0); t.heading = X; bite(); bite(); expect(t.state).toBe('crawling'); expect(bite()).toBe('armour'); expect(t.state).toBe('flipped'); expect(t.health).toBe(36);
    const d = crawler().t; for (let i = 0; i < 4; i++) d.sprayed(12); run(d, AWAY, 3); expect(d.state).toBe('dead'); expect(d.up.y).toBeCloseTo(-1);
    expect(t.bitten(front, 8)).toBe('soft'); expect(t.health).toBe(28); expect(t.up.y).toBeCloseTo(-1); run(t, AWAY, 119); expect(t.state).toBe('flipped'); run(t, AWAY, 1); expect(t.state).toBe('crawling'); expect(t.up.y).toBeCloseTo(1);
  });
  it('is turned over by acid on the ground and falls from its blade when hurt', () => { const c = crawler().t; c.sprayed(12); expect(c.state).toBe('flipped'); expect(c.health).toBe(28); const w = make().t; w.sprayed(12); expect(w.state).toBe('dropping'); run(w, AWAY, 10); expect(w.state).toBe('climbing'); });
});
describe('dead', () => {
  it('leaves three pieces of meat on the ground for 120 s', () => {
    const { t, food } = make(); for (let i = 0; i < 4; i++) t.sprayed(12); expect(t.state).toBe('dead'); expect(t.open).toBe(false); run(t, AWAY, 10); expect(t.position.y).toBeCloseTo(0.1); expect(food.sources).toMatchObject([{ kind: 'meat', left: 3, once: true }]);
    food.sources[0].left = 0; expect(t.gone).toBe(true); food.sources[0].left = 1; expect(t.gone).toBe(false); for (let i = 0; i < 5000; i++) food.step(AWAY.position); expect(food.sources[0].left).toBe(1); run(t, AWAY, 3600); expect(t.gone).toBe(true);
  });
});
describe('places', () => {
  const field = Array.from({ length: 400 }, (_, i) => grass(-95 + (i % 20) * 10, -95 + Math.floor(i / 20) * 10));
  const all = (seed: number, blades = field, g = ground) => new Ticks(blades, g, new Food([]), new Rng(seed));
  it('puts six far enough apart, for every seed', () => {
    for (let seed = 1; seed <= 20; seed++) { const at = all(seed).all.map((t) => t.blade!.points[0]); expect(at).toHaveLength(6); at.forEach((a, i) => { expect(Math.hypot(a.x, a.z)).toBeGreaterThan(20); at.slice(i + 1).forEach((b) => { expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(20); }); }); }
    expect(all(3).all.map((t) => t.blade)).toEqual(all(3).all.map((t) => t.blade)); expect(suits(grass(50, 0, 8))).toBe(false); expect(suits(grass(91, 0))).toBe(false); expect(all(1, field, { soil: () => 0, blocked: () => true }).all).toHaveLength(0);
  });
  it('counts a death, gives the meat back and sends a new one 180 s later, far from the player', () => {
    const food = new Food([]), w = new Ticks(field, ground, food, new Rng(1)), t = w.all[0]; t.health = 1; t.position = vec(40, 0.1, 0); t.state = 'flipped'; t.bitten(vec(40, 0, 0), 4, true); expect([w.count(), w.count()]).toEqual([1, 0]); w.step(AWAY, []); expect(w.count()).toBe(0);
    expect([w.killed, w.killedWithHelp, food.sources.length]).toEqual([1, 1, 1]); for (let i = 0; i < 3700; i++) w.step(AWAY, []); expect(food.sources).toHaveLength(0); expect(w.all).toHaveLength(5);
    for (let i = 0; i < 1800; i++) w.step(AWAY, []); expect(w.all).toHaveLength(6); const n = w.all[5].blade!.points[0]; expect(Math.hypot(n.x + 80, n.z + 80)).toBeGreaterThan(30);
  });
  it('keeps all of them away from a post for good, also those that come later, when its guard is long gone', () => {
    const post = { x: 45, z: 45 }, near = field.filter((m) => Math.hypot(m.points[0].x - 45, m.points[0].z - 45) < 20), far = [grass(-60, -60)], w = new Ticks([...near, ...far], ground, new Food([]), new Rng(1), post, true), flat = (t: Tick) => Math.hypot(t.blade!.points[0].x - 45, t.blade!.points[0].z - 45);
    expect(w.all.filter((t) => t.blade)).toHaveLength(1); for (const t of w.all) { t.health = 0; t.enter('dead'); } w.count(); const p = prey(0, 0); for (let i = 0; i < 400 / DT; i++) w.step(p, []); expect(w.guard!.gone).toBe(true); const later = w.all.filter((t) => t.blade); expect(later).toHaveLength(1); for (const t of later) expect(flat(t)).toBeGreaterThan(20);
  });
  it('tries again every 5 s when no blade is free', () => {
    const w = all(1, [grass(40, 0)]); w.all[0].sprayed(40); w.count(); const p = prey(60, 0); for (let i = 0; i < 180 / DT + 10; i++) w.step(p, []); expect(w.all).toHaveLength(0); for (let i = 0; i < 151; i++) w.step(AWAY, []); expect(w.all).toHaveLength(1);
  });
  it('lets only one ride', () => { const w = all(1), p = prey(50, 0); w.all.slice(0, 2).forEach((t) => { t.state = 'crawling'; t.position = vec(49.8, 0.1, 0); }); for (let i = 0; i < 30; i++) w.step(p, []); expect(w.all.filter((t) => t.state === 'attached')).toHaveLength(1); expect(w.attached).not.toBeNull(); });
});
