import { NAMES } from '../game/lines';
import type { GameEvent, Session } from '../game/session';
import { HEALTH as HERS } from '../sim/companion';
import type { Locomotion } from '../sim/locomotion';
import { HEALTH } from '../sim/tick';
import { BossHud } from './boss';
import { h } from './dom';
import { Messages } from './messages';
import { TalkHud } from './talk';
import { BOSS, COMPANION, DYING, ENDED, FLASH, HINT, MESSAGE, NOTICE, PROMPT, QUEST, SOIL, WARNING } from './texts';

const SHORT = 0.7, HINTED = 10;
/** How long the word on the sound stays, in milliseconds. */
const SOUND_STAYS = 2000;
/** What the player is told at once about something that happened. */
const FLASHES: Partial<Record<GameEvent, keyof typeof FLASH>> = { strike: 'strike', clank: 'clank', alarm: 'alarm', shaken: 'shaken', help: 'help', dump: 'dump', 'tick-dead': 'dead', 'boss-hurt': 'strike' };

/** What is written over the picture in play. Plain until the designed one is built. */
export class Hud {
  readonly root = h('div', { class: 'ui hud hidden' });
  private readonly status = this.line('status');
  /** Nettle, once she goes with the player. */
  private readonly companion = this.line('companion');
  private readonly prompt = this.line('prompt');
  private readonly warning = this.line('warning');
  private readonly blow = this.line('blow');
  private readonly words = this.line('message');
  private readonly hint = this.line('hint', HINT);
  private readonly edge = h('div', { class: 'edge' });
  private readonly dot = h('div', { class: 'dot' });
  /** For screen readers; it stays there while pages are open. */
  private readonly live = h('p', { class: 'sr', role: 'status', 'aria-live': 'polite', testid: 'live' });
  /** Whether there is sound: also over a page, where the rest of the read-out is hidden and its time stands still. */
  private readonly sound = h('p', { class: 'ui sound', 'aria-hidden': 'true', testid: 'sound-message' });
  private soundOver: ReturnType<typeof setTimeout> | undefined;
  private readonly talk: TalkHud;
  private readonly boss: BossHud;
  private readonly messages = new Messages();
  private told = 0;
  private advised = '';
  private blowLeft = 0;
  private hintLeft = HINTED;
  private hurt = 0;

  constructor() {
    this.root.prepend(this.edge, this.dot);
    this.talk = new TalkHud(this.root, this.live);
    this.boss = new BossHud(this.root);
    document.body.append(this.root, this.sound, h('div', { class: 'ui', role: 'presentation' }, this.live));
    this.live.parentElement!.style.pointerEvents = 'none';
  }

  private line(name: string, text = ''): HTMLElement { const p = h('p', { class: name, testid: name }, text); this.root.append(p); return p; }

  set shown(on: boolean) { this.root.classList.toggle('hidden', !on); }

  /** A short word on what the player just did. */
  flash(text: string, bright = true): void { this.blow.textContent = text; this.blow.style.color = bright ? 'var(--amber)' : '#d6d0c0'; this.blowLeft = SHORT; }
  /** Something about the colony. @param game it happened in the game, and is not a word of the page round it, which waits */
  tell(text: keyof typeof MESSAGE | { text: string }, game = false): void { this.messages.tell(typeof text === 'string' ? MESSAGE[text] : text.text, game); this.speak(); }
  /** Said at once and for a short time, whatever else is shown. */
  tellSound(text: string): void {
    this.sound.textContent = this.live.textContent = text;
    clearTimeout(this.soundOver);
    this.soundOver = setTimeout(() => { this.sound.textContent = ''; }, SOUND_STAYS);
  }
  /** Another colony begins: what was still to be told of the last one is not. */
  forget(): void { this.messages.clear(); this.boss.clear(); this.speak(); }
  private speak(): void { const { text, turn } = this.messages; if (turn !== this.told) { this.told = turn; this.words.textContent = this.live.textContent = text; this.words.classList.toggle('urgent', this.messages.isUrgent); } }

