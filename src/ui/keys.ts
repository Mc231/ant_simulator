/**
 * Which keys were pressed on the page that is open now. In play Space lays scent and the arrows walk; whoever still holds
 * one of them when a page opens has not chosen anything there.
 */
export class Fresh {
  private readonly keys = new Set<string>();

  /** Another page has opened: whatever is held was meant for the one before. */
  forget(): void { this.keys.clear(); }

  /** @returns whether this event belongs to a key that was pressed on this page */
  takes({ type, code, repeat }: Pick<KeyboardEvent, 'type' | 'code' | 'repeat'>): boolean {
    if (type === 'keyup') return this.keys.delete(code);
    if (!repeat) this.keys.add(code);
    return this.keys.has(code);
  }
}
