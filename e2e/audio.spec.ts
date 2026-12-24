import { expect, test, type Game } from './fixtures';

test.beforeEach(async ({ game }) => { await game.mouse(); });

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
/** Counts the sound systems that a page makes. */
const counted = (game: Game) => game.page.addInitScript(() => { const w = window as unknown as { made: number }, Real = window.AudioContext; w.made = 0; window.AudioContext = class extends Real { constructor(o?: AudioContextOptions) { super(o); w.made++; } }; });
const made = (game: Game) => game.page.evaluate(() => (window as unknown as { made: number }).made);

const settings = async (game: Game) => JSON.parse((await game.kept('ant.settings')) ?? '{"data":{}}').data as { volume?: number; music?: number; muted?: boolean };

test('M turns the sound off and on, once for each press, in play and on every page', async ({ game, page }) => {
  await game.open(); await game.press('ArrowUp', 'Enter'); await expect(game.id('keys')).toContainText('Sound on or off'); await game.press('Escape', 'ArrowDown'); await game.focused('start-new'); await expect(game.id('sound-message')).toHaveText('');
  // On the first page, before there is any colony. The key is also the first one of the visit.
  await game.press('KeyM'); await expect(game.id('sound-message')).toHaveText('Sound off', { timeout: 500 }); await expect(game.id('sound-message')).toBeVisible(); await expect(game.id('live-sound')).toHaveText('Sound off'); expect((await settings(game)).muted).toBe(true);
  const at = Date.now(); await expect(game.id('sound-message')).toBeHidden({ timeout: 3000 }); expect(Date.now() - at).toBeGreaterThan(1000); await expect.poll(() => state(game)).toBe('running'); expect(await loudest(game)).toBe(0);
  await game.press('KeyM'); await expect(game.id('sound-message')).toHaveText('Sound on'); await expect(game.id('live-sound')).toHaveText('Sound on'); await sounds(game); await game.focused('start-new');
  // In play; held down it changes once, and with Cmd, Ctrl or Alt not at all.
  await game.press('Enter'); await game.playing(); for (let i = 0; i < 5; i++) await page.keyboard.down('KeyM'); await page.keyboard.up('KeyM'); expect((await settings(game)).muted).toBe(true); await expect(game.id('sound-message')).toHaveText('Sound off'); await expect.poll(() => loudest(game)).toBe(0);
  for (const with_ of ['Meta', 'Control', 'Alt']) { await game.press(`${with_}+KeyM`); expect((await settings(game)).muted, with_).toBe(true); }
  // While a text is written it is a letter.
  await page.evaluate(() => { const t = document.createElement('input'); t.id = 'write'; document.body.append(t); t.focus(); }); await game.press('KeyM'); expect((await settings(game)).muted).toBe(true); expect(await page.inputValue('#write')).toBe('m'); await page.evaluate(() => { document.getElementById('write')!.remove(); });
  await game.press('KeyM'); await sounds(game); expect((await settings(game)).muted).toBe(false);
});

test('while the graphics card is busy no picture comes, but the sound follows M, and the page of loading stays until the first pictures are drawn', async ({ game, page }) => {
  // The first pictures of a visit once took the card 12 s: the menu stood there without a picture, and M did nothing that could be heard.
  await page.addInitScript(() => { const w = window as unknown as { busy: boolean }, done = GPUQueue.prototype.onSubmittedWorkDone; w.busy = true; GPUQueue.prototype.onSubmittedWorkDone = async function () { await done.call(this); while (w.busy) await new Promise((f) => { setTimeout(f, 20); }); return undefined; }; });
  const busy = (on: boolean) => page.evaluate((b) => { (window as unknown as { busy: boolean }).busy = b; }, on), pictures = () => page.evaluate(() => Number(document.documentElement.dataset.frames)), stands = async () => { await page.waitForTimeout(300); const n = await pictures(); await page.waitForTimeout(500); expect(await pictures()).toBe(n); };
  await page.goto('/?scale=0.4&taps=4'); await expect.poll(pictures, { timeout: 40_000 }).toBe(4); await stands(); expect(await game.ask((a) => a.shell.state)).toBe('loading'); await expect(game.id('loading')).toBeVisible();
  await busy(false); await game.focused('start-new'); await expect(game.id('loading')).toHaveCount(0); await game.press('ArrowDown'); await sounds(game);
  await busy(true); await stands(); await game.press('KeyM'); await expect.poll(() => loudest(game)).toBe(0); await game.press('KeyM'); await sounds(game); await stands(); await busy(false); await expect.poll(pictures).toBeGreaterThan(8);
});