  /** After every tick of the rules. */
  tick(run: Session): void {
    for (const e of run.events) { const f = FLASHES[e]; if (f) this.flash(FLASH[f], f !== 'clank'); }
    if (run.events.includes('waits')) this.flash(COMPANION.waits); else if (run.events.includes('comes')) this.flash(COMPANION.comes);
    if (run.events.includes('born')) this.tell('born', true);
    if (run.events.includes('grown')) this.tell('grown', true);
    for (const { id, state } of run.quests.news) {
      const { name, ender } = run.quests.def(id);
      if (state === 'done') this.tell({ text: QUEST.done(name) }, true);
      if (state === 'done' && id === 'S1') this.tell({ text: COMPANION.hint }, true); else if (state === 'ready') this.tell({ text: QUEST.ready(NAMES[ender]) }, true);
    }
    this.talk.tick(run);
    for (const text of this.boss.tick(run)) this.tell({ text }, true);
    if (run.events.includes('boss-blind')) this.flash(BOSS.blind); else if (run.events.includes('rally')) this.flash(BOSS.rally);
    this.messages.urge(this.boss.alert); this.speak();
    // What to do, read out once whenever it changes; the usual word comes too often for that.
    const { advice, usual } = this.boss;
    if (advice !== this.advised) { this.advised = advice; if (advice && !usual) this.live.textContent = advice; }
  }

  /** What rarely changes; a few times a second are enough. @param smells the player smells the ways now */
  read(run: Session, walk: Locomotion, lurks: boolean, ticksHint: boolean, smells: boolean): void {
    const put = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; }, loaded = run.mandibles.carrying, foe = run.target;
    put(this.status, `Health ${Math.ceil(run.health.value)}   Energy ${Math.round(run.energy.value)}   Food in the nest ${run.store.total}   Ants ${run.ants}   Young ${run.brood.young.length}   Acid ${run.combat.sprays}`);
    const { errand, health, waiting } = run.nettle;
    put(this.companion, errand === 'with' ? COMPANION.health(Math.ceil(health), HERS) + (waiting ? `, ${COMPANION.still}` : '') : errand === 'down' ? COMPANION.down : '');
    this.warning.classList.toggle('plate', !!this.boss.advice);
    this.companion.classList.toggle('low', errand === 'with' && health < HERS / 3);
    put(this.warning, run.enemy.attached && !run.dying ? WARNING.ridden : this.boss.advice ? this.boss.advice : lurks ? WARNING.lurks : ticksHint ? WARNING.ticks : '');
    const near = Math.hypot(walk.position.x, walk.position.z) < 6;
    const { partner } = run, answer = foe && !loaded ? (foe === run.boss ? (run.boss.state === 'held' ? BOSS.hold : '') : PROMPT.enemy(Math.ceil((foe.health / HEALTH) * 100))) : run.dialogue.box ? '' : partner ? PROMPT.talk(NAMES[partner.who]) : run.prompt === 'digging' ? PROMPT.digging(run.mandibles.progress) : run.prompt ? PROMPT[run.prompt] : walk.stem ? PROMPT.letGo : walk.within ? PROMPT.climb : run.soilTo ? SOIL[run.soilTo] : loaded && !run.inside && near ? PROMPT.carry : '';
    this.talk.read(run, walk.up, smells);
    put(this.prompt, run.ended ? ENDED(Math.floor(run.seconds / 60), run.playerDeliveries + run.colony.deliveries) : run.dying ? DYING : run.notice ? NOTICE[run.notice] : answer);
  }

  /** Every picture. @param fed a tick feeds on the player @param aims shows the dot to aim with */
  draw(dt: number, time: number, fed: boolean, aims: boolean, still: boolean): void {
    this.blowLeft -= dt; this.hintLeft -= dt;
    this.messages.step(dt); this.speak();
    this.blow.style.opacity = String(Math.max(0, Math.min(1, this.blowLeft * 4)));
    this.words.style.opacity = String(this.messages.shows);
    this.hint.classList.toggle('hidden', this.hintLeft <= 0);
    this.hurt += ((fed ? 1 : 0) - this.hurt) * (1 - Math.exp(-dt / 0.12));
    this.edge.style.opacity = String(this.hurt * (still ? 0.8 : 0.8 + 0.2 * Math.sin(time * 6)));
    this.dot.classList.toggle('hidden', !aims);
  }
}
