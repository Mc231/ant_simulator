import { expect, test, type Game } from './fixtures';
import { askBark, enter, hunters, march, near } from './hunt';

test.beforeEach(async ({ game }) => { await game.mouse(); });

/** All six quests are known: two are open beside the tracked one. */
const colony = (quests: object = {}, more: object = {}) => ({ seed: 3, playS: 1500, nestmates: 22, quests: { M1: 'done', M2: 'done', M3: 'done', M4: 'active', S1: 'active', S2: 'active', ...quests }, loads: 9, store: { fruit: 9, meat: 4 }, brood: [{ age: 10 }], ...more });
const MENU = ['start-continue', 'start-new', 'start-settings', 'start-keys'], SLIDERS = ['set-sensitivity', 'volume', 'music'];
const SETTINGS = ['set-autoCamera', 'set-sensitivity', 'set-invertY', 'set-reducedMotion', 'volume', 'music', 'muted', 'settings-back'];

/** Goes round a page in both directions with Tab, and with the arrows where no slider takes them. It ends where it began. */
const round = async (game: Game, order: string[]) => {
  const first = await game.page.evaluate(() => (document.activeElement as HTMLElement).dataset.testid!), from = order.indexOf(first), n = order.length; expect(from, first).toBeGreaterThanOrEqual(0);
  for (let i = 1; i <= n; i++) { await game.press('Tab'); await game.focused(order[(from + i) % n]); }
  for (let i = 1; i <= n; i++) { await game.press('Shift+Tab'); await game.focused(order[(from - i + n) % n]); }
  for (const [key, step] of [['ArrowDown', 1], ['ArrowUp', -1]] as const) for (let i = 1; i <= n; i++) {
    if (SLIDERS.includes(order[(from + step * (i - 1) + n) % n])) await game.press(step > 0 ? 'Tab' : 'Shift+Tab'); else await game.press(key);
    await game.focused(order[(from + step * i + n) % n]);
  }
};
/** M on a page turns the sound off and on again. */
const mutes = async (game: Game) => { await game.press('KeyM'); await expect(game.id('sound-message')).toHaveText('Sound off'); await game.press('KeyM'); await expect(game.id('sound-message')).toHaveText('Sound on'); };
const visits = async (game: Game, order: string[]) => { await round(game, order); await mutes(game); await expect(game.page.getByRole('dialog')).not.toContainText(/racing/i); };

/** In forced colours outlined is what has the focus, and nothing else. */
const outlined = async ({ page }: Game, what: string) => {
  await page.emulateMedia({ forcedColors: 'active' });
  const r = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.page button, .page input, .plain button')].filter((e) => { const s = getComputedStyle(e); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 3; }).map((e) => e === document.activeElement));
  await page.emulateMedia({ forcedColors: 'none' }); expect(r, what).toEqual([true]);
};

