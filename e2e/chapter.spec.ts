import { expect, test } from './fixtures';
import { hunters, visit } from './hunt';

test.beforeEach(async ({ game }) => { await game.mouse(); });

test('the first quest: talk to the queen, bring five pieces, see her eggs, and find it all again', async ({ game }) => {
  await game.open(); await game.press('Enter'); await game.playing();
  await expect(game.id('quest')).toHaveText('A Hungry Queen: talk to Orsa'); await expect(game.id('guide')).toContainText('Follow the star');
  await visit(game); await game.press('KeyE'); await expect(game.id('talk-name')).toHaveText('Orsa'); await expect(game.id('talk-line')).toHaveText('You are awake, daughter. Good. So few of us are.'); await expect(game.id('talk-key')).toHaveText('E next');
  await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('I cannot lay on an empty stomach'); await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('five pieces of food'); await expect(game.id('talk-key')).toHaveText('E close'); await game.press('KeyE');
  await expect(game.id('talk')).toBeHidden(); await expect(game.id('quest')).toHaveText('A Hungry Queen: 0 / 5 pieces of food'); await expect(game.id('guide')).toBeHidden(); expect(await game.ask((a) => a.run.brood.young.length)).toBe(0);

  // Two pieces, then the page is left in the middle of the quest.
  await game.ask((a) => { a.run.body.place(a.world.nest.at('S')); });
  const bring = async (n: number) => { await game.ask((a) => { a.run.mandibles.carrying = 'seed'; }); await expect.poll(() => game.ask((a) => a.run.quests.count('M1'))).toBeGreaterThanOrEqual(n); };
  await bring(1); await bring(2); await game.press('Escape'); await game.focused('start-continue'); await expect(game.id('start-quest')).toContainText('A Hungry Queen');
  await game.reload(); await game.focused('start-continue'); await expect(game.id('start-quest')).toContainText('2 / 5 pieces of food'); await game.press('Enter'); await game.playing(); await expect(game.id('quest')).toContainText('2 / 5');

  await game.ask((a) => { a.run.body.place(a.world.nest.at('S')); }); for (const n of [3, 4, 5]) await bring(n);
  await expect(game.id('quest')).toHaveText('A Hungry Queen: go back to Orsa'); await visit(game); await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('I can smell it'); await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('first eggs'); await game.press('KeyE');
  await expect(game.id('status')).toContainText('Young 3'); await expect(game.id('quest')).toHaveText('Room to Grow: talk to Tilly');
  await game.press('Escape'); await game.focused('start-continue'); const saved = await game.colony(); expect(saved.quests).toMatchObject({ M1: 'done', M2: 'open', S2: 'open' }); expect(saved.brood).toHaveLength(3);
  await game.reload(); await game.focused('start-continue'); await expect(game.id('start-quest')).toContainText('Room to Grow'); await game.press('Enter'); await game.playing(); await expect(game.id('status')).toContainText('Young 3'); expect(await game.ask((a) => [a.run.seed, a.run.quests.state['M1']])).toEqual([saved.seed, 'done']);
});

test('digging: a load out of the wall and out of the nest counts, helpers dig on, and all of it is kept', async ({ game, page }) => {
  await game.keep({ seed: 3, playS: 200, nestmates: 15, quests: { M1: 'done', M2: 'active' }, loads: 2, store: { fruit: 3 } });
  await game.open(); await game.focused('start-continue'); await game.press('Enter'); await game.playing(); await expect(game.id('quest')).toHaveText('Room to Grow: 2 / 9 loads');
  const inD = () => game.ask((a) => { const f = a.world.nest.floor('D', 0.2, 0); a.walk.place({ x: f.x, y: f.y + 0.2, z: f.z }, { x: 1, y: 0, z: 0 }); a.view.forward = { x: 1, y: 0, z: 0 }; });
  const load = async () => { await expect(game.id('prompt')).toHaveText('Hold E to dig'); await page.keyboard.down('KeyE'); await expect(game.id('prompt')).toContainText(/Digging \d+%/); await expect(game.id('prompt')).toHaveText('Carry the soil outside'); await page.keyboard.up('KeyE'); };
  await inD(); await load();
  // Too near to the entrance it does not count; from there it is picked up again.
  await game.ask((a) => { a.go(2.9, -2); }); await expect(game.id('prompt')).toHaveText('Too close to the entrance'); await game.press('KeyQ'); await expect(game.id('prompt')).toContainText('Too close to the entrance. Pick it up'); expect(await game.ask((a) => [a.run.digging.dumped, a.run.digging.loose.length])).toEqual([2, 1]);
  await expect(game.id('prompt')).toHaveText('E to pick up'); await game.press('KeyE'); await expect(game.id('prompt')).toHaveText('Too close to the entrance'); await game.ask((a) => { a.go(6, -3); }); await expect(game.id('prompt')).toHaveText('Q to drop the soil here'); await game.press('KeyQ'); await expect(game.id('quest')).toHaveText('Room to Grow: 3 / 9 loads'); expect(await game.ask((a) => a.world.nest.digStage)).toBe(1);
  await game.reload(); await game.focused('start-continue'); await expect(game.id('start-quest')).toContainText('3 / 9 loads'); await game.press('Enter'); await game.playing(); expect((await game.colony()).loads).toBe(3); expect(await game.ask((a) => [a.run.digging.wall, a.world.nest.digStage])).toEqual([6, 1]);

  // The others are called.
  await inD(); await expect(game.id('guide')).toContainText('R calls others'); await game.press('KeyR'); await expect.poll(() => game.ask((a) => [a.run.colony.diggers, a.run.digging.wall])).toEqual([4, 2]);
  // Smelling in the nest explains the signs.
  await page.keyboard.down('KeyF'); await expect(game.id('guide')).toContainText('Green arrows: out'); await page.keyboard.up('KeyF'); await expect(game.id('guide')).not.toContainText('Green arrows');
});

