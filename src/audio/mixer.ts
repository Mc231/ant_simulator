import { PAST, type Cue, type Scene } from '../game/cues';
import { HANDOVER, VOICES, Voices } from '../game/voices';
import { forest, nest, scent, type Bed } from './beds';
import { Kit } from './kit';
import { SOUNDS, STEPS } from './sounds';

/** What the player has set, 0 to 100 each. */
export interface Volumes { volume: number; music: number; muted: boolean }

/** The music beside the effects at equal settings. */
const MUSIC = 0.33;
/** The filter of the nest at the entrance and deep inside, in Hz, and how loud its echo is there. Outside, too, it takes the edge off. */
const OPEN = 6500, DULL = 2500, ECHO = 0.3;
/** Loudest value that leaves the mixer: -1 dB, with a little to spare. */
const BOUND = 0.885;
/** The limiter, and what the browser adds to it by itself: (gain at full level)^-0.6. */
const LIMIT = { threshold: -9, ratio: 20 }, MADE_UP = 10 ** ((-LIMIT.threshold * (1 - 1 / LIMIT.ratio) * 0.6) / 20);
/** How far ahead beds are planned, and how long a changed level of theirs takes. */
const AHEAD = 1.5, SMOOTH = 0.1;
export const HUSH = 0.2;

/** Leads a value to another one and arrives there exactly. */
export function glide(p: AudioParam, to: number, now: number, seconds: number): void {
  p.cancelAndHoldAtTime(now);
  p.setValueAtTime(p.value, now);
  p.linearRampToValueAtTime(to, now + seconds);
}

/** A value that is only touched when it changes. */
class Level {
  private aim: number;
  constructor(private readonly p: AudioParam, start: number) { p.value = this.aim = start; }
  /** Changes too small to hear wait, but the ends are always reached. */
  to(v: number, now: number, seconds: number, least = 0): void {
    if (v === this.aim || (Math.abs(v - this.aim) < least && v !== 0 && v !== 1)) return;
    this.aim = v;
    glide(this.p, v, now, seconds);
  }
}

/** One place for a voice. It is kept, and only what sounds in it is made anew. */
interface Strip { gain: GainNode; pan: StereoPannerNode; bus: GainNode | null; sources: AudioScheduledSourceNode[]; key?: string; from: number; until: number; /** Below 0 while it fades out. */ level: number }

/** Everything between the cues and the loudspeaker. It knows no page and no session, so it can also be rendered offline. */
export class Mixer {
  /** The last node: its output is what is heard. */
  readonly last: WaveShaperNode;
  /** Where the music goes in. Its level follows the scene and the setting. */
  readonly music: GainNode;
  private readonly kit: Kit;
  private readonly voices = new Voices();
  private readonly strips: Strip[];
  private readonly heart: Strip;
  private readonly effects: GainNode;
  private readonly signals: GainNode;
  private readonly levels: Record<'effects' | 'signals' | 'beds' | 'music' | 'master' | 'forest' | 'nest' | 'scent' | 'dull' | 'echo', Level>;
  private readonly beds: Bed[];
  private open = { effects: false, signals: false, master: false };

  constructor(readonly ctx: BaseAudioContext) {
    const gain = () => ctx.createGain(), kit = this.kit = new Kit(ctx);
    const effects = this.effects = gain(), signals = this.signals = gain(), beds = gain(), music = this.music = gain(), master = gain();
    const dull = ctx.createBiquadFilter(), send = gain(), echo = ctx.createConvolver(), limiter = ctx.createDynamicsCompressor(), even = gain(), last = this.last = ctx.createWaveShaper();
    dull.type = 'lowpass'; dull.Q.value = 0.5;
    echo.normalize = false; echo.buffer = this.room();
    effects.connect(dull); signals.connect(dull); dull.connect(master); dull.connect(send).connect(echo).connect(master);
    beds.connect(master); music.connect(master);
    limiter.threshold.value = LIMIT.threshold; limiter.ratio.value = LIMIT.ratio; limiter.knee.value = 0; limiter.attack.value = 0.002; limiter.release.value = 0.15;
    even.gain.value = 1 / MADE_UP;
    last.curve = Float32Array.from({ length: 4097 }, (_, i) => Math.max(-BOUND, Math.min(BOUND, i / 2048 - 1)));
    master.connect(limiter).connect(even).connect(last).connect(ctx.destination);
    const [f, n, s] = this.beds = [forest(kit), nest(kit), scent(kit)];
    for (const b of this.beds) b.out.connect(beds);
    this.levels = {
      effects: new Level(effects.gain, 0), signals: new Level(signals.gain, 0), beds: new Level(beds.gain, 0), music: new Level(music.gain, 0), master: new Level(master.gain, 0),
      forest: new Level(f.out.gain, 0), nest: new Level(n.out.gain, 0), scent: new Level(s.out.gain, 0), dull: new Level(dull.frequency, OPEN), echo: new Level(send.gain, 0),
    };
    const strip = (): Strip => { const g = gain(), pan = ctx.createStereoPanner(); g.connect(pan); return { gain: g, pan, bus: null, sources: [], from: 0, until: 0, level: -1 }; };
    this.strips = Array.from({ length: VOICES }, strip);
    this.heart = strip();
  }

