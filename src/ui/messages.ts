/** Seconds that a message stands there. */
export const STAYS = 3;
interface Message { text: string; /** From the game itself, not from the page round it. */ game: boolean }

/** What the player is told about the colony, one after the other, so that no message hides another. What happened in the game comes before what the page says, such as that it has saved. */
export class Messages {
  /** Seconds until the present message is over. */
  left = 0;
  /** Goes up with every message that comes up, also with the same words as the one before. Not when something urgent ends and nothing is left to be told: an old message would be read out again. */
  turn = 0;
  private now: Message | null = null;
  private waiting: Message[] = [];

  /** Something more urgent stands in its place, or somebody talks: the time of the message stands still, and none comes up. */
  held = false;
  /** What must be read at once; the others wait while it stands there. */
  private urgent = '';

  /** Empty before the first message; the last one stays, for fading out. */
  get text(): string { return this.urgent || (this.now?.text ?? ''); }
  /** There is something to be told, now or next. */
  get has(): boolean { return this.left > 0 || this.waiting.length > 0; }
  get isUrgent(): boolean { return this.urgent !== ''; }
  /** Whether something is to be seen, and how clearly: 1, or less while it fades. */
  get shows(): number { return this.urgent ? 1 : Math.max(0, Math.min(1, this.left * 4)); }

  /** Takes the place of every other message for as long as it is told; empty when it is over. What the page says is given up for it, or it would come up again between any two of them. */
  urge(text: string): void {
    if (text === this.urgent) return;
    this.urgent = text;
    if (text || this.left > 0) this.turn++;
    if (text && this.now && !this.now.game) { this.now = null; this.left = 0; }
  }

  /** The same words are never told twice in a row. */
  tell(text: string, game: boolean): void {
    if (this.left > 0 && this.now?.text === text) { this.left = STAYS; return; }
    if (this.waiting.some((m) => m.text === text)) return;
    this.waiting.push({ text, game });
    // A message of the page makes room, and is told again afterwards.
    if (game && this.left > 0 && !this.now!.game) { this.waiting.push(this.now!); this.left = 0; }
    this.step(0);
  }

  step(dt: number): void {
    if (this.urgent || this.held) return;
    this.left -= dt;
    if (this.left > 0 || !this.waiting.length) return;
    const next = this.waiting.find((m) => m.game) ?? this.waiting[0];
    this.waiting = this.waiting.filter((m) => m !== next);
    this.now = next; this.left = STAYS; this.turn++;
  }

  /** Another colony begins. */
  clear(): void { this.waiting = []; this.now = null; this.urgent = ''; this.held = false; this.left = 0; this.turn++; }
}
