import type { Settings } from '../game/storage';
import { h } from './dom';
import { icon } from './icons';
import { choice, gameName, heading, keyed } from './parts';
import { antsOf, ASK, CHAPTER, clockOf, duration, ENDED, KEYS, MESSAGE, NAME, PAUSE, SETTINGS, SOUND, START, type QuestNote } from './texts';

/** What the first page tells of the colony that Continue leads to. */
export interface ColonyNote { ants: number; young: number; food: number; seconds: number; /** The tracked quest. */ quest: string; quests: QuestNote[] }
/** Question to be answered before a new colony. */
export type Ask = keyof typeof ASK;
export interface Standing {
  /** Null without a colony to go on with. */
  colony: ColonyNote | null;
  /** Before the first game of this visit: the main menu. Otherwise the page is the pause over a game. */
  title: boolean;
  note: string;
}
/** What the page at the end of the chapter tells. */
export interface Figures { seconds: number; ants: number; births: number; deaths: number; food: number; ticks: number; side: number }
/** What the last page of a colony tells. */
export interface Last { seconds: number; food: number }

export interface Page {
  testid: string;
  /** The left column. */
  words: Node[];
  /** Below or beside it. */
  beside?: Node;
  /** The picture is seen bare on the right. */
  open?: boolean;
  /** Brings the page up to date with what was changed outside it. */
  sync?(): void;
}

const choices = (...all: HTMLElement[]) => h('div', { class: 'choices' }, ...all);

export function startPage({ colony, title, note }: Standing, on: { proceed(): void; fresh(): void; settings(): void; keys(): void }): Page {
  // Read out with the choice that has the focus: a live region that is there from the start says nothing.
  const about = note ? 'start-note' : undefined;
  const told = title && colony ? [...(colony.quest ? [h('small', { testid: 'start-quest' }, colony.quest)] : []), h('small', {}, `${antsOf(colony.ants)}, ${duration(colony.seconds)}`)] : [];
  const all = [
    ...(colony ? [choice(START.continue, { testid: 'start-continue', click: on.proceed, first: true, small: told, about })] : []),
    choice(START.fresh, { testid: 'start-new', click: on.fresh, first: !colony, about: colony ? undefined : about }), choice(START.settings, { testid: 'start-settings', click: on.settings }), choice(START.keys, { testid: 'start-keys', click: on.keys }),
  ];
  const said = note ? [h('p', { class: note === MESSAGE.saved ? 'note good' : 'note', id: 'start-note', testid: 'start-note' }, note)] : [];
  return { testid: 'page-start', words: [title ? gameName(NAME) : heading(PAUSE.title), choices(...all), ...said], beside: !title && colony ? colonyNote(colony) : undefined, open: title };
}

/** The colony beside the pause. It has no focus of its own: there is nothing to choose. */
function colonyNote({ ants, young, food, seconds, quests }: ColonyNote): HTMLElement {
  const figure = (name: string, n: number) => h('span', {}, `${name} `, h('b', {}, String(n)));
  const signs = { tracked: () => [icon('star')], open: () => [], done: () => [icon('check')] };
  return h('div', { class: 'colony', role: 'group', 'aria-labelledby': 'colony-title', testid: 'pause-colony' },
    h('h2', { id: 'colony-title' }, PAUSE.colony), h('p', { class: 'figure' }, figure(PAUSE.ants, ants), ' ', figure(PAUSE.young, young), ' ', figure(PAUSE.food, food)),
    h('ul', { class: 'quests' }, ...quests.map(({ state, text }) => h('li', { class: state }, ...signs[state](), h('span', { testid: state === 'tracked' ? 'start-quest' : undefined }, text), ...(state === 'done' ? [h('span', { class: 'sr' }, ' (done)')] : [])))),
    h('p', { class: 'time' }, duration(seconds)));
}

export function questionPage(ask: Ask, { colony }: Standing, on: { fresh(): void; back(): void }): Page {
  const q = ASK[ask];
  return { testid: 'page-replace', words: [heading(q.title), h('p', { id: 'page-text' }, q.text(colony?.ants ?? 0)), choices(choice(q.yes, { testid: 'replace-yes', click: on.fresh, about: 'page-text' }), choice(q.no, { testid: 'replace-no', click: on.back, first: true }))] };
}

