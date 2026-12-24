import { writeFileSync } from 'node:fs';
import * as texts from '../src/ui/texts';
import { against, ground, measure, type Ground, type Sign } from './contrast';
import { expect, test, type Game } from './fixtures';
import { askBark, enter, hunters, march, near } from './hunt';

test.beforeEach(async ({ game }) => { await game.mouse(); });

/** Where things stand, at every size (docs/specs/screens.md, U8). */
const SIZES = [[1280, 720], [1366, 768], [1920, 1080], [2560, 1440]] as const;
const quests = { M1: 'done', M2: 'done', M3: 'done', M4: 'active', S1: 'done', S2: 'active' };
const colony = (more: object = {}) => ({ seed: 3, playS: 1500, nestmates: 59, quests, loads: 9, store: { fruit: 90, meat: 40 }, nettle: true, ...more });
const strings = (o: unknown): string[] => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(strings) : []);
const longest = (o: unknown) => strings(o).reduce((a, b) => (texts.bare(b).length > texts.bare(a).length ? b : a));

/** Stops the read-out and fills every place; of the three words above one at a time. @returns what touches what, or leaves the window */
const full = (game: Game, w: { above: string; text: string; quest: string; call: string; prompt: string; blow: string; hint: string; talks: boolean }) => game.page.evaluate((o) => {
  const { hud } = window.__ant.shell, $ = (s: string) => document.querySelector<HTMLElement>(s)!; hud.read = hud.draw = hud.tick = () => { /* stands still */ };
  for (const e of document.querySelectorAll('.hud .sr:has(b), .hud .sr.plate, .hud .bar.sr, .hud .hidden')) e.classList.remove('sr', 'hidden');
  const say = (s: string, t: string) => { const e = $(s), into = e.querySelector<HTMLElement>(':scope > span') ?? e; into.innerHTML = t.replace(/\{([^}]+)\}/g, '<kbd>$1</kbd>'); };
  say('.quest', o.quest.replace(/: (.*)/, ': <span class="goal">$1</span>')); say('.call', o.call); say('.prompt', o.prompt); say('.blow', o.blow); say('.hint', o.hint); $('.blow').style.opacity = '1'; $('.message').style.opacity = '1';
  for (const n of ['message', 'warning', 'guide']) $(`.${n}`).classList.toggle('hidden', n !== o.above); say(`.${o.above}`, o.text); const held = o.text.startsWith('It is held'); $('.message').classList.toggle('urgent', o.text.endsWith('!')); $('.message').classList.toggle('good', held); $('.hold').classList.toggle('hidden', !held); $('.warning').classList.add('danger');
  $('.talk .line').textContent = o.call.replace('Old Bark ', ''); $('.talk .name').textContent = 'Old Bark'; $('.talk .key span').textContent = 'close';
  for (const n of ['.call', '.prompt', '.blow', '.hint', '.body', '.companion']) $(n).classList.toggle('hidden', o.talks); $('.talk').classList.toggle('hidden', !o.talks);
  for (const word of document.querySelectorAll('.body .word')) { word.textContent = ' hungry'; word.closest('.bar')!.querySelector('b')!.textContent = '70'; }
  const all = ['.quest', '.colony-now', '.body', '.companion', '.boss', '.message', '.warning', '.guide', '.blow', '.call', '.prompt', '.hint', '.talk', 'canvas', '.map .plate'].map((n) => ({ n, r: $(`.hud ${n}`).getBoundingClientRect() })).concat({ n: 'sound', r: $('.ui.sound').getBoundingClientRect() }).filter(({ r }) => r.width > 1), bad: string[] = [];
  const middle = ['.message', '.warning', '.guide', '.blow', '.call', '.prompt', '.hint'], H = innerHeight;
  all.forEach(({ n, r }, i) => {
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > H) bad.push(`${n} leaves the window`);
    if (middle.includes(n) && r.width > innerWidth * 0.6) bad.push(`${n} is too wide`);
    if (n !== 'canvas' && n !== '.map .plate' && n !== '.companion' && n !== '.body' && r.top < H * 0.62 && r.bottom > H * 0.255 && n !== '.talk') bad.push(`${n} in the free middle`);
    for (const { n: m, r: q } of all.slice(i + 1)) if (r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom) bad.push(`${n} on ${m}`);
  });
  return { bad, names: all.map(({ n }) => n) };
}, w);

