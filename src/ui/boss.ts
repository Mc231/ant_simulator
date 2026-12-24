import { adviceOf, alertOf, type Advice, type Alert } from '../game/advice';
import type { GameEvent, Session } from '../game/session';
import { HEALTH, HELD, LEAPS_AT } from '../sim/spider';
import { h } from './dom';
import { BOSS } from './texts';

/** Ticks for which the word on a useless bite stays. */
const STAYS = 90;
const TOLD = Object.keys(BOSS.told) as (keyof typeof BOSS.told & GameEvent)[];

/** Longshadow in the read-out: its name and health while the fight is on, with a notch where it begins to leap, and the words for what to do. */
export class BossHud {
  /** What must be answered at once. */
  alert: Alert | null = null;
  /** What to do otherwise. */
  advice: Advice | null = null;
  private hard = 0;
  private readonly bar = h('i');
  private readonly left = h('i');
  /** Runs out while it is held; it stands under the word on that. */
  readonly hold = h('span', { class: 'hold hidden', 'aria-hidden': 'true' }, this.left);
  private readonly box = h('div', { class: 'boss plate hidden', role: 'meter', 'aria-label': BOSS.name, 'aria-valuemin': '0', 'aria-valuemax': '100', testid: 'boss' }, h('p', {}, BOSS.name), h('div', { class: 'health' }, this.bar, h('s')));

  constructor(parent: HTMLElement) { parent.append(this.box); this.box.style.setProperty('--leaps', `${(LEAPS_AT / HEALTH) * 100}%`); }

  /** After every tick. @returns what is to be told about the march and the fight */
  tick(run: Session): string[] {
    const on = run.battle === 'on', { boss } = run;
    this.box.classList.toggle('hidden', !on);
    if (on) {
      const width = `${((boss.health / HEALTH) * 100).toFixed(1)}%`, percent = String(Math.ceil((boss.health / HEALTH) * 100));
      if (this.bar.style.width !== width) this.bar.style.width = width;
      if (this.box.getAttribute('aria-valuenow') !== percent) this.box.setAttribute('aria-valuenow', percent);
    }
    const held = on && boss.state === 'held';
    this.hold.classList.toggle('hidden', !held);
    if (held) this.left.style.width = `${(Math.max(0, 1 - boss.time / HELD) * 100).toFixed(1)}%`;
    this.hard = on ? (run.events.includes('boss-pressed') ? STAYS : Math.max(0, this.hard - 1)) : 0;
    this.alert = alertOf(run); this.advice = adviceOf(run);
    return TOLD.filter((e) => run.events.includes(e)).map((e) => BOSS.told[e]);
  }

  /** Other words for the same advice after a bite that did next to nothing. */
  get words(): string { const { advice } = this; return !advice ? '' : advice !== 'breathes' && this.hard ? BOSS.hard[advice] : BOSS.advice[advice]; }
  /** It is what is said for most of the fight. */
  get usual(): boolean { return this.advice === 'behind' && !this.hard; }

  clear(): void { this.alert = this.advice = null; this.hard = 0; this.box.classList.add('hidden'); this.hold.classList.add('hidden'); }
}
