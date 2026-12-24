import { expect, test, type Game } from './fixtures';
import { rate, turning, type Clock, type Rate } from './measure';

/** What the living picture behind the main menu costs, and that no page draws faster than needed (docs/specs/screens.md, U14 and U17). `npm run bench:screens`; nothing else should run meanwhile. */
test.use({ viewport: { width: 2560, height: 1440 }, launchOptions: { args: ['--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'] } });

/** A grown colony: ten walk past. */
const colony = { seed: 3, playS: 1500, nestmates: 59, quests: { M1: 'done', M2: 'done', M3: 'done', M4: 'active' }, loads: 9 };
const open = async (game: Game, query: string) => { await game.keep(colony); await game.page.goto(`/${query}`); await game.page.waitForFunction(() => window.__ant?.shell.state === 'title', null, { timeout: 40_000 }); await game.page.waitForTimeout(5000); };

test('the main menu with ten extras: median at most 14 ms (U14)', async ({ game, page }) => {
  test.setTimeout(120_000); await open(game, '?gpu'); const medians: number[] = [];
  for (let i = 0; i < 2; i++) { await page.evaluate(() => { delete document.documentElement.dataset.gpu; }); await page.waitForFunction(() => document.documentElement.dataset.gpu, null, { timeout: 40_000 }); const line = await page.evaluate(() => document.documentElement.dataset.gpu!); console.log(line); medians.push(Number(/median ([\d.]+)/.exec(line)![1])); }
  expect(Math.max(...medians)).toBeLessThanOrEqual(14);
});

test('at most 60 pictures a second behind the main menu, 30 behind the pause, no limit in play (U17)', async ({ game, page }) => {
  // Smaller, so that the computer could draw many more than the limit.
  test.setTimeout(120_000); await page.setViewportSize({ width: 1280, height: 720 }); await open(game, '?scale=0.4&taps=4');
  const rate = (seconds: number) => page.evaluate(async (s) => { const n = () => Number(document.documentElement.dataset.frames), from = n(), t = performance.now(); await new Promise((f) => setTimeout(f, s * 1000)); return ((n() - from) * 1000) / (performance.now() - t); }, seconds);
  const menu = await rate(5); await game.press('Enter'); await game.playing(); const play = await rate(1); await game.press('Escape'); await game.playing(false); const pause = await rate(5);
  console.log(`pictures a second: menu ${menu.toFixed(1)}, play ${play.toFixed(1)}, pause ${pause.toFixed(1)}`);
  expect(menu).toBeLessThanOrEqual(61); expect(menu).toBeGreaterThan(50); expect(pause).toBeLessThanOrEqual(31); expect(pause).toBeGreaterThan(25); expect(play).toBeGreaterThan(61);
});

/** On the mound with 30 ants out, a tick near, hurt, hungry, with Nettle who is hurt too, and something to be told every 4 s. */
async function readOut(game: Game, shown: boolean): Promise<Rate> {
  const { page } = game; await page.goto('/?play'); await page.waitForFunction(() => window.__ant?.shell.state === 'play', null, { timeout: 40_000 }); await turning(game);
  await page.evaluate((on) => {
    const a = window.__ant, w = window as unknown as { clock: Clock; keep: () => void }, { hud } = a.shell, tick = a.run.enemy.all[0]; a.go(3, -6); for (let i = 0; i < 30; i++) a.run.colony.birth();
    a.run.colony.ants.slice(0, 30).forEach((n, i) => { Object.assign(n, { state: 'searching', x: 3 + 4 * Math.cos(i), z: -9 + 4 * Math.sin(i * 1.7), heading: i }); }); const p = a.run.body.position; a.run.nettle.put('with', { x: p.x + 1, y: p.y, z: p.z - 1 }, { x: 0, y: 0, z: -1 });
    w.keep = () => { a.run.energy.value = 50; a.run.health.value = 60; a.run.nettle.health = 30; tick.state = 'waiting'; tick.position = { x: 6, y: tick.position.y, z: -9 }; };
    // `read` holds the step of the `Readout`.
    const timed = (of: Record<string, unknown>, name: string) => { const f = (of[name] as (...x: unknown[]) => void).bind(of); of[name] = on ? (...x: unknown[]) => { const t = performance.now(); f(...x); w.clock.script += performance.now() - t; } : () => { /* not called */ }; };
    for (const name of ['tick', 'read', 'draw']) timed(hud as unknown as Record<string, unknown>, name); timed(a.map as unknown as Record<string, unknown>, 'update');
    if (on) setInterval(() => { (hud as unknown as { tell(t: string, g: boolean): void }).tell('born', true); }, 4000); else document.querySelector<HTMLElement>('.hud')!.style.display = 'none';
  }, shown);
  const r = await rate(game); if (shown) expect(await game.seen()).toEqual(expect.arrayContaining(['quest', 'health', 'energy', 'companion', 'map'])); else expect(await game.seen()).toEqual([]);
  return r;
}

test('the read-out: at most 0.3 ms of script for each picture, and 1% fewer pictures (U14)', async ({ game }) => {
  test.setTimeout(240_000); const runs: { shown: boolean; r: Rate }[] = [];
  for (const shown of [true, false, false, true]) { runs.push({ shown, r: await readOut(game, shown) }); console.log(JSON.stringify(runs.at(-1))); }
  const mean = (shown: boolean, of: (r: Rate) => number) => { const l = runs.filter((x) => x.shown === shown); return l.reduce((s, x) => s + of(x.r), 0) / l.length; }, on = mean(true, (r) => r.fps), off = mean(false, (r) => r.fps), script = mean(true, (r) => r.script);
  console.log(`read-out: ${on.toFixed(1)} pictures a second, hidden ${off.toFixed(1)}, lost ${((1 - on / off) * 100).toFixed(2)}%; script ${script.toFixed(3)} ms`); expect(script).toBeLessThanOrEqual(0.3); expect(1 - on / off).toBeLessThanOrEqual(0.01);
});
