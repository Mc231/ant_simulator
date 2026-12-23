import { DT, HALF } from './config';
import { add, angleTo, carry, dot, flatten, len, lerp, norm, rotate, scale, towards, UP, vec, type Vec3 } from './vec';

export interface Hit { point: Vec3; normal: Vec3; distance: number }
/** Climbable surfaces only. */
export interface World {
  ray(origin: Vec3, direction: Vec3, max: number): Hit | null;
  /** Height of the terrain, for ants that fell through something. */
  terrain(x: number, z: number): number;
}

/** Height of the body centre above the surface. */
export const STANCE = 0.155;
const TURN = 2 * Math.PI * DT, RAMP = DT / 0.15, SMOOTH = 1 - Math.exp(-DT / 0.1);
const GRAVITY = 981, TERMINAL = 200, FALL_TICKS = Math.round(2 / DT), EDGE = HALF - 0.5;
/** Surfaces tilted more than this against the ant's own up count as walls, the rest as bumps to walk over. */
const WALL = 0.7;
/** A drop deeper than this is an edge to climb round, if there is one, and not a step down. */
const STEP_DOWN = 0.35;
const FOOTPRINT = 0.28;

/** An ant's body walking over any surface at any slope. */
export class Locomotion {
  speed = 0;
  falling = false;
  up: Vec3 = UP;
  /** Direction of travel; the same as the heading unless the ant is told which way to face. */
  going: Vec3;
  private top = 1;
  private fall = 0;
  private fallTicks = 0;
  private safe: { position: Vec3; up: Vec3; heading: Vec3 };

  constructor(private readonly world: World, public position: Vec3, public heading: Vec3 = vec(0, 0, -1)) {
    this.going = heading;
    this.safe = { position, up: this.up, heading };
  }

  /**
   * @param move wanted direction in the world; only its part along the surface counts
   * @param face where to look while walking; without it the ant walks head first
   */
  step(move: Vec3, maxSpeed: number, face?: Vec3): void {
    const want = flatten(move, this.up), moving = len(want) > 1e-6;
    if (moving) this.top = maxSpeed;
    const look = face ? flatten(face, this.up) : want;
    if (len(look) > 1e-6) {
      const turn = angleTo(this.heading, look, this.up), most = face ? TURN * 3 : TURN;
      this.heading = rotate(this.heading, this.up, Math.max(-most, Math.min(most, turn)));
    }
    if (!face) this.going = this.heading;
    else if (moving) this.going = norm(want);
    const goal = moving ? maxSpeed : 0, change = this.top * RAMP;
    this.speed = goal > this.speed ? Math.min(goal, this.speed + change) : Math.max(goal, this.speed - change);
    if (this.falling) this.drop();
    else this.walk(this.speed * DT);
    const edge = (v: number) => Math.min(EDGE, Math.max(-EDGE, v));
    if (!this.falling) this.position = vec(edge(this.position.x), this.position.y, edge(this.position.z));
  }

  private walk(d: number): void {
    const { world, position: p, up, going: h } = this;
    const wall = d > 0 ? world.ray(p, h, 0.5) : null;
    if (wall && dot(wall.normal, up) < WALL) { this.climb(wall, d); return; }

    const ahead = add(p, h, d), down = scale(up, -1), floor = world.ray(ahead, down, 1);
    const deep = !floor || floor.distance > STANCE + STEP_DOWN;
    const edge = deep ? world.ray(add(add(p, h, 0.5), up, -0.5), scale(h, -1), 1) : null;
    if (edge) { this.climb(edge, d); return; }
    if (!floor) { this.falling = true; this.fall = 0; this.fallTicks = 0; return; }

    // Average over the footprint, so that the body follows the slope and not single crumbs.
    let normal = floor.normal, depth = floor.distance, n = 1;
    const side = rotate(h, up, Math.PI / 2);
    for (const [a, k] of [[h, 1], [h, -1], [side, 1], [side, -1]] as const) {
      const f = world.ray(add(ahead, a, k * FOOTPRINT), down, 1);
      if (!f || dot(f.normal, floor.normal) < 0.3 || Math.abs(f.distance - floor.distance) > STEP_DOWN) continue;
      normal = add(normal, f.normal); depth += f.distance; n++;
    }
    // Never sink into a bump right under the body.
    const height = Math.min(depth / n, floor.distance + 0.06) - STANCE;
    this.attach(add(ahead, up, -Math.max(-0.12, Math.min(0.12, height))), norm(normal));
  }

  /** Moves onto a surface that meets the present one at an angle. */
  private climb(hit: Hit, d: number): void {
    this.attach(towards(this.position, add(hit.point, hit.normal, STANCE), Math.max(d, 0.04)), hit.normal);
  }

  private attach(position: Vec3, normal: Vec3): void {
    this.position = position;
    this.tilt(normal);
    this.safe = { position, up: this.up, heading: this.heading };
  }

  /** Turns the ant's own up towards a normal and takes the heading along. */
  private tilt(normal: Vec3): void {
    // Exactly opposite directions have no shortest way: go round over the head.
    const target = dot(this.up, normal) < -0.999 ? lerp(normal, this.heading, 0.1) : normal;
    const up = norm(lerp(this.up, target, SMOOTH));
    this.heading = norm(flatten(carry(this.heading, this.up, up), up));
    this.going = norm(flatten(carry(this.going, this.up, up), up));
    this.up = up;
  }

  private drop(): void {
    this.fall = Math.min(TERMINAL, this.fall + GRAVITY * DT);
    this.fallTicks++;
    const d = this.fall * DT, down = scale(UP, -1), hit = this.world.ray(this.position, down, d + STANCE);
    if (hit) {
      this.falling = false;
      this.attach(add(hit.point, hit.normal, STANCE), hit.normal);
      return;
    }
    this.position = add(this.position, down, d);
    this.tilt(UP);
    const { x, y, z } = this.position;
    if (this.fallTicks < FALL_TICKS && Math.max(Math.abs(x), Math.abs(z)) <= HALF && y > this.world.terrain(x, z) - 1) return;
    Object.assign(this, this.safe, { going: this.safe.heading, falling: false, speed: 0 });
  }

  /** Puts the ant somewhere else, for a new run. */
  place(position: Vec3, heading: Vec3): void {
    Object.assign(this, { position, heading, going: heading, up: UP, speed: 0, falling: false });
    this.safe = { position, up: UP, heading };
  }
}
