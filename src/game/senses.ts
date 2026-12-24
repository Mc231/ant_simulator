import type { Tick } from '../sim/tick';
import { len, sub, type Vec3 } from '../sim/vec';

/** From so near an ant smells a tick that waits in the grass, before it walks under it. The smell is lost a little farther away, so that the word does not come and go at the edge. */
export const SMELLS_TICK = 5, LOSES_TICK = 5.6;

/** What the senses need of the game. */
interface Around {
  inside: boolean; dying: number;
  body: { position: Vec3 };
  enemy: { all: readonly Pick<Tick, 'state' | 'open' | 'position'>[]; attached: object | null };
  boss: { readonly open: boolean; position: Vec3 };
}

/** The nose of the player's ant: whether it smells a tick in the grass above. */
export class Nose {
  private smelled = false;

  /** At every look, also when there is nothing to smell. */
  smellsTick({ inside, dying, body: { position: p }, enemy }: Around): boolean {
    const far = this.smelled ? LOSES_TICK : SMELLS_TICK;
    return (this.smelled = !inside && !dying && enemy.all.some((t) => t.state === 'waiting' && Math.hypot(t.position.x - p.x, t.position.z - p.z) < far));
  }
}

/** How far away the nearest enemy is that can still do something; 0 for one on the player's back. */
export function nearestEnemy({ body: { position: p }, enemy, boss }: Around): number {
  if (enemy.attached) return 0;
  return Math.min(boss.open ? len(sub(boss.position, p)) : Infinity, ...enemy.all.map((t) => (t.open ? len(sub(t.position, p)) : Infinity)));
}