test('volume, music and mute in the settings by keyboard alone, heard at once and kept', async ({ game, page }) => {
  await game.open(); await game.press('ArrowDown', 'Enter'); await game.focused('set-autoCamera'); for (let i = 0; i < 4; i++) await game.press('Tab'); await game.focused('volume'); await expect(game.id('sound-unavailable')).toHaveText('');
  const shown = (name: string) => page.locator(`output[for=set-${name}]`);
  await expect(shown('volume')).toHaveText('70'); await game.press('ArrowUp', 'ArrowRight', 'ArrowUp'); await game.focused('volume'); await expect(game.id('volume')).toHaveValue('85'); await game.press('ArrowDown', 'ArrowLeft'); await expect(shown('volume')).toHaveText('75'); await game.focused('volume'); expect((await settings(game)).volume).toBe(75);
  // M works with a slider in the focus, and the box follows it.
  await sounds(game); await game.press('KeyM'); await expect(game.id('muted')).toBeChecked(); await expect(game.id('sound-message')).toBeVisible(); await expect.poll(() => loudest(game)).toBe(0); await game.focused('volume'); await game.press('KeyM'); await expect(game.id('muted')).not.toBeChecked();
  await game.press('Tab'); await game.focused('music'); await expect(shown('music')).toHaveText('60'); await game.press('ArrowDown', 'ArrowDown', 'ArrowRight'); await game.focused('music'); await expect(shown('music')).toHaveText('55'); await game.press('Tab'); await game.focused('muted'); await sounds(game); await game.press('Space'); await expect.poll(() => loudest(game)).toBe(0); expect(await settings(game)).toMatchObject({ volume: 75, music: 55, muted: true });
  // Volume 0 is exactly silent, and comes back.
  await game.press('Space'); await sounds(game); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab'); await game.focused('volume'); await game.press('Home'); await expect(shown('volume')).toHaveText('0'); await expect.poll(() => loudest(game)).toBe(0); for (let i = 0; i < 6; i++) await game.press('ArrowUp'); await sounds(game);
  await game.reload(); await game.press('ArrowDown', 'Enter'); await expect(game.id('volume')).toHaveValue('30'); await expect(game.id('music')).toHaveValue('55'); await expect(game.id('muted')).not.toBeChecked();
});

test('music plays on behind the first page, in the game and on a page over it', async ({ game, page }) => {
  const notes = () => game.ask((a) => a.hearing.engine.mixer!.alive.music);
  await game.open(); await game.press('ArrowDown'); await expect.poll(notes).toBeGreaterThan(2); await game.press('ArrowUp', 'Enter'); await game.playing(); await game.run(10); expect(await notes()).toBeGreaterThan(2);
  await game.press('Escape'); await game.focused('start-continue'); await page.waitForTimeout(500); expect(await notes()).toBeGreaterThan(2);
  // With another colony it goes on too: no tone is ended.
  await game.press('ArrowDown', 'Enter'); await game.focused('replace-no'); await game.press('ArrowUp', 'Enter'); await game.playing(); await game.run(5); expect(await notes()).toBeGreaterThan(2);
});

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
  await game.hide(true); await expect.poll(() => state(game)).toBe('suspended'); await expect.poll(() => game.ask((a) => a.hearing.engine.mixer!.ctx.state)).toBe('suspended');
  const at = await game.ask((a) => a.hearing.engine.time); await page.waitForTimeout(400); expect(await game.ask((a) => a.hearing.engine.time)).toBe(at);
  await game.hide(false); await expect.poll(() => state(game), { timeout: 500, intervals: [50] }).toBe('running'); await sounds(game);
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
  await game.press('ArrowDown', 'ArrowDown', 'Enter'); await expect(game.id('sound-unavailable')).toHaveText('Sound is not available in this browser'); await expect(game.id('sound-unavailable')).toHaveAttribute('role', 'status');
  // The settings can still be changed for a visit with sound.
  await game.press('KeyM'); await expect(game.id('muted')).toBeChecked(); expect((await settings(game)).muted).toBe(true);
});

