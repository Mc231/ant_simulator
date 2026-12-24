import { expect, test, type Game } from './fixtures';

// Only the test of the real focus does without the played mouse.
test.beforeEach(async ({ game }, { title }) => { if (!title.includes('really loses the focus')) await game.mouse(); });

test('a colony is saved, goes on after a reload, and is replaced only after the question', async ({ game, page }) => {
  await game.open(); await game.press('Enter'); await game.playing();
  // Food with the real keys, carried home by the hook.
  await game.ask((a) => { a.go(17.1, -22.9); }); await page.keyboard.down('KeyE'); await expect.poll(() => game.ask((a) => a.run.mandibles.carrying)).toBe('fruit'); await page.keyboard.up('KeyE');
  await game.ask((a) => { a.run.body.place(a.world.nest.at('S')); a.run.brood.layFree(2, 13); }); await expect.poll(() => game.ask((a) => a.run.playerDeliveries)).toBe(1);
  // A piece put down far from the nest lies there after the reload.
  await game.ask((a) => { a.go(50, -8); a.run.mandibles.carrying = 'seed'; }); await game.press('KeyQ'); await expect.poll(() => game.ask((a) => a.run.food.loose.map((l) => [l.kind, Math.round(l.x), Math.round(l.z)]))).toEqual([['seed', 50, -8]]);
  await game.press('Escape'); await game.focused('start-continue'); await expect(game.id('pause-colony')).toContainText('Ants 13');
  const saved = await game.colony(); expect(saved).toMatchObject({ nestmates: 12, store: { fruit: 3 }, counters: { playerDeliveries: 1 } }); expect(saved.brood).toHaveLength(2);
  expect(JSON.parse((await game.kept('ant.chapter'))!).data).toMatchObject({ chapterDone: false, playS: saved.playS });

  await game.reload(); await game.focused('start-continue'); await expect(game.id('start-continue')).toContainText('13 ants'); await game.press('Enter'); await game.playing();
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
  await page.evaluate(() => { localStorage.setItem('ant.save', 'worse'); sessionStorage.setItem('full', '1'); }); await game.reload();
  await game.focused('start-new'); await expect(game.id('start-note')).toContainText('no copy'); await game.press('Enter'); await game.focused('replace-no'); await expect(game.id('page-replace')).toContainText('The old save cannot be kept. Start anyway?');
  await game.press('Escape'); expect(await game.kept('ant.save')).toBe('worse'); await game.press('Enter', 'Tab', 'Enter'); await game.playing(); await game.run(5); await game.press('Escape'); await game.focused('start-continue'); expect((await game.colony()).nestmates).toBe(12);
});

test('without storage the game goes on in memory and says so once', async ({ game, page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('blocked', 'SecurityError'); } }); });
  await game.open(); await game.press('Enter'); await game.playing(); await game.run(10); await game.press('Escape'); await expect(game.id('start-note')).toHaveText('Saving does not work in this browser');
  const ticks = await game.ask((a) => a.run.ticks); await game.press('Tab', 'Tab', 'Enter', 'Space'); await page.waitForTimeout(300); await game.press('Escape'); await game.focused('start-settings'); await game.press('Escape'); await game.playing(); await game.run(5); expect(await game.ask((a) => a.run.ticks)).toBeLessThan(ticks + 150);
  await game.press('Escape'); await game.focused('start-continue'); await expect(game.id('start-note')).toHaveCount(0);
});

/** A colony that is saved, and whose last ant dies then. */
const doomed = async (game: Game) => {
  await game.press('Enter'); await game.playing(); await game.run(5); await game.press('Escape'); await game.focused('start-continue'); expect(await game.kept('ant.save')).not.toBeNull(); await game.press('Enter'); await game.playing();
};
const ended = (game: Game) => expect(game.id('page-ended')).toBeVisible({ timeout: 15_000 });
const kept = async (game: Game, after: string) => { expect(await game.kept('ant.save'), after).not.toBeNull(); };

