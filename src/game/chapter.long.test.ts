import { expect, it } from 'vitest';
import { DT } from '../sim/config';
import { norm, sub, vec, type Vec3 } from '../sim/vec';
import { fighter, STYLES } from './boss.fixtures';
import { act, course, forest, hear, OUT, talk, through, walk, type Act, type Course } from './growth.fixtures';
import { repair, snapshot } from './save';
import { NO_INPUT, type Session } from './session';

interface Marks extends Course { called: number; fight: number; won: number; end: number }
/** M4: hears Old Bark, gives the word, marches, fights as in Q10 and tells the queen. */
function* finale(run: Session, marks: Marks): Generator<Act> {
  const bark = () => run.dialogue.people.find((p) => p.who === 'bark')!.at, { hollow } = run.boss;
  yield* through('N', 'E', false, OUT);
  yield* walk(run, bark().x + 0.8, bark().z + 0.8, false);
  // His side quest comes between the story of the spider and the word to march.
  while (run.march.state === 'none') { Object.assign(run.body, { heading: norm(sub(bark(), run.body.position)) }); yield* hear(run); }
  marks.called = run.seconds;
  yield* walk(run, hollow.x + 14, hollow.z - 9, false);
  for (let t = 0; t < 90; t++) yield { input: NO_INPUT };
  while (run.battle !== 'on') { const d = { x: hollow.x - run.body.position.x, z: hollow.z - run.body.position.z }; yield { input: { ...NO_INPUT, move: norm(vec(d.x, 0, d.z)) } }; }
  marks.fight = run.seconds;
  const moves = fighter(run, STYLES.together, run.seed), face = (d: Vec3) => { Object.assign(run.body, { heading: norm(vec(d.x, 0, d.z)) }); };
  while (run.battle === 'on') yield { input: { ...NO_INPUT, ...moves(face) } };
  marks.won = run.seconds;
  yield* walk(run, 0, -0.4, false);
  yield* talk(run, 'orsa', 'E');
  marks.end = run.seconds;
}
function play(seed: number) {
  const run = forest(seed, undefined, true), marks: Marks = { m1: 0, m2: 0, m2Done: 0, s1: 0, fetched: 0, m3: 0, called: 0, fight: 0, won: 0, end: 0 }, count = { deaths: 0 };
  function* all(): Generator<Act> { yield* course(run, marks); yield* finale(run, marks); }
  for (const a of all()) { act(run, a); if (run.events.includes('die')) count.deaths++; if (run.ticks > 1800 * 30) break; }
  return { run, marks, count };
}

it.each([1, 2, 3])('the main quests from the first second to the end of the chapter, seed %i', (seed) => {
  const { run, marks, count } = play(seed), { end } = run;
  console.log(`[chapter] seed ${seed}: ${Object.entries(marks).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ')}; longest gap ${(run.longestGap * DT).toFixed(0)}, deaths ${count.deaths}, lost ${run.lost}, ants ${run.ants}, energy ${run.energy.value.toFixed(0)}`);
  expect(run.quests.state).toMatchObject({ M1: 'done', M2: 'done', M3: 'done', M4: 'done', S1: 'done' }); expect(run.boss.dead).toBe(true);
  expect(end!.playS).toBeGreaterThanOrEqual(600); expect(end!.playS).toBeLessThanOrEqual(1800); expect(end!.longestGapS).toBeLessThan(300); expect(run.chapterEnds).toBe(true);
  expect(repair(snapshot(run))).toEqual(snapshot(run)); expect(snapshot(run).end).toEqual(end);
  if (seed === 1) expect(play(1).run.hash()).toBe(run.hash());
});
