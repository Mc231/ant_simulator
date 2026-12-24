import { Rng } from '../sim/rng';

/** A short piece of noise or of a tone: it swells to its peak and dies away. */
interface Shape {
  /** Seconds after the beginning of the sound, and how long until it is gone. */
  at?: number; length: number;
  peak: number;
  /** Seconds until the peak, and how long it stays there. */
  rise?: number; hold?: number;
  /** Frequency at the beginning and at the end. */
  from: number; to?: number;
}
export interface NoiseShape extends Shape { type?: BiquadFilterType; q?: number; deep?: true }
export interface ToneShape extends Shape { wave?: OscillatorType | PeriodicWave }

const SECONDS = 2, QUIET = 0.001;

/** Two seconds of noise whose end fits its beginning. `deep`: the lower, the stronger. */
function noise(ctx: BaseAudioContext, deep: boolean, rng: Rng): AudioBuffer {
  const n = SECONDS * ctx.sampleRate, seam = Math.round(0.05 * ctx.sampleRate), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), raw = new Float32Array(n + seam);
  let low = 0, sum = 0;
  for (let i = 0; i < raw.length; i++) { const w = 2 * rng.next() - 1; low = 0.985 * low + 0.17 * w; raw[i] = deep ? low : w; }
  for (let i = 0; i < n; i++) { const k = Math.min(1, i / seam); d[i] = i < seam ? raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) : raw[i]; sum += d[i] * d[i]; }
  // Both equally strong.
  const even = 0.3 / Math.sqrt(sum / n);
  for (let i = 0; i < n; i++) d[i] *= even;
  return b;
}

/** What all sounds are made of: shared noise, and chance of its own. */
export class Kit {
  readonly white: AudioBuffer;
  readonly deep: AudioBuffer;
  readonly rng = new Rng(0x5eed);
  /** Where whatever begins to sound is noted, for whoever may have to stop it. */
  sources: AudioScheduledSourceNode[] | null = null;

  constructor(readonly ctx: BaseAudioContext) { this.white = noise(ctx, false, new Rng(7)); this.deep = noise(ctx, true, new Rng(8)); }

  between(a: number, b: number): number { return a + (b - a) * this.rng.next(); }

  private envelope(out: AudioNode, t: number, { peak, rise = 0.002, hold = 0, length }: Shape): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + rise);
    if (hold) g.gain.setValueAtTime(peak, t + rise + hold);
    g.gain.exponentialRampToValueAtTime(peak * QUIET, t + length);
    g.connect(out);
    return g;
  }

  private run(s: AudioScheduledSourceNode, t: number, length: number): void { s.stop(t + length); this.sources?.push(s); }

  /** @param start when the whole sound begins @param pitch factor on the frequencies */
  hiss(out: AudioNode, start: number, pitch: number, s: NoiseShape): void {
    const { ctx } = this, t = start + (s.at ?? 0), f = ctx.createBiquadFilter(), src = ctx.createBufferSource();
    f.type = s.type ?? 'bandpass'; f.Q.value = s.q ?? 0.8;
    f.frequency.setValueAtTime(s.from * pitch, t);
    if (s.to) f.frequency.exponentialRampToValueAtTime(s.to * pitch, t + s.length);
    src.buffer = s.deep ? this.deep : this.white; src.loop = true;
    src.connect(f).connect(this.envelope(out, t, s));
    src.start(t, this.rng.next() * SECONDS);
    this.run(src, t, s.length);
  }

  tone(out: AudioNode, start: number, pitch: number, s: ToneShape): void {
    const t = start + (s.at ?? 0), o = this.ctx.createOscillator();
    if (typeof s.wave === 'object') o.setPeriodicWave(s.wave); else o.type = s.wave ?? 'sine';
    o.frequency.setValueAtTime(s.from * pitch, t);
    if (s.to) o.frequency.exponentialRampToValueAtTime(s.to * pitch, t + s.length);
    o.connect(this.envelope(out, t, s));
    o.start(t);
    this.run(o, t, s.length);
  }

  /** A gain that beats so many times a second, for what scrapes. @param share how much of each beat is loud */
  rough(out: AudioNode, start: number, length: number, rate: number, share = 0.7): GainNode {
    const g = this.ctx.createGain(), beats = Math.round(length * rate), each = 1 / rate;
    g.gain.setValueAtTime(0, start);
    for (let i = 0; i < beats; i++) {
      const t = start + i * each;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + each * share * 0.3);
      g.gain.linearRampToValueAtTime(0, t + each * share);
    }
    g.connect(out);
    return g;
  }
}
