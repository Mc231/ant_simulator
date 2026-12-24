import type { Speaker } from './lines';
import { QUEST_IDS, QUEST_STATES, QUESTS, type QuestDef, type QuestId, type QuestState, type Reward } from './quest-data';

/** What is saved of the quests; everything else about them is worked out from it. */
export interface QuestRecord {
  quests: Record<QuestId, QuestState>;
  /** Units brought home for M1. */
  m1Units: number;
  /** Loads of soil of M2 that are dumped; the size of room D follows from them. */
  loads: number;
  /** Which of the three blades of S2 have been climbed. */
  s2: boolean[];
  /** How far S1 has come, and whether the tick that keeps Nettle there is dead, which can happen before the quest. */
  s1Step: S1Step; s1TickDead: boolean;
}
export const S1_STEPS = ['searching', 'freed', 'home'] as const;
export type S1Step = (typeof S1_STEPS)[number];
export const BLADES = 3;
const LIVE: readonly QuestState[] = ['open', 'active', 'ready'], OVER: readonly QuestState[] = ['ready', 'done'];
const every = <T>(f: (id: QuestId) => T) => Object.fromEntries(QUEST_IDS.map((id) => [id, f(id)])) as Record<QuestId, T>;
const trues = (s: readonly boolean[]) => s.filter(Boolean).length;

/** Of a new colony. */
export const freshQuests = (): QuestRecord => ({ quests: every((id) => (id === 'M1' ? 'open' : 'closed')), m1Units: 0, loads: 0, s2: Array<boolean>(BLADES).fill(false), s1Step: 'searching', s1TickDead: false });

/**
 * Makes quests that fit together (§9.2). Doing it again changes nothing.
 * @param d states and counts of any origin, already in their ranges
 */
export function repairQuests(d: QuestRecord, table: readonly QuestDef[] = QUESTS): QuestRecord {
  const quests = { ...d.quests };
  let chain = true;
  for (const q of table) {
    if (!q.made || (q.main && !chain)) quests[q.id] = 'closed';
    if (q.made && quests[q.id] === 'closed' && (q.main ? chain : true) && (!q.after || quests[q.after] === 'done')) quests[q.id] = 'open';
    if (q.main) chain &&= quests[q.id] === 'done';
  }
  // Counts belong to a quest that has begun, and are full once it is over.
  const full = (id: QuestId, n: number) => (quests[id] === 'active' ? n : OVER.includes(quests[id]) ? goalOf(id) : 0);
  const m1Units = full('M1', d.m1Units), loads = full('M2', d.loads), s2 = d.s2.map((b) => (quests.S2 === 'active' ? b : OVER.includes(quests.S2)));
  if (quests.M1 === 'active' && m1Units >= goalOf('M1')) quests.M1 = 'ready';
  if (quests.M2 === 'active' && loads >= goalOf('M2')) quests.M2 = 'ready';
  if (quests.S2 === 'active' && trues(s2) >= BLADES) quests.S2 = 'ready';
  const s1Step = OVER.includes(quests.S1) ? 'home' : quests.S1 === 'active' ? d.s1Step : 'searching', s1TickDead = d.s1TickDead || s1Step !== 'searching';
  if (s1Step === 'home' && quests.S1 === 'active') quests.S1 = 'ready';
  return { quests, m1Units, loads, s2, s1Step, s1TickDead };
}
const goalOf = (id: QuestId) => QUESTS.find((q) => q.id === id)!.goal;

/** States, counts and tracking of the quests. Who says what about them stands in `Dialogue`; what they need from the world the session tells them. */
export class Quests {
  readonly state: Record<QuestId, QuestState>;
  /** The quest in the read-out, on the map and marked by the star. */
  tracked: QuestId | null = null;
  /** Changes of state in this tick. */
  news: { id: QuestId; state: QuestState }[] = [];
  /** Goes up with every change of a state or a count: progress for §9.3, and a reason to save. */
  changes = 0;
  /** S1: how far it has come, and whether her tick is dead. */
  s1Step: S1Step;
  s1TickDead: boolean;
  private readonly counts: Record<QuestId, number>;
  private readonly climbed: boolean[];

  constructor(from: QuestRecord = freshQuests(), private readonly table: readonly QuestDef[] = QUESTS) {
    const d = repairQuests(from, table);
    this.state = d.quests;
    this.climbed = d.s2;
    this.counts = every((id) => (id === 'M1' ? d.m1Units : id === 'M2' ? d.loads : id === 'S2' ? trues(d.s2) : id === 'S1' ? Number(d.s1Step === 'home') : id === 'M4' ? Number(OVER.includes(d.quests.M4)) : 0));
    this.s1Step = d.s1Step; this.s1TickDead = d.s1TickDead;
    this.follow();
  }

