import { GROWS, MOST as MOST_ANTS } from '../sim/brood';
import { DT, HALF, LAYOUT, type FoodKind } from '../sim/config';
import { LOADS } from '../sim/dig';
import { MOST_LOOSE } from '../sim/food';
import { KINDS, pileOf, PILE } from '../sim/store';
import { QUEST_IDS, QUEST_STATES, type QuestState } from './quest-data';
import { BLADES, freshQuests, Quests, repairQuests, S1_STEPS, type QuestRecord, type S1Step } from './quests';
import type { Session } from './session';

/** What is kept of a colony (chapter-1 §9.2). Later parts of the game add their fields here with a default for older saves. */
export interface SaveData extends QuestRecord {
  seed: number;
  /** Seconds played, since the last progress, and the longest time without any. */
  playS: number; gapS: number; longestGapS: number;
  /** Counts, and the kinds that lie on the visible pile in their order. */
  store: Record<FoodKind, number> & { pile: FoodKind[] };
  nestmates: number;
  /** Whole seconds, oldest first. */
  brood: { age: number }[];
  /** Seconds since the queen last laid, or that the safety net has waited. */
  eggTimer: number; energy: number; health: number;
  sources: Record<string, { left: number; empty: number }>;
  /** Food on the ground and on the floors of the nest, oldest first. */
  loose: { kind: FoodKind; x: number; y: number; z: number }[];
  /** What nestmates were carrying, each at its place, and the player. It is not lying anywhere, so the limit of loose pieces does not touch it. */
  carried: { kind: FoodKind; x: number; z: number }[]; load: FoodKind | null;
  /** `deaths` counts nestmates and ants of the player. */
  counters: { births: number; deaths: number; playerDeliveries: number; nestmateDeliveries: number; ticksKilled: number; ticksKilledWithHelp: number; /** The page at the end of the chapter was shown. */ chapterSeen: boolean };
  /** Figures from the moment in which the chapter was done, or null before it. */
  end: End | null;
}
/** What `ant.chapter` tells of a colony (§9.3). */
export interface End { playS: number; longestGapS: number; sideDone: number; births: number; deaths: number }

export const SAVE_KEY = 'ant.save', CHAPTER_KEY = 'ant.chapter', BROKEN_KEYS = ['ant.save.broken', 'ant.save.broken2'] as const;
/** No place in the world is so high or deep; a piece without a height lies above ground. */
const HIGH = 1000;
const VERSION = 1, LONG = 1e7, EMPTY = 3600, MOST = 2 ** 53 - 1, PLACES = 4, MORE_PLACES = 6;
/** The limit counts the player, who lives in every save. */
const MATES = MOST_ANTS - 1;

type Fields = Record<string, unknown>;
const isObject = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
const fields = (v: unknown): Fields => (isObject(v) ? v : {});
const isNumber = (v: unknown): v is number => typeof v === 'number' && !Number.isNaN(v);
/** Brought into the range; what is no number gets the default. */
const real = (v: unknown, lo: number, hi: number, or: number) => (isNumber(v) ? Math.min(hi, Math.max(lo, v)) : or);
const whole = (v: unknown, lo: number, hi: number, or: number) => Math.floor(real(v, lo, hi, or));

/**
 * Quests of whatever was read. A save from before there were quests has no field for them, and its queen laid from the start:
 * a colony that has raised young or lived on what was brought in has done what M1 asks for, and she goes on laying.
 */
function questsOf(v: Fields, grown: boolean): QuestRecord {
  const fresh = freshQuests(), states = fields(v.quests), s2 = Array.isArray(v.s2) ? v.s2 : [];
  if (!isObject(v.quests) && grown) return repairQuests({ ...fresh, quests: { ...fresh.quests, M1: 'done' } });
  const quests = Object.fromEntries(QUEST_IDS.map((id) => [id, QUEST_STATES.includes(states[id] as QuestState) ? states[id] : fresh.quests[id]])) as QuestRecord['quests'];
  return repairQuests({ quests, m1Units: whole(v.m1Units, 0, 5, 0), loads: whole(v.loads, 0, LOADS, 0), s2: Array.from({ length: BLADES }, (_, i) => s2[i] === true),
    s1Step: S1_STEPS.includes(v.s1Step as S1Step) ? (v.s1Step as S1Step) : fresh.s1Step, s1TickDead: v.s1TickDead === true });
}

