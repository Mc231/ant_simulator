import { DT, HALF } from './config';
import { fromAxis, wayOut, type Capsule } from './queen';
import { closest, grabbable, outward, reachOf, spotAt, type Stem } from './stems';
import { add, angleTo, carry, dot, flatten, len, lerp, norm, rotate, scale, sub, towards, UP, vec, type Vec3 } from './vec';

export interface Hit {
  point: Vec3; normal: Vec3; distance: number;
  /** A stone, a branch or bark, and not the soil. */
  solid?: boolean;
}
/** Climbable surfaces only. */
export interface World {
  ray(origin: Vec3, direction: Vec3, max: number): Hit | null;
  /** Height of the terrain, for ants that fell through something. */
  terrain(x: number, z: number): number;
  /** How deep a point is in something solid; without it the terrain alone decides. */
  depth?(p: Vec3): number;
  /** Blades of grass near a place. */
  stems?(x: number, z: number): readonly Stem[];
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
/** Going down a blade, the ant steps off it at this height. The top end of a blade is too thin to hold. */
const STEP_OFF = 0.3, TIP = 0.93;
/** Fastest turn round a blade, and how directly sideways the ant must want to go to turn at all. */
const ROUND = 3.5 * DT, SIDEWAYS = 0.35;
/** Most by which somebody inside a solid body is pushed out of it in one tick. */
const GENTLE = 1.5;

/** An ant's body walking over any surface at any slope. */
export class Locomotion {
  speed = 0;
  falling = false;
  up: Vec3 = UP;
  /** Direction of travel; the same as the heading unless the ant is told which way to face. */
  going: Vec3;
  /** The blade of grass the ant holds, how far up it is, and on which side. */
  stem: Stem | null = null;
  /** Solid bodies that the ant slides along and cannot climb. */
  solid: readonly Capsule[] = [];
  private rise = 0;
  private angle = 0;
  private headsUp = true;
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
    if (this.stem) { this.crawl(this.stem, move, maxSpeed, face); return; }
    const want = flatten(move, this.up), moving = len(want) > 1e-6;
    if (moving) this.top = maxSpeed;
    const look = face ? flatten(face, this.up) : want;
    if (len(look) > 1e-6) {
      const turn = angleTo(this.heading, look, this.up), most = face ? TURN * 3 : TURN;
      this.heading = rotate(this.heading, this.up, Math.max(-most, Math.min(most, turn)));
    }
    if (!face) this.going = this.heading;
    else if (moving) this.going = norm(want);
    this.ramp(moving ? maxSpeed : 0);
    const before = this.position;
    if (this.falling) this.drop();
    else this.walk(this.speed * DT);
    if (!this.falling) for (const c of this.solid) this.keepOut(c, before);
    const edge = (v: number) => Math.min(EDGE, Math.max(-EDGE, v));
    if (!this.falling) this.position = vec(edge(this.position.x), this.position.y, edge(this.position.z));
  }

  private ramp(goal: number): void {
    const change = this.top * RAMP;
    this.speed = goal > this.speed ? Math.min(goal, this.speed + change) : Math.max(goal, this.speed - change);
  }

  /** The blade that `climb` would grab. */
  get within(): Stem | null { return this.stem || this.falling ? null : grabbable(this.world.stems?.(this.position.x, this.position.z) ?? [], this.position, this.heading); }

  /** Grabs the blade in front, or lets go of the one it holds. */
  climb(): void {
    if (this.stem) { this.release(); return; }
    const m = this.within;
    if (!m) return;
    this.stem = m;
    this.rise = closest(m, this.position).s;
    const c = spotAt(m, this.rise), d = sub(this.position, c.centre);
    this.angle = Math.atan2(dot(d, c.wide), dot(d, c.flat));
    this.headsUp = true;
  }

  release(): void { if (this.stem) { this.stem = null; this.startFall(); } }