export function chapterPage({ seconds, ants, births, deaths, food, ticks, side }: Figures, on: { keep(): void; leave(): void }): Page {
  const { figures: names } = CHAPTER, all: [string, string | number][] = [[names.time, clockOf(seconds)], [names.ants, ants], [names.births, births], [names.deaths, deaths], [names.food, food], [names.ticks, ticks], [names.side, side]];
  return {
    testid: 'chapter-page',
    words: [heading(CHAPTER.title), choices(choice(CHAPTER.keep, { testid: 'chapter-keep', click: on.keep, first: true }), choice(CHAPTER.start, { testid: 'chapter-start', click: on.leave })), h('p', { class: 'note', id: 'page-text' }, CHAPTER.next)],
    beside: h('dl', { class: 'figures', testid: 'chapter-figures' }, ...all.flatMap(([name, value]) => [h('dt', {}, name), h('dd', {}, String(value))])),
  };
}

export function endedPage({ seconds, food }: Last, on: { again(): void }): Page {
  return { testid: 'page-ended', words: [heading(ENDED.title), h('p', { id: 'page-text' }, ENDED.text(Math.floor(seconds / 60), food)), choices(choice(ENDED.button, { testid: 'ended-start', click: on.again, first: true, about: 'page-text' }))] };
}

export function keysPage(on: { back(): void }): Page {
  const group = ([title, rows]: (typeof KEYS.groups)[number][number]) => h('section', {}, h('h2', {}, title), h('dl', {}, ...rows.flatMap(([keys, what]) => [h('dt', {}, ...keyed(keys)), h('dd', {}, what)])));
  return {
    testid: 'page-keys',
    words: [heading(KEYS.title), h('div', { class: 'keys', testid: 'keys' }, ...KEYS.groups.map((column) => h('div', {}, ...column.map(group)))), choices(choice(KEYS.back, { testid: 'keys-back', click: on.back, first: true }))],
  };
}

export function settingsPage(on: { settings(): Settings; change(s: Settings): void; soundless(): boolean; back(): void }): Page {
  const outside: (() => void)[] = [], now = on.settings(), set = (s: Partial<Settings>) => { on.change({ ...on.settings(), ...s }); };
  const onOff = (key: 'autoCamera' | 'invertY' | 'reducedMotion' | 'muted', testid = `set-${key}`, about?: string) => {
    const box = h('input', { type: 'checkbox', role: 'switch', id: `set-${key}`, testid, 'aria-describedby': about }), state = h('span', { class: 'state', 'aria-hidden': 'true' }), tell = () => { state.textContent = box.checked ? SETTINGS.on : SETTINGS.off; };
    box.checked = now[key]; tell();
    outside.push(() => { box.checked = on.settings()[key]; tell(); });
    box.addEventListener('change', () => { tell(); set({ [key]: box.checked }); });
    return h('div', { class: 'row' }, h('label', { for: box.id }, SETTINGS[key]), state, box);
  };
  const slider = (key: 'sensitivity' | 'volume' | 'music', [min, max, step]: readonly string[], digits: number, testid: string) => {
    const range = h('input', { type: 'range', id: `set-${key}`, testid, min, max, step, value: String(now[key]) }), shown = h('output', { for: range.id });
    const tell = () => { shown.textContent = range.valueAsNumber.toFixed(digits); range.style.setProperty('--at', `${(100 * (range.valueAsNumber - +min)) / (+max - +min)}%`); };
    tell();
    range.addEventListener('input', () => { tell(); set({ [key]: range.valueAsNumber }); });
    return h('div', { class: 'row' }, h('label', { for: range.id }, SETTINGS[key]), shown, range);
  };
  const group = (title: string, ...rows: HTMLElement[]) => h('div', { class: 'group', role: 'group', 'aria-label': title }, h('h2', {}, title), ...rows);
  // Filled once it stands on the page, or it would not be read out.
  const none = h('p', { class: 'none', role: 'status', testid: 'sound-unavailable' }), percent = ['0', '100', '5'];
  outside.push(() => { const text = on.soundless() ? SOUND.none : ''; if (none.textContent !== text) none.textContent = text; });
  return {
    testid: 'page-settings', open: true, sync: () => { for (const f of outside) f(); },
    words: [heading(SETTINGS.title),
      group(SETTINGS.camera, onOff('autoCamera', undefined, 'follows'), h('p', { class: 'more', id: 'follows' }, SETTINGS.follows), slider('sensitivity', ['0.2', '3', '0.1'], 1, 'set-sensitivity'), onOff('invertY')),
      group(SETTINGS.comfort, onOff('reducedMotion')),
      group(SETTINGS.sound, slider('volume', percent, 0, 'volume'), slider('music', percent, 0, 'music'), onOff('muted', 'muted'), none),
      choices(choice(SETTINGS.back, { testid: 'settings-back', click: on.back }))],
  };
}
