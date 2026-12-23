export const HINTS = ['move', 'berry', 'scent', 'deliver'] as const;
export type Hint = (typeof HINTS)[number];
export interface Progress { walked: number; carrying: boolean; deposits: number; deliveries: number }

const DONE: Record<Hint, (p: Progress) => boolean> = {
  move: (p) => p.walked >= 5,
  berry: (p) => p.carrying,
  scent: (p) => p.deposits >= 10,
  deliver: (p) => p.deliveries >= 1,
};

/** First-run tips, one at a time and in order; a finished one never returns. */
export class Hints {
  private readonly done: Set<string>;
  constructor(done: string[], private readonly save: (done: string[]) => void) { this.done = new Set(done); }

  get current(): Hint | null { return HINTS.find((h) => !this.done.has(h)) ?? null; }

  update(p: Progress): Hint | null {
    const h = this.current;
    if (h && DONE[h](p)) { this.done.add(h); this.save([...this.done]); }
    return this.current;
  }
}

/** The hint about ticks: shows when one is near for the first time ever, until one dies or for 20 s. */
export class TickHint {
  showing = false;
  private left = 20;
  private over: boolean;
  constructor(private readonly done: readonly string[], private readonly save: (done: string[]) => void) { this.over = done.includes('tick'); }

  update(dt: number, near: boolean, killed: boolean): void {
    if (this.over) return;
    if (near) this.showing = true;
    if (this.showing) this.left -= dt;
    if (this.left > 0 && !killed) return;
    this.over = true;
    this.showing = false;
    this.save([...this.done, 'tick']);
  }
}