  /** Up and down a blade of grass, and round it. */
  private crawl(m: Stem, move: Vec3, maxSpeed: number, face?: Vec3): void {
    const at = spotAt(m, this.rise), out = outward(at, this.angle), round = outward(at, this.angle + Math.PI / 2);
    const want = flatten(move, this.up), moving = len(want) > 1e-6, look = face ?? want;
    if (Math.abs(dot(look, at.along)) > 0.3) this.headsUp = dot(look, at.along) > 0;
    if (moving) {
      this.top = maxSpeed;
      const w = norm(want), side = dot(w, round);
      this.going = norm(add(scale(at.along, dot(w, at.along)), round, Math.abs(side) > SIDEWAYS ? side : 0));
    }
    this.ramp(moving ? maxSpeed : 0);
    const d = this.speed * DT, up = d * dot(this.going, at.along), turn = (d * dot(this.going, round)) / (STANCE + reachOf(at, this.angle));
    this.rise = Math.min(m.length * TIP, this.rise + up);
    // Without a wish to go round, settle on the nearer flat face, where the feet hold both edges.
    const face0 = Math.round(this.angle / Math.PI) * Math.PI;
    this.angle += Math.abs(turn) > 0.01 ? Math.max(-ROUND, Math.min(ROUND, turn)) : (face0 - this.angle) * SMOOTH * 0.5;

    const next = spotAt(m, this.rise), normal = outward(next, this.angle);
    this.position = towards(this.position, add(next.centre, normal, STANCE + reachOf(next, this.angle)), Math.max(0.12, d * 1.5));
    this.tilt(norm(add(normal, out, 0.01)));
    const goal = flatten(scale(next.along, this.headsUp ? 1 : -1), this.up), off = angleTo(this.heading, goal, this.up);
    this.heading = norm(rotate(this.heading, this.up, Math.max(-TURN * 2, Math.min(TURN * 2, off))));
    if (up < 0 && next.centre.y - this.world.terrain(next.centre.x, next.centre.z) < STEP_OFF) this.stem = null;
  }

  /** Half the width of what the feet can hold on to; undefined on open ground. */
  get grip(): number | undefined { return this.stem ? Math.max(0.04, reachOf(spotAt(this.stem, this.rise), this.angle + Math.PI / 2) * 0.92) : undefined; }

  /** Where a foot that wants to be at `p` holds the blade. */
  foothold(m: Stem, p: Vec3): Vec3 {
    const here = spotAt(m, this.rise), c = spotAt(m, Math.max(0, this.rise + dot(sub(p, here.centre), here.along)));
    const side = outward(c, this.angle + Math.PI / 2), most = reachOf(c, this.angle + Math.PI / 2) * 0.92, a = dot(sub(p, c.centre), side);
    return add(add(c.centre, side, Math.max(-most, Math.min(most, a))), outward(c, this.angle), c.thick * Math.abs(Math.cos(this.angle)));
  }

  /** Slides along a solid body instead of entering it; whoever is inside already comes out slowly and never gets deeper. */
  private keepOut(c: Capsule, before: Vec3): void {
    const reach = Math.min(c.radius, len(fromAxis(c, before)) + (c.push ?? GENTLE) * DT);
    for (let i = 0; i < 4 && len(fromAxis(c, this.position)) < reach - 1e-6; i++) {
      const p = add(this.position, wayOut(c, this.position, this.up, reach)), floor = this.world.ray(add(p, this.up, 0.3), scale(this.up, -1), 1);
      this.position = floor ? add(p, this.up, Math.max(-0.12, Math.min(0.12, 0.3 + STANCE - floor.distance))) : p;
    }
    this.safe = { ...this.safe, position: this.position };
  }

  private startFall(): void { this.falling = true; this.fall = 0; this.fallTicks = 0; }

  private walk(d: number): void {
    const { world, position: p, up, going: h } = this;
    const wall = d > 0 ? world.ray(p, h, 0.5) : null;
    if (wall && dot(wall.normal, up) < WALL) { this.moveOnto(wall, d); return; }

    const ahead = add(p, h, d), down = scale(up, -1), floor = world.ray(ahead, down, 1);
    const deep = !floor || floor.distance > STANCE + STEP_DOWN;
    const edge = deep ? world.ray(add(add(p, h, 0.5), up, -0.5), scale(h, -1), 1) : null;
    if (edge) { this.moveOnto(edge, d); return; }
    if (!floor) { this.startFall(); return; }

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
  private moveOnto(hit: Hit, d: number): void {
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
    const { x, y, z } = this.position, lost = this.world.depth ? this.world.depth(this.position) > 0.3 : y <= this.world.terrain(x, z) - 1;
    if (this.fallTicks < FALL_TICKS && Math.max(Math.abs(x), Math.abs(z)) <= HALF && !lost) return;
    Object.assign(this, this.safe, { going: this.safe.heading, falling: false, speed: 0 });
  }

  /** Puts the ant somewhere else, for a new run. */
  place(position: Vec3, heading: Vec3): void {
    Object.assign(this, { position, heading, going: heading, up: UP, speed: 0, falling: false, stem: null });
    this.safe = { position, up: UP, heading };
  }
}
