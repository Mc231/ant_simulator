import { expect, test, type Game } from './fixtures';

/** The last quest is open, and twenty ants live. */
const colony = (M4: string, more: object = {}) => ({ seed: 5, playS: 600, nestmates: 19, store: { fruit: 10, seed: 10, meat: 10, pile: [] }, quests: { M1: 'done', M2: 'done', M3: 'done', M4, S1: 'active', S2: 'active' }, loads: 9, ...more });
/** Asks Old Bark with the real key, and stands with all of them before the hollow. */
const march = async (game: Game) => {
  await game.ask((a) => { const { at } = a.run.dialogue.people.find((p) => p.who === 'bark')!; a.go(at.x + 0.7, at.z + 0.9); });
  await expect(game.id('prompt')).toHaveText('E to talk to Old Bark'); await game.press('KeyE'); await expect(game.id('talk-name')).toHaveText('Old Bark'); await game.press('KeyE');
  await expect(game.id('message')).toHaveText('Twelve march with you. Follow the star to Longshadow'); expect(await game.ask((a) => a.run.march.marchers.length)).toBe(12);
};
const near = (game: Game) => game.ask((a) => {
  const { hollow: h } = a.run.boss; a.go(h.x + 11.5, h.z); a.view.up = { x: 0, y: 1, z: 0 }; a.view.forward = { x: -1, y: 0, z: 0 };
  a.run.march.marchers.forEach(({ ant }, i) => { ant.x = h.x + 13 + (i % 3); ant.z = h.z - 2 + i * 0.4; }); a.run.march.elder.put({ x: h.x + 13, z: h.z + 3 }, { x: -1, y: 0, z: 0 });
});
/** Walks in with the real key until the fight is on. */
const enter = async (game: Game) => { await expect(game.id('warning')).toHaveText('Something large is breathing'); await expect(game.id('boss')).toBeHidden(); await game.page.keyboard.down('KeyW'); await expect(game.id('boss')).toBeVisible(); await game.page.keyboard.up('KeyW'); };
const visit = async (game: Game) => {
  await game.ask((a) => { const f = a.world.nest.floor('Q', 2.9, 0); a.walk.place({ x: f.x, y: f.y + 0.2, z: f.z }, { x: -1, y: 0, z: 0 }); a.view.forward = { x: -1, y: 0, z: 0 }; });
  await game.page.keyboard.down('KeyW'); await game.page.waitForFunction(() => document.querySelector('[data-testid=prompt]')?.textContent === 'E to talk to Orsa'); await game.page.keyboard.up('KeyW');
};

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
  await game.ask((a) => { a.run.boss.health = 1; }); await expect(game.id('boss')).toBeHidden({ timeout: 25_000 }); await expect(game.id('quest')).toHaveText('Longshadow: go back to Orsa'); await expect.poll(async () => (await game.colony()).quests.M4).toBe('ready');
});

test('the end of the chapter: the page, on with the game, and never again', async ({ game }) => {
  await game.keep(colony('ready')); await game.open(); await game.press('Enter'); await game.playing(); await visit(game); await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('You brought them home, daughter'); await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('The path past the seeds is open'); await game.press('KeyE');
  await expect(game.id('chapter-page')).toBeVisible(); await game.playing(false); await game.focused('chapter-keep'); await expect(game.id('chapter-page')).toContainText('Chapter 1 complete'); await expect(game.id('chapter-page')).toContainText('Chapter 2 is not made yet');
  await expect(game.id('chapter-figures')).toContainText('10 min'); await expect(game.id('chapter-figures').locator('dd').nth(1)).toHaveText('20'); await expect(game.page.getByRole('dialog', { name: 'Chapter 1 complete' })).toBeVisible();
  // The game stands still behind it, and the focus goes round.
  const at = await game.ask((a) => a.run.ticks); await game.press('Tab'); await game.focused('chapter-start'); await game.press('ArrowDown'); await game.focused('chapter-keep'); await game.page.waitForTimeout(200); expect(await game.ask((a) => a.run.ticks)).toBe(at);
  await game.press('Enter'); await game.playing(); await expect(game.id('chapter-page')).toBeHidden(); await game.run(20); await game.playing(); expect(await game.ask((a) => a.run.chapterEnds)).toBe(false);
  await game.press('Escape'); await game.focused('start-continue'); expect((await game.colony()).end).toMatchObject({ sideDone: 0 }); await game.reload(); await game.press('Enter'); await game.playing(); await game.run(20); await game.playing();
});

test('a page of the chapter that was not answered comes again, and leads to the start screen', async ({ game }) => {
  await game.keep(colony('done', { end: { playS: 4000, longestGapS: 100, sideDone: 1, births: 12, deaths: 3 }, counters: { chapterSeen: false } })); await game.open(); await game.press('Enter'); await expect(game.id('chapter-page')).toBeVisible(); await expect(game.id('chapter-figures')).toContainText('1 h 6 min');
  await game.press('ArrowDown', 'Enter'); await expect(game.id('page-start')).toBeVisible(); await game.focused('start-continue'); await game.press('Enter'); await game.playing(); await game.run(20); await game.playing(); expect((await game.colony()).counters.chapterSeen).toBeTruthy();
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
