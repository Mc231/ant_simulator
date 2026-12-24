import { LINES, NAMES, type LineId } from '../game/lines';
import type { Session } from '../game/session';
import { len, sub, type Vec3 } from '../sim/vec';
import { h } from './dom';
import { cap } from './parts';
import { BELOW, GUIDE, GUIDE_INSIDE, HELPERS, questLine, SIGNPOSTS, WAY_TO_DIG } from './texts';

/** In a room no ant is farther from its middle. */
const NEAR = 4.5;

/** The tracked quest, the box with what somebody says, lines called out in passing, and the first hint. */
export class TalkHud {
  private readonly quest = h('p', { class: 'quest', testid: 'quest' });
  private readonly guide = h('p', { class: 'guide hidden', testid: 'guide' });
  private readonly name = h('p', { class: 'name', testid: 'talk-name' });
  private readonly line = h('p', { class: 'line', testid: 'talk-line' });
  private readonly box = h('div', { class: 'talk hidden', testid: 'talk' }, this.name, this.line, cap('E'));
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

  /** What rarely changes. @param smells the player smells the ways now */
  read(run: Session, up: Vec3, smells: boolean): void {
    const text = questLine(run.quests), { state } = run.quests, over = run.inside && up.y < 0.3 ? run.dialogue.people.find((p) => p.inside && p.who !== 'nettle' && len(sub(p.at, run.body.position)) < NEAR) : undefined;
    const digs = run.digs && run.inside && !run.mandibles.carrying && run.digging.wall > 0 && !run.colony.diggers && run.callWait === 0;
    const guide = run.dying || run.ended || run.dialogue.box ? '' : smells && run.inside ? SIGNPOSTS : over && !run.partner ? BELOW(NAMES[over.who]) : state.M1 === 'open' && run.dialogue.silent ? (run.inside ? GUIDE_INSIDE : GUIDE) : digs && run.nest?.inRoom('D', run.body.position) ? HELPERS : digs && run.quests.tracked === 'M2' && !run.digging.dumped ? WAY_TO_DIG : '';
    if (this.quest.textContent !== text) this.quest.textContent = text;
    this.quest.classList.toggle('hidden', !text);
    if (this.guide.textContent !== guide) this.guide.textContent = guide;
    this.guide.classList.toggle('hidden', !guide);
  }
}
