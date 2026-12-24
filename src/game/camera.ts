import { STANCE, type World } from '../sim/locomotion';
import { add, angleTo, carry, cross, dot, flatten, len, lerp, norm, rotate, scale, sub, UP, vec, type Vec3 } from '../sim/vec';

export const MIN_DISTANCE = 2, MAX_DISTANCE = 8;
/** With less room than this behind the ant, the camera looks for a steeper view. */
const ROOM = 1.6;
const MARGIN = 0.2, LOW = -0.1, HIGH = 1.35, RADIANS_PER_PIXEL = 0.0025;

/** Eyes a little in front of and above the head, so that the antennae stay in view and the body does not. */
const EYE_UP = 0.13, EYE_AHEAD = 0.2, EYE_MARGIN = 0.07, CLIMB_PITCH = 0.42;

export type ViewMode = 'first' | 'third';
/** Vertical field of view per mode, in degrees. */
export const FOV: Record<ViewMode, number> = { first: 68, third: 35 };

const NEUTRAL: Record<ViewMode, number> = { first: 0.08, third: 0.36 };
/** Automatic camera: fastest turn walking and sprinting (radians per second), how soon it answers and how soon it tilts. */
const TURN_WALK = 2.7, TURN_SPRINT = 2.1, ANSWER = 0.07, TILT = 0.3;
/** How far it looks for walls and slopes, and how long it leaves the tilt to the mouse. */
const WALL_AHEAD = 2.4, SLOPE_AHEAD = 1.3, HANDS_OFF = 1.5, WIDER = 7;
/** A mouse that is only touched does not take the view from whoever is led: it has to move so many pixels within so many seconds. */
const TOUCH = 12, TOUCH_TIME = 0.25;
/** In a tunnel: how eagerly it follows the bends, and its fastest turn; and behind an ant that follows the line, also with reduced motion. */
const FOLLOW = 4, FOLLOW_MOST = 2.4, LEAD_MOST = 3, LEAD_CALM = 1.5;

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
  /** How far a wall in front keeps the ant's eyes back from their place on its head. */
  kept: Vec3 = vec(0, 0, 0);
  /** Turns with the steering keys and tilts by itself to what lies ahead. */
  auto = true;
  private turning = 0;
  private sinceMouse = HANDS_OFF;
  private sinceHand = HANDS_OFF;
  /** What the mouse has moved just now, and how long ago. */
  private moves: { dx: number; dy: number; age: number }[] = [];
  private wide = 0;
  private shown = 3.5;
  private lift = 0;

  /** @param dx, dy mouse movement in pixels */
  look(dx: number, dy: number, sensitivity: number, invertY: boolean): void {
    const k = RADIANS_PER_PIXEL * sensitivity;
    if (dy) this.sinceMouse = 0;
    if (dx || dy) {
      this.moves.push({ dx, dy, age: 0 });
      if (Math.hypot(this.moves.reduce((n, m) => n + m.dx, 0), this.moves.reduce((n, m) => n + m.dy, 0)) >= TOUCH) this.sinceHand = 0;
    }
    this.forward = norm(rotate(this.forward, this.up, -dx * k));
    this.pitch = Math.min(HIGH, Math.max(this.mode === 'first' ? -1.2 : LOW, this.pitch + dy * k * (invertY ? -1 : 1)));
  }

  /** Neither mouse nor steering keys have really turned the view for a while. */
  get untouched(): boolean { return this.sinceHand >= HANDS_OFF; }

  switchTo(mode: ViewMode): void {
    this.mode = mode;
    this.pitch = NEUTRAL[mode];
  }

  /** Field of view now; it opens a little while sprinting. */
  get fov(): number { return FOV[this.mode] + this.wide; }

  /**
   * The automatic part, once per picture before `update`.
   * @param steer -1 left to 1 right @param calm with less motion: no change of the field of view, slower turns behind the line
   * @param tunnel direction of the tunnel the ant walks in, either way round; followed while no key steers
   * @param lead where the ant walks by itself along the line; the view turns after it, before any tunnel
   */
  drive(dt: number, steer: number, sprinting: boolean, at: Vec3, antUp: Vec3, world: World, calm = false, tunnel: Vec3 | null = null, lead: Vec3 | null = null): void {
    this.sinceHand = steer ? 0 : this.sinceHand + dt;
    this.moves = this.moves.filter((m) => (m.age += dt) < TOUCH_TIME);
    this.wide += ((this.auto && sprinting && !calm ? WIDER : 0) - this.wide) * (1 - Math.exp(-dt / 0.35));
    if (!this.auto) { this.turning = 0; return; }
    let want = steer * (sprinting ? TURN_SPRINT : TURN_WALK);
    if (!steer && lead) {
      const most = calm ? LEAD_CALM : LEAD_MOST, on = flatten(carry(lead, antUp, this.up), this.up);
      want = Math.max(-most, Math.min(most, -FOLLOW * angleTo(this.forward, on, this.up)));
    } else if (!steer && tunnel) {
      const on = flatten(scale(tunnel, dot(this.forward, tunnel) < 0 ? -1 : 1), this.up);
      if (len(on) > 0.3) want = Math.max(-FOLLOW_MOST, Math.min(FOLLOW_MOST, -FOLLOW * angleTo(this.forward, on, this.up)));
    }
    this.turning += (want - this.turning) * (1 - Math.exp(-dt / ANSWER));
    this.forward = norm(rotate(this.forward, this.up, -this.turning * dt));
    this.sinceMouse += dt;
    if (this.sinceMouse < HANDS_OFF) return;
    this.pitch += (NEUTRAL[this.mode] + this.slope(at, antUp, world) - this.pitch) * (1 - Math.exp(-dt / TILT));
  }

  /** How much to look down (positive) or up for what lies ahead. */
  private slope(at: Vec3, antUp: Vec3, world: World): number {
    const f = this.direction(0, 1, antUp), wall = world.ray(at, f, WALL_AHEAD);
    if (wall && dot(wall.normal, antUp) < 0.7) return -0.45 * (1 - wall.distance / WALL_AHEAD);
    const floor = world.ray(add(add(at, f, SLOPE_AHEAD), antUp, 0.5), scale(antUp, -1), 2.5);
    if (!floor) return 0.4;
    return Math.min(0.4, Math.max(-0.35, 0.6 * Math.atan2(floor.distance - 0.5 - STANCE, SLOPE_AHEAD)));
  }

  zoom(wheel: number): void { this.distance = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, this.distance * Math.exp(wheel * 0.001))); }

  /** Keys as a direction on the ant's surface; length 0 or 1. */
  direction(right: number, ahead: number, antUp: Vec3): Vec3 {
    if (!right && !ahead) return vec(0, 0, 0);
    const f = norm(flatten(carry(this.forward, this.up, antUp), antUp));
    return norm(add(scale(f, ahead), cross(f, antUp), right));
  }

  update(dt: number, at: Vec3, antUp: Vec3, world: World): void {
    // Small bumps are smoothed out more than real turns onto another surface.
    const bump = this.auto ? Math.max(0, 1 - Math.acos(Math.min(1, dot(this.up, antUp))) / 0.35) : 0;
    const up = norm(lerp(this.up, antUp, 1 - Math.exp(-dt / (this.mode === 'first' ? 0.09 + 0.13 * bump : 0.22))));
    this.forward = norm(flatten(carry(this.forward, this.up, up), up));
    this.up = up;
    if (this.mode === 'first') {
      const reach = add(scale(this.up, EYE_UP), this.forward, EYE_AHEAD), l = len(reach), dir = scale(reach, 1 / l), wall = world.ray(at, dir, l + EYE_MARGIN);
      this.position = add(at, dir, wall ? Math.max(0, wall.distance - EYE_MARGIN) : l);
      this.kept = sub(this.position, add(at, reach));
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
