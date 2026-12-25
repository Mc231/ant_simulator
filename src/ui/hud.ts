import { NAMES } from '../game/lines';
import { huntOf } from '../game/goals';
import type { Hints } from '../game/hints';
import { FULL, promptOf, queenGuides, Readout, type Guide, type Shown, type Snapshot, type Upper } from '../game/readout';
import { nearestEnemy } from '../game/senses';
import type { GameEvent, Session } from '../game/session';
import { TANK } from '../sim/combat';
import { HEALTH as HERS } from '../sim/companion';
import { HUNGRY } from '../sim/energy';
import type { Locomotion } from '../sim/locomotion';
import { HEALTH } from '../sim/tick';
import { len, sub } from '../sim/vec';
import { BossHud } from './boss';
import { h } from './dom';
import { icon } from './icons';
import { Live } from './live';
import { Messages } from './messages';
import { write } from './parts';
import { StateHud } from './state';
import { TalkHud } from './talk';
import { bare, BELOW, BOSS, COMPANION, DYING, FLASH, GUIDE, GUIDE_DOOR, GUIDE_INSIDE, GUIDE_TRAIL, HELPERS, HINTS, MESSAGE, NOTICE, PROMPT, QUEST, questLine, SIGNPOSTS, SOIL, SOUND, WARNING, WAY_TO_DIG } from './texts';

const SHORT = 0.7;
/** How long the word on the sound stays, in milliseconds. */
const SOUND_STAYS = 2000;
/** What the player is told at once about something that happened. */
const FLASHES: Partial<Record<GameEvent, keyof typeof FLASH>> = { strike: 'strike', clank: 'clank', alarm: 'alarm', shaken: 'shaken', help: 'help', dump: 'dump', 'tick-dead': 'dead', 'boss-hurt': 'strike' };
/** In a room no ant is farther from its middle. */
const ROOM = 4.5;
/** Around the entrance, where it is said that food goes down into the nest. */
const NEST = 6, DOOR = 3;

/** What the read-out has to know besides the session. */
export interface Senses {
  walk: Locomotion;
  /** Way walked since the last time. */
  walked: number;
  /** A tick hangs in the grass above the player. */
  lurks: boolean;
  /** The hint about ticks is due. */
  ticks: boolean;
  /** The player smells the ways now. */
  smells: boolean;
  /** The mouse steers the view. */
  mouse: boolean;
}

/** What is written over the picture in play. What is shown when is decided in `game/readout.ts`. */
export class Hud {
  readonly root = h('div', { class: 'ui hud hidden' });
  private readonly state = new StateHud();
  private readonly questText = h('span');
  private readonly quest = h('p', { class: 'quest plate', testid: 'quest' }, icon('star'), this.questText);
  private readonly warnText = h('span');
  private readonly warning = h('p', { class: 'warning plate', testid: 'warning' }, icon('triangle'), this.warnText);
  private readonly wordsText = h('span');
  private readonly words = h('p', { class: 'message plate', testid: 'message' }, icon('triangle'), this.wordsText);
  private readonly guide = this.line('guide');
  private readonly prompt = this.line('prompt');
  private readonly blow = this.line('blow');
  private readonly hint = this.line('hint');
  private readonly edge = h('div', { class: 'edge' });
  private readonly dot = h('div', { class: 'dot' });
  /** For screen readers; it stays there while pages are open. */
  private readonly region = h('p', { class: 'sr', role: 'status', 'aria-live': 'polite', testid: 'live' });
  private readonly live = new Live();
  /** The word on the sound has its own, or it would cut off what somebody says. */
  private readonly liveSound = h('p', { class: 'sr', role: 'status', 'aria-live': 'polite', testid: 'live-sound' });
  /** Whether there is sound: also over a page, where the rest of the read-out is hidden and its time stands still. */
  private readonly sound = h('p', { class: 'ui sound plate', 'aria-hidden': 'true', testid: 'sound-message' });
  private soundOver: ReturnType<typeof setTimeout> | undefined;
  private readonly talk: TalkHud;
  private readonly boss: BossHud;
  private readonly messages = new Messages();
  private readonly readout: Readout;
  private told = 0;
  private warned = '';
  private blowLeft = 0;
  private hurt = 0;
  private shows: Shown | null = null;
  /** Nettle was told something since the last look. */
  private called = false;

