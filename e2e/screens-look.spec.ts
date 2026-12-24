import * as texts from '../src/ui/texts';
import { expect, test, type Game } from './fixtures';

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
  for (const n of ['message', 'warning', 'guide']) $(`.${n}`).classList.toggle('hidden', n !== o.above); say(`.${o.above}`, o.text); $('.message').classList.toggle('urgent', o.text.endsWith('!')); $('.warning').classList.add('danger');
  $('.talk-line, .talk .line').textContent = o.call; $('.talk .name').textContent = 'Old Bark';
  for (const n of ['.call', '.prompt', '.blow', '.hint', '.body', '.companion']) $(n).classList.toggle('hidden', o.talks); $('.talk').classList.toggle('hidden', !o.talks);
  for (const word of document.querySelectorAll('.body .word')) word.textContent = ' hungry';
  const all = ['.quest', '.colony-now', '.body', '.companion', '.boss', '.message', '.warning', '.guide', '.blow', '.call', '.prompt', '.hint', '.talk', 'canvas'].map((n) => ({ n, r: $(`.hud ${n}`).getBoundingClientRect() })).concat({ n: 'sound', r: $('.ui.sound').getBoundingClientRect() }).filter(({ r }) => r.width > 1), bad: string[] = [];
  const middle = ['.message', '.warning', '.guide', '.blow', '.call', '.prompt', '.hint'], H = innerHeight;
  all.forEach(({ n, r }, i) => {
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > H) bad.push(`${n} leaves the window`);
    if (middle.includes(n) && r.width > innerWidth * 0.6) bad.push(`${n} is too wide`);
    if (n !== 'canvas' && n !== '.companion' && n !== '.body' && r.top < H * 0.62 && r.bottom > H * 0.255 && n !== '.talk') bad.push(`${n} in the free middle`);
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
      const r = await full(game, { ...base, above, text, talks }); expect(r.bad, `${text}: ${r.names.join()}`).toEqual([]); expect(r.names).toHaveLength(talks ? 7 : 12);
    }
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
