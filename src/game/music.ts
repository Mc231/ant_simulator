import { Rng } from '../sim/rng';

/** `calm` outside, `home` in the nest, `danger` in a fight. */
export type Mood = 'calm' | 'home' | 'danger';
type Quiet = Exclude<Mood, 'danger'>;

/** One soft tone. All times are those of the sound clock, in seconds. */
export interface Tone {
  mood: Mood;
  at: number; length: number;
  /** Seconds until it is loudest, and how long it stays so before it dies away. */
  rise: number; hold: number;
  /** In half tones; 69 is 440 Hz. */
  note: number;
  /** 0 to 1, and -1 left to 1 right. */
  level: number; pan: number;
}
type Range = readonly [least: number, most: number];

/** Music plays for so long, then rests for so long. The first part begins a little after the first sound. */
export const PLAYS: Range = [60, 90], RESTS: Range = [60, 150], FIRST = 2;
/** How often the shell asks for tones, and how far ahead. After a longer gap than `GAP` what was missed is left out. */
export const EVERY = 0.1, AHEAD = 0.3, GAP = 1;
/** Seconds in which a mood takes the place of another one. Danger is there at once, but swells enough not to startle. */
export const CHANGE: Record<Mood, number> = { calm: 4, home: 4, danger: 1 };

/** Below this note, two that lie less than three half tones apart sound rough. */
const LOW = 60;
export const rough = (a: number, b: number): boolean => a !== b && Math.abs(a - b) < 3 && Math.min(a, b) < LOW;

interface Style {
  /** Low, wide chords, and the notes that the single tones are taken from: all of one pentatonic scale. */
  chords: readonly (readonly number[])[]; notes: readonly number[];
  /** Seconds from chord to chord. */
  holds: Range;
  /** Tones in a phrase, seconds from one to the next, and between phrases. */
  phrase: Range; gap: Range; pause: Range;
  length: Range; rise: number;
  level: Range; chord: number;
}
/** Outside C D E G A, in the nest F G A C D, lower and slower: there the hum of the many ants lies on F and C. */
export const STYLES: Record<Quiet, Style> = {
  calm: { chords: [[48, 55, 64], [45, 52, 60], [52, 55, 60], [43, 55, 62], [45, 57, 64]], notes: [60, 62, 64, 67, 69, 72, 74, 76, 79], holds: [9, 14], phrase: [3, 6], gap: [1.2, 2.8], pause: [5, 9], length: [3.5, 5], rise: 0.12, level: [0.14, 0.2], chord: 0.075 },
  home: { chords: [[41, 48, 57], [45, 53, 60], [41, 50, 57], [45, 50, 57], [48, 53, 60]], notes: [57, 60, 62, 65, 67, 69, 72], holds: [12, 18], phrase: [2, 5], gap: [1.9, 3.8], pause: [6, 11], length: [4.5, 6.5], rise: 0.2, level: [0.13, 0.18], chord: 0.09 },
};
/** How long a chord still sounds under the next one, and how slowly it comes. */
const UNDER = 3, SWELL = 2.5;
/** The low pulse: its notes, how many of one in a row, and seconds from one to the next. */
export const PULSE = { notes: [45, 43, 48], row: [5, 9] as Range, every: 1.2, length: 1.15, rise: 0.09, level: [0.32, 0.4] as Range };

const between = (rng: Rng, [a, b]: Range) => a + (b - a) * rng.next();
const whole = (rng: Rng, [a, b]: Range) => a + Math.floor((b - a + 1) * rng.next());
const pick = <T>(rng: Rng, all: readonly T[]): T => all[Math.floor(all.length * rng.next())];