test('every page by keyboard alone: round with Tab and arrows, left with Esc, M everywhere', async ({ game }) => {
  test.setTimeout(90_000);
  await game.keep(colony()); await game.open(); await game.focused('start-continue'); await visits(game, MENU);
  await expect(game.id('start-quest')).toContainText('Longshadow'); await expect(game.id('start-continue')).toContainText('23 ants, 25 minutes played'); await expect(game.id('pause-colony')).toHaveCount(0);
  const under = async (steps: number, page: string, order: string[], back: string) => { for (let i = 0; i < steps; i++) await game.press('ArrowDown'); await game.press('Enter'); await expect(game.id(page)).toBeVisible(); await visits(game, order); await game.press('Escape'); await game.focused(back); for (let i = 0; i < steps; i++) await game.press('ArrowUp'); };
  const all = async () => { await under(1, 'page-replace', ['replace-yes', 'replace-no'], 'start-new'); await under(2, 'page-settings', SETTINGS, 'start-settings'); await under(3, 'page-keys', ['keys-back'], 'start-keys'); };
  await all();
  // On a slider all four arrows change the value and keep the focus.
  await game.press('ArrowDown', 'ArrowDown', 'Enter');
  for (const id of SLIDERS) {
    while ((await game.page.evaluate(() => (document.activeElement as HTMLElement).dataset.testid)) !== id) await game.press('Tab');
    const value = () => game.id(id).inputValue().then(Number), v = await value(), step = id === 'set-sensitivity' ? 0.1 : 5;
    for (const [key, by] of [['ArrowUp', 1], ['ArrowRight', 2], ['ArrowDown', 1], ['ArrowLeft', 0]] as const) { await game.press(key); await game.focused(id); expect(await value()).toBeCloseTo(v + by * step); }
    await game.press('Enter', 'Space'); await game.focused(id); expect(await value()).toBeCloseTo(v);
  }
  // Enter turns a switch, and so does Space.
  await game.press('Tab'); await game.focused('muted'); await game.press('Enter'); await expect(game.id('muted')).toBeChecked(); await game.press('Space'); await expect(game.id('muted')).not.toBeChecked(); await game.press('Tab', 'Enter'); await game.focused('start-settings');
  // The same pages over a game.
  await game.press('ArrowUp', 'ArrowUp', 'Enter'); await game.playing(); await game.run(5); await game.press('Escape'); await game.focused('start-continue'); await expect(game.page.getByRole('dialog', { name: 'Paused' })).toBeVisible(); await visits(game, MENU);
  const told = game.page.getByRole('group', { name: 'Your colony' }); await expect(told).toContainText('Ants 23'); await expect(told).toContainText('Young 1'); await expect(told).toContainText('Food 13'); await expect(told.locator('li')).toHaveCount(6); await expect(told.locator('li.done')).toHaveCount(3); await expect(game.id('start-quest')).toContainText('Longshadow'); await expect(game.id('start-continue')).toHaveText('Continue');
  await all(); await game.press('Escape'); await game.playing();
});

test('the pages at the end of the chapter and of the colony by keyboard', async ({ game }) => {
  await game.keep(colony({ M4: 'done', S1: 'done', S2: 'done' }, { counters: { chapterSeen: false } })); await game.open(); await game.press('Enter'); await expect(game.id('chapter-page')).toBeVisible(); await visits(game, ['chapter-keep', 'chapter-start']); await outlined(game, 'chapter'); await game.page.waitForTimeout(300); await game.press('Escape'); await game.playing();
  await game.ask((a) => { a.run.brood.young.length = 0; }); await game.dies(); await expect(game.id('page-ended')).toBeVisible({ timeout: 15_000 }); await visits(game, ['ended-start']); await game.press('Escape', 'PageDown'); await expect(game.id('page-ended')).toBeVisible();
});

test('keys that are still held when a page opens choose and move nothing until they are pressed anew', async ({ game, page }) => {
  await game.open(); await game.press('Enter'); await game.playing();
  for (const key of ['Space', 'Enter', 'ArrowUp']) {
    await page.keyboard.down(key); await page.keyboard.down(key); await game.run(3); await game.press('Escape'); await game.focused('start-continue');
    for (let i = 0; i < 4; i++) await page.keyboard.down(key); await page.keyboard.up(key); await page.waitForTimeout(150); await game.focused('start-continue'); await game.playing(false);
    await game.press(key); if (key === 'ArrowUp') await game.focused('start-keys'); else { await game.playing(); }
  }
  // From page to page too: Enter held on Keys does not press Back.
  await page.keyboard.down('Enter'); await game.focused('keys-back'); await page.keyboard.down('Enter'); await page.keyboard.down('Enter'); await page.keyboard.up('Enter'); await page.waitForTimeout(100); await game.focused('keys-back'); await game.press('Enter'); await game.focused('start-keys');
});

