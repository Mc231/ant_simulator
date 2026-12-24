import { expect, test } from './fixtures';

test('start screen, settings and play by keyboard alone', async ({ game, page }) => {
  await game.open();
  await game.focused('start-new'); await expect(game.id('start-continue')).toHaveCount(0); await expect(game.id('keys')).toContainText('Lay a scent trail');
  // On the first page Esc leads nowhere; Tab and the arrows go round.
  await page.waitForTimeout(300); await game.press('Escape'); await game.focused('start-new');
  await game.press('Tab'); await game.focused('start-settings'); await game.press('Tab'); await game.focused('start-new'); await game.press('ArrowUp', 'Enter');
  await game.focused('set-autoCamera'); await game.press('Space', 'ArrowDown'); await game.focused('set-sensitivity'); await game.press('ArrowRight', 'ArrowRight', 'Tab'); await game.focused('set-invertY'); await game.press('Space', 'Tab', 'Space');
  await expect(page.locator('html')).toHaveAttribute('data-still', '');
  expect(JSON.parse((await game.kept('ant.settings'))!).data).toMatchObject({ autoCamera: false, sensitivity: 1.2, invertY: true, reducedMotion: true });
  await game.press('Escape'); await game.focused('start-settings'); await game.press('ArrowUp', 'Enter'); await game.playing();
  await expect(game.id('hint')).toHaveText('Esc: menu and keys'); await expect.poll(() => game.ask((a) => a.view.auto)).toBe(false);

  // The keys belong to the ant again; Tab does not move the focus out of the picture.
  const from = await game.ask((a) => a.run.body.position); await page.keyboard.down('KeyW'); await game.press('Tab'); await game.run(15);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true); expect(await game.ask((a) => a.run.body.position)).not.toEqual(from);

  // The page over the standing game; the key that was held is forgotten.
  await game.press('Escape'); await game.focused('start-continue'); await page.keyboard.up('KeyW');
  const at = await game.ask((a) => ({ ticks: a.run.ticks, p: a.run.body.position })); await page.waitForTimeout(300); expect(await game.ask((a) => ({ ticks: a.run.ticks, p: a.run.body.position }))).toEqual(at);
  await game.press('Enter'); await game.playing(); await game.run(10); expect(await game.ask((a) => a.run.ticks)).toBeLessThan(at.ticks + 200);
  await game.press('Escape'); await game.focused('start-continue'); await page.waitForTimeout(300); await game.press('Escape'); await game.playing();
});

test('the mouse steers as set, and losing it opens the start screen', async ({ game, page }) => {
  // Chrome does not give the mouse to a window that is steered by a test, so the lock is played here.
  await page.addInitScript(() => {
    let held: Element | null = null; const take = (e: Element | null) => { held = e; tell(); }, tell = () => setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')));
    Object.defineProperty(document, 'pointerLockElement', { get: () => held });
    Element.prototype.requestPointerLock = function () { take(this); return Promise.resolve(); };
    document.exitPointerLock = () => { if (held) take(null); };
    localStorage.setItem('ant.settings', JSON.stringify({ version: 1, data: { sensitivity: 2, invertY: true } }));
  });
  await game.open(); await game.id('start-new').click(); await game.playing(); await page.waitForTimeout(100);
  expect(await page.evaluate(() => document.pointerLockElement?.tagName)).toBe('CANVAS');
  // Down by 40 pixels: 40 x 0.0025 x 2, upwards because it is inverted.
  const before = await game.ask((a) => { a.view.auto = false; return a.view.pitch; }); await page.evaluate(() => { window.dispatchEvent(new MouseEvent('mousemove', { movementY: 40 })); });
  await expect.poll(async () => before - (await game.ask((a) => a.view.pitch))).toBeGreaterThan(0.15);
  // Esc as the browser tells it while it holds the mouse, and the key itself right after it.
  await page.evaluate(() => { document.exitPointerLock(); }); await game.focused('start-continue'); await game.press('Escape'); await game.playing(false); await expect(game.id('page-start')).toBeVisible();
  await game.press('Enter'); await game.playing(); await game.press('Escape'); await game.playing(false); await expect.poll(() => page.evaluate(() => document.pointerLockElement)).toBeNull();
});

test('?play begins at once and leaves the saved colony alone', async ({ game, page }) => {
  await page.addInitScript(() => { localStorage.setItem('ant.save', '{"version":1,"data":{"nestmates":40}}'); });
  await game.open('&play'); await game.playing(); expect(await game.ask((a) => [a.run.ants, a.run.seed])).toEqual([13, 1]); await game.run(10); await game.press('Escape'); await game.focused('start-continue');
  expect(await game.kept('ant.save')).toBe('{"version":1,"data":{"nestmates":40}}'); expect(await game.kept('ant.chapter')).toBeNull();
});
