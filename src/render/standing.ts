import type { FollowCamera } from '../game/camera';
import type { World } from '../sim/locomotion';
import { add, cross, norm, sub, UP, vec, type Vec3 } from '../sim/vec';

export interface View { position: Vec3; target: Vec3; up: Vec3; fov: number }

/** Where the first nestmate of every colony stands that is out searching; she looks away from the nest, into the picture. */
const SISTER = vec(8, 0, 0);
/** The eye from her: how far, how high over the ground, from which side, and how far it swings round her. */
const AWAY = 3.1, HIGH = 0.62, SIDE = 0.75, SWING = 0.14, FOV = 32;

/** Behind the first page: low on the ground, slowly round a nestmate with the nest behind her. */
export function overNest(world: World, time: number, still: boolean): View {
  const a = SIDE + (still ? 0 : SWING * Math.sin(time * 0.06)), away = AWAY + (still ? 0 : 0.2 * Math.sin(time * 0.043)), x = SISTER.x + away * Math.cos(a), z = SISTER.z + away * Math.sin(a);
  const floor = world.terrain(SISTER.x, SISTER.z), position = vec(x, Math.max(world.terrain(x, z) + 0.35, floor + HIGH), z), right = cross(norm(vec(SISTER.x - x, 0, SISTER.z - z)), UP);
  // She stands right of the words.
  return { position, target: add(vec(SISTER.x, floor + 0.3, SISTER.z), right, -0.1), up: UP, fov: FOV };
}

/** Behind the pages in play: what the player saw, with the head moving a little. */
export function sway(view: FollowCamera, time: number, still: boolean): View {
  const { position, target, up, fov } = view;
  if (still) return { position, target, up, fov };
  const right = norm(cross(sub(target, position), up));
  return { position, target: add(add(target, right, 0.05 * Math.sin(time * 0.21)), up, 0.025 * Math.sin(time * 0.33)), up, fov };
}
