import { h } from './dom';
import { Fresh } from './keys';
import { choice, gameName, heading } from './parts';
import { FAILED, LOADING, NAME } from './texts';
import { canvas, circle, reached, Trail, trailAcross } from './trail';
import './tokens.css';
import './ui.css';
import './pages.css';
import './hud.css';

const plain = (props: Parameters<typeof h>[1], ...words: Node[]) => h('div', { class: 'ui plain', ...props }, h('div', { class: 'frame' }, h('div', { class: 'words' }, ...words)));

/** The first thing to be seen: the name, and a trail that is laid while files come in. Only `end` lays all of it. */
export function showLoading(): { progress(share: number): void; end(): void } {
  const way = canvas('way', 396, 20), dots = trailAcross().map(circle), track = h('div', { role: 'progressbar', 'aria-label': LOADING, 'aria-valuemin': '0', 'aria-valuemax': '100' }), page = plain({ testid: 'loading' }, gameName(NAME), h('p', {}, LOADING), track);
  let most = 0, laid = 0;
  way.append(...dots); track.append(way);
  for (const d of dots) d.setAttribute('class', 'ahead');
  document.body.append(page);
  const show = (share: number) => {
    most = Math.max(most, share); laid = reached(share, laid);
    dots.forEach((d, i) => { d.classList.toggle('ahead', i >= laid); });
    track.setAttribute('aria-valuenow', String(Math.round(Math.min(1, most) * 100)));
  };
  return {
    progress: show,
    // The name stands at the same place on the page behind it.
    end: () => {
      show(1);
      if (document.documentElement.hasAttribute('data-still')) { page.remove(); return; }
      page.classList.add('gone');
      setTimeout(() => { page.remove(); }, 250);
    },
  };
}

/** A fault that ends the game, over everything else. The first one stands: others only follow from it. */
export function showFailure(kind: keyof typeof FAILED): void {
  if (document.querySelector('[data-testid^=failed-]:not(button)')) return;
  const f = FAILED[kind], words: Node[] = [heading(f.title), h('p', {}, f.text)], trail = new Trail(), fresh = new Fresh();
  document.querySelectorAll('.plain').forEach((e) => { e.remove(); });
  if ('button' in f) words.push(h('div', { class: 'choices' }, choice(f.button, { testid: 'failed-reload', click: () => { location.reload(); } })));
  const page = plain({ role: 'alert', testid: `failed-${kind}` }, trail.root, ...words), column = page.querySelector<HTMLElement>('.words')!, lead = () => { trail.lead(column, column.querySelector('.choice:focus')); };
  // Nothing behind it can be reached or read out any more.
  for (const e of document.body.children) (e as HTMLElement).inert = true;
  document.body.append(page);
  // A key that is still held was meant for the game.
  for (const type of ['keydown', 'keyup'] as const) addEventListener(type, (e) => { if (!fresh.takes(e) || (e.code === 'Enter' && e.repeat)) e.preventDefault(); });
  page.addEventListener('focusin', lead); addEventListener('resize', lead); void document.fonts.ready.then(lead);
  page.querySelector<HTMLElement>('[data-testid=failed-reload]')?.focus();
}
