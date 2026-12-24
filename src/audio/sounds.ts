import type { Footing } from '../sim/gait';
import type { CueId } from '../game/cues';
import type { Kit } from './kit';

/** @param t when it begins @param p factor on its frequencies */
type Make = (k: Kit, out: AudioNode, t: number, p: number) => void;
/** How one sound is made, and after how many seconds it is over. */
export interface Recipe { seconds: number; make: Make }

/** Many small breaks one after the other: dry matter that is crushed or crumbles. */
const grains = (k: Kit, out: AudioNode, t: number, p: number, n: number, over: number, peak: number, low: number, high: number, length = 0.03, at = 0) => {
  for (let i = 0; i < n; i++) k.hiss(out, t, p, { at: at + (i ? (over * (i + k.between(-0.4, 0.4))) / n : 0), length: length * k.between(0.7, 1.4), peak: peak * k.between(0.45, 1), rise: 0.003, from: k.between(low, high), q: 1.2 });
};
/** A soft warm note with a little of its octave. */
const note = (k: Kit, out: AudioNode, t: number, p: number, at: number, from: number, length: number, peak: number, rise = 0.02) => {
  k.tone(out, t, p, { at, length, peak, rise, from, wave: 'triangle' });
  k.tone(out, t, p, { at, length: length * 0.6, peak: peak * 0.2, rise, from: from * 2 });
};
const twoNotes: Make = (k, out, t, p) => { note(k, out, t, p, 0, 392, 0.6, 0.11); note(k, out, t, p, 0.15, 523, 0.8, 0.12); };

/** The player hears them for hours: the softest sounds of all. */
export const STEPS: Record<Footing, Recipe> = {
  soil: { seconds: 0.05, make: (k, out, t, p) => { k.hiss(out, t, p, { length: 0.045, peak: 0.78, rise: 0.005, type: 'lowpass', from: 520, to: 260, q: 0.5 }); } },
  wood: { seconds: 0.05, make: (k, out, t, p) => { k.hiss(out, t, p, { length: 0.028, peak: 0.42, rise: 0.002, from: 1050, q: 1.8 }); k.tone(out, t, p, { length: 0.04, peak: 0.035, rise: 0.003, from: 560, to: 430 }); } },
  grass: { seconds: 0.07, make: (k, out, t, p) => { k.hiss(out, t, p, { length: 0.065, peak: 0.24, rise: 0.014, type: 'lowpass', from: 1500, to: 700, q: 0.4 }); } },
};