test('the mouse: over a choice it gives the focus once it has moved, a click chooses, a double click chooses once', async ({ game, page }) => {
  await game.keep(colony()); await game.open(); const middle = async (id: string) => { const b = (await game.id(id).boundingBox())!; return [b.x + b.width / 2, b.y + 20] as const; };
  await page.mouse.move(...await middle('start-keys')); await game.focused('start-keys'); await page.mouse.move(1000, 600); await game.focused('start-keys'); await page.mouse.click(1000, 600); await game.focused('start-keys');
  // It lies still where another choice appears, or the keyboard leads on.
  await page.mouse.move(...await middle('start-new')); await game.focused('start-new'); await game.press('ArrowDown'); await page.waitForTimeout(200); await game.focused('start-settings'); await game.press('Enter'); await game.focused('set-autoCamera'); await page.waitForTimeout(200); await game.focused('set-autoCamera'); await game.press('Escape'); await page.waitForTimeout(200); await game.focused('start-settings');
  // The pointer is over New colony; what it opens has Cancel or Replace near the same place.
  const { seed } = await game.colony(); await page.mouse.dblclick(...await middle('start-new')); await game.focused('replace-no'); await page.waitForTimeout(300); await expect(game.id('page-replace')).toBeVisible(); expect((await game.colony()).seed).toBe(seed);
  // Also when Replace lies exactly under it.
  await page.waitForTimeout(500); await game.press('Escape'); await page.addStyleTag({ content: '.words { position: static !important; } [data-testid=replace-yes], [data-testid=start-new] { position: fixed !important; left: 90px; top: 500px; }' });
  await page.mouse.dblclick(...await middle('start-new')); await game.focused('replace-no'); await page.waitForTimeout(300); await expect(game.id('page-replace')).toBeVisible(); await game.playing(false);
  await page.waitForTimeout(600); await game.id('replace-no').click(); await game.focused('start-new'); await page.waitForTimeout(600); await game.id('start-settings').click(); await game.focused('set-autoCamera'); await page.waitForTimeout(600); await page.getByText('Mute').click(); await expect(game.id('muted')).toBeChecked(); await game.id('settings-back').click(); await game.focused('start-settings');
  await game.id('start-continue').click(); await game.playing(); expect((await game.colony()).seed).toBe(seed);
});

test('a page that does not fit scrolls with PageDown, down to the last quest', async ({ game, page }) => {
  await game.keep(colony()); await page.setViewportSize({ width: 1280, height: 560 }); await game.open(); await game.press('Enter'); await game.playing(); await game.run(3); await game.press('Escape'); await game.focused('start-continue');
  const last = game.id('pause-colony').locator('li').last(); await game.press('PageDown'); await expect(last).toBeInViewport({ ratio: 1 }); await game.focused('start-continue');
  await page.setViewportSize({ width: 1280, height: 330 }); await game.press('PageUp'); await expect(last).not.toBeInViewport(); await game.press('PageDown'); await expect(last).toBeInViewport({ ratio: 1 }); await game.focused('start-continue'); await game.press('Tab'); await expect(game.id('start-new')).toBeInViewport();
});

test('no page scrolls or reaches out of its place, at four sizes; the focus is seen in forced colours', async ({ game, page }) => {
  test.setTimeout(90_000);
  const sizes = [[1280, 720], [1366, 768], [1920, 1080], [2560, 1440]] as const;
  /** Whether the page scrolls, and how far its texts reach to the right, as a share of the width. */
  const look = () => page.evaluate(() => {
    const p = document.querySelector('.page')!; let right = 0;
    for (const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); w.nextNode();) { const r = document.createRange(); r.selectNodeContents(w.currentNode); if (w.currentNode.textContent!.trim()) right = Math.max(right, r.getBoundingClientRect().right); }
    return { scrolls: p.scrollHeight > p.clientHeight, right: right / innerWidth };
  });
  const check = async (what: string, most: number) => { await outlined(game, what); for (const [width, height] of sizes) { await page.setViewportSize({ width, height }); const { scrolls, right } = await look(); expect(scrolls, `${what} ${width}`).toBe(false); expect(right, `${what} ${width}`).toBeLessThanOrEqual(most); } };
  await game.keep(colony()); await game.open(); await check('menu', 0.4); await game.press('ArrowDown', 'Enter'); await check('question', 0.93); await game.press('Escape', 'ArrowDown', 'Enter'); await check('settings', 0.4); await game.press('ArrowUp'); await outlined(game, 'back'); await game.press('Escape', 'ArrowDown', 'Enter'); await check('keys', 0.93); await game.press('Escape', 'ArrowDown');
  await game.press('Enter'); await game.playing(); await game.run(3); await game.press('Escape'); await game.focused('start-continue'); await check('pause', 0.93); await game.press('Enter'); await game.playing();
  await game.ask((a) => { a.run.brood.young.length = 0; }); await game.dies(); await expect(game.id('page-ended')).toBeVisible({ timeout: 15_000 }); await check('ended', 0.93);
});

