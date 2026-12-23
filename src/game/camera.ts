import type { World } from '../sim/locomotion';
import { add, carry, cross, flatten, len, lerp, norm, rotate, scale, sub, UP, vec, type Vec3 } from '../sim/vec';

export const MIN_DISTANCE = 2, MAX_DISTANCE = 8;
/** With less room than this behind the ant, the camera looks for a steeper view. */
const ROOM = 1.6;
const MARGIN = 0.2, LOW = -0.1, HIGH = 1.35, RADIANS_PER_PIXEL = 0.0025;

/** Eyes a little in front of and above the head, so that the antennae stay in view and the body does not. */
const EYE_UP = 0.13, EYE_AHEAD = 0.2, EYE_MARGIN = 0.07, CLIMB_PITCH = 0.42;

export type ViewMode = 'first' | 'third';
/** Vertical field of view per mode, in degrees. */
export const FOV: Record<ViewMode, number> = { first: 68, third: 35 };

/** Follows the ant in the ant's own frame, so that "forward" also makes sense on a wall or upside down. */
export class FollowCamera {
  mode: ViewMode = 'third';
  distance = 3.5;
  /** Positive looks down. */
  pitch = 0.36;
  up: Vec3 = UP;
  /** Where the camera looks, flattened onto the surface. */
  forward: Vec3 = vec(0, 0, -1);
  position: Vec3 = vec(0, 0, 0);
  target: Vec3 = vec(0, 0, 0);
  private shown = 3.5;
  private lift = 0;

  /** @param dx, dy mouse movement in pixels */
  look(dx: number, dy: number, sensitivity: number, invertY: boolean): void {
    const k = RADIANS_PER_PIXEL * sensitivity;
    this.forward = norm(rotate(this.forward, this.up, -dx * k));
    this.pitch = Math.min(HIGH, Math.max(this.mode === 'first' ? -1.2 : LOW, this.pitch + dy * k * (invertY ? -1 : 1)));
  }

  switchTo(mode: ViewMode): void {
    this.mode = mode;
    this.pitch = mode === 'first' ? 0.08 : 0.36;
  }

  zoom(wheel: number): void { this.distance = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, this.distance * Math.exp(wheel * 0.001))); }

  /** Keys as a direction on the ant's surface; length 0 or 1. */
  direction(right: number, ahead: number, antUp: Vec3): Vec3 {
    if (!right && !ahead) return vec(0, 0, 0);
    const f = norm(flatten(carry(this.forward, this.up, antUp), antUp));
    return norm(add(scale(f, ahead), cross(f, antUp), right));
  }

  update(dt: number, at: Vec3, antUp: Vec3, world: World): void {
    const up = norm(lerp(this.up, antUp, 1 - Math.exp(-dt / (this.mode === 'first' ? 0.09 : 0.22))));
    this.forward = norm(flatten(carry(this.forward, this.up, up), up));
    this.up = up;
    if (this.mode === 'first') {
      const reach = add(scale(this.up, EYE_UP), this.forward, EYE_AHEAD), l = len(reach), dir = scale(reach, 1 / l), wall = world.ray(at, dir, l + EYE_MARGIN);
      this.position = add(at, dir, wall ? Math.max(0, wall.distance - EYE_MARGIN) : l);
      // Climbing upwards, the eyes turn to the surface ahead instead of the empty sky.
      const pitch = Math.min(HIGH, this.pitch + CLIMB_PITCH * Math.max(0, this.forward.y));
      this.target = add(add(this.position, this.forward, Math.cos(pitch)), this.up, -Math.sin(pitch));
      return;
    }
    this.target = add(at, this.up, 0.12);
    const back = (lift: number) => { const p = Math.min(HIGH, this.pitch + lift); return add(scale(this.forward, -Math.cos(p)), this.up, Math.sin(p)); };
    const room = (lift: number) => { const hit = world.ray(this.target, back(lift), this.distance + MARGIN); return hit ? Math.max(0.35, hit.distance - MARGIN) : this.distance; };
    let best = 0, most = room(0);
    for (let l = 0.25; most < ROOM && l < HIGH - LOW; l += 0.25) { const r = room(l); if (r > most) { best = l; most = r; } }
    this.lift += (best - this.lift) * (1 - Math.exp(-dt / (best > this.lift ? 0.03 : 0.4)));
    const free = room(this.lift);
    // Come closer at once, move away gently.
    this.shown = free < this.shown ? free : this.shown + (free - this.shown) * (1 - Math.exp(-dt / 0.25));
    this.position = add(this.target, back(this.lift), this.shown);
  }

  /** Straight-line distance to the ant. */
  get actual(): number { return len(sub(this.position, this.target)); }
}
