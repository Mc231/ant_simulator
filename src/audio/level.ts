/** Leads a value to another one and arrives there exactly. */
export function glide(p: AudioParam, to: number, now: number, seconds: number): void {
  p.cancelAndHoldAtTime(now);
  p.setValueAtTime(p.value, now);
  p.linearRampToValueAtTime(to, now + seconds);
}

/** A value that is only touched when it changes. */
export class Level {
  private aim: number;
  constructor(private readonly p: AudioParam, start: number) { p.value = this.aim = start; }
  /** Changes too small to hear wait, but the ends are always reached. */
  to(v: number, now: number, seconds: number, least = 0): void {
    if (v === this.aim || (Math.abs(v - this.aim) < least && v !== 0 && v !== 1)) return;
    this.aim = v;
    glide(this.p, v, now, seconds);
  }
}
