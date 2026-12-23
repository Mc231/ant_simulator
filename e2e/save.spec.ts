import { expect, test } from './fixtures';

test('a colony is saved, goes on after a reload, and is replaced only after the question', async ({ game, page }) => {
  await game.open(); await game.press('Enter'); await game.playing();
  // Food with the real keys, carried home by the hook.
  await game.ask((a) => { a.go(17.1, -22.9); }); await page.keyboard.down('KeyE'); await expect.poll(() => game.ask((a) => a.run.mandibles.carrying)).toBe('fruit'); await page.keyboard.up('KeyE');
  await game.ask((a) => { a.run.body.place(a.world.nest.at('S')); a.run.brood.layFree(2, 13); }); await expect.poll(() => game.ask((a) => a.run.playerDeliveries)).toBe(1);
  // A piece put down far from the nest lies there after the reload.
  await game.ask((a) => { a.go(50, -8); a.run.mandibles.carrying = 'seed'; }); await game.press('KeyQ'); await expect.poll(() => game.ask((a) => a.run.food.loose.map((l) => [l.kind, Math.round(l.x), Math.round(l.z)]))).toEqual([['seed', 50, -8]]);
  await game.press('Escape'); await game.focused('start-continue'); await expect(game.id('start-continue')).toContainText('13 ants');
  const saved = await game.colony(); expect(saved).toMatchObject({ nestmates: 12, store: { fruit: 3 }, counters: { playerDeliveries: 1 } }); expect(saved.brood).toHaveLength(2);
  expect(JSON.parse((await game.kept('ant.chapter'))!).data).toMatchObject({ chapterDone: false, playS: saved.playS });

  await page.reload(); await game.focused('start-continue'); await expect(game.id('start-continue')).toContainText('13 ants'); await game.press('Enter'); await game.playing();
  await expect(game.id('status')).toContainText('Food in the nest 6'); await expect(game.id('status')).toContainText('Young 2'); expect(await game.ask((a) => a.run.seed)).toBe(saved.seed); expect(await game.ask((a) => a.run.ticks / 30)).toBeGreaterThanOrEqual(saved.playS); expect(await game.ask((a) => a.run.food.loose.map((l) => [l.kind, Math.round(l.x), Math.round(l.z)]))).toEqual([['seed', 50, -8]]);

  // Cancel has the focus, and leads back to where it was asked.
  await game.press('Escape'); await game.focused('start-continue'); await game.press('Tab', 'Enter'); await game.focused('replace-no'); await expect(game.id('page-replace')).toContainText('This replaces your colony of 13 ants');
  await game.press('Enter'); await game.focused('start-new'); await game.press('Enter', 'Escape'); await game.focused('start-new'); expect((await game.colony()).seed).toBe(saved.seed);
  await game.press('Enter', 'ArrowUp'); await game.focused('replace-yes'); await game.press('Enter'); await game.playing(); await expect(game.id('status')).toContainText('Food in the nest 5'); await expect(game.id('status')).toContainText('Young 0');
  await game.run(5); await game.press('Escape'); await game.focused('start-continue'); const next = await game.colony(); expect(next.seed).not.toBe(saved.seed); expect(next.playS).toBeLessThan(10);
});

test('a broken save is copied and reported; one that cannot be copied is lost only after a question', async ({ game, page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('ant.save')) localStorage.setItem('ant.save', 'broken');
    const put = Storage.prototype.setItem; Storage.prototype.setItem = function (k: string, v: string) { if (sessionStorage.length && k.startsWith('ant.save.broken')) throw new Error('full'); put.call(this, k, v); };
  });
  await game.open(); await game.focused('start-new'); await expect(game.id('start-note')).toHaveText('The saved colony could not be read. A copy was kept'); expect(await game.kept('ant.save.broken')).toBe('broken'); expect(await game.kept('ant.save')).toBe('broken');
  await page.evaluate(() => { localStorage.setItem('ant.save', 'worse'); sessionStorage.setItem('full', '1'); }); await page.reload();
  await game.focused('start-new'); await expect(game.id('start-note')).toContainText('no copy'); await game.press('Enter'); await game.focused('replace-no'); await expect(game.id('page-replace')).toContainText('The old save cannot be kept. Start anyway?');
  await game.press('Escape'); expect(await game.kept('ant.save')).toBe('worse'); await game.press('Enter', 'Tab', 'Enter'); await game.playing(); await game.run(5); await game.press('Escape'); await game.focused('start-continue'); expect((await game.colony()).nestmates).toBe(12);
});

test('without storage the game goes on in memory and says so once', async ({ game, page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('blocked', 'SecurityError'); } }); });
  await game.open(); await game.press('Enter'); await game.playing(); await game.run(10); await game.press('Escape'); await expect(game.id('start-note')).toHaveText('Saving does not work in this browser');
  const ticks = await game.ask((a) => a.run.ticks); await game.press('Tab', 'Tab', 'Enter', 'Space'); await page.waitForTimeout(300); await game.press('Escape'); await game.focused('start-settings'); await game.press('Escape'); await game.playing(); await game.run(5); expect(await game.ask((a) => a.run.ticks)).toBeLessThan(ticks + 150);
  await game.press('Escape'); await game.focused('start-continue'); await expect(game.id('start-note')).toHaveCount(0);
});

test('a colony that has died out is deleted with Enter', async ({ game }) => {
  await game.open(); await game.press('Enter'); await game.playing(); await game.run(5); await game.press('Escape'); await game.focused('start-continue'); expect(await game.kept('ant.save')).not.toBeNull(); await game.press('Enter'); await game.playing();
  await game.ask((a) => { while (a.run.colony.giveUp()); a.run.health.value = 0; }); await expect(game.id('prompt')).toContainText('The colony has died out'); expect(await game.kept('ant.save')).not.toBeNull();
  await game.press('Enter'); await game.focused('start-new'); await expect(game.id('start-continue')).toHaveCount(0); expect(await game.kept('ant.save')).toBeNull(); await game.press('Enter'); await game.playing(); expect(await game.ask((a) => [a.run.ants, a.run.ended])).toEqual([13, false]);
});
