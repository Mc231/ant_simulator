import type { Cue, Scene } from '../game/cues';
import type { Music } from '../game/music';
import { HUSH, Mixer, type Volumes } from './mixer';

/** `waiting`: for the first key or click. `failed`: there is no sound in this visit. */
export type SoundState = 'waiting' | 'running' | 'suspended' | 'failed';
/** Seconds in which the first sound swells. */
const FIRST = 1;

/** The sound system of one visit: when it begins, stops and goes on (sound.md §5). Whatever is asked of it while it does not run is dropped and never made up for. */
export class Engine {
  mixer: Mixer | null = null;
  /** The state has changed. */
  onChange: () => void = () => { /* nobody asked yet */ };
  private ctx: AudioContext | null = null;
  private failed = false;
  private begun = false;
  private first = 0;
  private pause: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly music: Music) {
    const wake = () => { this.wake(); };
    // Before anybody can stop the event.
    addEventListener('keydown', wake, true); addEventListener('pointerdown', wake, true);
    document.addEventListener('visibilitychange', () => { this.seen(document.visibilityState !== 'hidden'); });
  }

  get state(): SoundState {
    if (this.failed) return 'failed';
    if (!this.begun) return 'waiting';
    return this.ctx!.state === 'running' && this.pause === undefined ? 'running' : 'suspended';
  }
  /** The clock of the sound system, which stands still while it is suspended. */
  get time(): number { return this.ctx?.currentTime ?? 0; }

  /** A key or a click: the only moment in which a browser lets sound begin. */
  private wake(): void {
    if (this.failed || this.ctx?.state === 'running' || document.visibilityState === 'hidden') return;
    // Some keys do not count for the browser.
    if (!this.ctx && 'userActivation' in navigator && !navigator.userActivation.isActive) return;
    try {
      if (!this.ctx) {
        const ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' });
        this.mixer = new Mixer(ctx, this.music);
        ctx.addEventListener('statechange', () => { this.changed(); });
        this.changed();
      }
      this.resume();
    } catch (e) { this.fail(e); }
  }

  private resume(): void { this.ctx?.resume().catch(() => { /* refused: the next key or click tries again */ }); }

  private changed(): void {
    if (this.ctx?.state === 'running' && !this.begun) { this.begun = true; this.first = this.ctx.currentTime + FIRST; }
    this.onChange();
  }

  private fail(e: unknown): void {
    this.failed = true;
    console.warn('No sound in this browser.', e);
    void this.ctx?.close().catch(() => { /* it was never open */ });
    this.ctx = this.mixer = null;
    this.onChange();
  }

  /** Hidden: once everything has faded, the sound system rests. Seen again: it goes on at once, if the browser lets it. */
  private seen(visible: boolean): void {
    clearTimeout(this.pause); this.pause = undefined;
    if (!this.begun) return;
    if (visible) { this.resume(); return; }
    this.pause = setTimeout(() => { this.pause = undefined; void this.ctx?.suspend(); }, HUSH * 1000 + 30);
  }

  /** Once per drawn frame, and when the tab is hidden or seen again. */
  follow(s: Scene, v: Volumes): void {
    if (this.begun) this.mixer?.follow(s, v, Math.max(0.05, this.first - this.time));
  }

  play(cue: Cue): void { if (this.state === 'running') this.mixer!.play(cue); }
  end(keys: readonly string[]): void { if (keys.length && this.begun) this.mixer?.end(keys); }
  hush(): void { if (this.begun) this.mixer?.hush(); }
}