  constructor(hints: Hints) {
    this.readout = new Readout(hints);
    const above = h('div', { class: 'above' });
    this.root.append(this.edge, this.dot, h('div', { class: 'known' }, this.quest), h('div', { class: 'below' }, this.state.companion, this.state.root), above, this.blow, this.prompt, this.hint);
    this.boss = new BossHud(above);
    this.words.append(this.boss.hold);
    above.append(this.words, this.warning, this.guide);
    this.talk = new TalkHud(this.root, this.live);
    document.body.append(this.root, this.sound, h('div', { class: 'ui', role: 'presentation' }, this.region, this.liveSound));
    this.region.parentElement!.style.pointerEvents = 'none';
  }

  private line(name: string): HTMLElement { return h('p', { class: `${name} plate`, testid: name }); }

  set shown(on: boolean) { this.root.classList.toggle('hidden', !on); }

  /** A short word on what the player just did. */
  flash(text: string, bright = true): void { write(this.blow, text); this.blow.classList.toggle('quiet', !bright); this.blowLeft = SHORT; }
  /** Something about the colony. @param game it happened in the game, and is not a word of the page round it, which waits */
  tell(text: keyof typeof MESSAGE | { text: string }, game = false): void { this.messages.tell(typeof text === 'string' ? MESSAGE[text] : text.text, game); this.speak(); }
  /** The browser did not give the mouse. */
  refused(): void { this.readout.hints.refused(); }
  /** Said at once and for a short time, whatever else is shown. */
  tellSound(on: boolean): void {
    const text = on ? SOUND.on : SOUND.off;
    this.sound.replaceChildren(icon(on ? 'soundOn' : 'soundOff'), h('span', {}, text)); this.liveSound.textContent = text;
    clearTimeout(this.soundOver);
    this.soundOver = setTimeout(() => { this.sound.replaceChildren(); }, SOUND_STAYS);
  }
  /** Another colony begins: what was still to be told of the last one is not. */
  forget(): void { this.messages.clear(); this.boss.clear(); this.readout.forget(); this.blowLeft = 0; this.warned = ''; this.called = false; this.live.forget(); this.region.textContent = ''; this.speak(); }
  private speak(): void { const { text, turn } = this.messages; if (turn !== this.told) { this.told = turn; write(this.wordsText, text); this.live.say(bare(text)); } }
  /** The hint about ticks stands there now, and nothing else in its place. */
  get warnsOfTicks(): boolean { return this.shows?.upper === 'ticks'; }

  /** After every tick of the rules. */
  tick(run: Session): void {
    for (const e of run.events) { const f = FLASHES[e]; if (f) this.flash(FLASH[f], f !== 'clank'); }
    if (run.events.includes('waits')) this.flash(COMPANION.waits); else if (run.events.includes('comes')) this.flash(COMPANION.comes);
    if (run.events.includes('waits') || run.events.includes('comes')) this.called = true;
    if (run.events.includes('born')) this.tell('born', true);
    if (run.events.includes('grown')) this.tell('grown', true);
    // First what happened, then what it means for a quest: that Longshadow is dead, and then to go back.
    for (const text of this.boss.tick(run)) this.tell({ text }, true);
    for (const { id, state } of run.quests.news) {
      const { name, ender } = run.quests.def(id);
      if (state === 'done') this.tell({ text: QUEST.done(name) }, true);
      if (state === 'done' && id === 'S1') this.tell({ text: COMPANION.hint }, true); else if (state === 'ready') this.tell({ text: QUEST.ready(NAMES[ender]) }, true);
    }
    this.talk.tick(run);
    if (run.events.includes('boss-blind')) this.flash(BOSS.blind); else if (run.events.includes('rally')) this.flash(BOSS.rally);
    this.messages.urge(this.boss.alert ? BOSS.alert[this.boss.alert] : ''); this.speak();
  }

