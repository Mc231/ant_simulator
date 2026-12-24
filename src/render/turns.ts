/** Limits how many pictures wait for the graphics card at a time. */
export class Turns {
  private waiting = 0;
  constructor(private readonly most: number) {}

  get free(): boolean { return this.waiting < this.most; }

  /** Takes one place until the card is done, or has failed. A picture that throws gives its place back too. */
  take(picture: () => void, done: () => Promise<unknown>): void {
    this.waiting++;
    const back = () => { this.waiting--; };
    try { picture(); } finally { void Promise.resolve().then(done).then(back, back); }
  }
}
