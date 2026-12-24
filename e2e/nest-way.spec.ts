import { expect, test, type Game } from './fixtures';

/** Finding the way in the nest with real keys (docs/specs/nest-way.md, W6). */
test.beforeEach(async ({ game }) => { await game.mouse(); });

/** Puts the player of a new colony on the mound, looking at the entrance. */
const before = async (game: Game) => {
  await game.open(); await game.press('Enter'); await game.playing();
  await game.ask((a) => { a.go(0, -4); a.view.up = { x: 0, y: 1, z: 0 }; a.view.forward = { x: 0, y: 0, z: 1 }; }); await game.run(2);
};
/** Notes in every picture how strongly the line shows. */
const watch = (game: Game) => game.page.evaluate(() => {
  const w = window as unknown as { lines: number[] }; w.lines = []; const look = () => { w.lines.push(window.__ant.smell.shown.line); requestAnimationFrame(look); }; look();
});
const lines = (game: Game) => game.page.evaluate(() => (window as unknown as { lines: number[] }).lines);
const shown = (game: Game) => game.ask((a) => ({ ...a.smell.shown }));
/** With nothing but W from the mound down to Orsa. */
const down = async (game: Game) => {
  await game.page.keyboard.down('KeyW'); await expect(game.id('map-caption')).toContainText('Entrance', { timeout: 15_000 });
  await expect(game.id('guide')).toHaveText('Hold W and follow the glowing trail to your queen'); await expect.poll(() => game.ask((a) => a.follower.lead !== null)).toBe(true);
  await expect(game.id('prompt')).toHaveText('E to talk to Orsa', { timeout: 25_000 }); await game.page.keyboard.up('KeyW');
};

test('W alone leads down to Orsa along a line that shows without F, and after B out again', async ({ game, page }) => {
  await before(game); await expect(game.id('map-caption')).toHaveText(/^Nest \d+ cm$/); expect(await shown(game)).toEqual({ grey: 0, line: 0, signs: 0, trails: 0 });
  await watch(game); await down(game);
  await expect(game.id('map-caption')).toHaveText(/^Queen's room Orsa \d+ cm$/); await expect(game.id('minimap')).toHaveAttribute('aria-label', /^Map\. Queen's room\. Orsa \d+ cm\. Star: Orsa, \d+ cm\.$/);
  // It came slowly, the picture kept its colours, and no sign was to be seen.
  const now = await shown(game); expect(now.line).toBeCloseTo(0.6, 2); expect([now.grey, now.signs, now.trails]).toEqual([0, 0, 0]); expect((await lines(game)).filter((v) => v > 0.05 && v < 0.55).length).toBeGreaterThan(2);
  // F: all of it, and back.
  await page.keyboard.down('KeyF'); await expect.poll(async () => { const { grey, line, signs, trails } = await shown(game); return [grey, line, signs].every((v) => v > 0.95) && trails === 0; }).toBe(true); await expect(game.id('guide')).toContainText('The line leads to your goal.'); await page.keyboard.up('KeyF'); await expect.poll(async () => (await shown(game)).grey).toBeLessThan(0.01);
  // Behind a page there is none.
  await game.press('Escape'); await game.playing(false); await expect.poll(async () => (await shown(game)).line).toBe(0); await page.waitForTimeout(300); await game.press('Escape'); await game.playing(); await expect.poll(async () => (await shown(game)).line).toBeCloseTo(0.6, 2);
  await game.press('KeyB'); await expect(game.id('map-caption')).toHaveText(/^Queen's room Exit \d+ cm$/);
  await page.keyboard.down('KeyW'); await expect.poll(() => game.ask((a) => a.run.inside), { timeout: 25_000 }).toBe(false); await page.keyboard.up('KeyW');
  await expect(game.id('map-caption')).toHaveText(/^Nest \d+ cm$/); await expect.poll(async () => (await shown(game)).line).toBe(0);
});

test('with reduced motion W leads there too, and the line is there at once', async ({ game, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await before(game); await watch(game); await down(game);
  const all = await lines(game); expect(all.some((v) => v > 0.59)).toBe(true); expect(all.filter((v) => v > 0.001 && v < 0.599)).toEqual([]);
});

test('after the first talk with Orsa the key for the goal is told, until it is pressed, and never again', async ({ game }) => {
  await game.learned('move', 'scent', 'saved', 'tick'); await before(game); await expect(game.id('hint')).toHaveText('Esc menu and keys'); await down(game); await expect(game.id('hint')).not.toHaveText('B chooses where the trail leads');
  await game.press('KeyE'); await expect(game.id('talk')).toBeVisible(); for (let i = 0; i < 6 && (await game.id('talk').isVisible()); i++) { await game.press('KeyE'); await game.run(3); } await expect(game.id('talk')).toBeHidden();
  await expect(game.id('hint')).toHaveText('B chooses where the trail leads'); await game.press('KeyB'); await expect(game.id('map-caption')).toHaveText(/^Queen's room Store \d+ cm$/); await expect(game.id('hint')).not.toHaveText('B chooses where the trail leads'); expect(JSON.parse((await game.kept('ant.hints'))!).data).toContain('goal');
});

test('the line can really be seen in the picture', async ({ game, page }) => {
  await before(game); await game.ask((a) => { const f = a.world.nest.floor('G', 0, 0); a.walk.place({ x: f.x, y: f.y + 0.2, z: f.z }, { x: 1, y: 0, z: 0 }); }); await game.run(20);
  // Looks along it.
  await game.ask((a) => { const l = a.follower.trail.points, p = a.run.body.position, q = l[Math.min(5, l.length - 1)], d = Math.hypot(q.x - p.x, q.z - p.z); a.view.up = { x: 0, y: 1, z: 0 }; a.view.forward = { x: (q.x - p.x) / d, y: 0, z: (q.z - p.z) / d }; });
  // The eyes get used to the dark first.
  await game.run(60); expect((await shown(game)).line).toBeCloseTo(0.6, 2); await game.freeze(); await page.addStyleTag({ content: '.ui { display: none !important; }' });
  const picture = async (lineless: boolean) => {
    await page.evaluate((off) => { window.__ant.smell.lineless = off; }, lineless); const at = async () => Number(await page.locator('html').getAttribute('data-frames')), from = await at(); await expect.poll(at).toBeGreaterThan(from + 40);
    return (await page.screenshot({ scale: 'css' })).toString('base64');
  };
  /** Share of the points that are clearly lighter in the second picture, and more so in red than in blue. */
  const lighter = (a: string, b: string) => page.evaluate(async (both) => {
    const [p, q] = await Promise.all(both.map(async (data) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), g = new OffscreenCanvas(i.width, i.height).getContext('2d')!; g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; }));
    let n = 0; for (let i = 0; i < p.length; i += 4) if (q[i] - p[i] > 16 && q[i] - p[i] > q[i + 2] - p[i + 2]) n++; return n / (p.length / 4);
  }, [a, b]);
  const without = await picture(true), again = await picture(true), line = await picture(false); expect(await lighter(without, again)).toBeLessThan(0.0005); expect(await lighter(again, line)).toBeGreaterThan(0.003);
});
