import { LINES, NAMES, type LineId } from '../game/lines';
import type { Session } from '../game/session';
import { len, sub, type Vec3 } from '../sim/vec';
import { h } from './dom';
import { BELOW, GUIDE, questLine } from './texts';

/** In a room no ant is farther from its middle. */
const NEAR = 4.5;

/** The tracked quest, the box with what somebody says, lines called out in passing, and the first hint. */
export class TalkHud {
  private readonly quest = h('p', { class: 'quest', testid: 'quest' });
  private readonly guide = h('p', { class: 'guide hidden', testid: 'guide' });
  private readonly name = h('p', { class: 'name', testid: 'talk-name' });
  private readonly line = h('p', { class: 'line', testid: 'talk-line' });
  private readonly box = h('div', { class: 'talk hidden', testid: 'talk' }, this.name, this.line, h('kbd', {}, 'E'));
  private readonly call = h('p', { class: 'call hidden', testid: 'call' });
  private shown: LineId | null = null;
  private called: LineId | null = null;

  /** @param live region for screen readers */
  constructor(parent: HTMLElement, private readonly live: HTMLElement) { parent.append(this.quest, this.guide, this.call, this.box); }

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
      this.call.classList.toggle('hidden', !heard);
      if (heard) this.call.replaceChildren(h('b', {}, NAMES[LINES[heard].who]), ` ${LINES[heard].text}`);
    }
    if (said) this.live.textContent = `${NAMES[LINES[said].who]}: ${LINES[said].text}`;
  }

  /** What rarely changes. */
  read(run: Session, up: Vec3): void {
    const text = questLine(run.quests), { state } = run.quests, over = run.inside && up.y < 0.3 ? run.dialogue.people.find((p) => p.inside && len(sub(p.at, run.body.position)) < NEAR) : undefined;
    const guide = run.dying || run.ended || run.dialogue.box ? '' : over && !run.partner ? BELOW(NAMES[over.who]) : state.M1 === 'open' && run.dialogue.silent ? GUIDE : '';
    if (this.quest.textContent !== text) this.quest.textContent = text;
    this.quest.classList.toggle('hidden', !text);
    if (this.guide.textContent !== guide) this.guide.textContent = guide;
    this.guide.classList.toggle('hidden', !guide);
  }
}
