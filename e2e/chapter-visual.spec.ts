import { expect, test, type Game } from './fixtures';
import { hunters } from './hunt';

test.beforeEach(async ({ game }) => { await game.mouse(); await game.still(); });

/** Who and what chapter 1 shows, each from a fixed place at a fixed tick (docs/specs/chapter-1.md, Q16). The game's own settings, reduced motion, time by hand: two runs draw the same picture. */
test.use({ viewport: { width: 1280, height: 720 }, contextOptions: { reducedMotion: 'reduce' } });

interface Hand { left: number; until: string | null; steps: number }
/** Begins a saved colony with time in the hand of the test: one tick with each picture, and none unless asked. */
const begin = async (game: Game, data: object) => {
  await game.keep(data); await game.open('', ''); await game.focused('start-continue');
  await game.page.evaluate(() => {
    const a = window.__ant, w = window as unknown as { hand: Hand }; w.hand = { left: 0, until: null, steps: 0 };
    a.timer.getDelta = () => { if (w.hand.until && (a.run.boss.state === w.hand.until || a.run.battle === w.hand.until)) w.hand.left = 0; if (w.hand.left < 1) return 0; w.hand.left--; w.hand.steps++; return 1 / 30; };
  });
  await game.press('Enter'); await game.playing();
};
/** Lets so many ticks pass, or fewer if Longshadow or the fight comes into that state. */
const step = async (game: Game, ticks: number, until: string | null = null) => { await game.page.evaluate(([n, u]) => { Object.assign((window as unknown as { hand: Hand }).hand, { left: n, until: u }); }, [ticks, until] as const); await game.page.waitForFunction(() => (window as unknown as { hand: Hand }).hand.left < 1, null, { timeout: 60_000 }); };
/** Looks from one place to another in a room of the nest; both are given from its middle. */
const inside = (game: Game, room: string, from: readonly [number, number], to: readonly [number, number], pitch = 0) => game.page.evaluate(([r, [fx, fz], [tx, tz], up]) => {
  const a = window.__ant, f = a.world.nest.floor(r, fx, fz), l = Math.hypot(tx - fx, tz - fz), look = { x: (tx - fx) / l, y: 0, z: (tz - fz) / l };
  a.walk.place({ x: f.x, y: f.y + 0.2, z: f.z }, look); a.view.up = { x: 0, y: 1, z: 0 }; a.view.forward = look; a.view.pitch = up;
}, [room, from, to, pitch] as const);
/** Looks at somebody above ground, from so far away. */
const outside = (game: Game, at: { x: number; z: number }, dx: number, dz: number) => game.page.evaluate(([x, z, p, q]) => { const a = window.__ant, l = Math.hypot(p, q); a.go(x + p, z + q); a.view.up = { x: 0, y: 1, z: 0 }; a.view.forward = { x: -p / l, y: 0, z: -q / l }; a.view.pitch = 0; }, [at.x, at.z, dx, dz] as const);
/** The picture without the read-out, which has its own. After a change of the look delete the old pictures: `--update-snapshots` alone keeps every one that is still within the tolerance. */
const same = async (game: Game, name: string) => {
  await game.page.addStyleTag({ content: '.ui { display: none !important; }' }); const from = Number(await game.page.locator('html').getAttribute('data-frames')); await expect.poll(async () => Number(await game.page.locator('html').getAttribute('data-frames'))).toBeGreaterThan(from + 30);
  await expect(game.page).toHaveScreenshot(`${name}.png`, { maxDiffPixelRatio: 0.02, scale: 'css', timeout: 20_000 });
};
const young = [{ age: 10 }, { age: 40 }, { age: 100 }, { age: 220 }];

test('Orsa in her room', async ({ game }) => { await begin(game, hunters('open')); await inside(game, 'Q', [2.4, 0.5], [0, 0], 0.12); await step(game, 60); await same(game, 'orsa'); });
test('Tilly and the brood', async ({ game }) => {
  await begin(game, hunters('open', { brood: young }));
  // She with the egg in her jaws, and eggs, larva and cocoon whole beside her.
  await inside(game, 'N', [0.1, 2.0], [0.9, 0.4], -0.02); await step(game, 60); await same(game, 'tilly');
});
test('Old Bark on the mound', async ({ game }) => { await begin(game, hunters('open')); await outside(game, await game.ask((a) => a.run.dialogue.people.find((p) => p.who === 'bark')!.at), -0.4, -1.0); await step(game, 60); await same(game, 'bark'); });
test('Nettle under the big stone', async ({ game }) => { await begin(game, hunters('open')); await outside(game, await game.ask((a) => a.run.nettle.who.position), 1.15, -0.55); await step(game, 60); await same(game, 'nettle'); });
/** From the mouth of the tunnel, where the player comes in: the wall across from it is dug away. */
for (const [name, loads] of [['before', 0], ['after', 9]] as const) test(`the new room ${name} it is dug`, async ({ game }) => { await begin(game, hunters(loads ? 'open' : 'closed', loads ? {} : { loads, quests: { M1: 'done', M2: 'active' } })); await inside(game, 'D', [-0.8, 1.2], [0.55, -0.82], -0.4); await step(game, 60); await same(game, `room-${name}`); });
for (const state of ['lifting', 'held'] as const) test(`Longshadow, ${state}`, async ({ game, page }) => {
  test.setTimeout(120_000); await begin(game, hunters('active')); await outside(game, await game.ask((a) => a.run.dialogue.people.find((p) => p.who === 'bark')!.at), 0.7, 0.9); await step(game, 5);
  for (let i = 0; i < 2; i++) { await page.keyboard.press('KeyE'); await step(game, 5); }
  await game.ask((a) => { const { hollow: h } = a.run.boss; a.go(h.x + 11.5, h.z); a.view.up = { x: 0, y: 1, z: 0 }; a.view.forward = { x: -1, y: 0, z: 0 }; a.run.march.marchers.forEach(({ ant }, i) => { ant.x = h.x + 13 + (i % 3); ant.z = h.z - 2 + i * 0.4; }); a.run.march.elder.put({ x: h.x + 13, z: h.z + 3 }, { x: -1, y: 0, z: 0 }); });
  await page.keyboard.down('KeyW'); await step(game, 120, 'on'); await page.keyboard.up('KeyW'); expect(await game.ask((a) => a.run.battle)).toBe('on'); await step(game, 900, state); expect(await game.ask((a) => a.run.boss.state)).toBe(state);
  // From sides where nothing grows between. Held it is seen from nearer, with those who pull at its legs left, right and before it.
  if (state === 'held') await game.ask((a) => { const { position: p } = a.run.boss; a.go(p.x - 1.5, p.z - 3.6); }); else await game.ask((a) => { const { position: p } = a.run.boss; a.go(p.x + 4.9, p.z - 3.2); }); await step(game, 14); expect(await game.ask((a) => a.run.boss.state)).toBe(state);
  await game.ask((a) => { const { position: p } = a.run.boss, q = a.run.body.position, l = Math.hypot(p.x - q.x, p.z - q.z); a.view.forward = { x: (p.x - q.x) / l, y: 0, z: (p.z - q.z) / l }; a.view.pitch = -0.06; }); await step(game, 1); await same(game, `longshadow-${state}`);
});
