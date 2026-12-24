import { expect, test, type Game } from './fixtures';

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