  get record(): QuestRecord { return { quests: { ...this.state }, m1Units: this.counts.M1, loads: this.counts.M2, s2: [...this.climbed], s1Step: this.s1Step, s1TickDead: this.s1TickDead }; }
  get sideDone(): number { return this.table.filter((q) => !q.main && this.state[q.id] === 'done').length; }
  def(id: QuestId): QuestDef { return this.table.find((q) => q.id === id)!; }
  count(id: QuestId): number { return this.counts[id]; }
  /** Whether a quest with a lasting reward is done. */
  has(r: Reward): boolean { return this.table.some((q) => q.reward === r && this.state[q.id] === 'done'); }
  /** The quests somebody has to do with, in the order of the table. */
  of(who: Speaker, role: 'giver' | 'ender', state: QuestState): QuestDef[] { return this.table.filter((q) => q[role] === who && this.state[q.id] === state); }
  /** Whether somebody has a quest to give or to end. */
  calls(who: Speaker): boolean { return this.of(who, 'giver', 'open').length > 0 || this.of(who, 'ender', 'ready').length > 0; }

  /** Its conversation has been heard to the end: what was open begins, what was ready is done. */
  turn(id: QuestId): void {
    if (this.state[id] === 'open') this.set(id, 'active');
    else if (this.state[id] === 'ready') {
      this.set(id, 'done');
      for (const q of this.table) if (q.after === id && q.made) this.set(q.id, 'open');
      this.follow();
    }
  }

  /** So much more of what an active quest asks for. */
  add(id: QuestId, n = 1): void { this.reach(id, this.counts[id] + n); }
  /** What an active quest asks for stands at so much now. */
  reach(id: QuestId, n: number): void {
    const { goal } = this.def(id), to = Math.min(goal, n);
    if (this.state[id] !== 'active' || to === this.counts[id]) return;
    // Fewer ants than before are no progress.
    if (to > this.counts[id]) this.changes++;
    this.counts[id] = to;
    if (to >= goal) this.set(id, 'ready');
  }

  hasClimbed(blade: number): boolean { return this.climbed[blade]; }
  /** @returns whether that blade of S2 was new */
  climb(blade: number): boolean {
    if (this.state.S2 !== 'active' || this.climbed[blade]) return false;
    this.climbed[blade] = true;
    this.reach('S2', trues(this.climbed));
    return true;
  }

  /** The tick that keeps Nettle at her place is dead. */
  killGuard(): void { if (!this.s1TickDead) { this.s1TickDead = true; this.changes++; } }
  /** Nettle waits for somebody to free her, and nothing hinders it any more. */
  get frees(): boolean { return this.state.S1 === 'active' && this.s1Step === 'searching' && this.s1TickDead; }
  /** The next step of S1: she is freed, she is home. */
  bring(step: 'freed' | 'home'): void {
    if (this.state.S1 !== 'active' || S1_STEPS.indexOf(step) !== S1_STEPS.indexOf(this.s1Step) + 1) return;
    this.s1Step = step; this.changes++;
    if (step === 'home') this.reach('S1', 1);
  }

  /** Tracks the next quest that is open, active or ready. */
  next(): void {
    const live = this.table.filter((q) => LIVE.includes(this.state[q.id])), at = live.findIndex((q) => q.id === this.tracked);
    this.tracked = live.length ? live[(at + 1) % live.length].id : null;
  }

  private set(id: QuestId, state: QuestState): void {
    this.state[id] = state;
    this.news.push({ id, state }); this.changes++;
    if (state === 'ready' || (state === 'open' && this.def(id).main)) this.tracked = id;
  }

  /** Something to track, if what was tracked is over: what can be ended, then the main quest, then the first of the others. */
  private follow(): void {
    if (this.tracked && LIVE.includes(this.state[this.tracked])) return;
    const live = this.table.filter((q) => LIVE.includes(this.state[q.id]));
    this.tracked = (live.find((q) => this.state[q.id] === 'ready') ?? live[0] ?? null)?.id ?? null;
  }

  /** For the fingerprint of the session. */
  get numbers(): number[] { return [...QUEST_IDS.flatMap((id) => [QUEST_STATES.indexOf(this.state[id]), this.counts[id]]), ...this.climbed.map(Number), S1_STEPS.indexOf(this.s1Step), Number(this.s1TickDead)]; }
}