for (const [width, height] of SIZES) {
  test(`read-out at ${width}×${height}: nothing touches, quiet play is nearly free`, async ({ game, page }) => {
    await page.setViewportSize({ width, height }); await game.mouse(); await game.learned('move', 'scent', 'saved', 'tick'); await game.keep(colony()); await game.open(); await game.press('Enter'); await game.playing(); await game.ask((a) => { a.go(0, -9); }); await game.run(5);
    await page.waitForFunction(() => document.querySelector('.hud .hint')!.textContent === 'Esc: menu and keys', null, { timeout: 15_000 }); expect(await game.seen()).toEqual(['quest', 'hint', 'map']); await page.waitForFunction(() => !document.querySelector('.hud .hint')!.textContent, null, { timeout: 15_000 });
    expect(await game.seen()).toEqual(['quest', 'map']); expect(await page.evaluate(() => { const r = document.querySelector('.quest')!.getBoundingClientRect(); return (r.width * r.height) / (innerWidth * innerHeight); })).toBeLessThanOrEqual(0.04);
    await game.press('KeyM');
    const calls = longest(Object.values((await import('../src/game/lines')).LINES).map((l) => l.text)), base = { quest: 'Longshadow: bite when they hold its legs', call: `Old Bark ${calls}`, prompt: longest([texts.NOTICE, texts.SOIL, texts.DYING, texts.PROMPT.talk('Old Bark')]), blow: longest(texts.FLASH), hint: longest(texts.HINTS) };
    for (const talks of [false, true]) for (const [above, text] of [['message', longest([texts.BOSS.told, texts.MESSAGE])], ['message', longest(texts.BOSS.alert)], ['warning', longest([texts.WARNING, texts.BOSS.advice, texts.BOSS.hard])], ['guide', longest([texts.GUIDE, texts.GUIDE_INSIDE, texts.WAY_TO_DIG, texts.BELOW('Old Bark')])], ['guide', `${texts.SIGNPOSTS.line} ${Object.values(texts.SIGNPOSTS.ways).join(' ')}`]]) {
      const r = await full(game, { ...base, above, text, talks }); expect(r.bad, `${text}: ${r.names.join()}`).toEqual([]); expect(r.names).toHaveLength(talks ? 8 : 13);
    }
    // Whatever is said takes two lines at most, so that the box never grows.
    const tall = await page.evaluate((all) => { const e = document.querySelector<HTMLElement>('.talk .line')!, two = parseFloat(getComputedStyle(e).lineHeight) * 2 + 1; return all.filter((t) => { e.textContent = t; const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().height > two; }); }, Object.values((await import('../src/game/lines')).LINES).map((l) => l.text)); expect(tall).toEqual([]);
  });

  test(`pages at ${width}×${height}: words stay on the left, nothing scrolls`, async ({ game, page }) => {
    await page.setViewportSize({ width, height }); await game.keep(colony({ quests: { ...quests, S1: 'active' }, nettle: undefined })); await game.open();
    /** How far to the right the words of a page go, as a share of the window; the page does not scroll. */
    const reach = () => page.evaluate(() => { const p = document.querySelector('.page')!, r = document.createRange(); r.selectNodeContents(p.querySelector('.words')!); return { right: Math.max(...[...r.getClientRects()].map((q) => q.right)) / innerWidth, scrolls: p.scrollHeight > p.clientHeight || p.scrollWidth > p.clientWidth }; });
    const left = async (what: string) => { const r = await reach(); expect(r.right, what).toBeLessThanOrEqual(0.4); expect(r.scrolls, what).toBe(false); };
    await left('menu'); expect(await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16)).toBeCloseTo(Math.min(2, height / 720), 2);
    await game.press('ArrowDown', 'Enter'); await expect(game.id('page-replace')).toBeVisible(); expect((await reach()).scrolls).toBe(false); await game.press('Escape', 'ArrowDown', 'Enter'); await expect(game.id('page-settings')).toBeVisible(); await left('settings'); await game.press('Escape', 'ArrowDown', 'Enter'); await expect(game.id('page-keys')).toBeVisible(); expect((await reach()).scrolls).toBe(false); await game.press('Escape', 'ArrowDown', 'Enter'); await game.playing();
    // The word on the sound stands in both, and does not jump between them.
    const word = () => game.id('sound-message').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.right, r.bottom, r.height].map(Math.round); });
    await game.press('KeyM'); const before = await word(); await game.press('Escape'); await game.playing(false); expect(await word()).toEqual(before); expect((await reach()).scrolls).toBe(false); await expect(game.page.locator('.colony li')).toHaveCount(6);
  });
}

