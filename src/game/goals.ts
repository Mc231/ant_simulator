import type { FoodKind } from '../sim/config';
import { HEAP } from '../sim/dig';
import type { NodeId } from '../sim/nest';
import { HUNGRY } from '../sim/energy';
import { vec, type Vec3 } from '../sim/vec';
import { NAMES, type Speaker } from './lines';
import { wayFor, type Goal, type Way } from './minimap';
import type { Session } from './session';

const ROOM_OF: Partial<Record<Speaker, NodeId>> = { orsa: 'Q', tilly: 'N' };
export const FOOD_NAMES: Record<FoodKind, string> = { fruit: 'Berry', seed: 'Seeds', meat: 'Beetle' };

/** Where the star stands for the tracked quest (§5), or null. Quests that are not made yet add their goals here. */
export function starOf(run: Session): Goal | null {
  const { quests, dialogue, body: { position: p }, food } = run, id = quests.tracked, far = (q: { x: number; z: number }) => Math.hypot(q.x - p.x, q.z - p.z);
  if (!id) return null;
  const state = quests.state[id], def = quests.def(id);
  if (state !== 'active') {
    const who = state === 'ready' ? def.ender : def.giver, person = dialogue.people.find((q) => q.who === who);
    return person ? { at: person.at, label: NAMES[who], room: ROOM_OF[who] } : null;
  }
  if (id === 'M1') {
    if (run.mandibles.carrying && run.nest) return { at: run.nest.at('S'), label: 'Store', room: 'S' };
    const s = food.sources.filter((f) => f.left > 0).sort((a, b) => far(a) - far(b))[0];
    return s ? { at: s, label: s.once ? 'Meat' : FOOD_NAMES[s.kind] } : null;
  }
  if (id === 'M2') {
    const { digging, nest } = run, clod = digging.wall ? undefined : [...digging.loose].sort((a, b) => far(a) - far(b))[0];
    if (run.mandibles.carrying === 'soil') return { at: vec(HEAP.x, digging.level(HEAP), HEAP.z), label: 'Soil heap' };
    if (clod) return { at: clod, label: 'Soil', room: clod.inside && nest ? nest.nearest(clod) : undefined };
    return nest ? { at: nest.at('D'), label: 'Dig here', room: 'D' } : null;
  }
  if (id === 'S2') {
    const root = run.blades.filter((_, i) => !quests.hasClimbed(i)).map((m) => m.points[0]).sort((a, b) => far(a) - far(b))[0];
    return root ? { at: root, label: 'Tall blade' } : null;
  }
  return null;
}

/** Where the star is to be drawn: what lies on the other side of the ground is reached through the entrance. */
export function starAt(run: Session, star: Goal): Vec3 { return !!star.room === run.inside || !run.nest ? star.at : run.nest.at('E'); }

/** The dotted way on the map for the present game. */
export function wayOf(run: Session, star: Goal | null): Way {
  return wayFor({ nest: run.nest!, position: run.body.position, inside: run.inside, carrying: run.mandibles.carrying, hungry: run.energy.value <= HUNGRY && run.store.total > 0, star });
}
