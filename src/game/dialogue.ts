import { DT } from '../sim/config';
import { len, sub, type Vec3 } from '../sim/vec';
import { linesOf, type LineId, type Speaker } from './lines';
import { hasLeft, inReach, type Person } from './people';
import type { QuestId } from './quest-data';
import type { Quests } from './quests';

/** Ticks that a call-out is shown. */
const CALLED = Math.round(4 / DT);

/** A conversation: its lines, and what its last line does. */
interface Talk { lines: readonly LineId[]; quest?: QuestId; again?: true; frees?: true; /** Old Bark calls the others. */ calls?: boolean; /** He has said what he owed. */ owed?: true }
/** What Old Bark says while M4 is active, and whether the march begins when that is said. */
export interface Word { line: 'few' | 'wait' | 'lost'; calls: boolean }

/** What is said, by whom and when. It knows no keys and no screens. */
export class Dialogue {
  /** The open box: who is spoken to and which line stands in it. */
  box: { person: Person; line: LineId } | null = null;
  /** A line called out in passing. */
  heard: LineId | null = null;
  /** Lines that appeared in this tick. */
  said: LineId[] = [];
  /** Nobody has been spoken to yet in this visit. */
  silent = true;
  private talk: Talk | null = null;
  private at = 0;
  private left = 0;
  private last: Speaker | null = null;
  /** Greets the next ant after a death. */
  private greets: Speaker | null = null;

  /** Who is not to be spoken to now, though near enough. */
  passes: (p: Person) => boolean = () => false;

  /** What Old Bark has to say about the boss; it hangs on the number of ants and on the march, which the session knows. */
  word: () => Word = () => ({ line: 'wait', calls: false });
  /** The word to march was given in this tick. */
  marches = false;
  /** The boss died out of his sight: he has a line about that for the next talk. */
  owes = false;

  constructor(readonly people: readonly Person[], private readonly quests: Quests) {}

  /** What somebody has to say now, the first that applies (§5). */
  private topic(who: Speaker): Talk | null {
    const { quests } = this, first = (role: 'giver' | 'ender', state: 'ready' | 'open' | 'active') => quests.of(who, role, state)[0];
    const about = (id: QuestId, what: string) => linesOf(`${id.toLowerCase()}.${what}`);
    if (this.greets === who) return { lines: linesOf(`${who}.again`), again: true };
    if (who === 'nettle' && !quests.has('companion')) {
      if (quests.frees) return { lines: linesOf('s1.free'), frees: true };
      // With her tick beside her, or on the way home, she has no time.
      if (!quests.s1TickDead || quests.s1Step !== 'searching') return null;
    }
    if (who === 'bark' && this.owes) return { lines: linesOf('m4.done.1'), owed: true };
    const ends = first('ender', 'ready');
    if (ends) return { lines: ends.done ? ends.done.flatMap(linesOf) : about(ends.id, 'done'), quest: ends.id };
    const starts = first('giver', 'open');
    if (starts) return { lines: about(starts.id, 'start'), quest: starts.id };
    for (const q of quests.of(who, 'giver', 'active')) {
      if (q.id === 'M4') { const { line, calls } = this.word(); return { lines: linesOf(`m4.${line}`), calls }; }
      const lines = about(q.id, 'wait'); if (lines.length) return { lines };
    }
    const lines = linesOf(`${who}.idle`);
    return lines.length ? { lines } : null;
  }

  /** The line in the box is the last one: the key closes it. */
  get closes(): boolean { return !!this.talk && this.at >= this.talk.lines.length - 1; }

  /** Whether somebody has something new to say, or is looked for. */
  calls(who: Speaker): boolean { const { quests } = this; return quests.calls(who) || (who === 'bark' && this.owes) || (who === 'nettle' && quests.state.S1 === 'active' && quests.s1Step === 'searching'); }

  /** The nearest in reach who has something to say. */
  near(from: Vec3): Person | null {
    const far = (p: Person) => len(sub(p.at, from));
    return this.people.filter((p) => !p.away && inReach(p, from) && !this.passes(p) && this.topic(p.who)).sort((a, b) => far(a) - far(b))[0] ?? null;
  }

  /** The key for talking was pressed: opens the box, shows the next line, or closes it after the last. @returns whether it was used */
  press(from: Vec3): boolean {
    if (this.box) {
      if (++this.at < this.talk!.lines.length) { this.show(this.box.person); return true; }
      const { quest, again, frees, calls, owed } = this.talk!;
      if (quest) this.quests.turn(quest);
      if (frees) this.quests.bring('freed');
      if (again) this.greets = null;
      if (calls) this.marches = true;
      if (owed) this.owes = false;
      this.close();
      return true;
    }
    const person = this.near(from);
    if (!person) return false;
    this.talk = this.topic(person.who);
    this.at = 0; this.last = person.who; this.silent = false;
    this.show(person);
    return true;
  }

  private show(person: Person): void { const line = this.talk!.lines[this.at]; this.box = { person, line }; this.said.push(line); }

  /** One tick: the box closes when the player walks away. */
  step(from: Vec3): void {
    if (this.box && hasLeft(this.box.person, from)) this.close();
    if (this.left > 0 && --this.left === 0) this.heard = null;
  }

  /** Breaks off; the lines begin anew at the next talk. */
  close(): void { this.box = this.talk = null; }

  /** A line in passing, which holds nobody up. */
  call(line: LineId): void { this.heard = line; this.left = CALLED; this.said.push(line); }

  /** The player goes on as another ant: whoever was spoken to last has a word for her. */
  mourn(): void { this.greets = this.last; }
}
