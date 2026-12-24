import { expect, it } from 'vitest';
import { freshQuests, Quests, type QuestRecord } from '../game/quests';
import * as texts from './texts';
import { bare, ENDED, questLine, questNotes, questText } from './texts';

const quests = (states: Partial<QuestRecord['quests']>, more: Partial<QuestRecord> = {}) => { const f = freshQuests(); return new Quests({ ...f, ...more, quests: { ...f.quests, ...states } }); };

it('lists what the colony knows of: tracked, open, done', () => {
  expect(questNotes(quests({}))).toEqual([{ state: 'tracked', text: 'A Hungry Queen: talk to Orsa' }]);
  const q = quests({ M1: 'done', M2: 'active', S1: 'active', S2: 'done' }, { loads: 3 }); expect(questNotes(q)).toEqual([{ state: 'tracked', text: 'Room to Grow: 3 / 9 loads' }, { state: 'open', text: 'Nettle Is Missing: look by the big stone' }, { state: 'done', text: 'A Hungry Queen' }, { state: 'done', text: 'The High View' }]);
  q.next(); expect(questNotes(q)[0]).toEqual({ state: 'tracked', text: questLine(q) }); expect(questLine(q)).toBe(questText(q, 'S1'));
});
it('has no tracked one when all are done', () => { const q = quests({ M1: 'done', M2: 'done', M3: 'done', M4: 'done', S1: 'done', S2: 'done' }); expect(questLine(q)).toBe(''); expect(questNotes(q).map((n) => n.state)).toEqual(Array(6).fill('done')); });
it('counts minutes', () => { expect(ENDED.text(1, 0)).toBe('1 minute, 0 food brought in'); expect(ENDED.text(31, 42)).toBe('31 minutes, 42 food brought in'); });
it('names keys in braces, and reads them out without', () => {
  expect(bare(texts.PROMPT.talk('Orsa'))).toBe('E to talk to Orsa'); expect(bare(texts.HINTS.move)).toBe('W and S walk, A and D turn');
  // A key that somebody forgot to mark would stand there as a bare letter.
  const all: string[] = [], walk = (o: unknown) => { if (typeof o === 'string') all.push(o); else if (o && typeof o === 'object') Object.values(o).forEach(walk); }; walk([texts.HINTS, texts.PROMPT, texts.SOIL, texts.NOTICE, texts.WARNING, texts.BOSS, texts.COMPANION, texts.GUIDE, texts.GUIDE_DOOR, texts.GUIDE_INSIDE, texts.HELPERS, texts.WAY_TO_DIG]);
  for (const t of all) expect(t.replace(/\{[^}]+\}/g, '')).not.toMatch(/\b[B-HJ-Z]\b/);
});
