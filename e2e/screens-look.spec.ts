import { writeFileSync } from 'node:fs';
import { LINES, NAMES, type LineId } from '../src/game/lines';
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
const keyOf = (o: object) => Object.entries(o).reduce((a, b) => (texts.bare(b[1] as string).length > texts.bare(a[1] as string).length ? b : a))[0];
const longest = (o: unknown) => strings(o).reduce((a, b) => (texts.bare(b).length > texts.bare(a).length ? b : a));

/** What stands at the upper place, by the names of `Upper` in game/readout.ts, with what belongs to it. */
interface Above { upper: string; text?: string; alert?: 'lifts' | 'leaps' | 'held'; advice?: string; hard?: boolean; below?: string; inside?: boolean }
interface Filling { above: Above; line: LineId; /** Without it the prompt for a talk. */ notice?: string; blow: string; hint: keyof typeof texts.HINTS; talks: boolean }
/** What may stand above an open talk box (docs/specs/screens.md §5.3). The game closes the box when the fight begins, so that box and boss are never seen together; here they are, as the fullest case. */
const OVER_TALK = ['alert', 'ridden', 'lurks', 'warns'];

/** Stops the read-out and lets the game's own functions fill every place at once: only the choice of what is shown is the test's. The ant is hurt, health 25, and everything else is as in a long fight. @returns what touches what, or leaves the window */
const full = (game: Game, w: Filling) => game.page.evaluate((o) => {
  type Any = Record<string, unknown>;
  /** The inside of the read-out, as far as it is used here. */
  interface Inner { forget(): void; tick(run: object): void; read(dt: number, run: object, senses: object): void; draw(dt: number, time: number, fed: boolean, aims: boolean, still: boolean): void; tell(t: { text: string }, game: boolean): void; flash(t: string): void; upper(what: string, below: string | undefined, inside: boolean, door: boolean): void; boss: { advice: string | null; hard: number }; readout: { step(dt: number, s: object): object } }
  const a = window.__ant, { run } = a, hud = a.shell.hud as unknown as Inner, own = Object.getPrototypeOf(hud) as Inner, step = (Object.getPrototypeOf(hud.readout) as Inner['readout']).step, { above } = o;
  hud.read = hud.draw = hud.tick = () => { /* stands still */ };
  /** The same thing with other values; the game itself is not changed. */
  const but = (what: object, values: Any): object => Object.create(what, Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }]))) as object;
  const state = above.alert ? { lifts: 'lifting', leaps: 'leaping', held: 'held' }[above.alert] : 'stalking', people = run.dialogue.people, bark = people.find((p) => p.who === 'bark')!;
  const seen = but(run, {
    events: [], battle: 'on', target: null, dying: 0, prompt: null, notice: o.notice ?? null, partner: o.talks ? null : bark, health: but(run.health, { value: 25 }), energy: but(run.energy, { value: 62 }), combat: but(run.combat, { sprays: 2 }),
    // 380 of 600, past the notch; two of the five seconds of the hold are over.
    boss: but(run.boss, { state, health: 380, time: 60 }), nettle: but(run.nettle, { health: 34 }), dialogue: but(run.dialogue, { box: o.talks ? { person: bark, line: o.line } : null, heard: o.line, said: [], closes: true }),
  });
  hud.readout.step = (dt, s) => ({ ...step.call(hud.readout, dt, s), upper: above.upper, news: above.upper === 'message' || above.upper === 'alert', ...(o.talks ? {} : { lower: o.notice ? 'notice' : 'prompt', hint: o.hint }) });
  own.forget.call(hud); own.tick.call(hud, seen); hud.boss.advice = above.advice ?? null; hud.boss.hard = above.hard ? 1 : 0;
  if (above.text) hud.tell({ text: above.text }, true);
  own.read.call(hud, 0, seen, { walk: a.walk, walked: 0, lurks: false, ticks: false, smells: true, mouse: true }); hud.upper(above.upper, above.below, !!above.inside, false);
  hud.flash(o.blow); own.draw.call(hud, 0, 0, false, true, true);
  const all = ['.quest', '.colony-now', '.body', '.companion', '.boss', '.message', '.warning', '.guide', '.blow', '.call', '.prompt', '.hint', '.talk', 'canvas', '.map .plate'].map((n) => ({ n, r: document.querySelector(`.hud ${n}`)!.getBoundingClientRect() })).concat({ n: 'sound', r: document.querySelector('.ui.sound')!.getBoundingClientRect() }).filter(({ r }) => r.width > 1), bad: string[] = [];
  const middle = ['.message', '.warning', '.guide', '.blow', '.call', '.prompt', '.hint'], H = innerHeight;
  all.forEach(({ n, r }, i) => {
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > H) bad.push(`${n} leaves the window`);
    if (middle.includes(n) && r.width > innerWidth * 0.6) bad.push(`${n} is too wide`);
    if (n !== 'canvas' && n !== '.map .plate' && n !== '.companion' && n !== '.body' && r.top < H * 0.62 && r.bottom > H * 0.255 && n !== '.talk') bad.push(`${n} in the free middle`);
    // The order of the fight stands in the bar of the boss, in the place of its name.
    for (const { n: m, r: q } of all.slice(i + 1)) if (above.alert && n === '.boss' && m === '.message') { if (q.left < r.left || q.right > r.right || q.top < r.top || q.bottom > r.bottom + 1) bad.push('the order leaves the bar'); } else if (r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom) bad.push(`${n} on ${m}`);
  });
  return { bad, names: all.map(({ n }) => n) };
}, w);