test('loading: the dots never go back, and the name of the game stays where it is', async ({ game, page }) => {
  let on = () => { /* set below */ }; const wait = new Promise<void>((f) => { on = f; });
  await page.route('**/*.hdr', async (r) => { await wait; await r.continue(); });
  await page.addInitScript(() => { const seen: number[] = []; (window as unknown as { seen: number[] }).seen = seen; new MutationObserver(() => { const d = document.querySelector('.way'); if (d) seen.push(d.querySelectorAll('circle:not(.ahead)').length); }).observe(document, { subtree: true, childList: true, attributes: true }); });
  await page.goto('/?scale=0.4&taps=4'); await expect(game.id('loading')).toBeVisible(); await page.evaluate(() => document.fonts.ready); await expect(page.getByRole('progressbar', { name: 'Loading the forest' })).toBeVisible(); await expect(page.locator('.way circle')).toHaveCount(24);
  const name = (at: string) => page.locator(`${at} .name`).evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, getComputedStyle(e).fontSize, e.textContent]; }), before = await name('.plain'); expect(before[3]).toBe('Ant Simulator'); on();
  await page.waitForFunction(() => window.__ant?.shell.state === 'title', null, { timeout: 40_000 }); await expect(game.id('loading')).toHaveCount(0); const after = await name('.page'); for (const i of [0, 1]) expect(Math.abs((after[i] as number) - (before[i] as number))).toBeLessThanOrEqual(1); expect(after.slice(2)).toEqual(before.slice(2));
  const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen); expect(seen.every((n, i) => !i || n >= seen[i - 1])).toBe(true); expect(seen.at(-1)).toBe(24); expect(new Set(seen).size).toBeGreaterThan(5);
});

test('with reduced motion nothing on the pages moves, also when it is switched on there', async ({ game, page }) => {
  const moves = () => page.evaluate(() => document.getAnimations().length);
  await game.open(); await game.press('ArrowDown', 'Enter'); await game.focused('set-autoCamera'); await game.press('Tab', 'Tab', 'Tab', 'Space'); expect(await moves()).toBe(0); await game.press('Escape'); expect(await moves()).toBe(0); await game.press('ArrowUp'); expect(await moves()).toBe(0); await game.press('Enter'); await game.playing(); await game.press('Escape'); await game.focused('start-continue'); expect(await moves()).toBe(0);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.evaluate(() => { localStorage.clear(); }); await game.reload(); await game.press('ArrowDown'); expect(await moves()).toBe(0);
});

