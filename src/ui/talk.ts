import { LINES, NAMES, type LineId } from '../game/lines';
import type { Session } from '../game/session';
import { h } from './dom';
import type { Live } from './live';
import { cap } from './parts';
import { TALK } from './texts';

/** The box with what somebody says, and lines called out in passing. */
export class TalkHud {
  private readonly name = h('p', { class: 'name', testid: 'talk-name' });
  private readonly line = h('p', { class: 'line', testid: 'talk-line' });
  /** What the key does now. */
  private readonly does = h('span');
  private readonly box = h('div', { class: 'talk plate hidden', testid: 'talk' }, this.name, this.line, h('p', { class: 'key', testid: 'talk-key' }, cap('E'), ' ', this.does));
  private readonly call = h('p', { class: 'call plate hidden', testid: 'call' });
  private shown: LineId | null = null;
  private called: LineId | null = null;

  /** @param live gathers what is read out */
  constructor(parent: HTMLElement, private readonly live: Live) { parent.append(this.call, this.box); }

  /** Nothing is called out while somebody talks. */
  set quiet(on: boolean) { this.call.classList.toggle('hidden', on || !this.called); }

  /** After every tick: a new line stands there at once. */
  tick(run: Session): void {
    const { box, heard } = run.dialogue, line = box?.line ?? null, said = run.dialogue.said.at(-1);
    if (line !== this.shown) {
      this.shown = line;
      this.box.classList.toggle('hidden', !line);
      if (line) { this.name.textContent = NAMES[LINES[line].who]; this.line.textContent = LINES[line].text; this.does.textContent = run.dialogue.closes ? TALK.close : TALK.next; }
    }
    if (heard !== this.called) {
      this.called = heard;
      if (heard) this.call.replaceChildren(h('b', {}, NAMES[LINES[heard].who]), ` ${LINES[heard].text}`);
    }
    if (said) this.live.say(`${NAMES[LINES[said].who]}: ${LINES[said].text}`);
  }
}
