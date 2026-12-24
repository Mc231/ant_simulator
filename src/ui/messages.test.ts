import { expect, it } from 'vitest';
import { Messages, STAYS } from './messages';

const make = (...told: [string, boolean][]) => { const m = new Messages(); for (const [t, game] of told) m.tell(t, game); return m; };
/** Everything that is shown until nothing waits, each for its whole time. */
const shown = (m: Messages) => { const all: string[] = []; while (m.left > 0) { all.push(m.text); m.step(STAYS); } return all; };

it('tells one after the other, each for its whole time', () => { const m = make(['a', true], ['b', true]); m.step(STAYS - 0.5); expect(m.text).toBe('a'); m.step(0.5); expect(m.text).toBe('b'); expect(m.turn).toBe(2); expect(m.left).toBe(STAYS); m.step(9); expect(m.left).toBeLessThan(0); expect(m.text).toBe('b'); m.tell('c', false); expect(m.text).toBe('c'); });
it('lets the game speak before the page, which speaks again afterwards', () => {
  expect(shown(make(['saved', false], ['grown', true]))).toEqual(['grown', 'saved']); expect(shown(make(['grown', true], ['saved', false], ['born', true]))).toEqual(['grown', 'born', 'saved']);
});
it('loses none of several in one tick', () => { expect(shown(make(['born', true], ['grown', true], ['done', true]))).toEqual(['born', 'grown', 'done']); });
it('does not repeat itself: the same words stay longer or wait once', () => { const m = make(['born', true]); m.step(2); m.tell('born', true); expect(m.left).toBe(STAYS); m.tell('x', true); m.tell('x', true); expect(shown(m)).toEqual(['born', 'x']); });
it('forgets all for another colony', () => { const m = make(['a', true], ['b', false]); m.clear(); m.step(1); expect(m.text).toBe(''); expect(m.left).toBeLessThanOrEqual(0); });
it('tells what is urgent at once, while the others wait and the page gives way', () => {
  const m = make(['grown', true], ['born', true]); m.step(1); m.urge('run'); expect([m.text, m.isUrgent, m.shows]).toEqual(['run', true, 1]); m.step(9); expect(m.left).toBe(STAYS - 1); const { turn } = m; m.urge('run'); expect(m.turn).toBe(turn);
  m.urge(''); expect([m.text, m.isUrgent, m.shows]).toEqual(['grown', false, 1]); m.step(STAYS - 1); expect(m.text).toBe('born'); m.step(STAYS); expect(m.shows).toBe(0);
  const p = make(['saved', false]); p.urge('run'); p.urge(''); p.step(0); expect(p.text).toBe(''); p.tell('grown', true); p.urge('run'); p.clear(); expect(p.text).toBe('');
});
it('waits while it is held, and goes on from there', () => { const m = make(['a', true]); m.step(1); m.held = true; m.step(9); expect(m.left).toBe(STAYS - 1); m.tell('b', true); expect([m.text, m.has]).toEqual(['a', true]); m.held = false; m.step(STAYS - 1); expect(m.text).toBe('b'); m.step(STAYS); expect(m.has).toBe(false); });
