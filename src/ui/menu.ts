import type { Settings } from '../game/storage';
import { h } from './dom';
import { antsOf, ASK, CHAPTER, clockOf, duration, KEYS, NAME, SETTINGS, SOUND, START } from './texts';

/** What the start screen shows. */
export interface Standing {
  /** The colony that Continue leads to; null without one. */
  colony: { ants: number; seconds: number; quest: string } | null;
  /** Question to be answered before a new colony; null if nothing is lost by it. */
  ask: 'replace' | 'lose' | null;
  /** Before the first game of this visit: Esc has nowhere to go, and the picture is lighter. */
  title: boolean;
  note: string;
}
/** What the page at the end of the chapter tells. */
export interface Figures { seconds: number; ants: number; births: number; deaths: number; food: number; ticks: number; side: number }
export interface Actions { proceed(): void; /** From the end of the chapter on with the game, or to the start screen. */ keep(): void; leave(): void; fresh(): void; settings(): Settings; change(s: Settings): void; /** There is no sound in this browser. */ soundless(): boolean }
type PageName = 'start' | 'replace' | 'settings' | 'chapter';

/** Esc comes twice when the browser lets go of the mouse with it: once as a lost mouse, once as a key. */
const TWICE = 250;

/** The pages over the standing game, by mouse or by keyboard alone. */
export class Menu {
  private page: PageName | null = null;
  private standing: Standing = { colony: null, ask: null, title: true, note: '' };
  private figures: Figures = { seconds: 0, ants: 0, births: 0, deaths: 0, food: 0, ticks: 0, side: 0 };
  private opened = 0;
  /** Brings the open page up to date with what was changed outside it. */
  sync: () => void = () => { /* no page shows it */ };
  private readonly root = h('div', { class: 'ui page hidden' });

  constructor(private readonly on: Actions) {
    document.body.append(this.root);
    addEventListener('keydown', (e) => { if (this.page) this.key(e); });
  }

  get isOpen(): boolean { return this.page !== null; }

  open(standing: Standing): void { this.standing = standing; this.opened = performance.now(); this.show('start'); }
  /** The chapter is over. */
  finish(figures: Figures): void { this.figures = figures; this.standing = { ...this.standing, title: false }; this.opened = performance.now(); this.show('chapter'); }
  close(): void { this.page = null; this.sync = () => { /* no page shows it */ }; this.root.replaceChildren(); this.root.classList.add('hidden'); }

  private show(page: PageName, focus?: string): void {
    this.page = page; this.sync = () => { /* no page shows it */ };
    const { title } = this.standing, body = { start: () => this.start(), replace: () => this.question(), settings: () => this.options(), chapter: () => this.chapter() }[page]();
    this.root.className = `ui page${title ? ' title' : ''}`;
    for (const [k, v] of Object.entries({ role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'page-title', 'data-testid': page === 'chapter' ? 'chapter-page' : `page-${page}` })) this.root.setAttribute(k, v);
    this.root.replaceChildren(h('div', {}, ...body));
    this.root.scrollTop = 0;
    this.sync();
    (this.root.querySelector<HTMLElement>(focus ? `[data-testid=${focus}]` : '[data-first]') ?? this.stops[0]).focus();
  }

  private start(): Node[] {
    const { colony, note } = this.standing, buttons: HTMLElement[] = [];
    if (colony) buttons.push(h('button', { class: 'first', type: 'button', testid: 'start-continue', click: () => { this.on.proceed(); } }, START.continue, ...(colony.quest ? [h('small', { testid: 'start-quest' }, colony.quest)] : []), h('small', {}, `${antsOf(colony.ants)}, ${duration(colony.seconds)}`)));
    buttons.push(h('button', { class: colony ? '' : 'first', type: 'button', testid: 'start-new', click: () => { if (this.standing.ask) this.show('replace'); else this.on.fresh(); } }, START.fresh));
    buttons.push(h('button', { type: 'button', testid: 'start-settings', click: () => { this.show('settings'); } }, START.settings));
    buttons[0].dataset.first = '';
    const said = note ? [h('p', { class: 'note', role: 'status', testid: 'start-note' }, note)] : [];
    const keys = KEYS.flatMap(([names, what]) => [h('dt', {}, ...names.flatMap((k, i) => (i ? [' ', h('kbd', {}, k)] : [h('kbd', {}, k)]))), h('dd', {}, what)]);
    return [h('div', { class: 'main' }, h('h1', { id: 'page-title' }, NAME), ...buttons, ...said), h('dl', { class: 'keys', 'aria-label': START.keys, testid: 'keys' }, ...keys)];
  }

