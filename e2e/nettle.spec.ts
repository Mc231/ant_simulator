import { expect, test } from './fixtures';

test.beforeEach(async ({ game }) => { await game.mouse(); });

test('Nettle: she is freed by talking, comes home, goes with the player, waits, and is still there after a reload', async ({ game }) => {
  await game.keep({ seed: 3, playS: 200, nestmates: 12, quests: { M1: 'done', M2: 'done', M3: 'active', S1: 'active' }, store: { fruit: 6 } });
  await game.open(); await game.focused('start-continue'); await game.press('Enter'); await game.playing(); await expect(game.id('quest')).toHaveText('Meat for the Young: 13 / 20 ants'); await game.press('Tab'); await expect(game.id('quest')).toHaveText('Nettle Is Missing: look by the big stone'); await expect(game.id('companion')).toBeEmpty();
  // While her tick lives she warns and cannot be freed.
  await game.ask((a) => { a.go(38.4, 23.4); a.view.forward = { x: 0.7, y: 0, z: 0.7 }; }); await expect(game.id('call')).toContainText('Tick. Behind you.');
  await game.ask((a) => { const t = a.run.enemy.guard!; t.health = 0; t.state = 'dead'; a.go(40.3, 25.1); }); await expect(game.id('quest')).toHaveText('Nettle Is Missing: free her'); await expect(game.id('prompt')).toHaveText('E to talk to Nettle');
  await game.press('KeyE'); await expect(game.id('talk-name')).toHaveText('Nettle'); await expect(game.id('talk-line')).toHaveText('I had it.'); await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('Leg is stuck'); await game.press('KeyE'); await expect(game.id('quest')).toHaveText('Nettle Is Missing: walk home with her'); expect(await game.ask((a) => a.run.nettle.errand)).toBe('limping');
  // The way home is long: she begins its last steps here.
  await game.ask((a) => { const p = a.run.nettle.who.position; a.go(3.4, 3.9); a.run.nettle.put('limping', { x: 4.6, y: p.y, z: 4.2 }, { x: -1, y: 0, z: -1 }); }); await expect(game.id('quest')).toHaveText('Nettle Is Missing: go back to Old Bark');
  await expect(game.id('prompt')).toHaveText('E to talk to Old Bark'); await game.press('KeyE'); await expect(game.id('talk-line')).toContainText('only one limping'); await game.press('KeyE'); await expect(game.id('talk-name')).toHaveText('Nettle'); await game.press('KeyE');
  await expect(game.id('companion')).toHaveText('Nettle 60 / 60'); await expect(game.id('message')).toHaveText('G: Nettle waits, or comes', { timeout: 15_000 });
  await game.press('KeyG'); await expect(game.id('companion')).toHaveText('Nettle 60 / 60, waits'); await expect(game.id('blow')).toHaveText('Nettle waits here'); await game.press('KeyG'); await expect(game.id('companion')).toHaveText('Nettle 60 / 60'); await expect(game.id('blow')).toHaveText('Nettle comes with you');

  await game.press('Escape'); await game.focused('start-continue'); expect(await game.colony()).toMatchObject({ quests: { S1: 'done' }, s1Step: 'home', s1TickDead: true });
  await game.reload(); await game.focused('start-continue'); await game.press('Enter'); await game.playing(); await expect(game.id('companion')).toHaveText('Nettle 60 / 60');
  expect(await game.ask((a) => { const p = a.run.nettle.who.position, q = a.run.body.position; return a.run.nettle.errand + String(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 3) + String(a.run.enemy.guard); })).toBe('withtruenull');
});
