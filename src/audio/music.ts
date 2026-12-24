import { AHEAD, CHANGE, EVERY, type Mood, type Music } from '../game/music';
import type { Kit } from './kit';
import type { Level } from './level';

const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);
/** Strength of the tone and of its overtones: round, but still heard on small loudspeakers. */
const OVERTONES = [0, 1, 0.28, 0.1, 0.03];

/** Plays what the rules of the music give (`game/music.ts`). Each mood has a gain of its own, so that one can fade while another one comes. */
export class Player {
  private readonly wave: PeriodicWave;
  private readonly moods: Record<Mood, { gain: GainNode; level: Level }>;
  private playing: { from: number; until: number; source: AudioScheduledSourceNode }[] = [];
  private asked = -Infinity;
  private mood: Mood | null = null;

  constructor(private readonly kit: Kit, private readonly music: Music, out: AudioNode, level: (p: AudioParam) => Level) {
    this.wave = kit.ctx.createPeriodicWave(new Float32Array(OVERTONES.length), Float32Array.from(OVERTONES), { disableNormalization: true });
    const mood = () => { const gain = kit.ctx.createGain(); gain.connect(out); return { gain, level: level(gain.gain) }; };
    this.moods = { calm: mood(), home: mood(), danger: mood() };
  }

  /** Once per drawn frame. @param heard whether anything of it would be heard; if not, only its time goes on */
  follow(mood: Mood, heard: boolean): void {
    const { kit, music, moods } = this, now = kit.ctx.currentTime;
    if (mood !== this.mood) {
      // The first one has nothing to take the place of.
      for (const m of ['calm', 'home', 'danger'] as const) moods[m].level.to(m === mood ? 1 : 0, now, this.mood ? CHANGE[mood] : 0.01);
      this.mood = mood; this.asked = -Infinity;
    }
    if (now < this.asked + EVERY - 1e-6) return;
    this.asked = now;
    const tones = music.until(now + AHEAD, mood);
    this.playing = this.playing.filter((p) => { if (music.drops && p.from > now) p.source.stop(now); return p.until > now && !(music.drops && p.from > now); });
    if (!heard) return;
    for (const { mood: m, at, length, rise, hold, note, level, pan } of tones) {
      const from = Math.max(at, now), side = kit.ctx.createStereoPanner(), sources: AudioScheduledSourceNode[] = kit.sources = [];
      side.pan.value = pan; side.connect(moods[m].gain);
      kit.tone(side, from, 1, { length, peak: level, rise, hold, from: hertz(note), wave: this.wave });
      kit.sources = null;
      this.playing.push({ from, until: from + length, source: sources[0] });
    }
  }

  /** How many tones are alive now, those included that wait for their moment. */
  get alive(): number { const now = this.kit.ctx.currentTime; return this.playing.filter((p) => p.until > now).length; }
}
