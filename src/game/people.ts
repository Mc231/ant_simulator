import type { Nest } from '../sim/nest';
import { QUEEN_HEIGHT } from '../sim/queen';
import { add, len, sub, UP, vec, type Vec3 } from '../sim/vec';
import type { Speaker } from './lines';

/** Height of the body centre of everybody but the queen over the floor. */
export const PERSON_HEIGHT = 0.155;
/** Old Bark's place on the mound. */
export const BARK = { x: 2.6, z: 3 };
/** How near one must be to talk, and how far away the talk ends. */
const REACH = 1.5, QUEEN_REACH = 2.2, LEAVES = 2.5;

/** Somebody to talk to. */
export interface Person {
  who: Speaker;
  /** Body centre. */
  at: Vec3;
  reach: number;
  /** Lives in the nest. */
  inside: boolean;
}

/** The characters at their places (§5). @param soil height of the ground that ants walk on */
export function peopleOf(nest: Nest, soil: (x: number, z: number) => number): Person[] {
  return [
    { who: 'orsa', at: add(nest.floor('Q', 0, 0), UP, QUEEN_HEIGHT), reach: QUEEN_REACH, inside: true },
    { who: 'tilly', at: add(nest.floor('N', 0, 0), UP, PERSON_HEIGHT), reach: REACH, inside: true },
    { who: 'bark', at: vec(BARK.x, soil(BARK.x, BARK.z) + PERSON_HEIGHT, BARK.z), reach: REACH, inside: false },
  ];
}

export const inReach = (p: Person, from: Vec3): boolean => len(sub(p.at, from)) <= p.reach;
export const hasLeft = (p: Person, from: Vec3): boolean => len(sub(p.at, from)) > LEAVES;