test('the notes of the main menu stay on the left', async ({ game, page }) => {
  await page.addInitScript(() => { localStorage.setItem('ant.save', '{'); }); await game.open(); await expect(page.locator('.note')).toBeVisible();
  for (const note of strings(texts.NOTE)) expect(await page.evaluate((t) => { const e = document.querySelector('.note')!, r = document.createRange(); e.textContent = t; r.selectNodeContents(e); return Math.max(...[...r.getClientRects()].map((q) => q.right)) / innerWidth; }, note), note).toBeLessThanOrEqual(0.4);
});

/** What the read-out is filled with, for contrast and pictures. */
const FULL = { quest: 'Longshadow: bite when they hold its legs', call: 'Old Bark Leave that one. It has more legs than friends.', prompt: '{E} to talk to Old Bark', blow: 'Hit!', hint: '{Esc}: menu and keys' };
const story = (M4: string, more: object = {}) => colony({ quests: { ...quests, M4, S1: 'active' }, nettle: undefined, ...more });
const END = { end: { playS: 4000, longestGapS: 100, sideDone: 1, births: 12, deaths: 3 }, counters: { chapterSeen: false } };
/** Opens every page in turn, over a picture that looks from the mound into the sky wherever the player's eyes are behind it. */
const pages = async (game: Game, each: (name: string) => Promise<void>) => {
  const { page } = game, sky = () => game.ask((a) => { a.go(3, -6); a.view.up = { x: 0, y: 1, z: 0 }; a.view.pitch = 0.9; });
  await game.keep(story('active')); await game.open(); await game.focused('start-continue'); await each('menu');
  await game.press('ArrowDown', 'Enter'); await expect(game.id('page-replace')).toBeVisible(); await each('question'); await game.press('Escape', 'ArrowDown', 'Enter'); await game.focused('set-autoCamera'); await each('settings'); await game.press('Tab'); await game.focused('set-sensitivity'); await each('settings-slider'); await game.press('Escape', 'ArrowDown', 'Enter'); await game.focused('keys-back'); await each('keys');
  await game.press('Escape', 'ArrowDown', 'Enter'); await game.playing(); await sky(); await game.run(5); await game.press('Escape'); await game.focused('start-continue'); await each('pause');
  await game.ask((a) => { a.stage.renderer.onDeviceLost({ api: 'WebGPU', message: 'test', reason: null }); }); await game.focused('failed-reload'); await each('fault');
  await game.swap(story('done', END)); await game.reload(); await game.press('Enter'); await expect(game.id('chapter-page')).toBeVisible(); await sky(); await page.waitForTimeout(300); await each('chapter');
  await game.press('Escape'); await game.playing(); await game.ask((a) => { a.run.brood.young.length = 0; }); await game.dies(); await expect(game.id('page-ended')).toBeVisible({ timeout: 15_000 }); await each('ended');
};
/** The word on the sound stays, so that it can be looked at in peace. */
const soundStays = (game: Game) => game.page.evaluate(() => { const later = window.setTimeout.bind(window) as (f: () => void, ms?: number) => number; window.setTimeout = ((f: () => void, ms?: number) => (ms === 2000 ? 0 : later(f, ms))) as typeof window.setTimeout; });
/** A game that stands still, with a full read-out. */
const stands = async (game: Game) => { await game.mouse(); await game.learned('move', 'scent', 'saved', 'tick'); await game.keep(colony()); await game.open(); await game.press('Enter'); await game.playing(); await game.ask((a) => { a.go(3, -6); a.view.up = { x: 0, y: 1, z: 0 }; a.view.pitch = 0.9; }); await game.run(3); await soundStays(game); await game.press('KeyM'); await game.page.waitForTimeout(100); await game.freeze(); };
const grounds: Ground[] = ['white', 'black', 'real'];

