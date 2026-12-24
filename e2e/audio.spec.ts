import { expect, test, type Game } from './fixtures';

/** The loudest value of the last 0.17 s, taken at the end of the sound system, before the loudspeaker. 0 only if it is exactly silent; -1 without a sound system. */
const loudest = (game: Game) => game.page.evaluate(() => {
  const m = window.__ant.hearing.engine.mixer, w = window as unknown as { ear?: AnalyserNode };
  if (!m) return -1;
  if (!w.ear) { w.ear = m.ctx.createAnalyser(); w.ear.fftSize = 8192; m.last.connect(w.ear); }
  const d = new Float32Array(8192); w.ear.getFloatTimeDomainData(d);
  return d.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
});
const state = (game: Game) => game.ask((a) => a.hearing.engine.state);
const effects = (game: Game) => game.ask((a) => a.hearing.engine.mixer!.alive.effects);
const sounds = (game: Game) => expect.poll(() => loudest(game)).toBeGreaterThan(0.001);
/** Plays that the tab is hidden, or seen again. */
const hide = (game: Game, hidden: boolean) => game.page.evaluate((h) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
/** Counts the sound systems that a page makes. */
const counted = (game: Game) => game.page.addInitScript(() => { const w = window as unknown as { made: number }, Real = window.AudioContext; w.made = 0; window.AudioContext = class extends Real { constructor(o?: AudioContextOptions) { super(o); w.made++; } }; });
const made = (game: Game) => game.page.evaluate(() => (window as unknown as { made: number }).made);

test('is silent before the first key, sounds after it, and keeps to pages, volume and mute', async ({ game, page }) => {
  await counted(game); await game.open(); await page.waitForTimeout(500); expect(await state(game)).toBe('waiting'); expect(await loudest(game)).toBe(-1); expect(await made(game)).toBe(0);
  // On the first page only the forest is heard.
  await game.press('ArrowDown'); await expect.poll(() => state(game)).toBe('running'); await sounds(game); expect(await effects(game)).toBe(0);
  await game.press('ArrowUp', 'Enter'); await game.playing(); await page.keyboard.down('KeyW'); await expect.poll(() => effects(game)).toBeGreaterThan(0); await sounds(game);
  // A page ends the effects, also a protected one, and none is made up for; the forest goes on.
  await game.press('KeyR'); await game.run(3); expect(await effects(game)).toBeGreaterThan(1); await game.press('Escape'); await game.playing(false); await page.keyboard.up('KeyW');
  await expect.poll(() => effects(game), { timeout: 1000 }).toBe(0); await page.waitForTimeout(600); expect(await effects(game)).toBe(0); await sounds(game);
  await game.press('Enter'); await game.playing(); await game.run(3); expect(await effects(game)).toBeLessThan(8); expect(await made(game)).toBe(1);
});

test('begins with a click, rests while the tab is hidden, and is woken when something has stopped it', async ({ game, page }) => {
  await game.open(); expect(await state(game)).toBe('waiting'); await game.id('start-new').click(); await game.playing(); await expect.poll(() => state(game)).toBe('running'); await sounds(game);
  await hide(game, true); await expect.poll(() => state(game)).toBe('suspended'); await expect.poll(() => game.ask((a) => a.hearing.engine.mixer!.ctx.state)).toBe('suspended');
  const at = await game.ask((a) => a.hearing.engine.time); await page.waitForTimeout(400); expect(await game.ask((a) => a.hearing.engine.time)).toBe(at);
  await hide(game, false); await expect.poll(() => state(game), { timeout: 500, intervals: [50] }).toBe('running'); await sounds(game);
  await game.ask((a) => a.hearing.engine.mixer!.ctx.suspend()); await expect.poll(() => state(game)).toBe('suspended'); await page.waitForTimeout(300); expect(await state(game)).toBe('suspended'); await game.press('KeyT'); await expect.poll(() => state(game)).toBe('running'); await sounds(game);
});

test('muted or at volume 0 it is exactly silent and starts nothing', async ({ game, page }) => {
  for (const kept of [{ muted: true }, { volume: 0 }]) {
    await page.addInitScript((data) => { localStorage.setItem('ant.settings', JSON.stringify({ version: 1, data })); }, kept);
    await game.open('&play'); await page.keyboard.down('KeyW'); await expect.poll(() => state(game)).toBe('running'); await game.run(40); expect(await loudest(game)).toBe(0); await page.waitForTimeout(300); expect(await loudest(game)).toBe(0); expect(await effects(game)).toBe(0); await page.keyboard.up('KeyW');
  }
});

test('without Web Audio the game goes on and says so once', async ({ game, page }) => {
  const said: string[] = []; page.on('console', (m) => { if (m.type() === 'warning' && m.text().includes('No sound')) said.push(m.text()); });
  await page.addInitScript(() => { Object.defineProperty(window, 'AudioContext', { value: undefined }); });
  await game.open(); await game.press('Enter'); await game.playing(); await page.keyboard.down('KeyW'); await game.run(30); await page.keyboard.up('KeyW'); await game.press('Escape'); await game.focused('start-continue'); expect(await state(game)).toBe('failed'); expect(said).toHaveLength(1);
});

test('another colony begins without the sounds of the old one, in the same sound system', async ({ game }) => {
  await counted(game); await game.open(); await game.press('Enter'); await game.playing(); await expect.poll(() => state(game)).toBe('running'); await game.run(5);
  await game.ask((a) => { a.hearing.engine.mixer!.play({ id: 'ended', level: 1, pan: 0, pitch: 1 }); }); expect(await effects(game)).toBeGreaterThan(3);
  await game.press('Escape'); await game.focused('start-continue'); await expect.poll(() => effects(game), { timeout: 1000 }).toBe(0);
  await game.press('Tab', 'Enter'); await game.focused('replace-no'); await game.press('ArrowUp', 'Enter'); await game.playing(); await game.run(5); expect(await made(game)).toBe(1); await sounds(game); expect(await effects(game)).toBeLessThan(6);
  await game.press('Escape'); await game.focused('start-continue'); await game.reload(); expect(await state(game)).toBe('waiting'); await game.focused('start-continue'); await game.press('Enter'); await game.playing(); await expect.poll(() => state(game)).toBe('running'); await sounds(game); expect(await made(game)).toBe(1);
});

test('every sound, rendered offline, is heard and ends; all together stay below -1 dB', async ({ page }) => {
  await page.goto('/src/audio/kit.ts');
  const r = await page.evaluate(async () => {
    const load = (p: string): Promise<Record<string, unknown>> => import(/* @vite-ignore */ p), RATE = 48000;
    interface Bed { out: AudioNode; tend(until: number, silent: boolean): void }
    interface Recipe { seconds: number; make(k: object, out: AudioNode, t: number, p: number): void }
    interface Mix { play(c: object, when: number): void; follow(s: object, v: object, rise: number, until: number): void; music: AudioNode }
    const { Kit } = await load('/src/audio/kit.ts') as { Kit: new (c: BaseAudioContext) => object }, { SOUNDS, STEPS } = await load('/src/audio/sounds.ts') as Record<string, Record<string, Recipe>>;
    const makes = await load('/src/audio/beds.ts') as Record<string, (k: object) => Bed>, { Mixer } = await load('/src/audio/mixer.ts') as { Mixer: new (c: BaseAudioContext) => Mix }, { CUES } = await load('/src/game/cues.ts') as { CUES: string[] };
    /** Peak of all, and of what lies after a time; -1 with a broken number. */
    const render = async (seconds: number, build: (c: OfflineAudioContext) => void, after = seconds) => {
      const c = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE); build(c); const b = await c.startRendering(); let peak = 0, late = 0;
      for (const d of [b.getChannelData(0), b.getChannelData(1)]) for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (!Number.isFinite(v)) return { peak: -1, late: -1 }; peak = Math.max(peak, v); if (i > after * RATE) late = Math.max(late, v); }
      return { peak, late };
    };
    const single: Record<string, { peak: number; late: number; seconds: number }> = {}, beds: Record<string, number> = {}, FULL = { effects: 1, signals: 1, beds: 1, music: 1, seconds: 0.01, forest: 1, nest: 1, scent: 1 };
    for (const [id, { seconds, make }] of [...Object.entries(SOUNDS), ...Object.entries(STEPS)]) single[id] = { seconds, ...await render(3.5, (c) => { make(new Kit(c), c.destination, 0, 1.12); }, seconds) };
    for (const id of ['forest', 'nest', 'scent']) beds[id] = (await render(10, (c) => { const b = makes[id](new Kit(c)); b.out.connect(c.destination); b.tend(10, false); })).peak;
    /** 24 sounds at once with everything else, music played by a loud tone. */
    const all = (volumes: object, scene: object, noise = true, tone = 1) => render(3, (c) => { const m = new Mixer(c), o = c.createOscillator(), g = c.createGain(); g.gain.value = tone; o.frequency.value = 220; o.connect(g).connect(m.music); o.start(); m.follow({ ...FULL, ...scene }, volumes, 0.01, 3); if (noise) for (let i = 0; i < 24; i++) m.play({ id: ['attached', 'strike', 'die', 'alarm'][i % 4], level: 1.2, pan: 0, pitch: 1 }, 0); });
    const loud = await Promise.all([0, 1].map((deep) => all({ volume: 100, music: 100, muted: false }, { deep }, true, 3)));
    const still = { effects: 0, signals: 0, beds: 0, deep: 0 }, music = (volume: number, m: number, muted: boolean) => all({ volume, music: m, muted }, still, false), rest = (volume: number, m: number, muted: boolean) => all({ volume, music: m, muted }, { deep: 0, music: 0 }, true);
    const cases: Record<string, number[]> = {}; for (const [v, m, off] of [[70, 60, false], [70, 0, false], [0, 60, false], [0, 0, false], [70, 60, true]] as const) cases[[v, m, off].join()] = [(await music(v, m, off)).peak, (await rest(v, m, off)).peak];
    return { missing: CUES.filter((c) => c !== 'step' && !SOUNDS[c]), single, beds, loud: loud.map((l) => l.peak), cases };
  });
  expect(r.missing).toEqual([]);
  for (const [id, s] of Object.entries(r.single)) { expect(s.peak, id).toBeGreaterThan(0.003); expect(s.peak, id).toBeLessThan(1); expect(s.late, id).toBeLessThan(1e-4); expect(s.seconds, id).toBeLessThanOrEqual(3); }
  for (const [id, peak] of Object.entries(r.beds)) expect(peak, id).toBeGreaterThan(0.003);
  // The limiter had to work, and nothing passed it.
  for (const peak of r.loud) { expect(peak).toBeGreaterThan(0.3); expect(peak).toBeLessThanOrEqual(10 ** (-1 / 20)); }
  const heard = Object.fromEntries(Object.entries(r.cases).map(([k, v]) => [k, v.map((p) => p > 0)]));
  expect(heard).toEqual({ '70,60,false': [true, true], '70,0,false': [false, true], '0,60,false': [false, false], '0,0,false': [false, false], '70,60,true': [false, false] });
});