test('nothing but its button deletes a colony that has died out: not a lost mouse, a hidden tab, Esc, keys held since before, or a reload', async ({ game, page }) => {
  await game.mouse(); await game.open(); await doomed(game); await expect.poll(() => page.evaluate(() => document.pointerLockElement?.tagName)).toBe('CANVAS');
  await page.keyboard.down('Space'); await page.keyboard.down('Enter'); await game.dies();
  // The 3 s: the mouse is given back, nothing is written over the picture, and no key counts.
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull(); await expect(game.id('status')).toBeHidden(); await expect(game.id('prompt')).toBeHidden(); expect(await game.ask((a) => a.shell.state)).toBe('play');
  await page.evaluate(() => { document.dispatchEvent(new Event('pointerlockchange')); window.dispatchEvent(new Event('blur')); }); await game.hide(true); await game.hide(false); await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); }); await game.press('Escape', 'Tab', 'KeyE');
  await page.keyboard.down('Space'); await page.keyboard.down('Enter'); await kept(game, 'in the 3 s'); await expect(game.id('page-ended')).toHaveCount(0);
  await ended(game); await game.focused('ended-start'); await expect(game.id('page-ended')).toContainText('The colony has died out'); await expect(game.id('page-ended')).toContainText('0 minutes, 0 food brought in'); await expect(game.id('dusk')).toHaveCount(0);
  // The same keys repeat and come up on the page.
  for (const k of ['Space', 'Enter']) { await page.keyboard.down(k); await page.keyboard.down(k); await page.keyboard.up(k); }
  await page.waitForTimeout(400); await game.press('Escape'); await page.mouse.click(1000, 600); await page.evaluate(() => { document.dispatchEvent(new Event('pointerlockchange')); window.dispatchEvent(new Event('blur')); }); await game.hide(true); await game.hide(false);
  await expect(game.id('page-ended')).toBeVisible(); await game.focused('ended-start'); await kept(game, 'on the page');
  await game.reload(); await game.focused('start-continue'); await game.press('Enter'); await game.playing(); expect(await game.ask((a) => [a.run.ants, a.run.ended])).toEqual([13, false]);
  // Closed in the 3 s it is there again, too.
  await game.dies(); await game.reload(); await game.focused('start-continue'); await kept(game, 'after a reload in the 3 s');
});

test('a window that really loses the focus does not delete it either', async ({ game, page }) => {
  // Playwright plays that every page has the focus; here it does not. It cannot be made to hide one: that is played in the test above.
  const cdp = await page.context().newCDPSession(page);
  const { windowId } = await cdp.send('Browser.getWindowForTarget'), size = (windowState: 'minimized' | 'normal') => cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState } });
  const lost = async () => { for (let i = 0; i < 20; i++) { if (!(await page.evaluate(() => document.hasFocus()))) return true; await page.waitForTimeout(100); } return false; };
  /** Another window comes to the front. On some days the system leaves the focus where it was (B-17): then this one is put away. Only if it keeps the focus even so, there is nothing to test. */
  const away = async (when: string) => {
    // Anew each time: whatever loads a page anew plays the focus again.
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    const other = await page.context().newPage(); await other.goto('about:blank'); await other.bringToFront(); let gone = await lost();
    if (!gone) { await size('minimized'); gone = await lost(); }
    test.skip(!gone, `this computer does not take the focus from the window (${when}): document.hasFocus() stays true with another window in front and with this one minimized`);
    await other.waitForTimeout(300); await kept(game, when); await size('normal'); await page.bringToFront(); await other.close(); await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(true); await kept(game, `back ${when}`);
  };
  await game.open(); await doomed(game); await game.dies(); await away('in the 3 s'); await ended(game); await away('on the page'); await expect(game.id('page-ended')).toBeVisible(); await game.reload(); await game.focused('start-continue');
});

test('Enter, Space or a click on Start again deletes it, and a double click does not begin the next one', async ({ game, page }) => {
  await game.open();
  for (const way of ['Enter', 'Space', 'click', 'dblclick'] as const) {
    await doomed(game); await game.dies(); await ended(game); await kept(game, way);
    if (way === 'click' || way === 'dblclick') await game.id('ended-start')[way](); else await game.press(way);
    await game.focused('start-new'); await expect(game.id('start-continue')).toHaveCount(0); await expect(game.id('start-note')).toHaveCount(0); expect(await game.kept('ant.save'), way).toBeNull(); await page.waitForTimeout(200); expect(await game.ask((a) => a.shell.state)).toBe('title');
    // The page of the browser waits between two clicks as long as somebody who means them.
    await page.mouse.move(1100, 650); await page.waitForTimeout(600);
  }
  await game.press('Enter'); await game.playing(); expect(await game.ask((a) => [a.run.ants, a.run.ended])).toEqual([13, false]);
});

