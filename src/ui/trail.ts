import { DROP } from './icons';

/** Everything here is in sizes of 1280×720; the style sheet lets it grow with the window. */
interface Point { x: number; y: number }
export interface Dot extends Point { r: number; /** 0 to 1: scent fades with age. */ strength: number }
export interface Laid { dots: Dot[]; drop: Point & { /** Degrees. */ turn: number } }

/** Between two dots, and across one. */
const GAP = 12, WIDE = 5;
/** All of it is laid in this time, the last dot included. */
const LAID = 180, ONE = 60;
/** Where a trail begins, runs and ends beside the words, which begin at 48. */
const FROM = 32, SIDE = 5, TO = 27;
const NS = 'http://www.w3.org/2000/svg';

/** Always the same small unevenness for the same dot, -1 to 1. An ant sets no dot exactly like the last one. */
const uneven = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return 2 * (v - Math.floor(v)) - 1; };

/** The way from the heading down to a choice: a little to and fro along the words, and in to it round a bend. */
export function trailTo(top: number, end: number): Laid {
  const h = Math.max(1, end - top), bend = Math.min(30, h * 0.75), turns = end - bend, down = turns - top, sway = Math.min(1, Math.max(0, (down - 60) / 140)) * 4.5, share = down / (down + bend * 1.3);
  const at = (t: number): Point => {
    if (t < share) {
      const k = t / share, s = k * k * (3 - 2 * k);
      return { x: FROM + (SIDE - FROM) * s + sway * Math.sin((k * down) / 30) * Math.sin(Math.PI * k), y: top + down * k };
    }
    const k = (t - share) / (1 - share), s = 1 - k;
    return { x: s * s * SIDE + 2 * s * k * (SIDE - 1) + k * k * TO, y: s * s * turns + 2 * s * k * (end - 1) + k * k * end };
  };
  // Walked in small steps from the end, so that the last dot always has its distance from the drop.
  const places: Point[] = [];
  let last = at(1), walked = 0, next = GAP * 1.55;
  for (let i = 1; i <= 600; i++) {
    const p = at(1 - i / 600), d = Math.hypot(p.x - last.x, p.y - last.y);
    walked += d; last = p;
    if (walked < next) continue;
    places.unshift(p); next += GAP * (1 + 0.1 * uneven(places.length, 1));
  }
  const n = places.length, near = at(0.96), tip = at(1);
  const dots = places.map((p, i) => ({ x: p.x + 0.9 * uneven(n - i, 2), y: p.y + 0.6 * uneven(n - i, 3), r: (WIDE / 2) * (1 + 0.16 * uneven(n - i, 4)) * (i < 2 ? 0.8 : 1), strength: Math.min(1, 0.4 + (0.6 * (i + 1)) / Math.min(5, n)) }));
  return { dots, drop: { ...tip, turn: (Math.atan2(tip.y - near.y, tip.x - near.x) * 180) / Math.PI } };
}

/** Dots of the way of loading. */
export const STEPS = 24;
/** How many of them are reached. Files that are asked for later make the whole larger, so it is never fewer than before. */
export const reached = (share: number, before: number): number => Math.max(before, Math.min(STEPS, Math.floor(STEPS * share)));
/** The way of loading, from left to right. */
export const trailAcross = (): Dot[] => Array.from({ length: STEPS }, (_, i) => ({ x: 4 + i * 16.4 + 0.9 * uneven(i, 1), y: 10 + 3.6 * Math.sin(i * 0.52) + 0.7 * uneven(i, 2), r: (WIDE / 2) * 1.12 * (1 + 0.16 * uneven(i, 3)), strength: 1 }));

export function circle({ x, y, r, strength }: Dot): SVGCircleElement {
  const c = document.createElementNS(NS, 'circle');
  for (const [k, v] of [['cx', x], ['cy', y], ['r', r]] as const) c.setAttribute(k, v.toFixed(2));
  if (strength < 1) c.setAttribute('fill-opacity', strength.toFixed(2));
  return c;
}
/** @param wide, high its size at 1280×720 */
export function canvas(name: string, wide: number, high: number): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  for (const [k, v] of [['class', name], ['viewBox', `0 0 ${wide} ${high}`], ['aria-hidden', 'true']]) s.setAttribute(k, v);
  return s;
}

/** The dotted amber line: "this way". It leads from the heading of a page to the choice with the focus. */
export class Trail {
  readonly root = canvas('trail', 48, 100);

  /** Lays it anew. @param words the column of the page that it runs beside */
  lead(words: HTMLElement, to: HTMLElement | null): void {
    const heading = words.querySelector('h1');
    this.root.replaceChildren();
    if (!to || !heading) return;
    const unit = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16, { top, height } = words.getBoundingClientRect(), line = (to.querySelector('span') ?? to).getBoundingClientRect(), high = height / unit;
    this.root.setAttribute('viewBox', `0 0 48 ${high}`); this.root.style.height = `${high / 16}rem`;
    const { dots, drop } = trailTo((heading.getBoundingClientRect().bottom - top) / unit + 8, ((line.top + line.bottom) / 2 - top) / unit + 1), end = document.createElementNS(NS, 'path');
    end.setAttribute('d', DROP); end.setAttribute('transform', `translate(${drop.x.toFixed(2)} ${drop.y.toFixed(2)}) rotate(${drop.turn.toFixed(1)})`);
    this.root.append(...dots.map(circle), end);
    [...this.root.children].forEach((c, i, all) => { c.setAttribute('class', 'laid'); (c as SVGElement).style.animationDelay = `${((LAID - ONE) * i) / Math.max(1, all.length - 1)}ms`; });
  }
}