test.describe('faults', () => {
  test('without WebGPU', async ({ game, page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'gpu', { value: undefined }); }); await page.goto('/');
    await expect(page.getByRole('alert')).toContainText('This game needs WebGPU'); await expect(game.id('failed-gpu')).toContainText('Please use a current desktop version of Chrome.'); await expect(page.getByRole('button')).toHaveCount(0); await expect(game.id('loading')).toHaveCount(0);
  });
  test('a file that does not come, and Retry; a held key does not press it', async ({ game, page }) => {
    let blocked = true; await page.route('**/spider.glb', (r) => (blocked ? r.abort() : r.continue())); await page.goto('/?scale=0.4&taps=4'); await page.keyboard.down('Enter');
    await expect(game.id('failed-files')).toContainText('Could not load the game files', { timeout: 40_000 }); await game.focused('failed-reload'); await expect(game.id('loading')).toHaveCount(0); await page.keyboard.down('Enter'); await page.keyboard.up('Enter'); await page.waitForTimeout(300); await expect(game.id('failed-files')).toBeVisible();
    blocked = false; await game.press('Enter'); await game.focused('start-new');
  });
  test('lost graphics on a page: only the fault has keys, and the colony is there after Reload', async ({ game }) => {
    /** What Chrome gives to a screen reader. `getByRole` does not count here: it knows nothing of `inert`. */
    const cdp = await game.page.context().newCDPSession(game.page), heard = async () => ((await cdp.send('Accessibility.getFullAXTree')) as { nodes: { ignored: boolean; role?: { value: string } }[] }).nodes.filter((n) => !n.ignored).map((n) => n.role?.value);
    await game.open(); await game.press('Enter'); await game.playing(); await game.run(5); await game.press('Escape'); await game.focused('start-continue'); expect((await heard()).filter((r) => r === 'status').length).toBeGreaterThan(0); await game.ask((a) => { a.stage.renderer.onDeviceLost({ api: 'WebGPU', message: 'test', reason: null }); });
    await expect(game.id('failed-graphics')).toContainText('Your colony goes on from its last save.'); await outlined(game, 'fault'); await game.press('Tab', 'ArrowDown', 'Escape'); await expect(game.id('page-start')).toBeHidden(); expect(await game.ask((a) => a.shell.state)).toBe('lost');
    // No picture is worked out any more, and nothing behind the fault can be reached or read out.
    const pictures = () => game.page.evaluate(() => document.documentElement.dataset.frames), at = await pictures(); await game.page.waitForTimeout(500); expect(await pictures()).toBe(at);
    expect(await game.page.evaluate(() => [...document.body.children].filter((e) => !e.matches('[role=alert]')).every((e) => (e as HTMLElement).inert))).toBe(true); const left = await heard(); expect(left).toContain('alert'); expect(left).toContain('button'); for (const role of ['status', 'dialog', 'meter', 'image', 'img', 'Canvas']) expect(left).not.toContain(role); await cdp.detach(); await game.id('failed-reload').click(); await game.focused('start-continue');
  });
  for (const [when, late] of [['before the light has come', '**/*.hdr'], ['before the first pictures', '**/spider.glb']] as const) test(`graphics lost ${when}: the fault, and no menu behind it (R4-3, R4-12)`, async ({ game, page }) => {
    // The card is lost when the test says so, as the browser tells it.
    await page.addInitScript(() => { const ask = GPUAdapter.prototype.requestDevice; GPUAdapter.prototype.requestDevice = async function (...x) { const d = await ask.apply(this, x), lost = new Promise((f) => { (window as unknown as { lose(): void }).lose = () => { f({ reason: 'unknown', message: 'test' }); }; }); Object.defineProperty(d, 'lost', { value: lost }); return d; }; });
    let go = () => { /* not asked for yet */ }; const free = new Promise<void>((f) => { go = f; }); await page.route(late, async (r) => { await free; await r.continue(); });
    const asked = page.waitForRequest(late); await page.goto('/?scale=0.4&taps=4'); await asked; await page.waitForFunction(() => 'lose' in window); await page.waitForTimeout(500); await page.evaluate(() => { (window as unknown as { lose(): void }).lose(); });
    await expect(game.id('failed-graphics')).toBeVisible(); await expect(game.id('loading')).toHaveCount(0); go(); await page.waitForTimeout(4000); await expect(game.id('page-start')).toHaveCount(0); await expect(page.getByRole('alert')).toHaveCount(1); await game.focused('failed-reload');
  });
  test('without the font the pages stand all the same', async ({ game, page }) => {
    await page.route('**/*.woff2', (r) => r.abort()); await page.goto('/?scale=0.4&taps=4'); await expect(game.id('loading')).toBeVisible(); await game.focused('start-new'); expect(await page.evaluate(() => [...document.fonts].map((f) => f.status))).not.toContain('loaded');
    for (const open of [[], ['ArrowDown', 'Enter'], ['Escape', 'ArrowDown', 'Enter']]) { await game.press(...open); expect(await page.evaluate(() => { const p = document.querySelector('.page')!; return p.scrollHeight <= p.clientHeight && p.scrollWidth <= p.clientWidth; }), open.join()).toBe(true); }
    await game.ask((a) => { a.stage.renderer.onDeviceLost({ api: 'WebGPU', message: 'test', reason: null }); }); await expect(game.id('failed-graphics')).toContainText('Graphics were reset');
  });
});

