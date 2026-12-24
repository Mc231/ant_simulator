import { LINES, NAMES, type LineId } from '../game/lines';
import type { Session } from '../game/session';
import { h } from './dom';
import { cap } from './parts';

/** The box with what somebody says, and lines called out in passing. */
export class TalkHud {
  private readonly name = h('p', { class: 'name', testid: 'talk-name' });
  private readonly line = h('p', { class: 'line', testid: 'talk-line' });
  private readonly box = h('div', { class: 'talk plate hidden', testid: 'talk' }, this.name, this.line, cap('E'));
  private readonly call = h('p', { class: 'call plate hidden', testid: 'call' });
  private shown: LineId | null = null;
  private called: LineId | null = null;

  /** @param live region for screen readers */
  constructor(parent: HTMLElement, private readonly live: HTMLElement) { parent.append(this.call, this.box); }

  /** Nothing is called out while somebody talks. */
  set quiet(on: boolean) { this.call.classList.toggle('hidden', on || !this.called); }

  /** After every tick: a new line stands there at once. */
  tick(run: Session): void {
    const { box, heard } = run.dialogue, line = box?.line ?? null, said = run.dialogue.said.at(-1);
    if (line !== this.shown) {
      this.shown = line;
      this.box.classList.toggle('hidden', !line);
      if (line) { this.name.textContent = NAMES[LINES[line].who]; this.line.textContent = LINES[line].text; }
    }
    if (heard !== this.called) {
      this.called = heard;
      if (heard) this.call.replaceChildren(h('b', {}, NAMES[LINES[heard].who]), ` ${LINES[heard].text}`);
    }
    if (said) this.live.textContent = `${NAMES[LINES[said].who]}: ${LINES[said].text}`;
  }
}
