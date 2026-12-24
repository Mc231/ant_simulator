import { expect, type Game } from './fixtures';

/** The last quest, and twenty ants live. */
export const hunters = (M4: string, more: object = {}) => ({ seed: 5, playS: 600, nestmates: 19, store: { fruit: 10, seed: 10, meat: 10, pile: [] }, quests: { M1: 'done', M2: 'done', M3: 'done', M4, S1: 'active', S2: 'active' }, loads: 9, ...more });
/** Puts the player beside Old Bark, and speaks to him with the real key. */
export const askBark = async (game: Game) => {
  await game.ask((a) => { const { at } = a.run.dialogue.people.find((p) => p.who === 'bark')!; a.go(at.x + 0.7, at.z + 0.9); a.view.up = { x: 0, y: 1, z: 0 }; a.view.forward = { x: -0.61, y: 0, z: -0.79 }; });
  await expect(game.id('prompt')).toHaveText('E to talk to Old Bark'); await game.press('KeyE'); await expect(game.id('talk-name')).toHaveText('Old Bark');
};
/** Asks him for the march. @param asked his box is open already */
export const march = async (game: Game, asked = false) => {
  if (!asked) await askBark(game);
  await game.press('KeyE');
  await expect(game.id('message')).toHaveText('Twelve march with you. Follow the star to Longshadow'); expect(await game.ask((a) => a.run.march.marchers.length)).toBe(12);
};
/** Puts all of them before the hollow. */
export const near = (game: Game) => game.ask((a) => {
  const { hollow: h } = a.run.boss; a.go(h.x + 11.5, h.z); a.view.up = { x: 0, y: 1, z: 0 }; a.view.forward = { x: -1, y: 0, z: 0 };
  a.run.march.marchers.forEach(({ ant }, i) => { ant.x = h.x + 13 + (i % 3); ant.z = h.z - 2 + i * 0.4; }); a.run.march.elder.put({ x: h.x + 13, z: h.z + 3 }, { x: -1, y: 0, z: 0 });
});
/** Walks in with the real key until the fight is on. */
export const enter = async (game: Game) => { await expect(game.id('warning')).toHaveText('Something large is breathing'); await expect(game.id('boss')).toBeHidden(); await game.page.keyboard.down('KeyW'); await expect(game.id('boss')).toBeVisible(); await game.page.keyboard.up('KeyW'); };
/** Stands at the edge of the queen's room and walks to her with the real key. */
export const visit = async (game: Game) => {
  await game.ask((a) => { const f = a.world.nest.floor('Q', 2.9, 0); a.walk.place({ x: f.x, y: f.y + 0.2, z: f.z }, { x: -1, y: 0, z: 0 }); a.view.forward = { x: -1, y: 0, z: 0 }; });
  await game.page.keyboard.down('KeyW'); await game.page.waitForFunction(() => document.querySelector('[data-testid=prompt]')?.textContent === 'E to talk to Orsa'); await game.page.keyboard.up('KeyW');
};
