import { h } from './dom';
import { FAILED, LOADING, NAME } from './texts';
import './ui.css';

/** The first thing to be seen: name and a bar that fills while files come in. */
export function showLoading(): { progress(share: number): void; end(): void } {
  const bar = h('i'), track = h('div', { class: 'bar', role: 'progressbar', 'aria-label': LOADING, 'aria-valuemin': '0', 'aria-valuemax': '100' }, bar), page = h('div', { class: 'ui plain', testid: 'loading' }, h('div', {}, h('h1', {}, NAME), h('p', {}, LOADING), track));
  let most = 0;
  document.body.append(page);
  return {
    // Files that are asked for later make the whole larger: the bar never goes back.
    progress: (share) => { most = Math.max(most, share); bar.style.width = `${most * 100}%`; track.setAttribute('aria-valuenow', String(Math.round(most * 100))); },
    end: () => { page.remove(); },
  };
}

/** A fault that ends the game, over everything else. */
export function showFailure(kind: keyof typeof FAILED): void {
  const f = FAILED[kind], parts: Node[] = [h('h2', {}, f.title), h('p', {}, f.text)];
  document.querySelectorAll('.plain').forEach((e) => { e.remove(); });
  if ('button' in f) parts.push(h('button', { class: 'first', testid: 'failed-reload', click: () => { location.reload(); } }, f.button));
  document.body.append(h('div', { class: 'ui plain', role: 'alert', testid: `failed-${kind}` }, h('div', {}, ...parts)));
  document.querySelector<HTMLElement>('[data-testid=failed-reload]')?.focus();
}