test('another colony begins without the sounds of the old one, in the same sound system', async ({ game }) => {
  await counted(game); await game.open(); await game.press('Enter'); await game.playing(); await expect.poll(() => state(game)).toBe('running'); await game.run(5);
  await game.ask((a) => { a.hearing.engine.mixer!.play({ id: 'ended', level: 1, pan: 0, pitch: 1 }); }); expect(await effects(game)).toBeGreaterThan(3);
  await game.press('Escape'); await game.focused('start-continue'); await expect.poll(() => effects(game), { timeout: 1000 }).toBe(0);
  await game.press('Tab', 'Enter'); await game.focused('replace-no'); await game.press('ArrowUp', 'Enter'); await game.playing(); await game.run(5); expect(await made(game)).toBe(1); await sounds(game); expect(await effects(game)).toBeLessThan(6);
  await game.press('Escape'); await game.focused('start-continue'); await game.reload(); expect(await state(game)).toBe('waiting'); await game.focused('start-continue'); await game.press('Enter'); await game.playing(); await expect.poll(() => state(game)).toBe('running'); await sounds(game); expect(await made(game)).toBe(1);
});

test('every sound and mood, rendered offline, is heard and ends; all together stay below -1 dB', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/src/audio/kit.ts');
  const r = await page.evaluate(async () => {
    const load = (p: string): Promise<Record<string, unknown>> => import(/* @vite-ignore */ p), RATE = 48000;
    interface Bed { out: AudioNode; tend(until: number, silent: boolean): void }
    interface Recipe { seconds: number; make(k: object, out: AudioNode, t: number, p: number): void }
    interface Tune { until(t: number, mood: string): readonly { mood: string; at: number }[] }
    interface Mix { play(c: object, when: number): void; follow(s: object, v: object, rise: number, until: number): void; alive: { music: number } }
    const { Kit } = await load('/src/audio/kit.ts') as { Kit: new (c: BaseAudioContext) => object }, { SOUNDS, STEPS } = await load('/src/audio/sounds.ts') as Record<string, Record<string, Recipe>>;
    const makes = await load('/src/audio/beds.ts') as Record<string, (k: object) => Bed>, { Mixer } = await load('/src/audio/mixer.ts') as { Mixer: new (c: BaseAudioContext, m: Tune) => Mix }, { Music } = await load('/src/game/music.ts') as { Music: new (seed: number) => Tune }, { CUES } = await load('/src/game/cues.ts') as { CUES: string[] };
    /** Peak of all, and of what lies after a time; -1 with a broken number. */
    const render = async (seconds: number, build: (c: OfflineAudioContext) => void, after = seconds) => {
      const c = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE); build(c); const b = await c.startRendering(); let peak = 0, late = 0;
      for (const d of [b.getChannelData(0), b.getChannelData(1)]) for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (!Number.isFinite(v)) return { peak: -1, late: -1 }; peak = Math.max(peak, v); if (i > after * RATE) late = Math.max(late, v); }
      return { peak, late };
    };
    const single: Record<string, { peak: number; late: number; seconds: number }> = {}, beds: Record<string, number> = {}, FULL = { effects: 1, signals: 1, beds: 1, music: 1, seconds: 0.01, forest: 1, nest: 1, scent: 1, mood: 'calm' };
    for (const [id, { seconds, make }] of [...Object.entries(SOUNDS), ...Object.entries(STEPS)]) single[id] = { seconds, ...await render(3.5, (c) => { make(new Kit(c), c.destination, 0, 1.12); }, seconds) };
    for (const id of ['forest', 'nest', 'scent']) beds[id] = (await render(10, (c) => { const b = makes[id](new Kit(c)); b.out.connect(c.destination); b.tend(10, false); })).peak;
    /** Lets the mixer follow as in the game, ten times a second, and looks at the clock. */
    const follows = (c: OfflineAudioContext, seconds: number, f: (now: number) => void) => { f(0); for (let k = 1; k < seconds * 10; k++) void c.suspend(k / 10).then(() => { f(c.currentTime); void c.resume(); }); };
    /** 24 sounds at once with everything else, 6 s after the start: the first chord of the music sounds then. */
    const all = (volumes: object, scene: object, noise = true) => render(8, (c) => { const m = new Mixer(c, new Music(1)); follows(c, 8, (now) => { m.follow({ ...FULL, ...scene }, volumes, 0.01, now + 2); if (noise && Math.abs(now - 6) < 0.05) for (let i = 0; i < 24; i++) m.play({ id: ['attached', 'strike', 'die', 'alarm'][i % 4], level: 1.2, pan: 0, pitch: 1 }, now); }); });
    const loud = await Promise.all([{ deep: 0 }, { deep: 1, mood: 'home' }, { deep: 0, mood: 'danger' }].map((s) => all({ volume: 100, music: 100, muted: false }, s)));
    const still = { effects: 0, signals: 0, beds: 0, deep: 0 }, music = (volume: number, m: number, muted: boolean) => all({ volume, music: m, muted }, still, false), rest = (volume: number, m: number, muted: boolean) => all({ volume, music: m, muted }, { deep: 0, music: 0 }, true);
    const cases: Record<string, number[]> = {}; for (const [v, m, off] of [[70, 60, false], [70, 0, false], [0, 60, false], [0, 0, false], [70, 60, true]] as const) cases[[v, m, off].join()] = [(await music(v, m, off)).peak, (await rest(v, m, off)).peak];
    /** The loudest value of the music alone in every second, how many tones lived, and which were given, with moods and mute by the clock. */
    const tune = async (seconds: number, mood: (t: number) => string, muted: (t: number) => boolean = () => false) => {
      const c = new OfflineAudioContext(1, seconds * RATE, RATE), t = new Music(1), given: number[] = [], alive: number[] = [], ask = t.until.bind(t);
      t.until = (u, m) => { const tones = ask(u, m); for (const x of tones) if (x.mood !== 'danger') given.push(x.at); return tones; };
      const m = new Mixer(c, t); follows(c, seconds, (now) => { m.follow({ ...FULL, ...still, mood: mood(now) }, { volume: 100, music: 100, muted: muted(now) }, 0.01, now); alive.push(m.alive.music); });
      const d = (await c.startRendering()).getChannelData(0), peaks = Array.from({ length: seconds }, (_, s) => d.subarray(s * RATE, (s + 1) * RATE).reduce((a, v) => Math.max(a, Math.abs(v)), 0));
      return { peaks, given, alive };
    };
    const moods = { calm: await tune(20, () => 'calm'), home: await tune(20, () => 'home'), danger: await tune(20, () => 'danger'), fight: await tune(20, (t) => (t > 0.95 && t < 6 ? 'danger' : 'calm')), muted: await tune(20, () => 'calm', (t) => t < 8) };
    return { missing: CUES.filter((c) => c !== 'step' && !SOUNDS[c]), single, beds, loud: loud.map((l) => l.peak), cases, moods };
  });
  expect(r.missing).toEqual([]);
  for (const [id, s] of Object.entries(r.single)) { expect(s.peak, id).toBeGreaterThan(0.003); expect(s.peak, id).toBeLessThan(1); expect(s.late, id).toBeLessThan(1e-4); expect(s.seconds, id).toBeLessThanOrEqual(3); }
  for (const [id, peak] of Object.entries(r.beds)) expect(peak, id).toBeGreaterThan(0.003);
  // The limiter had to work, and nothing passed it.
  for (const peak of r.loud) { expect(peak).toBeGreaterThan(0.3); expect(peak).toBeLessThanOrEqual(10 ** (-1 / 20)); }
  const heard = Object.fromEntries(Object.entries(r.cases).map(([k, v]) => [k, v.map((p) => p > 0)]));
  expect(heard).toEqual({ '70,60,false': [true, true], '70,0,false': [false, true], '0,60,false': [false, false], '0,0,false': [false, false], '70,60,true': [false, false] });
  const { calm, home, danger, fight, muted } = r.moods;
  for (const [id, m] of Object.entries({ calm, home, danger })) { expect(Math.max(...m.peaks), id).toBeGreaterThan(0.02); expect(Math.max(...m.peaks), id).toBeLessThan(0.3); expect(Math.max(...m.alive), id).toBeLessThanOrEqual(20); }
  // Danger is heard at once, also before the first tone of the music; afterwards the music is where it would have been.
  expect(calm.peaks[1]).toBe(0); expect(fight.peaks[1]).toBeGreaterThan(0.01); expect(fight.given.length).toBeGreaterThan(3); expect(calm.given).toEqual(expect.arrayContaining(fight.given));
  // Muted, no tone is started; the time of the music goes on.
  expect(muted.given).toEqual(calm.given); expect(Math.max(...muted.alive.slice(0, 79))).toBe(0); expect(Math.max(...muted.peaks.slice(0, 8))).toBe(0); expect(Math.max(...muted.peaks.slice(8))).toBeGreaterThan(0.01);
});
