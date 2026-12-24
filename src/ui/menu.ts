import type { Settings } from '../game/storage';
import { h } from './dom';
import { antsOf, ASK, duration, KEYS, NAME, SETTINGS, START } from './texts';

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
export interface Actions { proceed(): void; fresh(): void; settings(): Settings; change(s: Settings): void }
type PageName = 'start' | 'replace' | 'settings';

/** Esc comes twice when the browser lets go of the mouse with it: once as a lost mouse, once as a key. */
const TWICE = 250;

/** The pages over the standing game, by mouse or by keyboard alone. */
export class Menu {
  private page: PageName | null = null;
  private standing: Standing = { colony: null, ask: null, title: true, note: '' };
  private opened = 0;
  private readonly root = h('div', { class: 'ui page hidden' });

  constructor(private readonly on: Actions) {
    document.body.append(this.root);
    addEventListener('keydown', (e) => { if (this.page) this.key(e); });
  }

  get isOpen(): boolean { return this.page !== null; }

  open(standing: Standing): void { this.standing = standing; this.opened = performance.now(); this.show('start'); }
  close(): void { this.page = null; this.root.replaceChildren(); this.root.classList.add('hidden'); }

  private show(page: PageName, focus?: string): void {
    this.page = page;
    const { title } = this.standing, body = { start: () => this.start(), replace: () => this.question(), settings: () => this.options() }[page]();
    this.root.className = `ui page${title ? ' title' : ''}`;
    for (const [k, v] of Object.entries({ role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'page-title', 'data-testid': `page-${page}` })) this.root.setAttribute(k, v);
    this.root.replaceChildren(h('div', {}, ...body));
    this.root.scrollTop = 0;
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

  private question(): Node[] {
    const q = ASK[this.standing.ask ?? 'replace'], no = h('button', { class: 'first', type: 'button', testid: 'replace-no', click: () => { this.back(); } }, q.no);
    no.dataset.first = '';
    return [h('div', { class: 'main' }, h('h2', { id: 'page-title' }, q.title), h('p', { class: 'lead', id: 'page-text' }, q.text(this.standing.colony?.ants ?? 0)), h('button', { type: 'button', testid: 'replace-yes', 'aria-describedby': 'page-text', click: () => { this.on.fresh(); } }, q.yes), no)];
  }

  private options(): Node[] {
    const now = this.on.settings(), set = (s: Partial<Settings>) => { this.on.change({ ...this.on.settings(), ...s }); };
    const onOff = (key: 'autoCamera' | 'invertY' | 'reducedMotion') => {
      const box = h('input', { type: 'checkbox', role: 'switch', id: `set-${key}`, testid: `set-${key}` }), state = h('span', { class: 'state', 'aria-hidden': 'true' }), tell = () => { state.textContent = box.checked ? 'On' : 'Off'; };
      box.checked = now[key]; tell();
      box.addEventListener('change', () => { tell(); set({ [key]: box.checked }); });
      return h('div', { class: 'row' }, h('label', { for: box.id }, SETTINGS[key]), state, box);
    };
    const range = h('input', { type: 'range', id: 'set-sensitivity', testid: 'set-sensitivity', min: '0.2', max: '3', step: '0.1', value: String(now.sensitivity) }), shown = h('output', { for: range.id }, now.sensitivity.toFixed(1));
    range.addEventListener('input', () => { shown.textContent = range.valueAsNumber.toFixed(1); set({ sensitivity: range.valueAsNumber }); });
    const rows = [onOff('autoCamera'), h('div', { class: 'row' }, h('label', { for: range.id }, SETTINGS.sensitivity), shown, range), onOff('invertY'), onOff('reducedMotion')];
    return [h('div', {}, h('h2', { id: 'page-title' }, SETTINGS.title), h('div', { class: 'rows' }, ...rows), h('button', { type: 'button', testid: 'settings-back', click: () => { this.back(); } }, SETTINGS.back))];
  }

  private back(): void { this.show('start', this.page === 'settings' ? 'start-settings' : 'start-new'); }
  private get stops(): HTMLElement[] { return [...this.root.querySelectorAll<HTMLElement>('button, input')]; }

  /** Keys go to the page only. Tab and the arrows go round; left and right move a slider. */
  private key(e: KeyboardEvent): void {
    if (e.code === 'Enter' && e.repeat) { e.preventDefault(); return; }
    if (e.code === 'Escape') {
      e.preventDefault();
      if (e.repeat) return;
      if (this.page !== 'start') this.back();
      else if (this.standing.colony && !this.standing.title && performance.now() - this.opened > TWICE) this.on.proceed();
      return;
    }
    const by = e.code === 'Tab' ? (e.shiftKey ? -1 : 1) : e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const { stops } = this, at = stops.indexOf(document.activeElement as HTMLElement);
    stops[at < 0 ? 0 : (at + by + stops.length) % stops.length].focus();
  }
}
