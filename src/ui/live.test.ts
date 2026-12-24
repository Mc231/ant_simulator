import { expect, it } from 'vitest';
import { Live } from './live';
import { Messages, STAYS } from './messages';

it('says all that came between two pictures, once each and in its order', () => {
  const l = new Live(); expect(l.take()).toBe(''); l.say('Old Bark: It is over.'); l.say('Longshadow is dead'); l.say(''); l.say('Longshadow is dead'); l.say('Quest done'); expect(l.take()).toBe('Old Bark: It is over. Longshadow is dead. Quest done'); expect(l.take()).toBe('');
  l.say('Run!'); expect(l.take()).toBe('Run!'); l.say('Run!'); l.forget(); expect(l.take()).toBe('');
});
it('an order in the fight does not bring an old message back (R4-4)', () => {
  const m = new Messages(), l = new Live(), heard: string[] = []; let told = 0;
  const picture = (dt: number) => { m.step(dt); if (m.turn !== told) { told = m.turn; l.say(m.text); } const t = l.take(); if (t) heard.push(t); };
  m.tell('Twelve march with you', true); picture(0); picture(STAYS); for (const order of ['It lifts its legs. Run!', 'It is held! Bite!']) { m.urge(order); picture(1); m.urge(''); picture(1); }
  expect(heard).toEqual(['Twelve march with you', 'It lifts its legs. Run!', 'It is held! Bite!']);
  // One that was cut off is told again, since it stands there again.
  m.tell('A new ant is born', true); picture(1); m.urge('Run!'); picture(1); m.urge(''); picture(0.1); expect(heard.slice(3)).toEqual(['A new ant is born', 'Run!', 'A new ant is born']);
});