test.describe('read-out in play', () => {
  const calm = { S1: 'done', S2: 'done' };
  const start = async (game: Game, data: object | null = colony(calm, { nettle: true })) => { await game.mouse(); await game.learned('move', 'scent', 'saved', 'tick'); if (data) await game.keep(data); await game.open(); await game.press('Enter'); await game.playing(); await game.ask((a) => { a.go(0, -9); }); await game.run(3); };
  const sees = (game: Game, parts: string[]) => expect.poll(() => game.seen(), { timeout: 20_000 }).toEqual(parts);
  /** The state in words, which is always all there. */
  const told = async (game: Game, ...words: string[]) => { for (const w of ['Health', 'Energy', 'Acid', 'Ants', 'Young', 'Food in the nest', ...words]) await expect(game.id('status')).toContainText(w); };

  test('what is really seen (U20)', async ({ game, page }) => {
    test.setTimeout(90_000); await start(game); await sees(game, ['quest', 'map']); await told(game, 'Health 100', 'Acid 3');
    await game.ask((a) => { a.run.health.value = 25; }); await sees(game, ['quest', 'health', 'map']); await told(game, 'low'); await game.ask((a) => { a.run.health.value = 100; a.run.energy.value = 70; }); await sees(game, ['quest', 'energy', 'map']); await told(game, 'Energy 70 hungry');
    await game.ask((a) => { a.run.energy.value = 100; }); await sees(game, ['quest', 'map']); await page.keyboard.down('KeyF'); await sees(game, ['quest', 'colony', 'health', 'energy', 'acid', 'companion', 'map']); await page.keyboard.up('KeyF'); await sees(game, ['quest', 'map']);
    await game.press('KeyG'); await expect.poll(() => game.seen()).toContain('companion'); await game.press('KeyG'); await sees(game, ['quest', 'map']);
    await game.ask((a) => { a.run.body.place(a.world.nest.at('G')); }); await expect.poll(() => game.seen()).toContain('colony');
    await game.ask((a) => { a.run.health.value = 40; a.run.body.place(a.run.dialogue.people.find((p) => p.who === 'tilly')!.at); }); await expect(game.id('prompt')).toHaveText('E to talk to Tilly'); await expect(game.id('prompt').locator('kbd')).toHaveText('E'); await game.press('KeyE'); await sees(game, ['quest', 'colony', 'talk', 'map']); await told(game, 'Health');
    // Nothing of it is there for the ear while a page is open.
    await game.press('Escape'); await game.playing(false); await expect(game.id('status')).toBeHidden(); expect(await game.seen()).toEqual([]);
  });

  test('a new colony shows the body for a minute; a tick, dying', async ({ game }) => {
    await start(game, null); await expect.poll(() => game.seen()).toEqual(expect.arrayContaining(['health', 'energy', 'acid', 'guide', 'hint'])); expect(await game.seen()).not.toContain('colony');
    await game.ask((a) => { const t = a.run.enemy.all[0]; a.go(t.position.x + 4, t.position.z); }); await expect(game.id('warning')).toHaveText('You smell a tick in the grass above you'); await expect(game.id('live')).toHaveText('You smell a tick in the grass above you'); expect(await game.seen()).not.toContain('guide'); await expect(game.id('warning').locator('.icon')).toBeVisible();
    await game.ask((a) => { a.go(0, -8); }); await sees(game, ['quest', 'health', 'energy', 'acid', 'guide', 'hint', 'map']); await game.ask((a) => { a.run.health.value = 0; }); await expect(game.id('prompt')).toContainText('This ant has died'); expect(await game.seen()).not.toContain('hint');
  });

  test('every hint at its place for a new colony, by keyboard and with a refused mouse (U21)', async ({ game, page }) => {
    test.setTimeout(90_000); await game.refuses();
    await game.open(); await game.press('Enter'); await game.playing(); const hint = game.id('hint'); await expect(hint).toHaveText('Click to look with the mouse');
    // In a pause its time stands still; coming back asks anew.
    await game.press('Escape'); await game.playing(false); await page.waitForTimeout(500); await game.press('Enter'); await game.playing(); await expect(hint).toHaveText('Click to look with the mouse');
    await expect(hint).toHaveText('W and S walk, A and D turn', { timeout: 15_000 }); await page.keyboard.down('KeyW'); await expect(hint).toHaveText('Esc menu and keys'); await page.keyboard.up('KeyW'); expect(JSON.parse((await game.kept('ant.hints'))!).data).toContain('move');
    await game.ask((a) => { a.go(0, -12); a.run.mandibles.carrying = 'fruit'; }); await expect(hint).toHaveText('Hold Space on the way home. Your sisters follow the trail'); await game.ask((a) => { a.run.mandibles.carrying = null; }); await expect(hint).toHaveText('Esc menu and keys');
    await game.ask((a) => { a.run.mandibles.carrying = 'fruit'; }); await expect(hint).toContainText('Space'); await page.keyboard.down('Space'); await page.keyboard.down('KeyW'); await expect(hint).toHaveText('Esc menu and keys', { timeout: 15_000 }); await page.keyboard.up('KeyW'); await page.keyboard.up('Space'); await expect(hint).toHaveText('', { timeout: 15_000 });
    expect(JSON.parse((await game.kept('ant.hints'))!).data).toEqual(expect.arrayContaining(['move', 'scent']));
    // Whoever comes back has learned them, and hears once in each visit where the menu is.
    await page.reload(); await game.focused('start-continue'); await game.press('Enter'); await game.playing(); await expect(hint).toHaveText('Click to look with the mouse'); await expect(hint).toHaveText('Esc menu and keys', { timeout: 15_000 });
  });

  test('hints with a blocked storage last for the visit (U12)', async ({ game, page }) => {
    await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('blocked', 'SecurityError'); } }); }); await game.mouse();
    await game.open(); await game.press('Enter'); await game.playing(); await expect(game.id('hint')).toHaveText('W and S walk, A and D turn'); await page.keyboard.down('KeyW'); await expect(game.id('hint')).toHaveText('Esc menu and keys'); await page.keyboard.up('KeyW');
    await game.press('Escape'); await game.focused('start-continue'); await page.waitForTimeout(300); await game.press('ArrowDown', 'Enter', 'ArrowUp', 'Enter'); await game.playing(); await expect(game.id('hint')).toHaveText('Esc menu and keys');
  });

  test('a window that loses the focus goes to the pause, also without the mouse (R4-5)', async ({ game, page }) => {
    await game.refuses(); await game.open(); await game.press('Enter'); await game.playing(); const blur = (focus: boolean) => page.evaluate((f) => { document.hasFocus = () => f; window.dispatchEvent(new Event('blur')); }, focus);
    // The browser only passes the focus round.
    await blur(true); await page.waitForTimeout(400); await game.playing(); await blur(false); await game.playing(false); await game.focused('start-continue'); await expect(game.id('page-start')).toContainText('Paused'); expect(await game.kept('ant.save')).not.toBeNull();
  });

  test('plates fade in, danger beats by its sign only, and nothing moves with reduced motion (R4-10)', async ({ game, page }) => {
    await start(game); await game.ask((a) => { const t = a.run.enemy.all[0]; a.go(t.position.x + 4, t.position.z); }); await expect(game.id('warning')).toHaveText('You smell a tick in the grass above you');
    const moves = () => page.evaluate(() => { const of = (s: string) => getComputedStyle(document.querySelector(s)!).animationName; return [of('.hud .warning'), of('.hud .warning .icon'), of('.hud .quest')]; });
    expect(await moves()).toEqual(['none', 'beat', 'appear']); await page.evaluate(() => { document.documentElement.setAttribute('data-still', ''); }); expect(await moves()).toEqual(['none', 'none', 'none']);
  });

  test('live regions: each word once, numbers never, the sound apart (U6)', async ({ game, page }) => {
    await page.addInitScript(() => { addEventListener('DOMContentLoaded', () => { const said: string[] = []; (window as unknown as { said: string[] }).said = said; new MutationObserver((all) => { for (const m of all) { const e = (m.target as Element).closest?.('[data-testid^=live]'); if (e?.textContent) said.push(`${e.getAttribute('data-testid')}: ${e.textContent}`); } }).observe(document, { subtree: true, childList: true }); }); });
    await start(game); const said = () => page.evaluate(() => (window as unknown as { said: string[] }).said), count = async (s: string) => (await said()).filter((x) => x === s).length;
    await game.ask((a) => { a.run.body.place(a.run.dialogue.people.find((p) => p.who === 'tilly')!.at); }); await expect(game.id('prompt')).toHaveText('E to talk to Tilly'); await game.press('KeyE'); await expect(game.id('talk')).toBeVisible(); const line = await game.id('live').textContent(); expect(line).toMatch(/^Tilly: /);
    await game.press('KeyM'); await expect(game.id('sound-message')).toBeVisible(); await expect(game.id('live-sound')).toHaveText('Sound off'); await expect(game.id('live')).toHaveText(line!); await page.waitForTimeout(1500); await expect(game.id('sound-message')).toBeVisible(); await expect(game.id('sound-message')).toBeHidden({ timeout: 1500 }); expect(await count(`live: ${line!}`)).toBe(1);
    await game.ask((a) => { const t = a.run.enemy.all[0]; a.go(t.position.x + 4, t.position.z); }); await expect(game.id('live')).toHaveText('You smell a tick in the grass above you'); await game.press('KeyM'); await expect(game.id('live-sound')).toHaveText('Sound on'); await game.run(20); expect(await count('live: You smell a tick in the grass above you')).toBe(1);
    await game.ask((a) => { a.go(0, -8); a.run.colony.birth(); a.run.health.value = 55; }); await game.run(20); expect(await game.seen()).toContain('colony'); expect((await said()).filter((x) => /\d/.test(x))).toEqual([]);
  });
});

