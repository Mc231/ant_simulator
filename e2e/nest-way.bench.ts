import { expect, test } from './fixtures';

/** What the line in the nest costs (docs/specs/nest-way.md, W7): each place with and without it, in turns. `npm run bench:nest`, about two minutes; nothing else should run meanwhile. */
test.use({ viewport: { width: 2560, height: 1440 }, launchOptions: { args: ['--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'] } });
test.setTimeout(240_000);

/** With the line or without it, so that whatever slowly changes meanwhile falls on both alike. */
const TURNS = [true, false, false, true, true, false, false, true];
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

for (const [name, room, dx, dz] of [['nursery', 'N', 1.6, 0], ['room of the queen', 'Q', 2.4, 0.5], ['junction J2', 'J2', 0, 0]] as const) test(`the line in the ${name}`, async ({ game, page }) => {
  const html = page.locator('html'), measured = async () => { await expect(html).toHaveAttribute('data-gpu', /median/, { timeout: 60_000 }); const [, median, slow] = /median ([\d.]+) ms, 95% under ([\d.]+) ms/.exec((await html.getAttribute('data-gpu'))!)!; return { median: +median, slow: +slow }; };
  await game.open('?play&gpu', ''); await game.playing(); await measured();
  await page.evaluate(([r, x, z]) => {
    const a = window.__ant, f = a.world.nest.floor(r, x, z); a.walk.place({ x: f.x, y: f.y + 0.2, z: f.z }, { x: 1, y: 0, z: 0 });
    // The view turns once round in the 200 pictures of a measurement, so that every one sees the same.
    interface V { x: number; y: number; z: number }
    const view = a.view as unknown as { up: V; forward: V; look(...o: unknown[]): void }, look = view.look.bind(view), c = Math.cos(Math.PI / 100), s = Math.sin(Math.PI / 100);
    view.look = (...o) => { look(...o); const { up: u, forward: d } = view; view.forward = { x: d.x * c + (u.y * d.z - u.z * d.y) * s, y: d.y * c + (u.z * d.x - u.x * d.z) * s, z: d.z * c + (u.x * d.y - u.y * d.x) * s }; a.run.energy.value = a.run.health.value = 100; };
  }, [room, dx, dz] as const);
  // The way out is long from everywhere. The eyes get used to the dark meanwhile.
  await game.run(10); await game.press('KeyB'); await expect(game.id('map-caption')).toContainText('Exit'); await page.waitForTimeout(3000);
  const found: Record<'on' | 'off', { median: number; slow: number }[]> = { on: [], off: [] };
  for (const on of TURNS) {
    await page.evaluate((off) => { window.__ant.smell.lineless = off; delete document.documentElement.dataset.gpu; }, !on); found[on ? 'on' : 'off'].push(await measured());
    const { line, grey } = await game.ask((a) => a.smell.shown); expect(line).toBeCloseTo(on ? 0.6 : 0, 2); expect(grey).toBeLessThan(0.002);
  }
  const of = (kind: 'on' | 'off', what: 'median' | 'slow') => mean(found[kind].map((m) => m[what])), more = { median: of('on', 'median') - of('off', 'median'), slow: of('on', 'slow') - of('off', 'slow') };
  console.log(`${name}: without the line median ${of('off', 'median').toFixed(2)} ms, 95% under ${of('off', 'slow').toFixed(2)}; with it ${of('on', 'median').toFixed(2)} and ${of('on', 'slow').toFixed(2)}; more by ${more.median.toFixed(2)} and ${more.slow.toFixed(2)} (${JSON.stringify(found)})`);
  expect.soft(more.median).toBeLessThanOrEqual(0.5); expect.soft(more.slow).toBeLessThanOrEqual(0.5);
});
