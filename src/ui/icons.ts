/** Filled shapes of 24×24. Everything else on the screens is a word, since a new player does not know signs. */
export const ICONS = {
  /** The quest that is tracked. */
  star: 'M12 1.8c.5 0 .9.3 1.1.7l2.7 5.6 6.1.9c1 .2 1.4 1.3 .7 2l-4.5 4.3 1.1 6.1c.2 1-.8 1.7-1.7 1.3L12 19.8l-5.5 2.9c-.9.4-1.9-.3-1.7-1.3l1.1-6.1-4.5-4.3c-.7-.7-.3-1.8.7-2l6.1-.9 2.7-5.6c.2-.4.6-.7 1.1-.7z',
  /** Acid. */
  drop: 'M12 1.5c.4 0 .8.2 1 .6 3.2 4.9 6.3 8.7 6.3 13a7.3 7.4 0 0 1-14.6 0c0-4.3 3.1-8.1 6.3-13 .2-.4.6-.6 1-.6z',
  /** Danger. */
  triangle: 'M12 1.9c.8 0 1.5.4 1.9 1.1l8.7 15.7c.8 1.5-.2 3.3-1.9 3.3H3.3c-1.7 0-2.7-1.8-1.9-3.3L10.1 3c.4-.7 1.1-1.1 1.9-1.1zM10.5 8.3l.5 6.4h2l.5-6.4zM12 16.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z',
  /** Something is done. */
  check: 'M20.9 4.3c.9.8 1 2.1.2 3L11 19.3c-.8.9-2.2 1-3.1.1L2.9 14.3c-.8-.8-.8-2.2 0-3 .8-.8 2.2-.8 3 0l3.4 3.4 8.6-10.2c.8-.9 2.1-1 3-.2z',
  soundOn: 'M11.2 3.3c.8-.6 1.9-.1 1.9.9v15.6c0 1-1.1 1.5-1.9.9L6 16.5H2.9c-.7 0-1.2-.5-1.2-1.2V8.7c0-.7.5-1.2 1.2-1.2H6zM15.2 8.1c2.1 1.9 2.1 5.9 0 7.8l1.5 1.9c3.5-3 3.5-8.6 0-11.6zM18.1 4.6c4.1 3.7 4.1 11.1 0 14.8l1.5 1.9c5.5-4.8 5.5-13.8 0-18.6z',
  soundOff: 'M11.2 3.3c.8-.6 1.9-.1 1.9.9v15.6c0 1-1.1 1.5-1.9.9L6 16.5H2.9c-.7 0-1.2-.5-1.2-1.2V8.7c0-.7.5-1.2 1.2-1.2H6zM16.6 8l-1.7 1.7 2.3 2.3-2.3 2.3 1.7 1.7 2.3-2.3 2.3 2.3 1.7-1.7-2.3-2.3 2.3-2.3L21.2 8l-2.3 2.3z',
} as const;
export type Icon = keyof typeof ICONS;

/** The end of a trail, lying with its tail to the left; its thick end is at 6. */
export const DROP = 'M-9.5 0C-6-1-3.8-5.6.6-5.6a5.6 5.6 0 0 1 0 11.2C-3.8 5.6-6 1-9.5 0z';

/** Decoration beside a word that says the same. */
export function icon(name: Icon): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  for (const [k, v] of [['class', 'icon'], ['viewBox', '0 0 24 24'], ['aria-hidden', 'true']]) s.setAttribute(k, v);
  p.setAttribute('d', ICONS[name]); p.setAttribute('fill-rule', 'evenodd');
  s.append(p);
  return s;
}
