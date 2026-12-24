import { expect, test, type Game } from './fixtures';
import { enter, hunters, march, near } from './hunt';
import { rate, turning } from './measure';

/** How fast chapter 1 is drawn (docs/specs/chapter-1.md, Q15), with the read-out shown. `npm run bench:chapter`; nothing else should run meanwhile. */
test.use({ viewport: { width: 2560, height: 1440 }, launchOptions: { args: ['--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'] } });
test.setTimeout(150_000);

const fast = async (game: Game, name: string) => { const r = await rate(game); console.log(`${name}: ${r.fps.toFixed(1)} pictures a second, slowest hundredth ${r.low.toFixed(1)}, ${r.pictures} pictures`); expect(r.fps).toBeGreaterThanOrEqual(60); expect(r.low).toBeGreaterThanOrEqual(45); };

test('(a) on the mound with 30 ants out', async ({ game, page }) => {
  await game.open('?play', ''); await game.playing(); await turning(game);
  await page.evaluate(() => {
    const a = window.__ant; a.go(3, -6); for (let i = 0; i < 30; i++) a.run.colony.birth();
    a.run.colony.ants.slice(0, 30).forEach((n, i) => { Object.assign(n, { state: 'searching', x: 3 + 4 * Math.cos(i), z: -9 + 4 * Math.sin(i * 1.7), heading: i }); });
    (window as unknown as { keep: () => void }).keep = () => { a.run.energy.value = a.run.health.value = 100; };
  });
  await fast(game, '(a) mound'); expect(await game.ask((a) => a.run.colony.ants.filter((n) => !['idle', 'resting', 'unborn'].includes(n.state)).length)).toBeGreaterThanOrEqual(25);
});

test('(b) in the nursery with four young and six caretakers', async ({ game, page }) => {
  await game.open('?play', ''); await game.playing(); await turning(game);
  await page.evaluate(() => {
    const a = window.__ant, { nest } = a.world; a.run.brood.layFree(4, a.run.ants); const f = nest.floor('N', 0, 0); a.walk.place({ x: f.x, y: f.y + 0.2, z: f.z }, { x: 1, y: 0, z: 0 });
    // They would walk on to other rooms: here all six stay.
    const crew = (a.run as unknown as { caretakers: { walks: { who: { position: object; up: object }; wait: number; way: object[] }[] } }).caretakers.walks;
    crew.forEach((c, i) => { const p = nest.floor('N', 1.5 * Math.cos(i * 1.05), 1.5 * Math.sin(i * 1.05)); c.way = []; c.wait = 1e9; c.who.position = { x: p.x, y: p.y + 0.15, z: p.z }; c.who.up = { x: 0, y: 1, z: 0 }; });
    (window as unknown as { keep: () => void }).keep = () => { a.run.energy.value = a.run.health.value = 100; };
  });
  await fast(game, '(b) nursery'); expect(await game.ask((a) => [a.run.inside, a.run.brood.young.length])).toEqual([true, 4]);
});

test('(c) in the fight, three from Longshadow, with twelve marchers', async ({ game, page }) => {
  await game.mouse(); await game.keep(hunters('active')); await game.open('', ''); await game.press('Enter'); await game.playing(); await march(game); await near(game); await enter(game);
  await page.evaluate(() => {
    const a = window.__ant as typeof window.__ant & { ground: { terrain(x: number, z: number): number } }, { boss, march: m } = a.run;
    (window as unknown as { keep: () => void }).keep = () => {
      a.run.energy.value = a.run.health.value = 100; boss.health = 600; for (const { ant } of m.marchers) (ant as unknown as { health: number }).health = 100;
      const p = a.run.body.position, q = boss.position, dx = p.x - q.x, dz = p.z - q.z, l = Math.hypot(dx, dz) || 1; if (Math.abs(l - 3) > 0.4) { const x = q.x + (dx / l) * 3, z = q.z + (dz / l) * 3; a.run.body.place({ x, y: a.ground.terrain(x, z) + 0.16, z }); }
    };
  });
  await turning(game); await fast(game, '(c) fight'); expect(await game.ask((a) => [a.run.battle, a.run.march.marchers.length])).toEqual(['on', 12]);
});

test('time to the first picture: at most one second more than before the chapter', async ({ page }) => {
  // Two built games on servers of their own; the older one is commit c1799d7. Which way they are made stands in docs/specs/chapter-1.md §12.
  const urls = [process.env.BEFORE_URL, process.env.AFTER_URL]; test.skip(!urls[0] || !urls[1], 'needs BEFORE_URL and AFTER_URL, two built games');
  const times: number[][] = [[], []];
  for (let i = 0; i < 6; i++) for (const k of i % 2 ? [1, 0] : [0, 1]) { await page.goto(`${urls[k]!}/?play`); await page.waitForFunction(() => Number(document.documentElement.dataset.frames) >= 1, null, { timeout: 60_000, polling: 20 }); times[k].push(await page.evaluate(() => performance.now())); }
  const middle = (l: number[]) => { const s = l.slice(1).sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; }, [before, after] = times.map(middle);
  console.log(`first picture: before the chapter ${(before / 1000).toFixed(2)} s, now ${(after / 1000).toFixed(2)} s (${JSON.stringify(times.map((l) => l.map(Math.round)))})`); expect(after - before).toBeLessThanOrEqual(1000);
});