test('letters stand out from every ground, on every page (U7)', async ({ game, page }) => {
  test.setTimeout(150_000); const worst: Record<string, string> = {}, weak: string[] = [];
  const check = async (name: string) => { for (const g of grounds) { await ground(page, g); const m = await measure(page); expect(m.count, name).toBeGreaterThan(1); worst[`${name} ${g}`] = `${m.letters.toFixed(1)} / ${m.focus.toFixed(1)}`; weak.push(...m.weak.map((w) => `${name} ${g}, ${w}`)); } await page.evaluate(() => { document.getElementById('test-ground')!.remove(); }); };
  await pages(game, check);
  // While it loads: one file is kept back.
  await page.route('**/*.hdr', () => { /* never comes */ }); await page.goto('/?scale=0.4&taps=4'); await expect(game.id('loading')).toBeVisible(); await check('loading');
  console.log(JSON.stringify(worst)); expect(weak).toEqual([]);
});

test('letters stand out from every ground, in the read-out (U7)', async ({ game, page }) => {
  test.setTimeout(90_000); await stands(game); const worst: Record<string, string> = {}, weak: string[] = [];
  for (const [above, text] of [['message', texts.BOSS.alert.lifts], ['message', texts.BOSS.alert.held], ['message', texts.MESSAGE.born], ['warning', texts.WARNING.ridden], ['guide', texts.BELOW('Old Bark')]]) for (const talks of [false, true]) {
    await full(game, { ...FULL, above, text, talks }); if (above === 'message') await page.evaluate(() => { document.querySelector('.quest')!.classList.add('news'); });
    for (const g of grounds) { await ground(page, g); const m = await measure(page); expect(m.count).toBeGreaterThan(8); worst[`${text}${talks ? ', talk' : ''}, ${g}`] = m.letters.toFixed(1); weak.push(...m.weak.map((w) => `${text} ${g}, ${w}`)); }
  }
  console.log(JSON.stringify(worst)); expect(weak).toEqual([]);
});

test('names on the map stand out, whatever lies under them (U7)', async ({ game, page }) => {
  test.setTimeout(90_000); await game.mouse(); await game.keep(colony({ quests: { ...quests, S1: 'active' }, nettle: undefined })); await game.open(); await game.press('Enter'); await game.playing(); await game.run(3); await game.freeze(); const seen = new Set<string>(), weak: string[] = []; let low = Infinity;
  /** Draws the map without letters. @returns where they would stand */
  const names = () => page.evaluate(() => {
    const a = window.__ant, c = document.querySelector<HTMLCanvasElement>('.hud canvas')!, g = c.getContext('2d')!, all: Sign[] = [], at = c.getBoundingClientRect(), k = c.width / at.width;
    g.fillText = (t: string, x: number, y: number) => { const m = g.getTransform(), w = g.measureText(t).width, high = parseFloat(g.font.replace(/^\d+ /, '')); all.push({ what: t, colour: g.fillStyle as string, opacity: 1, boxes: [{ x: at.left + (m.e + (x - w / 2) * m.a) / k, y: at.top + (m.f + (y - high * 0.4) * m.d) / k, w: (w * m.a) / k, h: (high * 0.8 * m.d) / k }] }); };
    a.map.update(1, a.view.forward, a.view.up); return all;
  });
  // From (36, 21) the great stone lies between the player and the berry, just where its name stands at the rim.
  for (const [x, z] of [[36, 21], [3, -6], [12, -20], [-30, 40], [-60, -44], [-50, 50]] as const) { await game.ask(new Function('a', `a.go(${x}, ${z}); a.run.inside = false`) as () => void); await look(); }
  for (const room of ['G', 'Q', 'N', 'S', 'D']) { await game.ask(new Function('a', `a.run.body.place(a.world.nest.at('${room}')); a.run.inside = true`) as () => void); await look(); }
  async function look() { for (const g of grounds) { await ground(page, g); const all = await names(); for (const { what, contrast } of await against(page, all)) { seen.add(what.replace(/ \W$/, '')); low = Math.min(low, contrast); if (contrast < 4.5) weak.push(`${what} ${g}: ${contrast.toFixed(2)}`); } } }
  console.log(`lowest ${low.toFixed(2)}, names: ${[...seen].sort().join(', ')}`); expect([...seen]).toEqual(expect.arrayContaining(['Berry', 'Beetle', 'Seeds', 'Nest', 'Old Bark', 'Queen', 'Nursery', 'Store'])); expect(weak).toEqual([]);
});

