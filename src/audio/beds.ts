import type { Kit } from './kit';

/** A sound that always runs. `level` is set from outside; `tend` plans its slow changes up to a time a little ahead. */
export interface Bed { out: GainNode; tend(until: number, silent: boolean): void; nodes: number }

const loop = (k: Kit, buffer: AudioBuffer, rate: number, type: BiquadFilterType, freq: number, q: number): { f: BiquadFilterNode; g: GainNode } => {
  const { ctx } = k, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buffer; src.loop = true; src.playbackRate.value = rate;
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  src.connect(f).connect(g);
  src.start(0, k.rng.next() * 2);
  return { f, g };
};
const drone = (k: Kit, wave: OscillatorType, freq: number, level: number, out: AudioNode): GainNode => {
  const o = k.ctx.createOscillator(), g = k.ctx.createGain();
  o.type = wave; o.frequency.value = freq; g.gain.value = level;
  o.connect(g).connect(out); o.start();
  return g;
};
/** A value that wanders between two ends, each way taking some seconds. */
const wander = (k: Kit, params: readonly [AudioParam, low: number, high: number][], shortest: number, longest: number) => {
  let planned = -1;
  return (until: number) => {
    if (planned < k.ctx.currentTime) { planned = k.ctx.currentTime; for (const [p, low, high] of params) p.setValueAtTime(planned ? p.value : (low + high) / 2, planned); }
    while (planned < until) {
      planned += k.between(shortest, longest);
      const x = k.rng.next();
      for (const [p, low, high] of params) p.linearRampToValueAtTime(low + (high - low) * x, planned);
    }
  };
};

/** Wind in the leaves far above, in two layers that swell on their own, and now and then a bird far away. */
export function forest(k: Kit): Bed {
  const { ctx } = k, out = ctx.createGain(), left = ctx.createStereoPanner(), right = ctx.createStereoPanner(), birds = ctx.createGain();
  left.pan.value = -0.45; right.pan.value = 0.45; birds.gain.value = 1;
  left.connect(out); right.connect(out); birds.connect(out);
  // Two speeds of the same noise, so that its two seconds are never heard to repeat.
  const trunk = loop(k, k.deep, 0.61, 'bandpass', 300, 0.45), leaves = loop(k, k.white, 0.83, 'bandpass', 800, 0.6);
  trunk.g.connect(left); leaves.g.connect(right);
  const across = ctx.createGain(); across.gain.value = 0.45; trunk.g.connect(across); across.connect(right);
  const back = ctx.createGain(); back.gain.value = 0.45; leaves.g.connect(back); back.connect(left);
  // Up and down again is 6 to 14 seconds.
  const swells = [wander(k, [[trunk.g.gain, 0.03, 0.105], [trunk.f.frequency, 210, 460]], 3, 7), wander(k, [[leaves.g.gain, 0.008, 0.05], [leaves.f.frequency, 520, 1050]], 3, 7)];
  let next = ctx.currentTime + k.between(4, 12);
  /** Two to four soft falling or rising notes. */
  const sing = (t: number) => {
    const at = ctx.createStereoPanner(), n = 2 + Math.floor(k.rng.next() * 3), high = k.between(1500, 2300), way = k.between(0.8, 1.2), each = k.between(0.16, 0.3);
    at.pan.value = k.between(-0.8, 0.8);
    at.connect(birds);
    for (let i = 0; i < n; i++) k.tone(at, t, 1, { at: i * each, length: each * 0.95, rise: 0.05, peak: 0.011, from: high * (i % 2 ? 0.86 : 1), to: high * way * (i % 2 ? 0.9 : 1) });
  };
  return { out, nodes: 13, tend: (until, silent) => { for (const s of swells) s(until); while (next < until) { if (!silent) sing(Math.max(next, ctx.currentTime)); next = Math.max(next, ctx.currentTime) + k.between(8, 25); } } };
}

/** Many ants in the dark: a low hum that breathes, and their feet and feelers over the soil. */
export function nest(k: Kit): Bed {
  const { ctx } = k, out = ctx.createGain(), hum = ctx.createGain(), dull = ctx.createBiquadFilter(), low = loop(k, k.deep, 0.5, 'lowpass', 150, 0.4), rustle = loop(k, k.white, 0.7, 'bandpass', 520, 0.6);
  dull.type = 'lowpass'; dull.frequency.value = 420; dull.Q.value = 0.3;
  for (const [f, l] of [[86, 0.022], [88.7, 0.02], [129.4, 0.017], [174.2, 0.02], [260.5, 0.009]] as const) drone(k, 'triangle', f, l, hum);
  hum.connect(dull).connect(out); low.g.connect(out); rustle.g.connect(out);
  const moves = [wander(k, [[hum.gain, 0.45, 0.75]], 2, 5), wander(k, [[low.g.gain, 0.014, 0.032]], 2, 6), wander(k, [[rustle.g.gain, 0.01, 0.06], [rustle.f.frequency, 420, 760]], 0.25, 1.4)];
  return { out, nodes: 18, tend: (until) => { for (const m of moves) m(until); } };
}

/** A faint shimmer of high soft tones, each coming and going at its own pace. */
export function scent(k: Kit): Bed {
  const { ctx } = k, out = ctx.createGain();
  for (const [f, l, pace] of [[784, 0.008, 0.31], [1175, 0.006, 0.47], [1318, 0.005, 0.73], [1760, 0.003, 1.1]] as const) {
    const tone = drone(k, 'sine', f, l * 0.6, out), sway = ctx.createOscillator(), by = ctx.createGain();
    sway.frequency.value = pace; by.gain.value = l * 0.4;
    sway.connect(by).connect(tone.gain); sway.start();
  }
  return { out, nodes: 17, tend: () => { /* sways by itself */ } };
}
