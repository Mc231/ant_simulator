import type { Nest } from '../sim/nest';
import { QUEEN_HEIGHT, type Capsule } from '../sim/queen';
import { add, len, norm, scale, sub, UP, vec, type Vec3 } from '../sim/vec';
import type { Speaker } from './lines';

/** Height of the body centre of everybody but the queen over the floor. */
export const PERSON_HEIGHT = 0.155;
/** Old Bark's place on the mound. */
export const BARK = { x: 2.6, z: 3 };
/** Where he looks: past the entrance. */
export const BARK_LOOKS = norm(vec(-BARK.x - 1.2, 0, 0.6 - BARK.z));
/** His solid body, as long as he is from head to gaster, and as wide as his legs keep others away. */
const HALF_BARK = 0.3, BARK_RADIUS = 0.5;
/** Where Nettle stands once she is home, from Old Bark: on the side away from the entrance. */
export const BESIDE_BARK = { x: 0.75, z: -1.15 };
/** How near one must be to talk, and how far away the talk ends. */
const REACH = 1.5, QUEEN_REACH = 2.2, LEAVES = 2.5;

/** Nettle, where she is now. */
export const nettleAt = (at: Vec3, inside: boolean): Person => ({ who: 'nettle', at, reach: REACH, inside });

/** Somebody to talk to. */
export interface Person {
  who: Speaker;
  /** Body centre. */
  at: Vec3;
  reach: number;
  /** Is in the nest. */
  inside: boolean;
  /** Cannot be met now. */
  away?: boolean;
}

/** The characters at their places (§5); Nettle, who moves, is added by the session. @param soil height of the ground that ants walk on */
export function peopleOf(nest: Nest, soil: (x: number, z: number) => number): Person[] {
  return [
    { who: 'orsa', at: add(nest.floor('Q', 0, 0), UP, QUEEN_HEIGHT), reach: QUEEN_REACH, inside: true },
    { who: 'tilly', at: add(nest.floor('N', 0, 0), UP, PERSON_HEIGHT), reach: REACH, inside: true },
    { who: 'bark', at: vec(BARK.x, soil(BARK.x, BARK.z) + PERSON_HEIGHT, BARK.z), reach: REACH, inside: false },
  ];
}

/** Old Bark as something that nobody walks through; he stands where everybody comes past. @param soil as for `peopleOf` */
export function barkBody(soil: (x: number, z: number) => number): Capsule {
  const at = vec(BARK.x, soil(BARK.x, BARK.z) + PERSON_HEIGHT, BARK.z), end = scale(BARK_LOOKS, HALF_BARK);
  return { a: sub(at, end), b: add(at, end), radius: BARK_RADIUS };
}

export const inReach = (p: Person, from: Vec3): boolean => len(sub(p.at, from)) <= p.reach;
export const hasLeft = (p: Person, from: Vec3): boolean => len(sub(p.at, from)) > LEAVES;