/** All tones of one playing part in one mood, in the order in which they begin. The last chord ends with the part. */
function compose(rng: Rng, mood: Quiet, from: number, until: number): Tone[] {
  const s = STYLES[mood], tones: Tone[] = [];
  let chord: readonly number[] = [];
  for (let at = from; at < until;) {
    let next = at + between(rng, s.holds);
    if (until - next < s.holds[0]) next = until;
    const last = chord, end = Math.min(until, next + UNDER);
    chord = pick(rng, s.chords.filter((c) => c !== last && !c.some((a) => last.some((b) => rough(a, b)))));
    chord.forEach((note, i) => {
      // One after the other, so that the chord opens.
      const start = at + i * between(rng, [0.1, 0.5]), length = end - start;
      tones.push({ mood, at: start, length, rise: SWELL, hold: length * 0.6, note, level: s.chord * (i ? 0.85 : 1), pan: [0, -0.3, 0.3][i] });
    });
    at = next;
  }
  const chords = tones.slice();
  let step = Math.floor(s.notes.length / 2);
  for (let at = from + between(rng, [1.5, 4]); ;) {
    for (let n = whole(rng, s.phrase); n > 0; n--) {
      const length = between(rng, s.length), level = between(rng, s.level), pan = between(rng, [-0.35, 0.35]);
      if (at + length > until) return tones.sort((a, b) => a.at - b.at);
      // Never beside a note of the chords under it.
      const under = chords.filter((c) => c.at < at + length && c.at + c.length > at);
      const fits = s.notes.map((_, i) => i).filter((i) => i !== step && under.every((c) => c.note === s.notes[i] || Math.abs(c.note - s.notes[i]) > 2));
      const near = fits.filter((i) => Math.abs(i - step) < 3);
      if (fits.length) { step = pick(rng, near.length ? near : fits); tones.push({ mood, at, length, rise: s.rise, hold: 0, note: s.notes[step], level, pan }); }
      at += between(rng, n > 1 ? s.gap : s.pause);
    }
  }
}

/** One stretch of the plan. */
interface Part { from: number; until: number; scores: Record<Quiet, Tone[]> }

/**
 * Quiet music without an end or a loop, made by rule from a seed. When it plays and rests, and every tone of it, lies fixed
 * by the seed; the mood only says which of it is heard.
 */
export class Music {
  /** Said by the last `until`: danger has begun, and tones given before that have not begun yet are not to be played. */
  drops = false;
  private readonly tones: Tone[] = [];
  private readonly plan: Rng;
  private readonly pulses: Rng;
  private part: Part;
  private last = 0;
  private mood: Mood = 'calm';
  private beat = 0;
  private note = PULSE.notes[0];
  private row = 0;

  constructor(seed: number) { this.plan = new Rng(seed ^ 0x3a51c); this.pulses = new Rng(seed ^ 0xda9e); this.part = this.following(FIRST); }

  private following(from: number): Part {
    const until = from + between(this.plan, PLAYS), own = () => new Rng(Math.floor(this.plan.next() * 2 ** 32));
    return { from, until, scores: { calm: compose(own(), 'calm', from, until), home: compose(own(), 'home', from, until) } };
  }

  /** The tones that begin before the sound time `t` and were not given yet. The list is filled anew by the next call. */
  until(t: number, mood: Mood): readonly Tone[] {
    const { tones } = this;
    tones.length = 0; this.drops = false;
    if (t <= this.last) return tones;
    const from = t - this.last > GAP ? t - AHEAD : this.last;
    this.drops = mood === 'danger' && this.mood !== 'danger';
    this.last = t; this.mood = mood;
    while (this.part.until <= from) this.part = this.following(this.part.until + between(this.plan, RESTS));
    if (mood === 'danger') this.pulse(from, t);
    else for (const tone of this.part.scores[mood]) if (tone.at >= from && tone.at < t) tones.push(tone);
    return tones;
  }

  private pulse(from: number, t: number): void {
    const { pulses: rng } = this;
    for (this.beat = Math.max(this.beat, from); this.beat < t; this.beat += PULSE.every) {
      if (this.row-- <= 0) { this.row = whole(rng, PULSE.row) - 1; this.note = pick(rng, PULSE.notes.filter((n) => n !== this.note)); }
      this.tones.push({ mood: 'danger', at: this.beat, length: PULSE.length, rise: PULSE.rise, hold: 0, note: this.note, level: between(rng, PULSE.level), pan: 0 });
    }
  }
}
