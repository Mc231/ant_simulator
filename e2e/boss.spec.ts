import { expect, test } from './fixtures';
import { enter, hunters as colony, march, near } from './hunt';

test.beforeEach(async ({ game }) => { await game.mouse(); });

test('the march, the fight with its warnings, and the win', async ({ game, page }) => {
  await game.keep(colony('active')); await game.open(); await game.press('Enter'); await game.playing(); await march(game); await near(game); await enter(game);
  await expect(game.id('boss')).toHaveAttribute('aria-valuenow', '100'); await expect(game.id('message')).toHaveText('It lifts its legs. Run!'); await expect(game.id('live')).toHaveText('It lifts its legs. Run!');
  await expect(game.id('message')).toHaveText('It is held! Bite!', { timeout: 15_000 });
  // Beside its belly, with the real key. The bar is told apart from a tick.
  await game.ask((a) => { const { belly: b, position: p } = a.run.boss, l = Math.hypot(b.x - p.x, b.z - p.z), x = (b.x - p.x) / l, z = (b.z - p.z) / l; a.go(b.x + x * 1.25, b.z + z * 1.25); a.view.forward = { x: -x, y: 0, z: -z }; });
  await page.keyboard.down('KeyE'); await expect(game.id('blow')).toHaveText('Hit!'); expect(await game.id('prompt').textContent()).not.toContain('Tick'); await page.keyboard.up('KeyE');
  // Weaker, it jumps. Whoever stands still for the test is not to die of it.
  await page.evaluate(() => { setInterval(() => { if (window.__ant.run.battle === 'on') window.__ant.run.health.value = 100; }, 50); });
  await game.ask((a) => { a.run.boss.health = 300; }); await expect(game.id('message')).toHaveText('It will jump. Move!', { timeout: 20_000 });
  // The order stands in the bar, over the health of Longshadow, so that its raised legs are seen (look review 1, L13).
  const [bar, order] = [(await game.id('boss').boundingBox())!, (await game.id('message').boundingBox())!]; expect(order.y).toBeGreaterThanOrEqual(bar.y); expect(order.y + order.height).toBeLessThanOrEqual(bar.y + bar.height + 1); expect(bar.y + bar.height).toBeLessThan(100);
  // An order that is over does not bring an old message back, and nothing hides the news of the win from who listens (R4-4).
  await page.evaluate(() => { const said: string[] = [], live = document.querySelector('[data-testid=live]')!; (window as unknown as { said: string[] }).said = said; new MutationObserver(() => said.push(live.textContent ?? '')).observe(live, { childList: true }); });
  await game.ask((a) => { a.run.boss.health = 1; }); await expect(game.id('boss')).toBeHidden({ timeout: 25_000 }); await expect(game.id('quest')).toHaveText('Longshadow: go back to Orsa'); await expect.poll(async () => (await game.colony()).quests.M4).toBe('ready');
  // One message after the other, each for 3 s: first what happened, then where to go.
  const heard = () => page.evaluate(() => (window as unknown as { said: string[] }).said); await expect.poll(async () => (await heard()).some((s) => s.includes('Done. Go back to Orsa'))).toBe(true);
  const said = await heard(); expect(said.filter((s) => s.includes('Longshadow is dead'))).toHaveLength(1); expect(said.findIndex((s) => s.includes('Longshadow is dead'))).toBeLessThan(said.findIndex((s) => s.includes('Done. Go back to Orsa'))); expect(said.filter((s) => s.includes('Twelve march with you'))).toEqual([]);
});

test('a retreat into the nest ends the fight, and from then on it is saved again', async ({ game }) => {
  await game.keep(colony('active')); await game.open(); await game.press('Enter'); await game.playing(); await march(game); await near(game); await enter(game); await expect.poll(async () => (await game.colony()).playS).toBeGreaterThan(600);
  // Nothing is saved in the fight, and the first page says so.
  await game.run(10); const { playS } = await game.colony(); await game.run(30); await game.press('Escape'); await game.focused('start-continue'); await expect(game.id('start-note')).toHaveText('In a fight the colony is not saved'); expect((await game.colony()).playS).toBe(playS); await game.press('Enter'); await game.playing(); await expect(game.id('boss')).toBeVisible();
  await game.ask((a) => { a.run.body.place(a.world.nest.at('G')); }); await expect(game.id('boss')).toBeHidden(); await expect(game.id('message')).toHaveText('The fight is lost. Longshadow heals. Ask Old Bark for another march');
  expect(await game.ask((a) => [a.run.battle, a.run.march.state, a.run.boss.health])).toEqual(['none', 'none', 600]); await game.press('Escape'); await game.focused('start-continue'); expect((await game.colony()).playS).toBeGreaterThan(playS); expect((await game.colony()).quests.M4).toBe('active');
});

test('somebody who comes alone is told so, and that biting is of no use', async ({ game, page }) => {
  await game.keep(colony('active')); await game.open(); await game.press('Enter'); await game.playing(); await near(game); await enter(game); await expect(game.id('warning')).toHaveText('You cannot win alone. Run, and ask Old Bark for a march');
  await page.keyboard.down('KeyE'); await expect.poll(() => game.ask((a) => { const { belly: b, position: p } = a.run.boss, l = Math.hypot(b.x - p.x, b.z - p.z), x = (b.x - p.x) / l, z = (b.z - p.z) / l; a.run.health.value = 100; a.go(b.x + x * 1.25, b.z + z * 1.25); a.view.forward = { x: -x, y: 0, z: -z }; return document.querySelector('[data-testid=warning]')!.textContent; }), { intervals: [600] }).toBe('Its hide is too hard for one ant. Run, and ask Old Bark for a march'); await page.keyboard.up('KeyE');
});
