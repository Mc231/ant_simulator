/** First steps, by rank: the first that applies is shown. */
export type Hint = 'mouse' | 'move' | 'scent' | 'goal' | 'menu';
export interface Progress {
  /** Way walked since the last step. */
  walked: number;
  /** Food is in the jaws. */
  food: boolean;
  /** Dots of scent laid in this colony. */
  dots: number;
  /** The mouse steers the view. */
  mouse: boolean;
  /** In the nest, after the first talk with Orsa: the player may choose where the line leads. Missing: no. */
  leads?: boolean;
  /** The key for that was pressed. */
  chose?: boolean;
  /** A hint can be seen now; otherwise its time stands still. */
  seen: boolean;
}

const WALKED = 5, DOTS = 10;
/** Seconds for which the words on the mouse, on the goal and on the menu stand there. */
export const HINTED = 10;

/** What a new player is told at the lower edge, one at a time. One belongs to each visit; what is learned never returns, not even in the next visit. */
export class Hints {
  private readonly done: Set<string>;
  private walked = 0;
  /** Seconds that are left for each. */
  private mouse = 0;
  private goal = HINTED;
  private menu = HINTED;
  constructor(done: readonly string[], private readonly save: (done: string[]) => void) { this.done = new Set(done); }

  /** The browser did not give the mouse. */
  refused(): void { this.mouse = HINTED; }

  private learned(h: Hint): void { if (!this.done.has(h)) { this.done.add(h); this.save([h]); } }

  step(dt: number, p: Progress): Hint | null {
    this.walked += p.walked;
    if (p.mouse) this.mouse = 0;
    if (this.walked >= WALKED) this.learned('move');
    if (p.dots >= DOTS) this.learned('scent');
    if (p.chose) this.learned('goal');
    if (!p.seen) return null;
    const hint = this.mouse > 0 ? 'mouse' : !this.done.has('move') ? 'move' : p.food && !this.done.has('scent') ? 'scent' : p.leads && !this.done.has('goal') ? 'goal' : this.menu > 0 ? 'menu' : null;
    if (hint === 'mouse') this.mouse -= dt; else if (hint === 'menu') this.menu -= dt; else if (hint === 'goal' && (this.goal -= dt) <= 0) this.learned('goal');
    return hint;
  }
}

/** Seconds for which the hint about ticks can be read. */
const TICK_HINT = 20;
/** The hint about ticks: due when one is near for the first time ever, until one dies or it has stood there for 20 s. */
export class TickHint {
  /** It is due; what is more urgent may stand in its place. */
  showing = false;
  private left = TICK_HINT;
  private over: boolean;
  constructor(private readonly done: readonly string[], private readonly save: (done: string[]) => void) { this.over = done.includes('tick'); }

  /** @param seen it stands there now, and nothing else in its place; otherwise its time stands still */
  update(dt: number, near: boolean, killed: boolean, seen: boolean): void {
    if (this.over) return;
    if (near) this.showing = true;
    if (this.showing && seen) this.left -= dt;
    if (this.left > 0 && !killed) return;
    this.over = true;
    this.showing = false;
    this.save([...this.done, 'tick']);
  }
}