  /** After the ticks of a picture, or once for another colony. @param dt seconds of play since the last time */
  read(dt: number, run: Session, senses: Senses): void {
    const { walk, smells } = senses, { nettle, body: { position: at } } = run, loaded = run.mandibles.carrying, foe = run.target, talks = run.dialogue.box !== null, over = this.roomBelow(run, walk);
    const health = Math.ceil(run.health.value), energy = Math.round(run.energy.value), quest = questLine(run.quests, huntOf(run));
    const prompt = promptOf({
      foe: !foe ? null : foe === run.boss ? 'boss' : 'tick', held: run.boss.state === 'held', carries: loaded !== null, talks, partner: run.partner !== null, work: run.prompt, climbs: walk.stem !== null, blade: walk.within !== null && !run.enemy.attached,
      soil: run.soilTo !== null, inside: run.inside, nearNest: Math.hypot(at.x, at.z) < NEST,
    });
    const snapshot: Snapshot = {
      seconds: run.seconds, inside: run.inside, smells, dying: run.dying > 0 || run.ended, health, energy, hungry: HUNGRY, ants: run.ants, sprays: run.combat.sprays, tank: TANK, quest,
      enemy: nearestEnemy(run),
      nettle: { errand: nettle.errand, hurt: nettle.health < HERS, waits: nettle.waiting, fights: nettle.foe !== null || run.battle === 'on' }, told: this.called,
      alert: this.boss.alert, advice: this.boss.advice, ridden: run.enemy.attached !== null && !run.dying, lurks: senses.lurks, message: this.messages.has, guides: this.guides(run, over !== undefined, senses),
      talks, notice: run.notice !== null, prompt: prompt !== null, walked: senses.walked, carriesFood: loaded !== null && loaded !== 'soil', dots: run.playerDeposits, mouse: senses.mouse,
      leads: run.inside && run.quests.state.M1 !== 'open', chose: run.destination.choice !== null,
    };
    const s = this.shows = this.readout.step(dt, snapshot), { upper } = s;
    this.called = false;
    this.messages.held = talks || (upper !== null && upper !== 'message');
    if (!this.messages.held) { this.messages.step(0); this.speak(); }

    this.state.read(run, s, health, energy);
    this.writeQuest(quest); this.quest.classList.toggle('hidden', !quest); this.quest.classList.toggle('news', s.news);
    this.upper(upper, over, run.inside, Math.hypot(at.x, at.z) < DOOR);
    write(this.prompt, s.lower === 'dying' ? DYING : s.lower === 'notice' ? NOTICE[run.notice!] : !prompt || !s.lower ? '' : prompt === 'talk' ? PROMPT.talk(NAMES[run.partner!.who]) : prompt === 'enemy' ? PROMPT.enemy(Math.ceil((foe!.health / HEALTH) * FULL)) : prompt === 'digging' ? PROMPT.digging(run.mandibles.progress) : prompt === 'soil' ? SOIL[run.soilTo!] : prompt === 'hold' ? BOSS.hold : PROMPT[prompt]);
    write(this.hint, s.hint ? HINTS[s.hint] : '');
    this.talk.quiet = !s.words;
  }

  /** What is to be done stays together: the name of the quest stands in a line of its own. */
  private writeQuest(text: string): void {
    if (this.questText.dataset.text === text) return;
    this.questText.dataset.text = text; const at = text.indexOf(': ') + 1;
    this.questText.replaceChildren(h('span', { class: 'goal' }, text.slice(0, at)), ...(at ? [' '] : []), h('span', { class: 'goal' }, text.slice(at).trim()));
  }