test('the end of the chapter: the page, on with the game, and never again', async ({ game }) => {
  await game.keep(hunters('ready')); await game.open(); await game.press('Enter'); await game.playing(); await visit(game); await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('You brought them home, daughter'); await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('The path past the seeds is open'); await game.press('KeyE');
  await expect(game.id('chapter-page')).toBeVisible(); await game.playing(false); await game.focused('chapter-keep'); await expect(game.id('chapter-page')).toContainText('Chapter 1 complete'); await expect(game.id('chapter-page')).toContainText('Chapter 2 is still to come');
  await expect(game.id('chapter-figures')).toContainText('10 min'); await expect(game.id('chapter-figures').locator('dd').nth(1)).toHaveText('20'); await expect(game.page.getByRole('dialog', { name: 'Chapter 1 complete' })).toBeVisible();
  // The game stands still behind it, and the focus goes round.
  const at = await game.ask((a) => a.run.ticks); await game.press('Tab'); await game.focused('chapter-start'); await game.press('ArrowDown'); await game.focused('chapter-keep'); await game.page.waitForTimeout(200); expect(await game.ask((a) => a.run.ticks)).toBe(at);
  await game.press('Enter'); await game.playing(); await expect(game.id('chapter-page')).toBeHidden(); await game.run(20); await game.playing(); expect(await game.ask((a) => a.run.chapterEnds)).toBe(false);
  await game.press('Escape'); await game.focused('start-continue'); expect((await game.colony()).end).toMatchObject({ sideDone: 0 }); await game.reload(); await game.press('Enter'); await game.playing(); await game.run(20); await game.playing();
});

test('the way to the menu from a chapter that has just ended is saved at once (R4-1)', async ({ game }) => {
  await game.keep(hunters('ready')); await game.open(); await game.press('Enter'); await game.playing(); await visit(game); await game.press('KeyE'); await expect(game.id('talk')).toBeVisible();
  for (let i = 0; i < 6 && (await game.id('chapter-page').count()) === 0; i++) { await game.press('KeyE'); await game.page.waitForTimeout(300); }
  // Nothing is played between the choice, the look at the save, and the reload.
  await expect(game.id('chapter-page')).toBeVisible(); await game.press('ArrowDown'); await game.focused('chapter-start'); await game.press('Enter'); expect((await game.colony()).counters.chapterSeen).toBe(true); await expect(game.id('page-start')).toBeVisible();
  await game.reload(); await game.focused('start-continue'); await game.press('Enter'); await game.playing(); await game.run(20); await game.playing(); await expect(game.id('chapter-page')).toHaveCount(0);
});

test('a page of the chapter that was not answered comes again, and leads to the start screen', async ({ game }) => {
  await game.keep(hunters('done', { end: { playS: 4000, longestGapS: 100, sideDone: 1, births: 12, deaths: 3 }, counters: { chapterSeen: false } })); await game.open(); await game.press('Enter'); await expect(game.id('chapter-page')).toBeVisible(); await expect(game.id('chapter-figures')).toContainText('1 h 6 min');
  await game.press('ArrowDown', 'Enter'); await expect(game.id('page-start')).toBeVisible(); await game.focused('start-continue'); await game.press('Enter'); await game.playing(); await game.run(20); await game.playing(); expect((await game.colony()).counters.chapterSeen).toBeTruthy();
});

test('the page of the chapter: held keys choose nothing, Esc goes on, and a reload brings it only before the choice (U22)', async ({ game, page }) => {
  await game.keep(hunters('ready')); await game.open(); await game.press('Enter'); await game.playing(); await visit(game); await game.press('KeyE', 'KeyE'); await expect(game.id('talk-key')).toHaveText('E next'); await game.press('KeyE'); await expect(game.id('talk-key')).toHaveText('E close'); await expect(game.id('chapter-page')).toHaveCount(0);
  // Enter and Space are held since before; it opens after the last line, and both are let go there.
  await page.keyboard.down('Enter'); await page.keyboard.down('Space'); await game.press('KeyE'); await expect(game.id('chapter-page')).toBeVisible(); for (const key of ['Enter', 'Space']) { await page.keyboard.down(key); await page.keyboard.up(key); } await page.waitForTimeout(400); await expect(game.id('chapter-page')).toBeVisible(); await game.playing(false); await game.focused('chapter-keep');
  await expect(game.id('chapter-figures').locator('dt')).toHaveText(['Playing time', 'Ants', 'Born', 'Died', 'Food brought in', 'Ticks killed', 'Side quests done']);
  await game.reload(); await game.press('Enter'); await expect(game.id('chapter-page')).toBeVisible(); await page.waitForTimeout(400); await game.press('Escape'); await game.playing(); await expect(game.id('chapter-page')).toBeHidden(); await game.run(20); await game.playing();
  await game.reload(); await game.press('Enter'); await game.playing(); await game.run(20); await game.playing(); await expect(game.id('chapter-page')).toHaveCount(0);
});
