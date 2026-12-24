import { h } from './dom';

/** A key of the keyboard as a cap. */
export const cap = (name: string): HTMLElement => h('kbd', {}, name);

/** Words with keys in braces: "{E} to talk" has a cap and three words; its text stays "E to talk". */
export const keyed = (text: string): (Node | string)[] => text.split(/\{([^}]+)\}/).map((s, i) => (i % 2 ? cap(s) : s)).filter((s) => s !== '');

/** Writes words with keys into an element, if they are others than now. */
export function write(e: HTMLElement, text: string): void { if (e.dataset.text !== text) { e.dataset.text = text; e.replaceChildren(...keyed(text)); } }

/** Name of a page. */
export const heading = (text: string): HTMLElement => h('h1', { id: 'page-title' }, text);

/** The name of the game stands in two lines, at the same place while loading and on the main menu. */
export function gameName(name: string): HTMLElement {
  const title = h('h1', { class: 'name', id: 'page-title' }), words = name.split(' ');
  title.append(...words.flatMap((w, i) => (i ? [' ', h('span', {}, w)] : [h('span', {}, w)])));
  return title;
}

export interface Choice { testid: string; click(): void; /** It has the focus when the page opens. */ first?: boolean; /** Lines in small letters below it. */ small?: HTMLElement[]; about?: string }
/** Something to choose on a page: a plain word, to which the trail leads while it has the focus. */
export function choice(text: string, { testid, click, first, small = [], about }: Choice): HTMLButtonElement {
  const b = h('button', { class: 'choice', type: 'button', testid, click, 'aria-describedby': about }, h('span', {}, text), ...small);
  if (first) b.dataset.first = '';
  return b;
}