/** Makes valid data of whatever was read. @returns null if nothing can be made of it */
export function repair(v: unknown): SaveData | null {
  if (!isObject(v) || !isNumber(v.nestmates)) return null;
  const nestmates = whole(v.nestmates, 0, MATES, 0), gapS = real(v.gapS, 0, LONG, 0);
  const store = fields(v.store), counts = { fruit: whole(store.fruit, 0, MOST, 0), seed: whole(store.seed, 0, MOST, 0), meat: whole(store.meat, 0, MOST, 0) };
  const pile = (Array.isArray(store.pile) ? store.pile : []).slice(0, PILE).filter((k): k is FoodKind => KINDS.includes(k as FoodKind));
  const ages = (Array.isArray(v.brood) ? v.brood : []).map((y: unknown) => fields(y).age).filter(isNumber).map((a) => whole(a, 0, GROWS, 0)).sort((a, b) => b - a);
  const pieces = (l: unknown) => (Array.isArray(l) ? l : []).map(fields).filter((p) => KINDS.includes(p.kind as FoodKind) && isNumber(p.x) && isNumber(p.z)), loose = pieces(v.loose).slice(-MOST_LOOSE);
  const sources = fields(v.sources), counters = fields(v.counters), n = (k: string) => whole(counters[k], 0, MOST, 0);
  const quests = questsOf(v, ages.length > 0 || n('births') > 0 || n('playerDeliveries') + n('nestmateDeliveries') >= 5), places = PLACES + (quests.quests.M2 === 'done' ? MORE_PLACES : 0);
  const longestGapS = Math.max(gapS, real(v.longestGapS, 0, LONG, 0)), playS = real(v.playS, 0, LONG, 0), end = fields(v.end), sides = new Quests(quests).sideDone;
  return {
    ...quests,
    seed: whole(v.seed, 0, 2 ** 32 - 1, 1),
    playS, gapS, longestGapS,
    store: { ...counts, pile: pileOf(counts, pile) },
    nestmates,
    brood: ages.slice(0, Math.min(places, MATES - nestmates)).map((age) => ({ age })),
    eggTimer: real(v.eggTimer, 0, 30, 0), energy: real(v.energy, 0, 100, 100), health: real(v.health, 20, 100, 100),
    sources: Object.fromEntries(LAYOUT.sources.map(({ id, units }) => {
      const s = fields(sources[id]), left = whole(s.left, 0, units, units);
      return [id, { left, empty: left ? 0 : whole(s.empty, 0, EMPTY, 0) }];
    })),
    loose: loose.map((l) => ({ kind: l.kind as FoodKind, x: real(l.x, -HALF, HALF, 0), y: real(l.y, -HIGH, HIGH, HIGH), z: real(l.z, -HALF, HALF, 0) })),
    // Nobody carries more than one piece.
    carried: pieces(v.carried).slice(0, nestmates).map((l) => ({ kind: l.kind as FoodKind, x: real(l.x, -HALF, HALF, 0), z: real(l.z, -HALF, HALF, 0) })), load: KINDS.includes(v.load as FoodKind) ? (v.load as FoodKind) : null,
    counters: { births: n('births'), deaths: n('deaths'), playerDeliveries: n('playerDeliveries'), nestmateDeliveries: n('nestmateDeliveries'), ticksKilled: n('ticksKilled'), ticksKilledWithHelp: n('ticksKilledWithHelp'), chapterSeen: quests.quests.M4 === 'done' && counters.chapterSeen === true },
    // Without figures of its own the present ones count, from now on.
    end: quests.quests.M4 !== 'done' ? null : { playS: real(end.playS, 0, LONG, playS), longestGapS: real(end.longestGapS, 0, LONG, longestGapS), sideDone: whole(end.sideDone, 0, sides, sides), births: whole(end.births, 0, MOST, n('births')), deaths: whole(end.deaths, 0, MOST, n('deaths')) },
  };
}

/** What is to be kept of a running game. */
export function snapshot(run: Session): SaveData {
  const { store, colony, brood, enemy } = run;
  return repair({
    ...run.quests.record,
    seed: run.seed, playS: run.seconds, gapS: run.gap * DT, longestGapS: run.longestGap * DT,
    store: { fruit: store.count('fruit'), seed: store.count('seed'), meat: store.count('meat'), pile: store.shown },
    nestmates: colony.alive, brood: brood.ages.map((age) => ({ age })), eggTimer: brood.timer(run.ants), energy: run.energy.value, health: run.health.value,
    sources: Object.fromEntries(run.food.sources.map((s) => [s.id, { left: s.left, empty: s.empty }])),
    loose: run.food.loose.map(({ kind, x, y, z }) => ({ kind, x, y, z })),
    // Soil is no food and left out: it is in the wall of room D again.
    carried: colony.ants.filter((a) => a.carrying).map(({ carrying: kind, x, z }) => ({ kind, x, z })), load: run.mandibles.carrying,
    counters: { births: run.births, deaths: run.lost, playerDeliveries: run.playerDeliveries, nestmateDeliveries: colony.deliveries, ticksKilled: enemy.killed, ticksKilledWithHelp: enemy.killedWithHelp, chapterSeen: run.chapterSeen },
    end: run.end,
  } satisfies { [K in keyof SaveData]: unknown })!;
}

