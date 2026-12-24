import { DT } from '../sim/config';
import type { Footing, Touch } from '../sim/gait';
import { isOut } from '../sim/nestmates';
import { Rng } from '../sim/rng';
import type { TickState } from '../sim/tick';
import type { Vec3 } from '../sim/vec';
import type { Speaker } from './lines';
import type { Mood } from './music';
import type { GameEvent, Heard } from './session';

/** Every sound that is made for a moment. */
export const CUES = ['step', 'bite', 'pickup', 'drop', 'eat', 'deliver', 'nestmate-deliver', 'spray', 'strike', 'clank', 'alarm', 'attached', 'shaken', 'tick-dead',
  'heart', 'die', 'takeover', 'ended', 'tick-near', 'ant-near', 'born', 'quest-new', 'quest-done', 'talk', 'soil',
  'boss-breath', 'boss-wakes', 'boss-hiss', 'boss-creak', 'boss-thud', 'boss-strike', 'boss-caught', 'boss-shake', 'boss-dead', 'march'] as const;
export type CueId = (typeof CUES)[number];

/** One sound to be made now. */
export interface Cue {
  id: CueId;
  /** 1 is as loud as this sound is meant to be. */
  level: number;
  /** -1 left to 1 right. */
  pan: number;
  /** Factor on all its frequencies. */
  pitch: number;
  ground?: Footing;
  /** Names a lasting sound that may be ended, see `Cues.over`. */
  key?: string;
}

/** What is heard of the game in one step. `cues` only reads it. */
export interface Snapshot {
  position: Vec3; health: number; inside: boolean;
  /** Below the soil. */
  depth: number;
  dying: boolean; ended: boolean;
  /** The right side of the view. */
  right: Vec3;
  ants: number;
  /** How strongly scent is shown, 0 to 1. */
  scent: number;
  nestmates: readonly { state: string; x: number; z: number }[];
  /** Nettle, who is none of them. */
  nettle: { away: boolean; inside: boolean; who: { position: Vec3; speed: number } };
  /** Height of the ground that nestmates walk on. */
  soil(x: number, z: number): number;
  enemies: readonly { id: number; state: TickState; position: Vec3 }[];
  heard: readonly Heard[];
  /** A boss fight is on. */
  battle: boolean;
}

/** Where the player is outside the rules. */
export interface Where {
  /** A page is open. */
  page: boolean;
  /** The tab cannot be seen. */
  hidden: boolean;
  dying: boolean; ended: boolean;
  /** A game has begun; before that, only the first menu is there. */
  session: boolean;
}
/** How loud everything is meant to be: 0 to 1 each, before volume and mute. */
export interface Scene {
  effects: number; beds: number; music: number;
  /** For the sounds in `PAST`, which dying does not make quieter. */
  signals: number;
  /** How long the change to these four takes, in seconds. */
  seconds: number;
  /** The beds themselves. */
  forest: number; nest: number; scent: number;
  /** What the music is like. */
  mood: Mood;
  /** How much the nest dulls the effects and echoes: 0 at the entrance to 1. */
  deep: number;
}

/** They are heard in full while everything else fades. */
export const PAST: ReadonlySet<CueId> = new Set<CueId>(['die', 'takeover', 'ended']);