export const SOUNDS: Record<Exclude<CueId, 'step'>, Recipe> = {
  bite: { seconds: 0.2, make: (k, out, t, p) => { grains(k, out, t, p, 6, 0.13, 0.42, 700, 1700); k.tone(out, t, p, { length: 0.09, peak: 0.12, from: 190, to: 110 }); } },
  pickup: { seconds: 0.08, make: (k, out, t, p) => { k.tone(out, t, p, { length: 0.07, peak: 0.09, from: 460, to: 330 }); k.hiss(out, t, p, { length: 0.03, peak: 0.12, from: 1000 }); } },
  drop: { seconds: 0.2, make: (k, out, t, p) => { k.tone(out, t, p, { length: 0.18, peak: 0.2, rise: 0.005, from: 170, to: 80 }); k.hiss(out, t, p, { length: 0.09, peak: 0.2, rise: 0.005, type: 'lowpass', from: 420 }); } },
  eat: { seconds: 0.62, make: (k, out, t, p) => { for (const at of [0, 0.19, 0.38]) grains(k, out, t, p, 4, 0.09, 0.6, 600, 1200, 0.035, at); } },
  deliver: { seconds: 0.96, make: twoNotes },
  'nestmate-deliver': { seconds: 0.96, make: twoNotes },
  spray: { seconds: 0.5, make: (k, out, t, p) => { k.hiss(out, t, p, { length: 0.48, peak: 0.2, rise: 0.03, hold: 0.12, from: 2300, to: 1500, q: 0.9 }); } },
  strike: { seconds: 0.18, make: (k, out, t, p) => { k.hiss(out, t, p, { length: 0.09, peak: 0.5, rise: 0.003, from: 1300, to: 450, q: 0.9 }); grains(k, out, t, p, 4, 0.1, 0.3, 350, 700, 0.04, 0.02); k.tone(out, t, p, { length: 0.12, peak: 0.24, rise: 0.003, from: 210, to: 90 }); } },
  clank: { seconds: 0.1, make: (k, out, t, p) => { k.tone(out, t, p, { length: 0.09, peak: 0.12, from: 980, to: 900 }); k.tone(out, t, p, { length: 0.05, peak: 0.07, from: 1630 }); k.hiss(out, t, p, { length: 0.02, peak: 0.35, from: 1700, q: 1.2 }); } },
  // 40 pulses a second for 0.6 s, twice.
  alarm: { seconds: 1.4, make: (k, out, t, p) => { for (const at of [0, 0.75]) { const g = k.rough(out, t + at, 0.6, 40); k.hiss(g, t, p, { at, length: 0.7, peak: 0.75, rise: 0.02, hold: 0.52, from: 1800, q: 1.8 }); k.tone(g, t, p, { at, length: 0.7, peak: 0.12, rise: 0.02, hold: 0.52, from: 780, wave: 'triangle' }); } } },
  attached: { seconds: 0.5, make: (k, out, t, p) => { k.tone(out, t, p, { length: 0.42, peak: 0.27, rise: 0.005, from: 130, to: 52 }); k.tone(out, t, p, { length: 0.16, peak: 0.13, rise: 0.005, from: 270, to: 125, wave: 'triangle' }); k.hiss(out, t, p, { at: 0.02, length: 0.45, peak: 0.26, rise: 0.03, hold: 0.08, from: 1700, to: 800, q: 0.7 }); } },
  shaken: { seconds: 0.5, make: (k, out, t, p) => { k.hiss(k.rough(out, t, 0.48, 31, 0.9), t, p, { length: 0.48, peak: 1.1, rise: 0.02, hold: 0.16, from: 1500, to: 320, q: 1.3 }); } },
  'tick-dead': { seconds: 0.75, make: (k, out, t, p) => { grains(k, out, t, p, 11, 0.55, 1.2, 450, 1400, 0.05); k.tone(out, t, p, { length: 0.3, peak: 0.13, rise: 0.004, from: 150, to: 60 }); } },
  heart: { seconds: 0.24, make: (k, out, t, p) => { k.tone(out, t, p, { length: 0.2, peak: 0.27, rise: 0.012, from: 72, to: 46 }); k.tone(out, t, p, { length: 0.12, peak: 0.11, rise: 0.012, from: 200, to: 120, wave: 'triangle' }); } },
  die: { seconds: 1.5, make: (k, out, t, p) => { k.hiss(out, t, p, { length: 1.5, peak: 0.7, rise: 0.22, hold: 0.25, type: 'lowpass', from: 850, to: 130, q: 0.3 }); k.tone(out, t, p, { length: 1.45, peak: 0.14, rise: 0.2, hold: 0.3, from: 165, to: 58 }); } },
  takeover: { seconds: 1.4, make: (k, out, t, p) => { for (const [from, peak] of [[196, 0.09], [294, 0.07], [392, 0.04]]) k.tone(out, t, p, { length: 1.35, peak, rise: 0.8, from: from * 0.94, to: from * 1.02, wave: 'triangle' }); k.hiss(out, t, p, { length: 1.3, peak: 0.07, rise: 0.85, from: 280, to: 1100, q: 0.7 }); } },
  ended: { seconds: 3, make: (k, out, t, p) => { note(k, out, t, p, 0, 330, 1.3, 0.14, 0.05); note(k, out, t, p, 0.75, 262, 1.4, 0.14, 0.05); note(k, out, t, p, 1.5, 196, 1.5, 0.16, 0.06); } },
  // Strokes of slow legs over dry ground.
  'tick-near': { seconds: 0.85, make: (k, out, t, p) => { const g = k.rough(out, t, 0.85, 46, 0.95); [0, 0.17, 0.38, 0.58].forEach((at, i) => { k.hiss(g, t, p, { at, length: 0.24, peak: 0.75 - 0.07 * i, rise: 0.06, hold: 0.07, from: 850, to: 420, q: 1.3 }); }); } },
  'ant-near': { seconds: 0.045, make: (k, out, t, p) => { k.hiss(out, t, p, { length: 0.04, peak: 0.34, rise: 0.005, type: 'lowpass', from: 680, to: 360, q: 0.4 }); } },
  born: { seconds: 0.36, make: (k, out, t, p) => { k.tone(out, t, p, { length: 0.16, peak: 0.07, rise: 0.02, from: 560, to: 860 }); k.tone(out, t, p, { at: 0.13, length: 0.22, peak: 0.08, rise: 0.02, from: 700, to: 1120 }); } },
  'quest-new': { seconds: 1.1, make: (k, out, t, p) => { note(k, out, t, p, 0, 440, 0.7, 0.12, 0.025); note(k, out, t, p, 0.2, 587, 0.9, 0.12, 0.025); } },
  'quest-done': { seconds: 1.55, make: (k, out, t, p) => { [392, 494, 587, 784].forEach((f, i) => { note(k, out, t, p, i * 0.17, f, i === 3 ? 1.03 : 0.6, 0.12, 0.02); }); } },
  // Antennae on antennae.
  talk: { seconds: 0.4, make: (k, out, t, p) => { [0, 0.09, 0.15, 0.27].forEach((at, i) => { k.tone(out, t, p, { at, length: 0.075, peak: 0.09 * (i % 2 ? 0.7 : 1), rise: 0.004, from: 540 + 45 * (i % 3), to: 440 }); k.hiss(out, t, p, { at, length: 0.03, peak: 0.05, rise: 0.003, from: 900 }); }); } },
  soil: { seconds: 0.8, make: (k, out, t, p) => { grains(k, out, t, p, 9, 0.32, 1.1, 220, 700, 0.06); grains(k, out, t, p, 6, 0.36, 0.45, 350, 900, 0.045, 0.32); k.hiss(out, t, p, { length: 0.4, peak: 0.3, rise: 0.03, type: 'lowpass', from: 380 }); } },
};