  /** The echo of a small room with soft walls. */
  private room(): AudioBuffer {
    const { ctx, kit } = this, n = Math.round(0.32 * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate), first = 0.011 * ctx.sampleRate;
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let low = 0, sum = 0;
      for (let i = 0; i < n; i++) { low += 0.25 * (2 * kit.rng.next() - 1 - low); d[i] = i < first ? 0 : low * Math.exp((-6 * i) / n); sum += d[i] * d[i]; }
      for (let i = 0; i < n; i++) d[i] /= Math.sqrt(sum);
    }
    return b;
  }

  /** Once per drawn frame: brings all levels to where they should be, and keeps the beds going. @param rise seconds for a change of the volume */
  follow(s: Scene, v: Volumes, rise = 0.05, until = this.ctx.currentTime + AHEAD): void {
    const { levels: l, open } = this, now = this.ctx.currentTime, master = v.muted ? 0 : (v.volume / 100) ** 2;
    l.master.to(master, now, rise);
    l.effects.to(s.effects, now, s.seconds); l.signals.to(s.signals, now, s.seconds); l.beds.to(s.beds, now, s.seconds);
    l.music.to(s.music * MUSIC * (v.music / 100) ** 2, now, s.seconds);
    l.forest.to(s.forest, now, SMOOTH, 0.01); l.nest.to(s.nest, now, SMOOTH, 0.01); l.scent.to(s.scent, now, SMOOTH, 0.02);
    l.dull.to(OPEN * (DULL / OPEN) ** s.deep, now, SMOOTH, 20); l.echo.to(ECHO * s.deep, now, SMOOTH, 0.004);
    open.master = master > 0; open.effects = s.effects > 0; open.signals = s.signals > 0;
    for (const b of this.beds) b.tend(until, !master || s.forest < 0.05);
  }

  /** Makes a sound, if it would be heard and there is a place for it. @param when by the clock of the sound system */
  play(cue: Cue, when = this.ctx.currentTime): void {
    const { voices, strips } = this, past = PAST.has(cue.id), { open } = this;
    if (!open.master || !(past ? open.signals : open.effects)) return;
    const { seconds, make } = cue.id === 'step' ? STEPS[cue.ground ?? 'soil'] : SOUNDS[cue.id];
    let strip = this.heart, from = when;
    if (cue.id !== 'heart') {
      const turn = voices.ask(cue.id, cue.level, seconds, when);
      if (!turn) return;
      strip = strips[turn.place]; from = turn.from;
      if (turn.replaces) this.stop(strip, when, HANDOVER);
    }
    if (strip.until <= when) { strip.sources.length = 0; strip.gain.gain.cancelScheduledValues(when); }
    const bus = past ? this.signals : this.effects;
    if (strip.bus !== bus) { strip.pan.disconnect(); strip.pan.connect(bus); strip.bus = bus; }
    strip.gain.gain.setValueAtTime(cue.level, from);
    strip.pan.pan.setValueAtTime(cue.pan, from);
    strip.key = cue.key; strip.from = from; strip.until = from + seconds; strip.level = cue.level;
    this.kit.sources = strip.sources;
    make(this.kit, strip.gain, from, cue.pitch);
    this.kit.sources = null;
  }

  private stop(s: Strip, now: number, fade: number): void {
    const { gain } = s.gain;
    gain.cancelAndHoldAtTime(now);
    gain.setValueAtTime(s.level >= 0 && s.from <= now ? s.level : gain.value, now);
    gain.linearRampToValueAtTime(0, now + fade);
    for (const n of s.sources) n.stop(now + fade);
    s.sources.length = 0; s.until = Math.min(s.until, now + fade); s.key = undefined; s.level = -1;
  }

  /** Ends lasting sounds by their names. */
  end(keys: readonly string[]): void {
    const now = this.ctx.currentTime;
    for (const key of keys) for (let i = 0; i < this.strips.length; i++) if (this.strips[i].key === key && this.strips[i].until > now) { this.stop(this.strips[i], now, HUSH); this.voices.end(i, now, HUSH); }
  }

  /** Ends all effects, whatever they are. */
  hush(): void {
    const now = this.ctx.currentTime;
    this.strips.forEach((s, i) => { if (s.until > now) { this.stop(s, now, HUSH); this.voices.end(i, now, HUSH); } });
    if (this.heart.until > now) this.stop(this.heart, now, HUSH);
  }

  /** What is alive now: sources of the effects, and the nodes of the beds, which never change. */
  get alive(): { effects: number; beds: number } {
    const now = this.ctx.currentTime;
    return { effects: [...this.strips, this.heart].reduce((n, s) => n + (s.until > now ? s.sources.length : 0), 0), beds: this.beds.reduce((n, b) => n + b.nodes, 0) };
  }
}
