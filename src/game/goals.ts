import type { FoodKind } from '../sim/config';
import { HEAP } from '../sim/dig';
import type { NodeId } from '../sim/nest';
import { BIG_STONE } from '../sim/companion';
import { HUNGRY } from '../sim/energy';
import { MARCHERS } from '../sim/march';
import { vec, type Vec3 } from '../sim/vec';
import { NAMES, type Speaker } from './lines';
import { ROOMS, wayFor, type Goal, type Way } from './minimap';
import type { Session } from './session';

const ROOM_OF: Partial<Record<Speaker, NodeId>> = { orsa: 'Q', tilly: 'N' };
export const FOOD_NAMES: Record<FoodKind, string> = { fruit: 'Berry', seed: 'Seeds', meat: 'Beetle' };

/** From where on the star of S1 shows Nettle herself: when she is looked for, and when she has fallen behind. */
const SMELLS = 14, STRAYS = 10;
/** The star stays with a piece of soil or meat until another is nearer by more than this. */
const STAYS = 3;

/** Where the player may ask to be led in the nest, in the order in which the key goes through it (nest-way §2.3). */
export const CHOICES = ['E', 'S', 'Q', 'N'] as const;
export type Choice = (typeof CHOICES)[number];

/** Where the star stands for the tracked quest (§5), or null. In a room it is a place on the floor or somebody there: nobody gets to the middle of a room, which is in the air. Quests that are not made yet add their goals here. */
export function starOf(run: Session): Goal | null {
  const { quests, dialogue, body: { position: p }, food } = run, id = quests.tracked, far = (q: { x: number; z: number }) => Math.hypot(q.x - p.x, q.z - p.z);
  /** The nearest of several pieces, or the one that the star is with while no other is much nearer. */
  const piece = <T extends { at: Vec3 }>(all: readonly T[]): T | undefined => {
    const [best] = [...all].sort((a, b) => far(a.at) - far(b.at)), kept = all.find((q) => q.at === run.destination.piece);
    return kept && far(kept.at) - far(best.at) <= STAYS ? kept : best;
  };
  if (!id) return null;
  const state = quests.state[id], def = quests.def(id);
  if (state !== 'active') {
    const who = state === 'ready' ? def.ender : def.giver, person = dialogue.people.find((q) => q.who === who);
    return person ? { at: person.at, label: NAMES[who], room: ROOM_OF[who] } : null;
  }
  if (id === 'M1') {
    if (run.mandibles.carrying && run.nest) return { at: run.nest.floor('S', 0, 0), label: 'Store', room: 'S' };
    const s = food.sources.filter((f) => f.left > 0).sort((a, b) => far(a) - far(b))[0];
    return s ? { at: s, label: s.once ? 'Meat' : FOOD_NAMES[s.kind] } : null;
  }
  if (id === 'M2') {
    const { digging, nest } = run, clod = digging.wall ? undefined : piece(digging.loose.map((l) => ({ at: l })))?.at;
    if (run.mandibles.carrying === 'soil') return { at: vec(HEAP.x, digging.level(HEAP), HEAP.z), label: 'Soil heap' };
    if (clod) return { at: clod, label: 'Soil', room: clod.inside && nest ? nest.nearest(clod) : undefined };
    // From its floor one can dig, at every stage.
    return nest ? { at: nest.floor('D', 0, 0), label: 'Dig here', room: 'D' } : null;
  }
  if (id === 'M3') {
    if (run.mandibles.carrying && run.nest) return { at: run.nest.floor('S', 0, 0), label: 'Store', room: 'S' };
    const lying = food.loose.filter((l) => l.kind === 'meat').map((l) => ({ at: l, label: 'Meat', room: l.inside && run.nest ? run.nest.nearest(l) : undefined }));
    const there = food.sources.filter((f) => f.kind === 'meat' && f.left > 0).map((f) => ({ at: f, label: f.once ? 'Meat' : FOOD_NAMES.meat, room: undefined }));
    return piece([...there, ...lying]) ?? null;
  }
  if (id === 'S1') {
    const her = run.nettle.who.position, d = far(her);
    if (quests.s1Step === 'searching') return d > SMELLS ? { at: vec(BIG_STONE.x, her.y, BIG_STONE.z), label: 'Big stone' } : { at: her, label: NAMES.nettle };
    return d > STRAYS ? { at: her, label: NAMES.nettle } : { at: run.nest?.at('E') ?? vec(0, 0, 0), label: 'Nest' };
  }
  if (id === 'S2') {
    const root = run.blades.filter((_, i) => !quests.hasClimbed(i)).map((m) => m.points[0]).sort((a, b) => far(a) - far(b))[0];
    return root ? { at: root, label: 'Tall blade' } : null;
  }
  // M4: who calls the march, and from then on where the boss is.
  return run.march.state === 'none' && run.battle === 'none' ? { at: dialogue.people.find((q) => q.who === 'bark')!.at, label: NAMES.bark } : { at: run.boss.position, label: 'Hollow' };
}

/** What is to be done about Longshadow while M4 is active: wait for more ants, ask for the march, lead it, fight. */
export type Hunt = 'few' | 'ask' | 'march' | 'fight';
export const huntOf = ({ battle, march, colony }: Pick<Session, 'battle'> & { march: { state: string }; colony: { alive: number } }): Hunt =>
  battle !== 'none' ? 'fight' : march.state !== 'none' ? 'march' : colony.alive < MARCHERS ? 'few' : 'ask';

/** Where the star is to be drawn: what lies on the other side of the ground is reached through the entrance. */
export function starAt(run: Session, star: Goal): Vec3 { return !!star.room === run.inside || !run.nest ? star.at : run.nest.at('E'); }

/** Where the player is led in the nest: to what was chosen, otherwise to the star. */
export function aimOf(run: Session, star = starOf(run)): Goal | null {
  const { nest, destination: { choice }, dialogue } = run;
  if (!choice || !nest) return star;
  const who: Speaker | null = choice === 'Q' ? 'orsa' : choice === 'N' ? 'tilly' : null;
  return { at: who ? dialogue.people.find((q) => q.who === who)!.at : choice === 'E' ? nest.at('E') : nest.floor(choice, 0, 0), label: ROOMS.find(([id]) => id === choice)![1], room: choice };
}

/** The dotted way on the map for the present game: to the star, unless the player has chosen another goal. */
export function wayOf(run: Session, star: Goal | null): Way {
  return wayFor({ nest: run.nest!, position: run.body.position, inside: run.inside, carrying: run.mandibles.carrying, hungry: run.energy.value <= HUNGRY && run.store.total > 0, star: aimOf(run, star) });
}