  private chapter(): Node[] {
    const { seconds, ants, births, deaths, food, ticks, side } = this.figures, { figures: names } = CHAPTER;
    const all: [string, string | number][] = [[names.time, clockOf(seconds)], [names.ants, ants], [names.births, births], [names.deaths, deaths], [names.food, food], [names.ticks, ticks], [names.side, side]];
    const keep = h('button', { class: 'first', type: 'button', testid: 'chapter-keep', click: () => { this.on.keep(); } }, CHAPTER.keep);
    keep.dataset.first = '';
    return [h('div', { class: 'main' }, h('h1', { id: 'page-title' }, CHAPTER.title), keep, h('button', { type: 'button', testid: 'chapter-start', click: () => { this.on.leave(); } }, CHAPTER.start), h('p', { class: 'note', id: 'page-text' }, CHAPTER.next)), h('dl', { class: 'figures', testid: 'chapter-figures' }, ...all.flatMap(([name, value]) => [h('dt', {}, name), h('dd', {}, String(value))]))];
  }

  private question(): Node[] {
    const q = ASK[this.standing.ask ?? 'replace'], no = h('button', { class: 'first', type: 'button', testid: 'replace-no', click: () => { this.back(); } }, q.no);
    no.dataset.first = '';
    return [h('div', { class: 'main' }, h('h2', { id: 'page-title' }, q.title), h('p', { class: 'lead', id: 'page-text' }, q.text(this.standing.colony?.ants ?? 0)), h('button', { type: 'button', testid: 'replace-yes', 'aria-describedby': 'page-text', click: () => { this.on.fresh(); } }, q.yes), no)];
  }

  private options(): Node[] {
    const outside: (() => void)[] = [], now = this.on.settings(), set = (s: Partial<Settings>) => { this.on.change({ ...this.on.settings(), ...s }); };
    const onOff = (key: 'autoCamera' | 'invertY' | 'reducedMotion' | 'muted', testid = `set-${key}`) => {
      const box = h('input', { type: 'checkbox', role: 'switch', id: `set-${key}`, testid }), state = h('span', { class: 'state', 'aria-hidden': 'true' }), tell = () => { state.textContent = box.checked ? 'On' : 'Off'; };
      box.checked = now[key]; tell();
      outside.push(() => { box.checked = this.on.settings()[key]; tell(); });
      box.addEventListener('change', () => { tell(); set({ [key]: box.checked }); });
      return h('div', { class: 'row' }, h('label', { for: box.id }, SETTINGS[key]), state, box);
    };
    const slider = (key: 'sensitivity' | 'volume' | 'music', [min, max, step]: readonly string[], digits: number, testid: string) => {
      const range = h('input', { type: 'range', id: `set-${key}`, testid, min, max, step, value: String(now[key]) }), shown = h('output', { for: range.id }), tell = () => { shown.textContent = range.valueAsNumber.toFixed(digits); };
      tell();
      range.addEventListener('input', () => { tell(); set({ [key]: range.valueAsNumber }); });
      return h('div', { class: 'row' }, h('label', { for: range.id }, SETTINGS[key]), shown, range);
    };
    // Filled once it stands on the page, or it would not be read out.
    const none = h('p', { class: 'none', role: 'status', testid: 'sound-unavailable' }), percent = ['0', '100', '5'];
    outside.push(() => { const text = this.on.soundless() ? SOUND.none : ''; if (none.textContent !== text) none.textContent = text; });
    const rows = [onOff('autoCamera'), slider('sensitivity', ['0.2', '3', '0.1'], 1, 'set-sensitivity'), onOff('invertY'), onOff('reducedMotion'), slider('volume', percent, 0, 'volume'), slider('music', percent, 0, 'music'), onOff('muted', 'muted'), none];
    this.sync = () => { for (const f of outside) f(); };
    return [h('div', {}, h('h2', { id: 'page-title' }, SETTINGS.title), h('div', { class: 'rows' }, ...rows), h('button', { type: 'button', testid: 'settings-back', click: () => { this.back(); } }, SETTINGS.back))];
  }

  private back(): void { this.show('start', this.page === 'settings' ? 'start-settings' : 'start-new'); }
  private get stops(): HTMLElement[] { return [...this.root.querySelectorAll<HTMLElement>('button, input')]; }

  /** Keys go to the page only. Tab and the arrows go round; on a slider the arrows change its value. */
  private key(e: KeyboardEvent): void {
    if (e.code === 'Enter' && e.repeat) { e.preventDefault(); return; }
    if (e.code === 'Escape') {
      e.preventDefault();
      if (e.repeat) return;
      if (this.page === 'chapter') { if (performance.now() - this.opened > TWICE) this.on.keep(); } else if (this.page !== 'start') this.back();
      else if (this.standing.colony && !this.standing.title && performance.now() - this.opened > TWICE) this.on.proceed();
      return;
    }
    const by = e.code === 'Tab' ? (e.shiftKey ? -1 : 1) : e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0;
    if (!by || (e.code !== 'Tab' && document.activeElement?.matches('input[type=range]'))) return;
    e.preventDefault();
    const { stops } = this, at = stops.indexOf(document.activeElement as HTMLElement);
    stops[at < 0 ? 0 : (at + by + stops.length) % stops.length].focus();
  }
}