/** How an event is heard. */
interface Sound { id: CueId; level?: number; pitch?: number; varies?: true; /** Seconds that must pass until it is heard again. */ rests?: number; /** How far away it is half as loud; without it `NEAR`. */ carries?: number }
/** Events that make no sound, each because another signal of the same moment tells it. */
const NONE = null;
/** How far away sounds are half as loud: those of ants and ticks, of the boss, a march and whoever speaks, and the breath that warns of it. */
export const NEAR = 2;
const BIG = 10, BREATHES = 12;
/** Sounds of the events (sound.md §4.2). */
export const EVENTS: Record<GameEvent, Sound | null> = {
  bite: { id: 'bite', varies: true }, pickup: { id: 'pickup' }, drop: { id: 'drop' }, eat: { id: 'eat' },
  deliver: { id: 'deliver' }, 'nestmate-deliver': { id: 'nestmate-deliver', level: 0.25, rests: 2 },
  spray: { id: 'spray' }, strike: { id: 'strike', varies: true }, clank: { id: 'clank', varies: true },
  alarm: { id: 'alarm' }, attached: { id: 'attached' }, shaken: { id: 'shaken' }, 'tick-dead': { id: 'tick-dead' },
  die: { id: 'die' }, takeover: { id: 'takeover' }, ended: { id: 'ended' },
  born: { id: 'born', rests: 1 }, 'quest-new': { id: 'quest-new' }, 'quest-done': { id: 'quest-done' }, talk: { id: 'talk', carries: BIG },
  dig: { id: 'soil' }, dump: { id: 'soil' }, grown: { id: 'soil', pitch: 0.7 }, help: { id: 'alarm', level: 0.5 },
  waits: { id: 'talk', pitch: 0.9 }, comes: { id: 'talk', pitch: 1.1 }, 'nettle-back': { id: 'talk' },
  'nettle-bite': { id: 'strike', level: 0.6, varies: true }, 'nettle-down': { id: 'shaken', level: 0.6 },
  // Longshadow is as large as a house: what it does is heard all over the fight.
  breath: { id: 'boss-breath', carries: BREATHES }, march: { id: 'march', carries: BIG }, 'march-late': NONE, 'march-over': { id: 'talk', pitch: 0.78 }, rally: { id: 'alarm', pitch: 0.9 }, 'bark-down': { id: 'shaken', level: 0.8, pitch: 0.8 }, 'boss-lost': NONE,
  'boss-wakes': { id: 'boss-wakes', carries: BIG }, 'boss-lifts': { id: 'boss-hiss', carries: BIG }, 'boss-strikes': { id: 'boss-strike', carries: BIG }, 'boss-crouches': { id: 'boss-creak', carries: BIG }, 'boss-leaps': { id: 'boss-strike', level: 0.5, pitch: 0.7, carries: BIG }, 'boss-lands': { id: 'boss-thud', carries: BIG },
  'boss-held': { id: 'boss-caught', carries: BIG }, 'boss-shakes': { id: 'boss-shake', carries: BIG }, 'boss-throws': { id: 'boss-strike', level: 0.7, pitch: 1.2, carries: BIG }, 'boss-blind': { id: 'boss-hiss', level: 0.7, pitch: 1.25, carries: BIG }, 'boss-dead': { id: 'boss-dead', carries: BIG },
  'boss-hurt': { id: 'strike', varies: true }, 'boss-pressed': { id: 'clank', varies: true },
  laid: NONE, freed: NONE,
};
/** How high each character's antennae tap. */
export const TAPS: Record<Speaker, number> = { orsa: 0.6, bark: 0.78, nettle: 1.15, tilly: 1.45 };

/** Pitch and level of repeated sounds vary by so much. */
export const PITCH = 0.12, LEVEL = 0.2;
/** Shortest time between two steps of the player: the feet of a run land 20.5 times a second. */
export const STEP = 1 / 21;
export const LOW_HEALTH = 30, BEAT = 0.5;
/** Ticks: from how near they are heard, where they are lost again, how often, how many. */
export const TICK = { near: 6, lost: 6.5, every: 1.2, most: 2 };
export const ANT = { near: 4, every: 0.18, most: 4 };
/** An ant that is this far from where it was one step ago was put there. */
const LEAP = 0.6, STILL = 1e-4;
/** How deep the nest begins to sound like one in full, and how many ants make it loudest. */
const DEEP = 3, MANY = 40, ALONE = 0.4;
const PAGE = 0.3, DYING = 0.2;
/** When the last fade begins, after `ended`. */
export const LAST = 3;

const lives = (state: TickState) => state !== 'attached' && state !== 'dead';
/** What a tick does that comes for somebody nearby or is fought with. */
const fights = (state: TickState) => state === 'dropping' || state === 'crawling' || state === 'flipped';
/** Events of a fight, whoever is in it. Biting food is none. */
const BLOWS: ReadonlySet<GameEvent> = new Set<GameEvent>(['strike', 'clank', 'spray', 'attached', 'nettle-bite', 'boss-wakes', 'boss-lifts', 'boss-strikes', 'boss-crouches', 'boss-lands', 'boss-held', 'boss-hurt', 'boss-pressed']);
/** How long danger outlasts its last cause. */
export const CALMS = 5;
/** How loud something is at a distance. */
export const fades = (d: number, carries = NEAR): number => 1 / (1 + (d / carries) ** 2);
const keyOf = (id: number) => `tick-near:${id}`;

/**
 * What can be heard, worked out from what happens. One belongs to each session. It has random numbers of its own and
 * changes nothing, so that the game is the same with and without it. All results are filled anew by the next call.
 */
