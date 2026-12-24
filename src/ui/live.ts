/** What is to be read out, gathered from all who have something to say, so that nobody's words are overwritten before they are heard. */
export class Live {
  private words: string[] = [];

  /** The same words twice between two looks are said once. */
  say(text: string): void { if (text && !this.words.includes(text)) this.words.push(text); }

  /** Another colony begins. */
  forget(): void { this.words = []; }

  /** Once in every picture. @returns all that was said since the last time, as sentences; empty if nothing was */
  take(): string {
    const all = this.words.map((w, i) => (i < this.words.length - 1 && !/[.!?]$/.test(w) ? `${w}.` : w)).join(' ');
    this.words = [];
    return all;
  }
}