test('the quest line of Longshadow: the same words in play, in the pause and on the main menu (U19)', async ({ game }) => {
  test.setTimeout(120_000);
  const same = async (words: string, reload = true) => {
    const text = `Longshadow: ${words}`; await expect(game.id('quest')).toHaveText(text); await game.press('Escape'); await game.focused('start-continue'); await expect(game.id('start-quest')).toHaveText(text); await expect(game.id('pause-colony').locator('li').first()).toHaveText(text);
    if (reload) { await game.reload(); await game.focused('start-continue'); await expect(game.id('start-quest')).toHaveText(text); }
    await game.press('Enter'); await game.playing();
  };
  await game.keep(hunters('open', { nestmates: 11 })); await game.open(); await game.press('Enter'); await game.playing(); await same('talk to Old Bark');
  await game.ask((a) => { a.run.quests.state['M4'] = 'active'; }); await same('too few ants to march'); await game.ask((a) => { a.run.colony.birth(); }); await same('ask Old Bark for a march');
  await march(game); await same('lead them to the hollow', false); await near(game); await enter(game); await same('bite when they hold its legs', false);
  await game.ask((a) => { a.run.quests.state['M4'] = 'ready'; a.run.body.place(a.world.nest.at('G')); }); await expect(game.id('boss')).toBeHidden(); await same('go back to Orsa');
});