for (const [width, height] of SIZES) {
  test(`read-out at ${width}×${height}: nothing touches, quiet play is nearly free`, async ({ game, page }) => {
    await page.setViewportSize({ width, height }); await game.mouse(); await game.learned('move', 'scent', 'saved', 'tick'); await game.keep(colony()); await game.open(); await game.press('Enter'); await game.playing(); await game.ask((a) => { a.go(0, -9); }); await game.run(5);
    await page.waitForFunction(() => document.querySelector('.hud .hint')!.textContent === 'Esc menu and keys', null, { timeout: 15_000 }); expect(await game.seen()).toEqual(['quest', 'hint', 'map']); await page.waitForFunction(() => !document.querySelector('.hud .hint')!.textContent, null, { timeout: 15_000 });
    expect(await game.seen()).toEqual(['quest', 'map']); expect(await page.evaluate(() => { const r = document.querySelector('.quest')!.getBoundingClientRect(); return (r.width * r.height) / (innerWidth * innerHeight); })).toBeLessThanOrEqual(0.04);
    await game.press('KeyM');
    // The longest of each kind.
    const line = keyOf(Object.fromEntries(Object.entries(LINES).map(([id, l]) => [id, `${NAMES[l.who]} ${l.text}`]))) as LineId, notice = keyOf(texts.NOTICE), base = { line, notice, blow: longest([texts.FLASH, texts.BOSS.blind, texts.BOSS.rally]), hint: keyOf(texts.HINTS) as keyof typeof texts.HINTS }; expect(longest([texts.NOTICE, texts.SOIL, texts.DYING, texts.PROMPT.talk('Old Bark')])).toBe(texts.NOTICE[notice as keyof typeof texts.NOTICE]);
    const above: Above[] = [{ upper: 'message', text: longest([texts.BOSS.told, texts.MESSAGE, texts.COMPANION.hint]) }, { upper: 'alert', alert: keyOf(texts.BOSS.alert) as Above['alert'] }, { upper: 'ticks' }, { upper: 'advises', advice: 'behind', hard: true }, { upper: 'signs' }, { upper: 'below', below: 'Old Bark' }, { upper: 'queen' }, { upper: 'queen', inside: true }, { upper: 'helpers' }, { upper: 'way' }, { upper: 'ridden' }, { upper: 'lurks' }, ...['leaving', 'alone', 'few', 'call'].flatMap((advice) => [false, true].map((hard) => ({ upper: 'warns', advice, hard })))];
    for (const talks of [false, true]) for (const w of above) {
      if (talks && !OVER_TALK.includes(w.upper)) continue;
      const r = await full(game, { ...base, above: w, talks }); expect(r.bad, `${JSON.stringify(w)}: ${r.names.join()}`).toEqual([]); expect(r.names, JSON.stringify(w)).toHaveLength(talks ? 8 : 13);
    }
    // Whatever is said takes two lines at most, so that the box never grows.
    const tall = await page.evaluate((all) => { const e = document.querySelector<HTMLElement>('.talk .line')!, two = parseFloat(getComputedStyle(e).lineHeight) * 2 + 1; return all.filter((t) => { e.textContent = t; const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().height > two; }); }, Object.values(LINES).map((l) => l.text)); expect(tall).toEqual([]);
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
const FULL = { line: 's2.top', blow: texts.FLASH.strike, hint: 'menu' } as const;
const story = (M4: string, more: object = {}) => colony({ quests: { ...quests, M4, S1: 'active' }, nettle: undefined, ...more });
/** A colony at the end of the chapter, with the figures of a real one. */
const END = { playS: 1640, nestmates: 23, store: { fruit: 9, seed: 6, meat: 4 }, quests: { ...quests, M4: 'done' }, end: { playS: 1625, longestGapS: 100, sideDone: 1, births: 19, deaths: 7 }, counters: { births: 19, deaths: 7, playerDeliveries: 22, nestmateDeliveries: 39, ticksKilled: 4, ticksKilledWithHelp: 2, chapterSeen: false } };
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
  const above: Above[] = [{ upper: 'alert', alert: 'lifts' }, { upper: 'alert', alert: 'held' }, { upper: 'message', text: texts.MESSAGE.born }, { upper: 'ridden' }, { upper: 'below', below: 'Old Bark' }];
  for (const w of above) for (const talks of [false, true]) {
    if (talks && !OVER_TALK.includes(w.upper)) continue;
    const text = `${w.upper} ${w.alert ?? ''}`; await full(game, { ...FULL, above: w, talks });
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
    await full(game, { ...FULL, above: { upper: 'alert', alert: 'held' }, talks: false }); await same('read-out');
    // The talk box and the bar of the boss in one picture, to save one: in the game the box closes when the fight begins.
    await full(game, { ...FULL, line: 'bark.idle', above: { upper: 'ridden' }, talks: true }); await same('talk-boss');
    // The loading page at half of the way, always the same: it is opened anew by the game's own function, which the files that come do not reach.
    await page.route('**/*.hdr', () => { /* never comes */ }); await page.goto('/?scale=0.4&taps=4'); await expect(game.id('loading')).toBeVisible();
    await page.evaluate("import('/src/ui/notices.ts').then(({ showLoading }) => { document.querySelector('.plain').remove(); showLoading().progress(0.5); })"); await expect(page.locator('.way circle:not(.ahead)')).toHaveCount(12); await expect(page.locator('.way circle')).toHaveCount(24); await page.evaluate(() => document.fonts.ready); await same('loading');
  });
}

test('pictures with the forest, for the eye (U11)', async ({ game, page }, info) => {
  test.setTimeout(150_000); const shots: { name: string; data: string }[] = [];
  const take = async (name: string) => { await page.waitForTimeout(700); const path = info.outputPath(`${name}.png`), data = (await page.screenshot({ path })).toString('base64'); await info.attach(name, { path }); shots.push({ name, data }); };
  await game.open('', ''); await game.focused('start-new'); await take('menu-new');
  await game.swap(hunters('active')); await game.reload(); await game.focused('start-continue'); await take('menu');
  await game.press('Enter'); await game.playing(); await askBark(game); await take('talk'); await march(game, true); await near(game); await enter(game); await expect(game.id('message')).toHaveText('It is held! Bite!', { timeout: 15_000 }); await take('fight');
  await game.swap(hunters('done', END)); await game.reload(); await game.press('Enter'); await expect(game.id('chapter-page')).toBeVisible(); await take('chapter');
  await game.press('Enter'); await game.playing(); await game.ask((a) => { a.run.brood.young.length = 0; }); await game.dies(); await expect(game.id('page-ended')).toBeVisible({ timeout: 15_000 }); await take('ended');
  // One sheet of them. With PICTURES it takes the place of the one in the documents.
  const sheet = await page.evaluate(async (all) => {
    const W = 960, H = 540, c = new OffscreenCanvas(W * 2, H * 3), g = c.getContext('2d')!; g.fillRect(0, 0, W * 2, H * 3);
    for (const [i, { data }] of all.entries()) g.drawImage(await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), (i % 2) * W, Math.floor(i / 2) * H, W, H);
    const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.88 })).arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s);
  }, shots);
  writeFileSync(process.env.PICTURES ? 'docs/pictures/f-08-screens.jpg' : info.outputPath('f-08-screens.jpg'), Buffer.from(sheet, 'base64')); expect(shots).toHaveLength(6);
});