export class Cues {
  /** Keys of the sounds that end after the last `step`. */
  readonly over: string[] = [];
  private readonly cues: Cue[] = [];
  private readonly rng: Rng;
  /** Of its own, so that the number of frames changes no other sound. */
  private readonly feetRng: Rng;
  private clock = 0;
  private readonly rested = new Map<GameEvent, number>();
  private readonly once = new Set<GameEvent>();
  private stride = 0;
  private beat = 0;
  /** Ticks that are heard: seconds until the next scrape. */
  private readonly ticks = new Map<number, number>();
  /** Nestmates, with Nettle after the last: where they were, and seconds until the next step is heard. */
  private readonly was: { x: number; z: number; wait: number }[] = [];
  private readonly nearest: { i: number; d: number; at: Vec3 }[] = [];
  private sinceEnd = 0;
  private readonly now: Scene = { effects: 0, signals: 0, beds: 0, music: 0, seconds: 0.5, forest: 1, nest: 0, scent: 0, deep: 0, mood: 'calm' };
  private readonly beds: Pick<Scene, 'forest' | 'nest' | 'scent' | 'deep' | 'mood'> = { forest: 1, nest: 0, scent: 0, deep: 0, mood: 'calm' };
  /** When danger is over. */
  private calms = 0;
  private state = '';

  constructor(seed: number) { this.rng = new Rng(seed ^ 0x50a0d); this.feetRng = new Rng(seed ^ 0xfee7); }

  /** Once per step of the simulation, after it. */
  step(s: Snapshot): readonly Cue[] {
    this.cues.length = this.over.length = 0;
    this.clock += DT;
    this.once.clear();
    for (const h of s.heard) this.event(h, s);
    this.heart(s);
    this.enemies(s);
    this.nestmates(s);
    if (s.ended) this.sinceEnd += DT;
    const { beds } = this;
    beds.deep = Math.min(1, Math.max(0, s.depth / DEEP));
    beds.forest = 1 - beds.deep;
    beds.nest = beds.deep * (ALONE + (1 - ALONE) * Math.min(1, Math.max(0, (s.ants - 1) / (MANY - 1))));
    beds.scent = s.scent;
    if (this.threatened(s)) this.calms = this.clock + CALMS;
    beds.mood = this.clock < this.calms - 1e-6 ? 'danger' : s.inside ? 'home' : 'calm';
    return this.cues;
  }

  /** Whether there is a cause of danger in this step. What has a place counts only near the player. */
  private threatened(s: Snapshot): boolean {
    const near = (p: Vec3) => Math.hypot(p.x - s.position.x, p.y - s.position.y, p.z - s.position.z) <= TICK.near;
    return !!s.battle || s.heard.some((h) => BLOWS.has(h.id) && (!h.at || near(h.at))) || s.enemies.some((t) => t.state === 'attached' || (fights(t.state) && near(t.position)));
  }

  private event(h: Heard, s: Snapshot): void {
    const sound = EVENTS[h.id];
    if (!sound || (h.id.startsWith('quest') && this.once.has(h.id))) return;
    this.once.add(h.id);
    if (sound.rests) {
      if (this.clock < (this.rested.get(h.id) ?? 0) - 1e-6) return;
      this.rested.set(h.id, this.clock + sound.rests);
    }
    this.sound(this.rng, sound.id, s, h.at, sound.level ?? 1, (sound.pitch ?? 1) * (h.who && sound.id === 'talk' ? TAPS[h.who] : 1), sound.varies, sound.carries);
  }

  /** Adds a cue, with its place in the view if it has one. */
  private sound(rng: Rng, id: CueId, s: Snapshot | null, at: Vec3 | undefined, level: number, pitch: number, varies = false, carries = NEAR): Cue {
    let pan = 0;
    if (at && s) {
      const x = at.x - s.position.x, y = at.y - s.position.y, z = at.z - s.position.z, d = Math.hypot(x, y, z);
      level *= fades(d, carries);
      if (d > 1e-6) pan = Math.max(-1, Math.min(1, (x * s.right.x + y * s.right.y + z * s.right.z) / d));
    }
    if (varies) { pitch *= 1 + PITCH * (2 * rng.next() - 1); level *= 1 + LEVEL * (2 * rng.next() - 1); }
    const cue: Cue = { id, level, pan, pitch };
    if (s) this.cues.push(cue);
    return cue;
  }

  private heart(s: Snapshot): void {
    if (s.health >= LOW_HEALTH || s.health <= 0 || s.dying || s.ended) { this.beat = 0; return; }
    this.beat -= DT;
    if (this.beat > 1e-6) return;
    this.beat = BEAT;
    this.sound(this.rng, 'heart', s, undefined, 0.3 + 0.7 * (1 - s.health / LOW_HEALTH), 1);
  }

