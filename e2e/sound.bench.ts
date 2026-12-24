import { expect, test, type Game } from './fixtures';

/** What the sound costs (docs/specs/sound.md, S10). `npm run bench:sound`, about four minutes; nothing else should run meanwhile. */
const WARM = 5, MEASURED = 20, QUIET = 4;
test.use({ viewport: { width: 2560, height: 1440 }, launchOptions: { args: ['--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'] } });

interface Cost { script: number; longest: number; frames: number; from: number }
const cost = (game: Game) => game.page.evaluate(() => { const c = (window as unknown as { cost: Cost }).cost; return { ...c, seconds: (performance.now() - c.from) / 1000 }; });
const held = ['KeyW', 'ShiftLeft', 'KeyD'];

async function measure(game: Game, muted: boolean) {
  const { page } = game, hold = async (on: boolean) => { for (const k of held) await page.keyboard[on ? 'down' : 'up'](k); }, alive = () => game.ask((a) => a.hearing.engine.mixer!.alive);
  await page.goto('/?play'); await page.evaluate((data) => { localStorage.setItem('ant.settings', JSON.stringify({ version: 1, data })); }, { quality: 'high', autoCamera: true, muted });
  await page.reload(); await page.waitForFunction(() => window.__ant?.shell.state === 'play', null, { timeout: 40_000 });
  await page.evaluate(() => {
    const a = window.__ant, w = window as unknown as { cost: Cost }, h = a.hearing; a.go(3, -6);
    for (let i = 0; i < 30; i++) a.run.colony.birth();
    a.run.colony.ants.slice(0, 30).forEach((n, i) => { Object.assign(n, { state: 'searching', x: 3 + 4 * Math.cos(i), z: -9 + 4 * Math.sin(i * 1.7), heading: i }); });
    const tick = a.run.enemy.all[0], keep = () => { a.run.energy.value = a.run.health.value = 100; tick.state = 'waiting'; tick.position = { x: 6, y: tick.position.y, z: -9 }; };
    w.cost = { script: 0, longest: 0, frames: 0, from: performance.now() };
    // Cues, voices and the sound system are all behind these two.
    const timed = <A extends unknown[]>(f: (...x: A) => void, each?: () => void) => (...x: A) => { const t = performance.now(); f(...x); const d = performance.now() - t; w.cost.script += d; w.cost.longest = Math.max(w.cost.longest, d); each?.(); };
    h.step = timed(h.step, keep); h.frame = timed(h.frame, () => { w.cost.frames++; });
  });
  await hold(true); await page.waitForTimeout(WARM * 1000); await page.evaluate(() => { Object.assign((window as unknown as { cost: Cost }).cost, { script: 0, longest: 0, frames: 0, from: performance.now() }); });
  await page.waitForTimeout(MEASURED * 1000); const c = await cost(game), during = await alive(); await hold(false);
  const rests = async () => { await game.press('Escape'); await game.playing(false); await page.waitForTimeout(QUIET * 1000); return alive(); }, first = await rests();
  await game.press('Enter'); await game.playing(); await hold(true); await page.waitForTimeout(MEASURED * 1000); await hold(false); const second = await rests();
  return { fps: c.frames / c.seconds, script: c.script / c.frames, longest: c.longest, state: await game.ask((a) => a.hearing.engine.state), during, first, second };
}

test('the sound costs little and leaves nothing behind', async ({ game }) => {
  test.setTimeout(400_000);
  const runs: ({ muted: boolean } & Awaited<ReturnType<typeof measure>>)[] = [];
  for (const muted of [false, true, true, false]) { runs.push({ muted, ...await measure(game, muted) }); console.log(JSON.stringify(runs.at(-1))); }
  const mean = (muted: boolean, of: (r: (typeof runs)[number]) => number) => { const r = runs.filter((x) => x.muted === muted); return r.reduce((s, x) => s + of(x), 0) / r.length; };
  const lost = 1 - mean(false, (r) => r.fps) / mean(true, (r) => r.fps), script = mean(false, (r) => r.script);
  console.log(`frame rate: sound ${mean(false, (r) => r.fps).toFixed(1)}, muted ${mean(true, (r) => r.fps).toFixed(1)}, lost ${(lost * 100).toFixed(2)}%; script ${script.toFixed(4)} ms per frame, muted ${mean(true, (r) => r.script).toFixed(4)}`);
  for (const r of runs) { expect(r.state).toBe('running'); expect(r.first.effects).toBe(0); expect(r.second.effects).toBe(0); expect(r.second.beds).toBe(r.first.beds); expect(Math.max(r.during.music, r.first.music, r.second.music)).toBeLessThanOrEqual(40); }
  for (const r of runs) if (!r.muted) expect(r.during.effects).toBeGreaterThan(0);
  expect(script).toBeLessThanOrEqual(0.3); expect(lost).toBeLessThanOrEqual(0.02);
});
