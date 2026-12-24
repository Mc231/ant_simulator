/** Limits how many pictures wait for the graphics card at a time. */
export class Turns {
  private waiting = 0;
  private late: (() => void) | null = null;
  constructor(private readonly most: number) {}

  get free(): boolean { return this.waiting < this.most; }

  /**
   * Begins this as soon as a place is free, once. A browser whose call for a picture was not answered calls again only after a long pause, in which the
   * card would run dry: that made the slowest pictures of the fight. The last one asked for counts, and a picture that begins meanwhile takes its place.
   */
  next(begin: () => void): void { this.late = begin; }

  /** Takes one place until the card is done, or has failed. A picture that throws gives its place back too. */
  take(picture: () => void, done: () => Promise<unknown>): void {
    this.waiting++;
    this.late = null;
    const back = () => { this.waiting--; const { late } = this; this.late = null; late?.(); };
    try { picture(); } finally { void Promise.resolve().then(done).then(back, back); }
  }
}
