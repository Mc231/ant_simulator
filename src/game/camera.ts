import type { World } from '../sim/locomotion';
import { add, carry, cross, flatten, len, lerp, norm, rotate, scale, sub, UP, vec, type Vec3 } from '../sim/vec';

export const MIN_DISTANCE = 2, MAX_DISTANCE = 8;
const MARGIN = 0.2, LOW = -0.1, HIGH = 1.35, RADIANS_PER_PIXEL = 0.0025;

/** Follows the ant in the ant's own frame, so that "forward" also makes sense on a wall or upside down. */
export class FollowCamera {
  distance = 3.5;
  pitch = 0.36;
  up: Vec3 = UP;
  /** Where the camera looks, flattened onto the surface. */
  forward: Vec3 = vec(0, 0, -1);
  position: Vec3 = vec(0, 0, 0);
  target: Vec3 = vec(0, 0, 0);
  private shown = 3.5;

  /** @param dx, dy mouse movement in pixels */
  look(dx: number, dy: number, sensitivity: number, invertY: boolean): void {
    const k = RADIANS_PER_PIXEL * sensitivity;
    this.forward = norm(rotate(this.forward, this.up, -dx * k));
    this.pitch = Math.min(HIGH, Math.max(LOW, this.pitch + dy * k * (invertY ? -1 : 1)));
  }

  zoom(wheel: number): void { this.distance = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, this.distance * Math.exp(wheel * 0.001))); }

  /** Keys as a direction on the ant's surface; length 0 or 1. */
  direction(right: number, ahead: number, antUp: Vec3): Vec3 {
    if (!right && !ahead) return vec(0, 0, 0);
    const f = norm(flatten(carry(this.forward, this.up, antUp), antUp));
    return norm(add(scale(f, ahead), cross(f, antUp), right));
  }

  update(dt: number, at: Vec3, antUp: Vec3, world: World): void {
    const up = norm(lerp(this.up, antUp, 1 - Math.exp(-dt / 0.22)));
    if (len(up) > 0.5) { this.forward = norm(flatten(carry(this.forward, this.up, up), up)); this.up = up; }
    this.target = add(at, this.up, 0.12);
    const back = add(scale(this.forward, -Math.cos(this.pitch)), this.up, Math.sin(this.pitch));
    const hit = world.ray(this.target, back, this.distance + MARGIN);
    const free = hit ? Math.max(0.35, hit.distance - MARGIN) : this.distance;
    // Come closer at once, move away gently.
    this.shown = free < this.shown ? free : this.shown + (free - this.shown) * (1 - Math.exp(-dt / 0.25));
    this.position = add(this.target, back, this.shown);
  }

  /** Straight-line distance to the ant. */
  get actual(): number { return len(sub(this.position, this.target)); }
}