  /** The nearest ticks that do not sit on the player. */
  private enemies(s: Snapshot): void {
    const { ticks, nearest } = this;
    nearest.length = 0;
    for (const t of s.enemies) {
      const d = lives(t.state) ? Math.hypot(t.position.x - s.position.x, t.position.y - s.position.y, t.position.z - s.position.z) : Infinity;
      if (d <= TICK.near) this.keep(t.id, d, t.position, TICK.most);
      else if (d > TICK.lost) this.lose(t.id);
    }
    for (const [id, wait] of ticks) if (s.enemies.some((t) => t.id === id)) ticks.set(id, Math.max(0, wait - DT)); else this.lose(id);
    for (const { i, at } of nearest) {
      if ((ticks.get(i) ?? 0) > 1e-6) continue;
      ticks.set(i, TICK.every);
      this.sound(this.rng, 'tick-near', s, at, 1, 1).key = keyOf(i);
    }
  }
  private lose(id: number): void { if (this.ticks.delete(id)) this.over.push(keyOf(id)); }

  /** Keeps the nearest few, in order; of two at the same distance, the first. */
  private keep(i: number, d: number, at: Vec3, most: number): void {
    const { nearest } = this;
    let k = nearest.length;
    while (k > 0 && nearest[k - 1].d > d) k--;
    if (k >= most) return;
    nearest.splice(k, 0, { i, d, at });
    if (nearest.length > most) nearest.pop();
  }

  /** Steps of the nearest nestmates. */
  private nestmates(s: Snapshot): void {
    const { nearest, was } = this, { x, y, z } = s.position, { nettle, nestmates } = s;
    nearest.length = 0;
    for (let i = 0; i <= nestmates.length; i++) {
      const hers = i === nestmates.length, a = hers ? nettle.who.position : nestmates[i], w = was[i];
      if (!w) { was.push({ x: a.x, z: a.z, wait: 0 }); continue; }
      const went = Math.hypot(a.x - w.x, a.z - w.z);
      w.x = a.x; w.z = a.z;
      w.wait = Math.max(-DT, w.wait - DT);
      if (s.inside || Math.abs(a.x - x) > ANT.near || Math.abs(a.z - z) > ANT.near) continue;
      if (hers ? nettle.away || nettle.inside || nettle.who.speed < 0.05 : !isOut(nestmates[i].state) || went < STILL || went > LEAP) continue;
      const h = hers ? nettle.who.position.y : s.soil(a.x, a.z), d = Math.hypot(a.x - x, h - y, a.z - z);
      if (d <= ANT.near) this.keep(i, d, { x: a.x, y: h, z: a.z }, ANT.most);
    }
    for (const { i, at } of nearest) if (was[i].wait <= 1e-6) { was[i].wait += ANT.every; this.sound(this.rng, 'ant-near', s, at, 1, 1, true); }
  }

  /** Once per drawn frame. @param touches feet that came down in it @param dt its length in seconds @returns the one sound of them all, or null */
  feet(touches: readonly Touch[], dt: number): Cue | null {
    this.stride = Math.max(this.stride - dt, -STEP);
    if (!touches.length || this.stride > 1e-6) return null;
    this.stride += STEP;
    let ground = touches[0].ground, most = 0;
    for (const { ground: g } of touches) { let n = 0; for (const t of touches) if (t.ground === g) n++; if (n > most) { most = n; ground = g; } }
    const cue = this.sound(this.feetRng, 'step', null, undefined, 1, 1, true);
    cue.ground = ground;
    return cue;
  }

  /** Once per drawn frame, and whenever a page or the tab changes, also while the simulation stands still. It never makes a sound. */
  scene(w: Where): Scene {
    const { now, beds } = this, fading = w.ended && this.sinceEnd >= LAST, dying = w.dying || (w.ended && !fading);
    const stops = w.page || w.hidden || !w.session, state = w.hidden ? 'hidden' : w.page || !w.session ? 'page' : fading ? 'ended' : dying ? 'dying' : 'playing';
    now.effects = stops || fading ? 0 : dying ? DYING : 1;
    now.signals = stops ? 0 : 1;
    now.beds = w.hidden ? 0 : Math.min(w.page || !w.session || fading ? PAGE : 1, dying ? DYING : 1);
    now.music = w.hidden || fading ? 0 : dying ? DYING : 1;
    if (state !== this.state) now.seconds = { hidden: 0.2, page: 0.2, ended: 2, dying: 1, playing: this.state === 'dying' ? 1 : 0.5 }[state];
    this.state = state;
    if (w.session) Object.assign(now, beds); else { now.forest = 1; now.nest = now.scent = now.deep = 0; now.mood = 'calm'; }
    return now;
  }
}
