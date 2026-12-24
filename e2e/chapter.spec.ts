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
  await expect(game.id('status')).toContainText('Young 3'); await expect(game.id('quest')).toHaveText('Room to Grow: talk to Tilly');
  await game.press('Escape'); await game.focused('start-continue'); const saved = await game.colony(); expect(saved.quests).toMatchObject({ M1: 'done', M2: 'open', S2: 'open' }); expect(saved.brood).toHaveLength(3);
  await page.reload(); await game.focused('start-continue'); await expect(game.id('start-quest')).toContainText('Room to Grow'); await game.press('Enter'); await game.playing(); await expect(game.id('status')).toContainText('Young 3'); expect(await game.ask((a) => [a.run.seed, a.run.quests.state['M1']])).toEqual([saved.seed, 'done']);
});

test('digging: a load out of the wall and out of the nest counts, helpers dig on, and all of it is kept', async ({ game, page }) => {
  await game.keep({ seed: 3, playS: 200, nestmates: 15, quests: { M1: 'done', M2: 'active' }, loads: 3, store: { fruit: 3 } });
  await game.open(); await game.focused('start-continue'); await game.press('Enter'); await game.playing(); await expect(game.id('quest')).toHaveText('Room to Grow: 3 / 12 loads');
  const inD = () => game.ask((a) => { const f = a.world.nest.floor('D', 0.2, 0); a.walk.place({ x: f.x, y: f.y + 0.2, z: f.z }, { x: 1, y: 0, z: 0 }); a.view.forward = { x: 1, y: 0, z: 0 }; });
  const load = async () => { await expect(game.id('prompt')).toHaveText('Hold E to dig'); await page.keyboard.down('KeyE'); await expect(game.id('prompt')).toContainText(/Digging \d+%/); await expect(game.id('prompt')).toHaveText('Carry the soil outside'); await page.keyboard.up('KeyE'); };
  await inD(); await load();
  // Too near to the entrance it does not count; from there it is picked up again.
  await game.ask((a) => { a.go(2.9, -2); }); await expect(game.id('prompt')).toHaveText('Too close to the entrance'); await game.press('KeyQ'); await expect(game.id('prompt')).toContainText('Too close to the entrance. Pick it up'); expect(await game.ask((a) => [a.run.digging.dumped, a.run.digging.loose.length])).toEqual([3, 1]);
  await expect(game.id('prompt')).toHaveText('E to pick up'); await game.press('KeyE'); await expect(game.id('prompt')).toHaveText('Too close to the entrance'); await game.ask((a) => { a.go(6, -3); }); await expect(game.id('prompt')).toHaveText('Q to drop the soil here'); await game.press('KeyQ'); await expect(game.id('quest')).toHaveText('Room to Grow: 4 / 12 loads'); expect(await game.ask((a) => a.world.nest.digStage)).toBe(1);
  await page.reload(); await game.focused('start-continue'); await expect(game.id('start-quest')).toContainText('4 / 12 loads'); await game.press('Enter'); await game.playing(); expect((await game.colony()).loads).toBe(4); expect(await game.ask((a) => [a.run.digging.wall, a.world.nest.digStage])).toEqual([8, 1]);

  // The others are called.
  await inD(); await expect(game.id('guide')).toContainText('R calls others'); await game.press('KeyR'); await expect.poll(() => game.ask((a) => [a.run.colony.diggers, a.run.digging.wall])).toEqual([4, 4]);
  // Smelling in the nest explains the signs.
  await page.keyboard.down('KeyF'); await expect(game.id('guide')).toContainText('Green arrows: out'); await page.keyboard.up('KeyF'); await expect(game.id('guide')).not.toContainText('Green arrows');
});
