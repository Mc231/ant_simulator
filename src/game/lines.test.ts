import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LINES, linesOf, NAMES, type LineId } from './lines';
import { QUESTS } from './quest-data';

/** Id, who and text of every line in the story file, in its order. */
const story = [...readFileSync('docs/story/chapter-1.md', 'utf8').matchAll(/^\| ([a-z]\w*\.[\w.]+) \| ([^|]+) \| (.+) \|$/gm)].map(([, id, who, text]) => [id, who.replace(/ \(.*\)/, ''), text]);

it('has the lines of the story file, word for word and in the same order', () => { expect(story.length).toBeGreaterThan(50); expect(Object.entries(LINES).map(([id, l]) => [id, NAMES[l.who], l.text])).toEqual(story); });
it('has no line of more than 90 characters', () => { for (const [id, l] of Object.entries(LINES)) expect(l.text.length, id).toBeLessThanOrEqual(90); });
it('has a beginning, a wait and an end for every quest, spoken by who gives and ends it', () => {
  for (const q of QUESTS) {
    const p = q.id.toLowerCase(), who = (ids: LineId[]) => LINES[ids[0]]?.who;
    expect(who(linesOf(`${p}.start`)), p).toBe(q.giver); expect(who(linesOf(`${p}.wait`)), p).toBe(q.giver); expect(who((q.done ?? [`${p}.done`]).flatMap(linesOf)), p).toBe(q.ender);
  }
});
it('has a word after a death and small talk for everybody', () => { for (const who of ['orsa', 'tilly', 'bark', 'nettle']) for (const k of ['again', 'idle']) expect(linesOf(`${who}.${k}`)).toHaveLength(1); });
it('finds the lines of one conversation only', () => { expect(linesOf('m1.start')).toEqual(['m1.start.1', 'm1.start.2', 'm1.start.3']); expect(linesOf('m1')).toHaveLength(6); expect(linesOf('m1.st')).toEqual([]); });
