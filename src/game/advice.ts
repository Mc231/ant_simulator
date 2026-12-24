import { SEEKS } from '../sim/spider';
import type { Session } from './session';

/** What Longshadow does that must be answered at once. */
export type Alert = 'lifts' | 'leaps' | 'held';
/** What to do otherwise: somebody large sleeps near; the player goes too far away for the fight to go on; nobody helps; too few are left to hold it; the others can be called back to its legs; keep out of its way until they hold it. */
export type Advice = 'breathes' | 'leaving' | 'alone' | 'few' | 'call' | 'behind';

export function alertOf(run: Session): Alert | null {
  const { boss } = run;
  if (run.battle !== 'on' || run.dying) return null;
  return boss.state === 'lifting' ? 'lifts' : boss.state === 'leaping' ? 'leaps' : boss.state === 'held' ? 'held' : null;
}

export function adviceOf(run: Session): Advice | null {
  const { boss, march } = run;
  if (run.drums) return 'breathes';
  // One order at a time.
  if (run.battle !== 'on' || run.dying || alertOf(run)) return null;
  const { x, z } = run.body.position;
  if (march.state === 'fighting' && march.enough && Math.hypot(x - boss.hollow.x, z - boss.hollow.z) > SEEKS) return 'leaving';
  if (march.state !== 'fighting') return 'alone';
  if (!march.enough) return 'few';
  return boss.rests && run.callWait === 0 ? 'call' : 'behind';
}