export type Reading = { kind: 'none' } | { kind: 'colony'; data: SaveData }
  /** Not readable. `kept`: a copy of it exists, so that it may be replaced. */
  | { kind: 'broken'; kept: boolean };
type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The one saved colony. Another window of the browser may write to the same shelf: what it has put there is neither replaced nor deleted before the player knows of it. */
export class SaveBook {
  /** What is there must not be replaced: it could not be read, and no copy could be made. */
  private guarded = false;
  /** The text that was last read or written here, or that the player agreed to lose; null if there was none. */
  private known: string | null = null;

  /** @param shelf null if there is no storage */
  constructor(private readonly shelf: Shelf | null) {}

  /** What lies there now; undefined if the browser does not tell. */
  private get there(): string | null | undefined { try { return this.shelf?.getItem(SAVE_KEY) ?? null; } catch { return undefined; } }

  /** Another window has put a save there since the last look. An empty place is no change that matters: nothing can be lost there. */
  get changed(): boolean { const { there } = this; return typeof there === 'string' && there !== this.known; }

  read(): Reading {
    const text = this.there ?? null;
    this.guarded = false; this.known = text;
    if (text === null) return { kind: 'none' };
    try {
      const v: unknown = JSON.parse(text), data = isObject(v) && v.version === VERSION ? repair(v.data) : null;
      if (data) return { kind: 'colony', data };
    } catch { /* no JSON */ }
    this.guarded = !this.copy(text);
    return { kind: 'broken', kept: !this.guarded };
  }

  /** The second copy may be replaced, the first never. The same text is not copied twice. */
  private copy(text: string): boolean {
    try {
      const [first, second] = BROKEN_KEYS, there = this.shelf!.getItem(first);
      if (there === text) return true;
      const key = there === null ? first : second;
      this.shelf!.setItem(key, text);
      return this.shelf!.getItem(key) === text;
    } catch { return false; }
  }

  /** The player agreed to lose what lies there now, whoever has put it there and whether it can be read or not. */
  giveUp(): void { this.guarded = false; this.known = this.there ?? null; }

  /** @returns whether it is written; otherwise the old save is as it was, and `changed` tells whether it is that of another window */
  write(data: SaveData): boolean {
    // Where nobody can look, somebody else's save may lie.
    if (!this.shelf || this.guarded || this.there === undefined || this.changed) return false;
    const text = JSON.stringify({ version: VERSION, data });
    try { this.shelf.setItem(SAVE_KEY, text); } catch { return false; }
    // Some browsers say nothing when they do not keep it.
    if (this.there !== text) return false;
    this.known = text;
    // Only a copy for reading; the next save makes up for one that fails.
    const { playS, longestGapS, counters: { births, deaths } } = data, figures = data.end ?? { playS, longestGapS, sideDone: new Quests(data).sideDone, births, deaths };
    try { this.shelf.setItem(CHAPTER_KEY, JSON.stringify({ version: VERSION, data: { chapterDone: !!data.end, ...figures } })); } catch { /* see above */ }
    return true;
  }

  /** The colony has died out. @returns whether it is gone; false when it may still be there, and `changed` tells whether what is there is the save of another window */
  clear(): boolean {
    if (this.changed) return false;
    // Without a look nothing is deleted. Whoever never found a save has none to lose.
    if (this.there === undefined) return this.known === null;
    try { this.shelf?.removeItem(SAVE_KEY); } catch { /* it may still be there */ }
    if (this.there !== null) return false;
    this.known = null;
    return true;
  }
}

/** Ticks between two saves when nothing happens. */
const EVERY = Math.round(30 / DT);

/** Decides when a running game is saved. */
export class Autosave {
  private last: number;
  private known: number;
  private due = false;

  constructor(private readonly book: Pick<SaveBook, 'write'>, private readonly run: Session) { this.last = run.ticks; this.known = this.turns; }

  private get turns(): number { return this.run.births + this.run.lost + this.run.quests.changes + Number(this.run.chapterSeen); }

  /** After every tick. @returns whether it could be saved, or null if it was not the time for it */
  step(): boolean | null {
    const { run } = this;
    // What the fight has changed is saved as soon as it is over.
    if (this.turns !== this.known || run.battle !== 'none') this.due = true;
    return this.due || run.ticks - this.last >= EVERY ? this.now() : null;
  }

  /** Saves at once, where that is allowed: when the page is hidden, or play is left. */
  now(): boolean | null {
    const { run } = this;
    // The page at the end of the chapter is answered without a tick.
    if (!run.savable || (run.ticks === this.last && !this.due && this.turns === this.known)) return null;
    this.last = run.ticks; this.known = this.turns; this.due = false;
    return this.book.write(snapshot(run));
  }
}
