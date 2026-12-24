import { expect, test } from './fixtures';

test('the first quest: talk to the queen, bring five pieces, see her eggs, and find it all again', async ({ game, page }) => {
  await game.open(); await game.press('Enter'); await game.playing();
  await expect(game.id('quest')).toHaveText('A Hungry Queen: talk to Orsa'); await expect(game.id('guide')).toContainText('Follow the star');
  /** Stands at the edge of the queen's room and walks to her with the real key. */
  const visit = async () => {
    await game.ask((a) => { const f = a.world.nest.floor('Q', 2.9, 0); a.walk.place({ x: f.x, y: f.y + 0.2, z: f.z }, { x: -1, y: 0, z: 0 }); a.view.forward = { x: -1, y: 0, z: 0 }; });
    await page.keyboard.down('KeyW'); await page.waitForFunction(() => document.querySelector('[data-testid=prompt]')?.textContent === 'E to talk to Orsa'); await page.keyboard.up('KeyW');
  };
  await visit(); await game.press('KeyE'); await expect(game.id('talk-name')).toHaveText('Orsa'); await expect(game.id('talk-line')).toHaveText('You are awake, daughter. Good. So few of us are.');
  await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('I cannot lay on an empty stomach'); await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('five pieces of food'); await game.press('KeyE');
  await expect(game.id('talk')).toBeHidden(); await expect(game.id('quest')).toHaveText('A Hungry Queen: 0 / 5 pieces of food'); await expect(game.id('guide')).toBeHidden(); expect(await game.ask((a) => a.run.brood.young.length)).toBe(0);

  // Two pieces, then the page is left in the middle of the quest.
  await game.ask((a) => { a.run.body.place(a.world.nest.at('S')); });
  const bring = async (n: number) => { await game.ask((a) => { a.run.mandibles.carrying = 'seed'; }); await expect.poll(() => game.ask((a) => a.run.quests.count('M1'))).toBeGreaterThanOrEqual(n); };
  await bring(1); await bring(2); await game.press('Escape'); await game.focused('start-continue'); await expect(game.id('start-quest')).toContainText('A Hungry Queen');
  await page.reload(); await game.focused('start-continue'); await expect(game.id('start-quest')).toContainText('2 / 5 pieces of food'); await game.press('Enter'); await game.playing(); await expect(game.id('quest')).toContainText('2 / 5');

  await game.ask((a) => { a.run.body.place(a.world.nest.at('S')); }); for (const n of [3, 4, 5]) await bring(n);
  await expect(game.id('quest')).toHaveText('A Hungry Queen: go back to Orsa'); await visit(); await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('I can smell it'); await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('first eggs'); await game.press('KeyE');
  await expect(game.id('status')).toContainText('Young 3'); await expect(game.id('quest')).toHaveText('The High View: talk to Old Bark');
  await game.press('Escape'); await game.focused('start-continue'); const saved = await game.colony(); expect(saved.quests).toMatchObject({ M1: 'done', M2: 'closed', S2: 'open' }); expect(saved.brood).toHaveLength(3);
  await page.reload(); await game.focused('start-continue'); await expect(game.id('start-quest')).toContainText('The High View'); await game.press('Enter'); await game.playing(); await expect(game.id('status')).toContainText('Young 3'); expect(await game.ask((a) => [a.run.seed, a.run.quests.state['M1']])).toEqual([saved.seed, 'done']);
});