for (const [width, height] of [SIZES[0], SIZES[3]]) {
  test(`pictures over a flat ground at ${width}×${height} (U10)`, async ({ game, page }) => {
    test.setTimeout(150_000); await page.setViewportSize({ width, height });
    const same = async (name: string) => { await ground(page, '#6f6a60'); await expect(page).toHaveScreenshot(`${name}-${height}.png`, { maxDiffPixelRatio: 0.005, scale: 'css' }); await page.evaluate(() => { document.getElementById('test-ground')!.remove(); }); };
    await pages(game, same);
    await game.swap(colony()); await game.learned('move', 'scent', 'saved', 'tick'); await game.open(); await game.press('Enter'); await game.playing(); await game.ask((a) => { a.go(3, -6); }); await game.run(3); await soundStays(game); await game.press('KeyM'); await page.waitForTimeout(100); await game.freeze();
    await full(game, { ...FULL, above: 'message', text: texts.BOSS.alert.held, talks: false }); await same('read-out'); await full(game, { ...FULL, above: 'warning', text: texts.WARNING.ridden, talks: true }); await same('talk-boss');
    // The loading page with everything there but one file: the dots stand still.
    await page.route('**/*.hdr', () => { /* never comes */ }); await page.goto('/?scale=0.4&taps=4'); await expect(game.id('loading')).toBeVisible(); const dots = () => page.locator('.way circle:not(.ahead)').count(); let was = -1; await expect.poll(async () => { const now = await dots(), still = now === was && now > 0; was = now; return still; }, { intervals: [2000], timeout: 30_000 }).toBe(true); await same('loading');
  });
}

test('pictures with the forest, for the eye (U11)', async ({ game, page }, info) => {
  test.setTimeout(150_000); const shots: { name: string; data: string }[] = [];
  const take = async (name: string) => { await page.waitForTimeout(700); const path = info.outputPath(`${name}.png`), data = (await page.screenshot({ path })).toString('base64'); await info.attach(name, { path }); shots.push({ name, data }); };
  await game.open('', ''); await game.focused('start-new'); await take('menu-new');
  await game.swap(hunters('active')); await game.reload(); await game.focused('start-continue'); await take('menu');
  await game.press('Enter'); await game.playing(); await askBark(game); await take('talk'); await march(game, true); await near(game); await enter(game); await expect(game.id('message')).toHaveText('It is held! Bite!', { timeout: 15_000 }); await take('fight');
  await game.swap(hunters('done', END)); await game.reload(); await game.press('Enter'); await expect(game.id('chapter-page')).toBeVisible(); await take('chapter');
  // One sheet of them. With PICTURES it takes the place of the one in the documents.
  const sheet = await page.evaluate(async (all) => {
    const W = 960, H = 540, c = new OffscreenCanvas(W * 2, H * 3), g = c.getContext('2d')!; g.fillRect(0, 0, W * 2, H * 3);
    for (const [i, { data }] of all.entries()) g.drawImage(await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), (i % 2) * W, Math.floor(i / 2) * H, W, H);
    const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.88 })).arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s);
  }, shots);
  writeFileSync(process.env.PICTURES ? 'docs/pictures/f-08-screens.jpg' : info.outputPath('f-08-screens.jpg'), Buffer.from(sheet, 'base64')); expect(shots).toHaveLength(5);
});
