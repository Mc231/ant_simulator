import type { Settings } from '../game/storage';
import { h } from './dom';
import { Fresh } from './keys';
import { chapterPage, endedPage, keysPage, questionPage, settingsPage, startPage, type Ask, type Figures, type Last, type Page, type Standing } from './pages';
import { Trail } from './trail';

export interface Actions {
  proceed(): void; fresh(): void;
  /** What has to be asked before a new colony, now; null if nothing is lost by it. */
  ask(): Ask | null;
  settings(): Settings; change(s: Settings): void;
  /** There is no sound in this browser. */
  soundless(): boolean;
  /** From the end of the chapter on with the game, or to the start screen. */
  keep(): void; leave(): void;
  /** The colony has died out, and the player is done with it. */
  again(): void;
}
type PageName = 'start' | 'replace' | 'settings' | 'keys' | 'chapter' | 'ended';

/** Esc comes twice when the browser lets go of the mouse with it: once as a lost mouse, once as a key. */
const TWICE = 250;
const nothing = () => { /* no page shows it */ };

/** The frame of all pages over the standing game, by mouse or by keyboard alone: which is open, where the focus is, which keys count. */
export class Menu {
  private page: PageName | null = null;
  private standing: Standing = { colony: null, title: true, note: '' };
  /** The question that stands there, or was asked last. */
  private asked: Ask | null = null;
  private figures: Figures = { seconds: 0, ants: 0, births: 0, deaths: 0, food: 0, ticks: 0, side: 0 };
  private last: Last = { seconds: 0, food: 0 };
  /** When a page opened over play. */
  private opened = -TWICE;
  /** Brings the open page up to date with what was changed outside it. */
  sync: () => void = nothing;
  private readonly fresh = new Fresh();
  private readonly trail = new Trail();
  /** Where the mouse was last seen, so that a mouse that lies still takes no focus from the keyboard. */
  private mouse = '';
  private readonly root = h('div', { class: 'ui page hidden' });

  constructor(private readonly on: Actions) {
    document.body.append(this.root);
    for (const type of ['keydown', 'keyup'] as const) addEventListener(type, (e) => { if (this.page) this.key(e); });
    // The second click of a double click may meet a page that the first one has opened: it neither chooses nor moves the focus.
    this.root.addEventListener('click', (e) => { if (e.detail > 1) { e.preventDefault(); e.stopPropagation(); } }, true);
    this.root.addEventListener('mousedown', (e) => { if (e.detail > 1 || !(e.target as Element).closest('button, input, label')) e.preventDefault(); });
    addEventListener('mousemove', (e) => {
      const at = `${e.clientX} ${e.clientY}`, moved = at !== this.mouse;
      this.mouse = at;
      if (moved && this.page) (e.target as Element).closest?.<HTMLElement>('.page .choice')?.focus();
    });
    this.root.addEventListener('focusin', () => { this.lead(); });
    addEventListener('resize', () => { if (this.page) this.lead(); });
    // Other letters have other widths and heights.
    void document.fonts.ready.then(() => { if (this.page) this.lead(); });
  }

  get isOpen(): boolean { return this.page !== null; }

  open(standing: Standing): void { this.standing = standing; this.over(!standing.title); this.show('start'); }
  /** The chapter is over. */
  finish(figures: Figures): void { this.figures = figures; this.over(true); this.show('chapter'); }
  /** The colony has died out. */
  end(last: Last): void { this.last = last; this.over(true); this.show('ended'); }
  close(): void { this.page = null; this.sync = nothing; this.root.replaceChildren(); this.root.classList.add('hidden'); }

  /** @param play the page opens over a game that was running */
  private over(play: boolean): void { this.opened = play ? performance.now() : -TWICE; this.root.classList.toggle('appears', play); }

