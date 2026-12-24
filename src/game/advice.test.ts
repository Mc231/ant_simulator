import { describe, expect, it } from 'vitest';
import { adviceOf, alertOf } from './advice';
import { ready } from './boss.fixtures';

const said = (run: Parameters<typeof alertOf>[0]) => [alertOf(run), adviceOf(run)];

describe('what the fight asks for', () => {
  it('is nothing far from the hollow, and the breath near it', () => {
    const c = ready(1), { run } = c, { hollow } = run.boss; c.tick(); expect(said(run)).toEqual([null, null]); c.go(hollow.x + 14, hollow.z); c.tick(); expect(said(run)).toEqual([null, 'breathes']);
  });
  it('is to flee and to get help for whoever comes alone', () => { const c = ready(1), { run } = c; c.come(); run.boss.state = 'stalking'; expect(said(run)).toEqual([null, 'alone']); });
  it('is one order at a time, else what to wait for or to do', () => {
    const c = ready(1), { run } = c, { boss } = run; c.word(); c.come(); boss.state = 'stalking'; expect(said(run)).toEqual([null, 'behind']);
    for (const [state, alert] of [['lifting', 'lifts'], ['leaping', 'leaps'], ['held', 'held']] as const) { boss.state = state; expect(said(run)).toEqual([alert, null]); }
    boss.state = 'stalking'; Object.defineProperty(boss, 'rests', { get: () => true }); expect(adviceOf(run)).toBe('call'); run.callWait = 5; expect(adviceOf(run)).toBe('behind');
    const { x, z } = boss.hollow; c.go(x + 17, z); expect(adviceOf(run)).toBe('leaving'); c.go(x + 9, z);
    // Six are needed, Old Bark counts.
    const all = run.march.marchers.map((m) => m.ant); all.slice(5).forEach((a) => { a.state = 'dead'; }); expect(run.march.enough).toBe(true); expect(adviceOf(run)).toBe('behind'); all[0].state = 'dead'; expect(run.march.enough).toBe(false); expect(adviceOf(run)).toBe('few');
    run.health.value = 0; c.tick(); expect(said(run)).toEqual([null, null]);
  });
  it('leaves no time for a talk', () => { const c = ready(1), { run } = c; c.word(); c.come(); const { position: p } = c.walk; run.march.elder.put({ x: p.x + 0.8, z: p.z }, { x: 1, y: 0, z: 0 }); c.tick(); expect(run.partner).toBeNull(); c.tick({ bite: true }); expect(run.dialogue.box).toBeNull(); });
});
