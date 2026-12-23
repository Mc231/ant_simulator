export const WARMUP_S = 5, RESUME_S = 1, MIN_SAMPLES = 300;

/** Collects frame times while playing; see §8 of the spec for the definitions. */
export class FrameStats {
  private readonly samples: number[] = [];
  private skip = WARMUP_S;

  add(seconds: number): void {
    if (this.skip > 0) { this.skip -= seconds; return; }
    this.samples.push(seconds);
  }

  resumed(): void { this.skip = Math.max(this.skip, RESUME_S); }

  result(): { avgFps: number; low1Fps: number } | null {
    const n = this.samples.length;
    if (n < MIN_SAMPLES) return null;
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    const slow = [...this.samples].sort((a, b) => b - a).slice(0, Math.ceil(n / 100));
    return { avgFps: n / sum(this.samples), low1Fps: slow.length / sum(slow) };
  }
}
