import { expect, test as base, type Page } from '@playwright/test';

/** The hook of the dev server, as far as the tests use it. */
interface Hook {
  run: {
    ticks: number; ants: number; energy: { value: number }; ended: boolean; seed: number; playerDeliveries: number;
    inside: boolean; colony: { giveUp(): boolean; birth(): void; diggers: number; ants: { state: string; x: number; z: number; heading: number }[] }; digging: { wall: number; dumped: number; loose: object[] }; brood: { young: object[]; laying: boolean; layFree(n: number, ants: number): number }; health: { value: number }; combat: { sprays: number }; seconds: number; dying: number; store: { total: number; add(k: string): void };
    body: { position: { x: number; y: number; z: number }; place(p: object): void }; mandibles: { carrying: string | null }; food: { loose: { kind: string; x: number; z: number }[] };
    quests: { state: Record<string, string>; count(id: string): number }; enemy: { all: { state: string; position: { x: number; y: number; z: number } }[]; guard: { health: number; state: string } | null };
    nettle: { errand: string; waiting: boolean; health: number; who: { position: { x: number; y: number; z: number } }; put(errand: string, p: object, ahead: object): void }; dialogue: { people: { who: string; at: { x: number; y: number; z: number } }[] };
    boss: { state: string; health: number; position: { x: number; z: number }; belly: { x: number; z: number }; hollow: { x: number; z: number } }; battle: string; chapterEnds: boolean; march: { state: string; marchers: { ant: { x: number; z: number } }[]; elder: { put(at: object, ahead: object): void } };
  };
  world: { nest: { digStage: number; mouths(n: string): { x: number; y: number; z: number }[][]; at(n: string): object; floor(n: string, x: number, z: number): { x: number; y: number; z: number } } };
  walk: { place(p: object, heading: object): void };
  view: { auto: boolean; pitch: number; forward: object; up: object };
  shell: { state: string; hud: { read(...x: unknown[]): void; draw(...x: unknown[]): void; tick(...x: unknown[]): void } };
  smell: { shown: { grey: number; line: number; signs: number; trails: number }; lineless: boolean }; follower: { lead: object | null; trail: { points: { x: number; y: number; z: number }[] } };
  map: { update(...x: unknown[]): void }; timer: { getDelta(): number; getElapsed(): number };
  menu: { cast: { state: string; x: number; z: number }[] };
  stage: { camera: { position: { x: number; y: number; z: number } }; renderer: { onDeviceLost(info: object): void } };
  hearing: { step(): void; frame(dt: number): void; engine: { state: string; time: number; mixer: { ctx: AudioContext; last: AudioNode; alive: { effects: number; beds: number; music: number }; play(cue: object): void } | null } };
  go(x: number, z: number): void;
}
declare global { interface Window { __ant: Hook } }

/** A small picture: here only what happens counts, not how it looks. */
const SMALL = 'scale=0.4&taps=4';

export class Game {
  readonly faults: string[] = [];
  constructor(readonly page: Page) { page.on('pageerror', (e) => this.faults.push(e.message)); }