  /** Whoever has come into a room along its ceiling sees nobody. */
  private roomBelow(run: Session, walk: Locomotion): string | undefined {
    const p = run.inside && walk.up.y < 0.3 && !run.partner ? run.dialogue.people.find((o) => o.inside && o.who !== 'nettle' && len(sub(o.at, run.body.position)) < ROOM) : undefined;
    return p && NAMES[p.who];
  }

  private guides(run: Session, below: boolean, { ticks, smells }: Senses): Record<Guide, boolean> {
    const digs = run.digs && run.inside && !run.mandibles.carrying && run.digging.wall > 0 && !run.colony.diggers && run.callWait === 0, there = digs && (run.nest?.inRoom('D', run.body.position) ?? false);
    return { ticks, signs: smells && run.inside, below, ...queenGuides({ waits: run.quests.state.M1 === 'open' && run.dialogue.silent, beside: run.partner?.who === 'orsa', chose: run.destination.choice !== null }), helpers: there, way: digs && !there && run.quests.tracked === 'M2' && !run.digging.dumped };
  }

  /** One word at a time at the upper place. */
  private upper(upper: Upper | null, below: string | undefined, inside: boolean, door: boolean): void {
    const danger = upper === 'ridden' || upper === 'lurks' || upper === 'warns';
    const warns = upper === 'ridden' ? WARNING.ridden : upper === 'lurks' ? WARNING.lurks : upper === 'ticks' ? WARNING.ticks : upper === 'warns' || upper === 'advises' ? this.boss.words : '';
    write(this.warnText, warns);
    this.warning.classList.toggle('hidden', !warns); this.warning.classList.toggle('danger', danger);
    this.words.classList.toggle('hidden', upper !== 'alert' && upper !== 'message');
    this.words.classList.toggle('urgent', upper === 'alert'); this.words.classList.toggle('good', this.boss.alert === 'held');
    if (upper === 'signs') this.signs(); else { delete this.guide.dataset.signs; write(this.guide, upper === 'below' ? BELOW(below!) : upper === 'queen' ? (inside ? GUIDE_INSIDE : door ? GUIDE_DOOR : GUIDE) : upper === 'trail' ? GUIDE_TRAIL : upper === 'helpers' ? HELPERS : upper === 'way' ? WAY_TO_DIG : ''); }
    // Read out once whenever it changes; the usual word of the fight comes too often for that.
    const spoken = danger || (upper === 'advises' && !this.boss.usual) ? bare(warns) : '';
    if (spoken !== this.warned) { this.warned = spoken; this.live.say(spoken); }
  }

  /** The colours of the ways, each with a dot of it. */
  private signs(): void {
    if (this.guide.dataset.signs) return;
    this.guide.dataset.signs = 'on'; this.guide.dataset.text = '-';
    this.guide.replaceChildren(SIGNPOSTS.line, ...Object.entries(SIGNPOSTS.ways).flatMap(([way, text]) => [' ', ...(way === 'store' ? [h('br')] : []), h('span', { class: 'sign' }, h('i', { class: way }), text)]));
  }

  /** Every picture. @param fed a tick feeds on the player @param aims shows the dot to aim with */
  draw(dt: number, time: number, fed: boolean, aims: boolean, still: boolean): void {
    this.blowLeft -= dt;
    this.messages.step(dt); this.speak();
    // Written once in a picture: what is written over what was written just before is never read out.
    const { shows } = this, heard = this.live.take();
    if (heard) this.region.textContent = heard;
    this.blow.classList.toggle('hidden', this.blowLeft <= 0 || shows?.words === false);
    this.blow.style.opacity = String(Math.max(0, Math.min(1, this.blowLeft * 4)));
    this.words.style.opacity = String(this.messages.shows);
    this.hurt += ((fed ? 1 : 0) - this.hurt) * (1 - Math.exp(-dt / 0.12));
    this.edge.style.opacity = String(this.hurt * (still ? 0.8 : 0.8 + 0.2 * Math.sin(time * 6)));
    this.dot.classList.toggle('hidden', !aims);
  }
}
