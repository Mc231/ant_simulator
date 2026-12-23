import type { FoodKind, Vec2 } from '../sim/config';
import type { Nest, NodeId } from '../sim/nest';
import { len, sub, type Vec3 } from '../sim/vec';

/** How far the map reaches from its middle to its rim, in cm. */
export const RANGE = { out: 45, nest: 17 };
/** Rooms with a name on the map. */
export const ROOMS: readonly (readonly [NodeId, string])[] = [['E', 'Exit'], ['S', 'Store'], ['Q', 'Queen'], ['N', 'Nursery'], ['G', 'Guards']];

const TURN = 0.12, FLAT = 0.35, OVER = -0.5, UPRIGHT = 0.2, LEVEL = 2.5;

/** The way the map is turned: up is where the player looks, left is what is on the left of the screen. */
export class MapView {
  /** Direction that points up on the map, as an angle from +x towards +z. */
  angle = 0;
  /** True while the player walks on a ceiling, where left and right are swapped as seen from above. */
  mirrored = false;
  private started = false;

  /** @param ahead where the player looks @param up away from the surface the ant stands on */
  update(dt: number, ahead: Vec3, up: Vec3): void {
    if (up.y < OVER) this.mirrored = true;
    else if (up.y > UPRIGHT) this.mirrored = false;
    // Straight up or down a wall there is no such direction: the map keeps still.
    if (Math.hypot(ahead.x, ahead.z) < FLAT) return;
    const goal = Math.atan2(ahead.z, ahead.x), off = Math.atan2(Math.sin(goal - this.angle), Math.cos(goal - this.angle));
    this.angle += this.started ? off * (1 - Math.exp(-dt / TURN)) : off;
    this.started = true;
  }

  /** Place on the map for a place in the world; 1 is the rim, x to the right and y down. */
  project(p: Vec2, centre: Vec2, range: number): { x: number; y: number } {
    const dx = (p.x - centre.x) / range, dz = (p.z - centre.z) / range, c = Math.cos(this.angle), s = Math.sin(this.angle);
    return { x: (dz * c - dx * s) * (this.mirrored ? -1 : 1), y: -(dx * c + dz * s) };
  }
}

/** Moves a place outside the map to its rim. */
export function toRim(p: { x: number; y: number }, rim = 1): { x: number; y: number; outside: boolean } {
  const d = Math.hypot(p.x, p.y);
  return d <= rim ? { ...p, outside: false } : { x: (p.x / d) * rim, y: (p.y / d) * rim, outside: true };
}

/** Whether a room lies higher or lower than the player. */
export const level = (room: Vec3, player: Vec3): '' | '▲' | '▼' => (room.y - player.y > LEVEL ? '▲' : player.y - room.y > LEVEL ? '▼' : '');

export interface Way { goal: 'nest' | NodeId; label: string; points: Vec3[]; distance: number }

/** The way that the map marks: home with food, to the store when hungry or loaded, else out. */
export function wayFor(o: { nest: Nest; position: Vec3; inside: boolean; carrying: FoodKind | null; hungry: boolean }): Way {
  const p = o.position;
  if (!o.inside) { const e = o.nest.at('E'); return { goal: 'nest', label: 'Nest', points: [p, e], distance: Math.hypot(e.x - p.x, e.z - p.z) }; }
  const goal = o.carrying || o.hungry ? 'S' : 'E', points = [p, ...o.nest.path(p, goal)];
  let distance = 0;
  for (let i = 1; i < points.length; i++) distance += len(sub(points[i], points[i - 1]));
  return { goal, label: goal === 'S' ? 'Store' : 'Exit', points, distance };
}