for (const how of ['throws', 'does nothing'] as const) test(`a save that cannot be deleted because the browser ${how}: it is said, and the next colony replaces it`, async ({ game, page }) => {
  await page.addInitScript((throws) => { Storage.prototype.removeItem = () => { if (throws) throw new Error('no'); }; }, how === 'throws');
  await game.open(); await doomed(game); await game.dies(); await ended(game); const old = (await game.colony()).seed; await game.press('Enter'); await game.focused('start-new');
  await expect(game.id('start-note')).toHaveText('The old colony could not be deleted. It will be back when the page is opened again'); await expect(game.id('start-continue')).toHaveCount(0); expect((await game.colony()).seed).toBe(old);
  await game.press('Enter'); await game.playing(); await game.run(5); expect((await game.colony()).seed).toBe(old); await game.press('Escape'); await game.focused('start-continue'); await expect(page.getByText('could not be deleted')).toHaveCount(0); expect((await game.colony()).seed).not.toBe(old);
});

test('graphics that are lost while it gets dark leave the save, and no page listens behind the fault', async ({ game }) => {
  await game.open(); await doomed(game); await game.dies(); await game.ask((a) => { a.stage.renderer.onDeviceLost({ api: 'WebGPU', message: 'test', reason: null }); }); await expect(game.id('failed-graphics')).toBeVisible(); await game.focused('failed-reload');
  await game.page.waitForTimeout(3500); await expect(game.id('page-ended')).toHaveCount(0); await kept(game, 'lost graphics'); await game.press('Enter'); await expect(game.id('failed-graphics')).toHaveCount(0); await game.focused('start-continue');
});

/** What another window of the browser does: it plays on with the saved colony, and saves. */
const elsewhere = (game: Game, playS: number) => game.page.evaluate((s) => { const all = JSON.parse(localStorage.getItem('ant.save')!); all.data.playS = s; localStorage.setItem('ant.save', JSON.stringify(all)); }, playS);
const OTHER = 'Another window has saved a colony since. This one is no longer saved', PAUSED = `${OTHER}. Reload the page to play that one`;

test('Continue goes on with what another window has saved meanwhile (R4-2)', async ({ game }) => {
  await game.mouse(); await game.keep({ nestmates: 12, playS: 100 }); await game.open(); await elsewhere(game, 5000); await game.press('Enter'); await game.playing(); expect(await game.ask((a) => a.run.seconds)).toBeGreaterThanOrEqual(5000);
  await game.run(5); await game.press('Escape'); await game.focused('start-continue'); await expect(game.id('start-note')).not.toContainText(OTHER); expect((await game.colony()).playS).toBeGreaterThan(5000);
});

test('the save of another window is neither replaced nor deleted without a word (R4-2)', async ({ game }) => {
  await game.mouse(); await game.learned('saved'); await game.keep({ nestmates: 12, playS: 100 }); await game.open(); await game.press('Enter'); await game.playing(); await game.run(5); await elsewhere(game, 5000);
  const same = async () => { expect((await game.colony()).playS).toBe(5000); };
  // In play, on the pause, and when the page is hidden. The words of the note are read out with the choice that has the focus.
  await game.hide(true); await game.hide(false); await expect(game.id('message')).toHaveText(OTHER); await same(); await game.press('Escape'); await game.focused('start-continue'); await expect(game.id('start-note')).toHaveText(PAUSED); await expect(game.id('start-continue')).toHaveAccessibleDescription(PAUSED); await same();
  // A new colony asks, and Cancel leaves everything.
  await game.press('ArrowDown', 'Enter'); await game.focused('replace-no'); await expect(game.id('page-replace')).toContainText('This replaces your colony of 13 ants and the one that another window has saved'); await game.press('Enter'); await game.focused('start-new'); await same();
  // The colony dies out here: the other one stays, and is offered.
  await game.press('ArrowUp', 'Enter'); await game.playing(); await game.dies(); await ended(game); await same(); await game.press('Enter'); await game.focused('start-continue'); await expect(game.id('start-note')).toHaveText('Another window has saved a colony since. It was kept'); await same();
  await game.reload(); await game.focused('start-continue'); await same();
});

test('Replace replaces the save of another window too, once it was asked about (R4-2)', async ({ game }) => {
  await game.mouse(); await game.keep({ nestmates: 12, playS: 100 }); await game.open(); await game.press('ArrowDown', 'Enter'); await game.focused('replace-no'); await elsewhere(game, 5000);
  // It saved while the question stood there: that is another question.
  await game.press('ArrowUp', 'Enter'); await expect(game.id('page-replace')).toContainText('another window has saved'); await game.focused('replace-no'); expect((await game.colony()).playS).toBe(5000);
  await game.press('ArrowUp', 'Enter'); await game.playing(); await game.run(5); await game.press('Escape'); await game.focused('start-continue'); expect((await game.colony()).playS).toBeLessThan(100);
});
