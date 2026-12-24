import { LOADS } from '../sim/dig';
import type { Speaker } from './lines';

export const QUEST_IDS = ['M1', 'M2', 'M3', 'M4', 'S1', 'S2'] as const;
export type QuestId = (typeof QUEST_IDS)[number];
export const QUEST_STATES = ['closed', 'open', 'active', 'ready', 'done'] as const;
export type QuestState = (typeof QUEST_STATES)[number];
/** What lasts once a quest is done: the queen lays; 6 more brood places; 8 helpers; the end of the chapter; Nettle; the map reaches farther. */
export type Reward = 'laying' | 'places' | 'helpers' | 'end' | 'companion' | 'reach';

export interface QuestDef {
  id: QuestId; name: string;
  /** Main quests follow each other; the read-out turns to a new one by itself. */
  main: boolean;
  /** Opens when that one is done; null: from the beginning. */
  after: QuestId | null;
  giver: Speaker; ender: Speaker;
  /** How much is to be done, and of what. */
  goal: number; what: string;
  /** Conversation at its end, if it is not `<id>.done`. */
  done?: readonly string[];
  reward: Reward;
  /**
   * THE SWITCH: whether this version of the game can finish it. While it is false the quest stays `closed`, nobody
   * speaks of it, and an older save opens it by itself once it is true.
   */
  made: boolean;
}

/** The quests of chapter 1 (§5), in the order in which they are offered and tracked. */
export const QUESTS: readonly QuestDef[] = [
  { id: 'M1', name: 'A Hungry Queen', main: true, after: null, giver: 'orsa', ender: 'orsa', goal: 5, what: 'pieces of food', reward: 'laying', made: true },
  { id: 'M2', name: 'Room to Grow', main: true, after: 'M1', giver: 'tilly', ender: 'tilly', goal: LOADS, what: 'loads', reward: 'places', made: true },
  { id: 'M3', name: 'Meat for the Young', main: true, after: 'M2', giver: 'tilly', ender: 'tilly', goal: 20, what: 'ants', reward: 'helpers', made: false },
  { id: 'M4', name: 'Longshadow', main: true, after: 'M3', giver: 'bark', ender: 'orsa', goal: 1, what: 'spider', done: ['m4.done.2', 'm4.done.3'], reward: 'end', made: false },
  { id: 'S1', name: 'Nettle Is Missing', main: false, after: 'M1', giver: 'bark', ender: 'bark', goal: 1, what: 'ant brought home', reward: 'companion', made: false },
  { id: 'S2', name: 'The High View', main: false, after: 'M1', giver: 'bark', ender: 'bark', goal: 3, what: 'tall blades', reward: 'reach', made: true },
];
