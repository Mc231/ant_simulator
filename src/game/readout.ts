import type { Advice, Alert } from './advice';
import type { Hint, Hints } from './hints';

/** What is shown of the state in play, and when (docs/specs/screens.md §5.2 and §5.3). It knows names and yes or no: no texts, no colours and no places. */

/** From how near a tick or Longshadow makes the body matter. */
export const NEAR = 6;
/** Seconds for which something stands there after a change. */
export const STAYS = 4;
/** Seconds of a new colony in which the body is shown, so that the player learns where it stands. */
export const FIRST = 60;
export const FULL = 100, LOW = 30;

export interface Snapshot {
  /** Played in this colony. */
  seconds: number;
  inside: boolean;
  /** The player smells the ways: it takes stock of everything. */
  smells: boolean;
  dying: boolean;
  /** As they are written: whole numbers. */
  health: number; energy: number; ants: number;
  /** From here on down the ant can eat. */
  hungry: number;
  sprays: number; tank: number;
  /** How far away the nearest enemy is. */
  enemy: number;
  /** The words on the tracked quest: here only whether they change. */
  quest: string;
  nettle: { errand: string; hurt: boolean; waits: boolean; fights: boolean };
  /** She was told to wait or to come in this step. */
  told: boolean;
  alert: Alert | null; advice: Advice | null;
  /** A tick feeds on the player; one hangs in the grass above it. */
  ridden: boolean; lurks: boolean;
  /** Something is told about the colony. */
  message: boolean;
  /** Whether each of these guides holds. */
  guides: Readonly<Record<Guide, boolean>>;
  /** A talk is open. */
  talks: boolean;
  notice: boolean; prompt: boolean;
  /** For the hints, see there. */
  walked: number; carriesFood: boolean; dots: number; mouse: boolean; leads?: boolean; chose?: boolean;
}

/** They can stand for minutes. By rank. */
export const GUIDES = ['ticks', 'signs', 'below', 'queen', 'trail', 'helpers', 'way'] as const;
export type Guide = (typeof GUIDES)[number];
/** While the queen waits for the first talk: the way to her, or only the trail when it leads to another goal; nothing beside her, where the prompt says it. */
export const queenGuides = ({ waits, beside, chose }: { waits: boolean; beside: boolean; chose: boolean }): Record<'queen' | 'trail', boolean> =>
  ({ queen: waits && !beside && !chose, trail: waits && !beside && chose });
/** The one word at the upper place, and how urgent it is. */
export type Upper = 'alert' | 'ridden' | 'lurks' | 'message' | 'warns' | 'advises' | Guide;
/** What Longshadow makes an ant do most of the time, or long before the fight: that is no danger. */
export const CALM: ReadonlySet<Advice> = new Set<Advice>(['breathes', 'behind']);

export interface Shown {
  health: boolean; energy: boolean; acid: boolean; colony: boolean; companion: boolean;
  /** Health or energy is so low that it is a danger. */
  weak: boolean; faint: boolean;
  /** It can eat. */
  hungry: boolean;
  /** The quest has just changed. */
  news: boolean;
  /** `warns` and `advises` are the advice for the fight, as a danger or as a guide. */
  upper: Upper | null;
  lower: 'dying' | 'notice' | 'prompt' | null;
  /** The short word and the call-out may be seen: nobody talks. */
  words: boolean;
  hint: Hint | null;
}

export class Readout {
  private ants: number | null = null;
  private quest = '';
  /** Seconds that are left for each. */
  private colonyLeft = 0;
  private questLeft = 0;
  private toldLeft = 0;

  constructor(readonly hints: Hints) {}

  /** Another colony begins: nothing of it is a change. */
  forget(): void { this.ants = null; this.colonyLeft = this.toldLeft = 0; }

  step(dt: number, s: Snapshot): Shown {
    const all = s.smells, calm = !s.talks, fights = s.ridden || s.alert !== null || (s.advice !== null && s.advice !== 'breathes'), body = calm && (all || s.seconds < FIRST || s.enemy <= NEAR), { nettle } = s;
    this.colonyLeft -= dt; this.questLeft -= dt; this.toldLeft -= dt;
    // Only an ant more or less: eggs and food change every few seconds in a grown colony. The first look shows no change.
    if (s.ants !== this.ants) { if (this.ants !== null) this.colonyLeft = STAYS; this.ants = s.ants; }
    if (s.quest !== this.quest) { this.quest = s.quest; this.questLeft = STAYS; }
    if (s.told) this.toldLeft = STAYS;
    const upper = this.upper(s);
    return {
      health: body || (calm && s.health < FULL), energy: calm && (all || s.seconds < FIRST || s.energy <= s.hungry), acid: body || (calm && s.sprays < s.tank),
      weak: s.health < LOW, faint: s.energy < LOW, hungry: s.energy <= s.hungry,
      colony: all || s.inside || this.colonyLeft > 0, news: this.questLeft > 0,
      companion: calm && (nettle.errand === 'down' || (nettle.errand === 'with' && (all || nettle.hurt || nettle.waits || nettle.fights || this.toldLeft > 0))),
      upper, words: calm,
      lower: s.dying ? 'dying' : s.talks ? null : s.notice ? 'notice' : s.prompt ? 'prompt' : null,
      // In a fight nobody reads where the menu is.
      hint: this.hints.step(dt, { walked: s.walked, food: s.carriesFood, dots: s.dots, mouse: s.mouse, leads: s.leads, chose: s.chose, seen: calm && !s.dying && !fights }),
    };
  }

  private upper(s: Snapshot): Upper | null {
    if (s.alert) return 'alert';
    if (s.ridden) return 'ridden';
    if (s.advice && !CALM.has(s.advice)) return 'warns';
    if (s.lurks) return 'lurks';
    if (s.talks) return null;
    if (s.message) return 'message';
    if (s.dying) return null;
    return s.advice ? 'advises' : (GUIDES.find((g) => s.guides[g]) ?? null);
  }
}

/** What stands behind the prompt. */
export interface Asked {
  /** Who would be bitten. */
  foe: 'tick' | 'boss' | null;
  /** Longshadow is held. */
  held: boolean;
  carries: boolean; talks: boolean;
  /** Somebody can be spoken to. */
  partner: boolean;
  work: 'take' | 'biting' | 'pickup' | 'eat' | 'dig' | 'digging' | null;
  /** On a blade of grass, or near enough to climb one. */
  climbs: boolean; blade: boolean;
  soil: boolean;
  inside: boolean; nearNest: boolean;
}
export type Answer = 'hold' | 'enemy' | 'talk' | 'take' | 'biting' | 'pickup' | 'eat' | 'dig' | 'digging' | 'letGo' | 'climb' | 'soil' | 'carry';

/** What the key would do now, the first that applies. */
export function promptOf(a: Asked): Answer | null {
  if (a.foe && !a.carries) return a.foe === 'tick' ? 'enemy' : a.held ? 'hold' : null;
  if (a.talks) return null;
  if (a.partner) return 'talk';
  if (a.work) return a.work;
  if (a.climbs) return 'letGo';
  if (a.blade) return 'climb';
  if (a.soil) return 'soil';
  return a.carries && !a.inside && a.nearNest ? 'carry' : null;
}
