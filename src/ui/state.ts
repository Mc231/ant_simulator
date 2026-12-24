import type { Shown } from '../game/readout';
import type { Session } from '../game/session';
import { TANK } from '../sim/combat';
import { HEALTH as HERS } from '../sim/companion';
import { h } from './dom';
import { icon } from './icons';
import { COMPANION, STATE } from './texts';

const put = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; };
/** Screen readers find it all the same. */
const seen = (e: HTMLElement, on: boolean) => { e.classList.toggle('sr', !on); };
const sr = (text: string) => h('span', { class: 'sr' }, text);

/** A name, a bar and a number, and a word for when it matters. */
class Bar {
  private readonly fill = h('i');
  private readonly number = h('b');
  private readonly word = h('span', { class: 'word' });
  readonly root: HTMLElement;
  constructor(name: string, private readonly all: number, of = '') { this.root = h('p', { class: 'bar' }, h('span', { class: 'what' }, name), ' ', h('span', { class: 'track' }, this.fill), this.number, ...(of ? [h('span', { class: 'of' }, of)] : []), this.word); }
  set(value: number, word: string, weak: boolean): void {
    put(this.number, String(value)); put(this.word, word);
    const width = `${Math.min(100, (value / this.all) * 100).toFixed(0)}%`;
    if (this.fill.style.width !== width) this.fill.style.width = width;
    this.root.classList.toggle('weak', weak);
  }
}

/** Body, colony and companion. The words are all there at any time; what does not matter now is hidden for the eye. */
export class StateHud {
  private readonly ants = h('b');
  private readonly young = h('b');
  private readonly food = h('b');
  private readonly colony = h('p', { class: 'colony-now plate' }, ...[[STATE.ants, this.ants], [STATE.young, this.young]].flatMap(([name, n]) => [h('span', {}, name, ' ', n), ' ']), h('span', {}, STATE.food[0], sr(STATE.food[1]), ' ', this.food), ' ');
  private readonly health = new Bar(STATE.health, 100);
  private readonly energy = new Bar(STATE.energy, 100);
  private readonly drops = Array.from({ length: TANK }, () => icon('drop'));
  private readonly sprays = sr('');
  private readonly acid = h('p', { class: 'bar' }, h('span', { class: 'what' }, STATE.acid), ' ', h('span', { class: 'drops' }, ...this.drops), this.sprays);
  private readonly body = h('div', { class: 'body plate' }, this.health.root, ' ', this.energy.root, ' ', this.acid);
  /** Two places on the screen, one element for whoever looks for the state. */
  readonly root = h('div', { class: 'status', testid: 'status' }, this.colony, this.body);
  private readonly her = new Bar(COMPANION.name, HERS, ` / ${HERS}`);
  private readonly down = h('p', {}, COMPANION.down);
  /** Nettle, once she goes with the player. */
  readonly companion = h('div', { class: 'companion plate', testid: 'companion' });

  read(run: Session, s: Shown, health: number, energy: number): void {
    put(this.ants, String(run.ants)); put(this.young, String(run.brood.young.length)); put(this.food, String(run.store.total));
    this.health.set(health, s.weak ? ` ${STATE.low}` : '', s.weak);
    this.energy.set(energy, s.hungry ? ` ${STATE.hungry}` : '', s.faint);
    put(this.sprays, String(run.combat.sprays));
    this.drops.forEach((d, i) => { d.classList.toggle('empty', i >= run.combat.sprays); });
    seen(this.colony, s.colony); seen(this.health.root, s.health); seen(this.energy.root, s.energy); seen(this.acid, s.acid);
    seen(this.body, s.health || s.energy || s.acid);
    const { errand, health: hers, waiting } = run.nettle, now = errand === 'with' ? this.her.root : errand === 'down' ? this.down : null;
    if (now !== this.companion.firstChild) this.companion.replaceChildren(...(now ? [now] : []));
    if (errand === 'with') this.her.set(Math.ceil(hers), waiting ? COMPANION.still : '', hers < HERS / 3);
    seen(this.companion, s.companion);
  }
}
