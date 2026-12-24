import type { CueId } from './cues';

/** Sounds at a time, those that are fading out included, and how many of them may be unprotected. */
export const VOICES = 24, UNPROTECTED = 20;
/** How long the old one takes to make room for the new one, in seconds. */
export const HANDOVER = 0.02;
/** What must be heard. */
export const PROTECTED: ReadonlySet<CueId> = new Set<CueId>(['alarm', 'attached', 'die', 'ended', 'quest-new', 'quest-done', 'boss-hiss', 'boss-creak']);

interface Voice {
  protected: boolean; level: number;
  /** When it begins and when it is over, by the clock of the sound system; and how many began before it. */
  from: number; until: number; order: number;
}
/** Where a sound may play, and from when on. Before that the one that had the place fades out. */
export interface Turn { place: number; from: number; replaces: boolean }

/** Who gets one of the places (sound.md §4.2). It makes no sound itself; all times are those of the caller's clock, in seconds. */
export class Voices {
  private readonly places: (Voice | null)[] = Array.from({ length: VOICES }, () => null);
  private order = 0;

  /** Asks for a place for a sound of so many seconds. @returns null if it is left out */
  ask(id: CueId, level: number, seconds: number, now: number): Turn | null {
    const { places } = this, keep = PROTECTED.has(id);
    let empty = -1, all = 0, open = 0, quietest = -1, oldest = -1;
    for (let i = 0; i < places.length; i++) {
      const v = places[i];
      if (!v || v.until <= now) { places[i] = null; if (empty < 0) empty = i; continue; }
      all++;
      if (!v.protected) open++;
      // The one before it is still fading out: this place cannot be taken again yet.
      if (v.from > now) continue;
      const w = places[v.protected ? oldest : quietest];
      if (v.protected) { if (!w || v.order < w.order) oldest = i; } else if (!w || v.level < w.level || (v.level === w.level && v.order < w.order)) quietest = i;
    }
    const start = (place: number, from: number, replaces: boolean): Turn => { places[place] = { protected: keep, level, from, until: from + seconds, order: this.order++ }; return { place, from, replaces }; };
    if (all < VOICES && (keep || open < UNPROTECTED)) return start(empty, now, false);
    if (quietest >= 0 && (keep || level > places[quietest]!.level)) return start(quietest, now + HANDOVER, true);
    return keep && oldest >= 0 ? start(oldest, now + HANDOVER, true) : null;
  }

  /** A sound is ended early and is gone after so many seconds. */
  end(place: number, now: number, fade: number): void { const v = this.places[place]; if (v) v.until = Math.min(v.until, now + fade); }

  /** How many places are taken. */
  busy(now: number): number { return this.places.filter((v) => v && v.until > now).length; }
}