test('danger stands above an open talk box, and the box stays', async ({ game }) => {
  await game.keep(hunters('open')); await game.open(); await game.press('Enter'); await game.playing();
  await askBark(game); await expect(game.id('talk-key')).toHaveText('E next'); await expect(game.id('warning')).toBeHidden();
  // A tick waits four steps away. By itself none comes so near to the nest.
  await game.page.evaluate(() => { setInterval(() => { const { run } = window.__ant, t = run.enemy.all[0], { x, z } = run.body.position; t.state = 'waiting'; t.position = { x: x + 4, y: 4, z }; }, 30); });
  await expect(game.id('warning')).toHaveText('You smell a tick in the grass above you'); await expect(game.id('talk')).toBeVisible(); expect(await game.seen()).toEqual(expect.arrayContaining(['warning', 'talk'])); const [above, box] = [(await game.id('warning').boundingBox())!, (await game.id('talk').boundingBox())!]; expect(above.y + above.height).toBeLessThan(box.y);
});

test('behind the menu: still with reduced motion, alive without, and the colony untouched (U2, U9)', async ({ game, page }) => {
  const look = () => page.evaluate(async () => { const a = window.__ant, c = a.stage.camera.position; await new Promise((f) => setTimeout(f, 700)); return JSON.stringify([c.x, c.y, c.z, a.menu.cast.filter((n) => n.state !== 'unborn').map((n) => [n.state, n.x, n.z])]); }), of = () => game.ask((a) => JSON.stringify([a.run.ticks, a.run.colony.ants.map((n) => [n.state, n.x, n.z])]));
  await game.keep(colony()); await game.open(); const run = await of(), first = await look(); expect(await look()).not.toBe(first);
  await game.press('ArrowDown', 'ArrowDown', 'Enter', 'Tab', 'Tab', 'Tab', 'Space'); await expect(page.locator('html')).toHaveAttribute('data-still', ''); const still = await look(); expect(await look()).toBe(still); await game.press('Escape'); expect(await look()).toBe(still); expect(await of()).toBe(run);
  await page.reload(); await page.waitForFunction(() => window.__ant?.shell.state === 'title', null, { timeout: 40_000 }); expect(await look()).toBe(still);
});