  /** @param size how fine the picture is; empty for the game's own settings */
  async open(query = '', size = SMALL): Promise<void> {
    await this.page.goto(size ? `/?${size}${query}` : `/${query}`);
    await this.ready();
  }
  async reload(): Promise<void> { await this.page.reload(); await this.ready(); }
  /** Until the first pictures are drawn. The sign of loading is no sign of that: it comes only after the browser has answered about the graphics card, so that a look too early finds none and takes the page for loaded. */
  private async ready(): Promise<void> { await this.page.waitForFunction(() => (window.__ant as Hook | undefined)?.shell.state.match(/title|play/), null, { timeout: 40_000 }); await expect(this.id('loading')).toHaveCount(0); }
  /** Puts a saved colony there before the page opens. */
  async keep(data: object): Promise<void> { const text = JSON.stringify({ version: 1, data }); await this.page.addInitScript((t) => { if (!localStorage.getItem('ant.save')) localStorage.setItem('ant.save', t); }, text); }
  /** Another colony takes the place of the saved one when the page opens next. Before that the present one is still saved as the page is left. */
  async swap(data: object): Promise<void> { await this.page.addInitScript(([t, once]) => { if (!sessionStorage.getItem(once)) { sessionStorage.setItem(once, '1'); localStorage.setItem('ant.save', t); } }, [JSON.stringify({ version: 1, data }), `swap ${this.swaps++}`] as const); }
  private swaps = 0;
  /** Chrome mostly refuses the mouse to a window that is steered by a test. Sometimes it gives it, and then another window takes it away again and the game goes to the pause. So the lock is played here. Before `open`. */
  async mouse(): Promise<void> {
    if (this.played) return;
    this.played = true;
    await this.page.addInitScript(() => {
      let held: Element | null = null; const take = (e: Element | null) => { held = e; tell(); }, tell = () => setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')));
      Object.defineProperty(document, 'pointerLockElement', { get: () => held });
      Element.prototype.requestPointerLock = function () { take(this); return Promise.resolve(); };
      document.exitPointerLock = () => { if (held) take(null); };
    });
  }
  private played = false;
  /** For pictures: whoever moves the real mouse over the window does not turn the view. Not for tests that move the mouse themselves, since the page cannot tell the two apart. Before `open`. */
  async still(): Promise<void> { await this.page.addInitScript(() => { for (const kind of ['mousemove', 'pointermove'] as const) addEventListener(kind, (e) => { e.stopImmediatePropagation(); }, true); }); }
  /** Plays that the browser refuses the mouse. Before `open`. */
  async refuses(): Promise<void> { await this.mouse(); await this.page.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.reject(new Error('refused')); }); }
  /** Plays that the tab is hidden, or seen again. */
  hide(hidden: boolean): Promise<void> { return this.page.evaluate((h) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, hidden); }
  /** The last ant of the colony dies. Afterwards it gets dark for 3 s, and then its page opens. The queen lays no more: an egg laid in the 3 s would save the colony. */
  async dies(): Promise<void> { await this.ask((a) => { while (a.run.colony.giveUp()); a.run.brood.laying = false; a.run.health.value = 0; }); await expect(this.id('dusk')).toBeAttached(); }
  id(name: string) { return this.page.getByTestId(name); }
  async press(...keys: string[]): Promise<void> { for (const k of keys) await this.page.keyboard.press(k); }
  async focused(name: string): Promise<void> { await expect(this.id(name)).toBeFocused(); }
  ask<T>(f: (a: Hook) => T): Promise<T> { return this.page.evaluate(`(${f.toString()})(window.__ant)`) as Promise<T>; }
  async playing(on = true): Promise<void> { await expect.poll(() => this.ask((a) => a.shell.state === 'play')).toBe(on); }
  /** Time stands still: for the rules, for whoever walks, and for the light. */
  freeze(): Promise<void> { return this.ask((a) => { a.timer.getDelta = () => 0; }); }
  /** Lets the rules run on for so many ticks. */
  async run(ticks: number): Promise<void> { const from = await this.ask((a) => a.run.ticks); await expect.poll(() => this.ask((a) => a.run.ticks)).toBeGreaterThanOrEqual(from + ticks); }
  kept(key: string): Promise<string | null> { return this.page.evaluate((k) => localStorage.getItem(k), key); }
  /** Hints that were learned in an earlier visit. Before `open`. */
  async learned(...hints: string[]): Promise<void> { const text = JSON.stringify({ version: 1, data: hints }); await this.page.addInitScript((t) => { if (!localStorage.getItem('ant.hints')) localStorage.setItem('ant.hints', t); }, text); }
  /** The parts of the read-out that can really be seen: larger than a point, and hidden neither themselves nor by what is round them. */
  seen(): Promise<string[]> {
    return this.page.evaluate(() => {
      const parts: Record<string, string> = { quest: '.quest', colony: '.colony-now', health: '.body .bar:nth-of-type(1)', energy: '.body .bar:nth-of-type(2)', acid: '.body .bar:nth-of-type(3)', companion: '.companion', boss: '.boss', message: '.message', warning: '.warning', guide: '.guide', blow: '.blow', call: '.call', prompt: '.prompt', hint: '.hint', talk: '.talk', map: 'canvas' };
      return Object.keys(parts).filter((k) => { const e = document.querySelector<HTMLElement>(`.hud ${parts[k]}`)!, r = e.getBoundingClientRect(); return !!e && r.width > 1 && r.height > 1 && !e.closest('.sr') && getComputedStyle(e).opacity !== '0'; });
    });
  }
  async colony(): Promise<{ seed: number; playS: number; nestmates: number; store: Record<string, number>; counters: Record<string, number>; brood: object[]; quests: Record<string, string>; m1Units: number; loads: number; s1Step: string; s1TickDead: boolean; end: object | null }> { return JSON.parse((await this.kept('ant.save'))!).data; }
}

export const test = base.extend<{ game: Game }>({
  game: async ({ page }, use) => { const g = new Game(page); await use(g); expect(g.faults).toEqual([]); },
});
export { expect };