  private build(page: PageName): Page {
    const { on } = this, back = () => { this.back(); };
    switch (page) {
      case 'start': return startPage(this.standing, { proceed: () => { on.proceed(); }, fresh: () => { this.asked = null; this.begin(); }, settings: () => { this.show('settings'); }, keys: () => { this.show('keys'); } });
      case 'replace': return questionPage(this.asked ?? 'replace', this.standing, { fresh: () => { this.begin(); }, back });
      case 'settings': return settingsPage({ settings: () => on.settings(), change: (s) => { on.change(s); }, soundless: () => on.soundless(), back });
      case 'keys': return keysPage({ back });
      case 'chapter': return chapterPage(this.figures, { keep: () => { on.keep(); }, leave: () => { on.leave(); } });
      case 'ended': return endedPage(this.last, { again: () => { on.again(); } });
    }
  }

  /** A new colony, once the question that belongs to it now is answered. Another window may have saved while it stood there. */
  private begin(): void {
    const ask = this.on.ask();
    if (!ask || ask === this.asked) { this.on.fresh(); return; }
    this.asked = ask; this.show('replace');
  }

  private show(page: PageName, focus?: string): void {
    const { testid, words, beside, open, sync } = this.build(page);
    // From page to page Esc counts at once.
    if (this.page) this.opened = -TWICE;
    this.page = page; this.sync = sync ?? nothing;
    this.fresh.forget();
    this.root.classList.remove('hidden');
    this.root.classList.toggle('open', !!open);
    for (const [k, v] of Object.entries({ role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'page-title', 'data-testid': testid })) this.root.setAttribute(k, v);
    this.root.replaceChildren(h('div', { class: 'frame' }, h('div', { class: 'words' }, this.trail.root, ...words), ...(beside ? [beside] : [])));
    this.root.scrollTop = 0;
    this.sync();
    (this.root.querySelector<HTMLElement>(focus ? `[data-testid=${focus}]` : '[data-first]') ?? this.stops[0]).focus();
  }

  private back(): void { this.show('start', ({ settings: 'start-settings', keys: 'start-keys' } as Partial<Record<PageName, string>>)[this.page!] ?? 'start-new'); }
  private get stops(): HTMLElement[] { return [...this.root.querySelectorAll<HTMLElement>('button, input')]; }
  /** The trail runs to the choice with the focus. */
  private lead(): void { this.trail.lead(this.root.querySelector<HTMLElement>('.words')!, this.root.querySelector<HTMLElement>('.choice:focus')); }

  /** Keys go to the page only, and only those that were pressed on it. */
  private key(e: KeyboardEvent): void {
    const fresh = this.fresh.takes(e), at = document.activeElement, slides = !!at?.matches('input[type=range]');
    if (!fresh) { e.preventDefault(); return; }
    // The browser lets go of a button with Space by itself.
    if (e.type === 'keyup') return;
    if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) this.escape(); return; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (e.repeat || slides) e.preventDefault(); else if (at?.matches('input[type=checkbox]')) { e.preventDefault(); (at as HTMLElement).click(); } return; }
    if (e.code === 'PageDown' || e.code === 'PageUp') { e.preventDefault(); this.root.scrollBy(0, (e.code === 'PageDown' ? 0.85 : -0.85) * this.root.clientHeight); return; }
    const by = e.code === 'Tab' ? (e.shiftKey ? -1 : 1) : e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0;
    if (!by || (e.code !== 'Tab' && slides)) return;
    e.preventDefault();
    const { stops } = this, i = stops.indexOf(at as HTMLElement);
    stops[i < 0 ? 0 : (i + by + stops.length) % stops.length].focus();
  }

  /** Back, or on to the game. It never deletes or replaces anything. */
  private escape(): void {
    if (performance.now() - this.opened <= TWICE || this.page === 'ended') return;
    if (this.page === 'chapter') this.on.keep();
    else if (this.page !== 'start') this.back();
    else if (this.standing.colony && !this.standing.title) this.on.proceed();
  }
}
