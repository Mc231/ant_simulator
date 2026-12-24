import { expect, it } from 'vitest';
import { act, forest, throwDown, trailHome, walk } from './growth.fixtures';
import { snapshot, type SaveData } from './save';
import { NO_INPUT, type Session } from './session';

/** All meat there is, wherever it is; nobody eats or lays in these games. */
const meat = (r: Session) => r.food.sources[2].left + r.food.loose.length + r.store.count('meat') + r.colony.ants.filter((a) => a.carrying).length + (r.mandibles.carrying ? 1 : 0);
const start = (seed: number, from?: SaveData) => { const r = forest(seed, from); r.brood.laying = false; r.body.place({ x: 0, y: 0.155, z: -0.4 }); return r; };
/** Throws pieces down and lays the trail home. */
const errand = (r: Session, pieces: number, all: number) => { for (const a of throwDown(r, pieces)) { act(r, a); expect(meat(r)).toBe(all); } for (const a of trailHome(r)) { act(r, a); expect(meat(r)).toBe(all); } };
/** Ways home: along the top of the branch to its end, on its far half, past a stone, down at once. */
const WAYS: [number, number][][] = [[[-58.1, -43.9], [-50.8, -41.8], [-44.4, -37.8], [-14, -9]], [[-61, -47.3], [-53, -43.5], [-44, -39], [-36, -30]], [[-64.5, -42], [-14, -9]], [[-58, -43], [-52, -36]]];
const wait = (r: Session, seconds: number, all: number, each: () => void = () => { /* just waits */ }) => { for (let i = 0; i < seconds * 30; i++) { r.tick(NO_INPUT); each(); expect(meat(r)).toBe(all); } };

it.each([1, 2, 3, 4, 5, 6])('one trail brings all 6 pieces home, seed %i', (seed) => {
  const r = start(seed); errand(r, 6, 21); expect(r.food.loose).toHaveLength(6); wait(r, 120, 21);
  expect(r.food.loose).toHaveLength(0); expect([r.colony.deliveries, r.playerDeliveries, r.store.count('meat')]).toEqual([6, 0, 7]);
});

it.each(WAYS.map((way, i) => ({ way, i })))('the trail leads to the pieces whichever way the player goes home, way $i', ({ way }) => {
  for (const seed of [1, 2]) {
    const r = start(seed); for (const a of throwDown(r, 6)) act(r, a);
    for (const [x, z] of [...way, [0, -0.4] as const]) for (const a of walk(r, x, z, true)) act(r, a);
    wait(r, 100, 21); expect(r.colony.deliveries).toBe(6);
  }
});

it.each([1, 2, 3])('nothing is lost or doubled when carriers die, seed %i', (seed) => {
  const r = start(seed); let killed = 0; errand(r, 6, 21);
  wait(r, 60, 21, () => { const a = r.colony.ants.find((b) => b.carrying && Math.hypot(b.x, b.z) < 50 - killed * 12); if (a && killed < 3) { a.health = 0; killed++; } });
  expect(killed).toBe(3); expect(r.colony.losses).toBe(3); errand(r, 0, 21); wait(r, 120, 21); expect(r.store.count('meat')).toBe(7);
});

it.each([1, 2, 3])('nothing is lost or doubled when the game is saved and loaded on the way, seed %i', (seed) => {
  let r = start(seed); errand(r, 6, 21); let i = 0;
  while (r.colony.ants.filter((a) => a.carrying).length < 3 && i++ < 3000) r.tick(NO_INPUT);
  const kept = JSON.parse(JSON.stringify(snapshot(r))) as SaveData; expect(kept.loose.length + kept.carried.length + kept.store.meat).toBe(7); expect(kept.carried.length).toBeGreaterThanOrEqual(2);
  r = start(seed, kept); expect(meat(r)).toBe(21); errand(r, 0, 21); wait(r, 120, 21); expect(r.store.count('meat')).toBe(7);
});
