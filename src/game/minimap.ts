import type { Vec2 } from '../sim/config';
import type { Load } from '../sim/food';
import { NODE_IDS, type Nest, type NodeId } from '../sim/nest';
import { len, sub, type Vec3 } from '../sim/vec';

/** How far the map reaches from its middle to its rim, in cm; `high` above ground once S2 is done. */
export const RANGE = { out: 45, high: 70, nest: 17 };
/** Rooms with a name on the map. */
export const ROOMS: readonly (readonly [NodeId, string])[] = [['E', 'Exit'], ['S', 'Store'], ['Q', 'Queen'], ['N', 'Nursery'], ['D', 'New room'], ['G', 'Guards']];

/** What a place in the nest is called for whoever stands there. */
const HERE: Partial<Record<NodeId, string>> = { G: 'Guard room', S: 'Store', Q: 'Queen\'s room', N: 'Nursery', D: 'New room' };
/** Where the player is in the nest (nest-way §2.4). Junctions count as tunnels. */
export function placeName(nest: Nest, p: Vec3): string {
  const room = NODE_IDS.find((n) => nest.inRoom(n, p));
  return room ? (HERE[room] ?? 'Tunnel') : nest.axis(p)?.tunnel.from === 'E' ? 'Entrance' : 'Tunnel';
}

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

/** What the star marks: a place above ground, or in a room of the nest. */
export interface Goal { at: Vec3; label: string; room?: NodeId }

/**
 * The way that the map marks. Above ground it leads home. In the nest it leads to the star; if the star is above ground,
 * first to the store for whoever is hungry or has food to bring there, then out. Soil goes straight out.
 */
export function wayFor(o: { nest: Nest; position: Vec3; inside: boolean; carrying: Load | null; hungry: boolean; star?: Goal | null }): Way {
  const p = o.position, room = o.star?.room;
  if (!o.inside) { const e = o.nest.at('E'); return { goal: 'nest', label: 'Nest', points: [p, e], distance: Math.hypot(e.x - p.x, e.z - p.z) }; }
  const goal = room ?? (o.carrying === 'soil' ? 'E' : o.carrying || o.hungry ? 'S' : 'E'), points = [p, ...o.nest.path(p, goal)];
  let distance = 0;
  for (let i = 1; i < points.length; i++) distance += len(sub(points[i], points[i - 1]));
  return { goal, label: room ? o.star!.label : goal === 'S' ? 'Store' : 'Exit', points, distance };
}

/** By how much a place matters on the map: the star, then nest or exit, then the rooms. */
export type Rank = 'star' | 'home' | 'queen' | 'nursery' | 'store' | 'other';
const ORDER: readonly Rank[] = ['star', 'home', 'queen', 'nursery', 'store', 'other'];
export interface Place { at: Vec2; name: string; rank: Rank }
/** A place as it is drawn: in the units of the map from its middle, x to the right and y down; at the rim with an arrow that points there. */
export interface Mark<P extends Place = Place> { place: P; x: number; y: number; outside: boolean; /** Where the arrow points, in radians. */ turn: number }

/** Where marks at the rim stand, as a share of the radius. */
export const RIM = 0.9;
/** The star has its arrow in front of it. */
const STAR_RIM = RIM - 0.06;
/** Around the middle of a mark, half its size: the star, a place, the player. */
const HALF_STAR = 10, HALF_MARK = 7, HALF_PLAYER = 11;
/** The star covers what stands nearer to it than this. */
const COVERS = 8;

/** Every place has a mark, in the order in which they are drawn: nest or exit over the others, the star over these. */
export function marksOf<P extends Place>(places: readonly P[], project: (at: Vec2) => { x: number; y: number }, radius: number): Mark<P>[] {
  return [...places].sort((a, b) => ORDER.indexOf(b.rank) - ORDER.indexOf(a.rank)).map((place) => {
    const m = project(place.at), { x, y, outside } = toRim(m, place.rank === 'star' ? STAR_RIM : RIM);
    return { place, x: x * radius, y: y * radius, outside, turn: Math.atan2(m.y, m.x) };
  });
}

interface Point { x: number; y: number }
/** How far the mark of a danger reaches from its middle: the cross of a tick, the legs of Longshadow. */
export const REACH = { tick: 8.5, boss: 17 };
/** Where a danger is drawn, whole inside the circle. Longshadow is always on the map, a tick only while it is within its range. @param m its place as `MapView.project` gives it */
export function dangerAt(kind: keyof typeof REACH, m: Point, radius: number): Point | null {
  if (kind === 'tick' && Math.hypot(m.x, m.y) > 1) return null;
  const { x, y } = toRim(m, 1 - REACH[kind] / radius);
  return { x: x * radius, y: y * radius };
}
/** The dangers on the map, where they are drawn. */
export interface Dangers { ticks: readonly Point[]; boss: Point | null }

/** A name on the map: its middle, and half the size of its ground. */
export interface Name { text: string; x: number; y: number; halfWidth: number; halfHeight: number; star: boolean }
type Box = Pick<Name, 'x' | 'y' | 'halfWidth' | 'halfHeight'>;
const touch = (a: Box, b: Box) => Math.abs(a.x - b.x) < a.halfWidth + b.halfWidth && Math.abs(a.y - b.y) < a.halfHeight + b.halfHeight;
const square = (x: number, y: number, half: number): Box => ({ x, y, halfWidth: half, halfHeight: half });
/** All directions from a mark in which a name may stand when ticks lie on its usual places. */
const AROUND = Array.from({ length: 32 }, (_, i) => ({ c: Math.cos((i / 16) * Math.PI), s: Math.sin((i / 16) * Math.PI) }));
/** How far away from it, where 1 is close beside it. The name of the star is the only amber one, so it is known also from a little farther. */
const STEP = { star: [1, 1.2, 1.5, 1.8], other: [1, 1.15] };
/** From a point to the ground of a name. */
const gap = (n: Box, p: Point) => Math.hypot(Math.max(0, Math.abs(n.x - p.x) - n.halfWidth), Math.max(0, Math.abs(n.y - p.y) - n.halfHeight));

/**
 * Which names stand on the map and where. The one of the star always does; another only if it touches no name before it, no
 * star, not the player, and not the mark of nest or exit. Nor does it touch Longshadow or stand nearer to its legs than to its own
 * mark, or it would seem to name it. No tick lies on a name: it goes to another side of its mark, and one that finds no
 * place is left out. Only the star's stays then, where the ticks are farthest from its middle.
 * @param width of a word, @param high of its letters, @param radius of the map: all in its units
 */
export function names(marks: readonly Mark[], width: (text: string) => number, high: number, radius: number, { ticks, boss }: Dangers = { ticks: [], boss: null }): Name[] {
  const star = marks.find((m) => m.place.rank === 'star'), home = marks.find((m) => m.place.rank === 'home'), placed: Name[] = [];
  const taken = [square(0, 0, HALF_PLAYER), ...(star ? [square(star.x, star.y, HALF_STAR)] : []), ...(home ? [square(home.x, home.y, HALF_MARK)] : []), ...(boss ? [square(boss.x, boss.y, REACH.boss)] : [])];
  for (const m of [...marks].sort((a, b) => ORDER.indexOf(a.place.rank) - ORDER.indexOf(b.place.rank))) {
    const text = m.place.name, isStar = m === star;
    if (!text || (star && !isStar && Math.hypot(m.x - star.x, m.y - star.y) < COVERS)) continue;
    const near = boss ? Math.hypot(m.x - boss.x, m.y - boss.y) : Infinity;
    if (!isStar && near < REACH.boss + HALF_MARK) continue;
    const halfWidth = width(text) / 2 + 0.25 * high, halfHeight = 0.62 * high, half = !isStar ? HALF_MARK : near < REACH.boss ? REACH.boss + near : HALF_STAR;
    /** The nearest place in which it is whole inside the circle. */
    const inside = (x: number, y: number): Name => {
      const reach = radius - 2, most = Math.sqrt(Math.max(0, reach ** 2 - halfWidth ** 2)) - halfHeight, ty = Math.max(-most, Math.min(most, y)), room = Math.max(0, Math.sqrt(reach ** 2 - (Math.abs(ty) + halfHeight) ** 2) - halfWidth);
      return { text, x: Math.max(-room, Math.min(room, x)), y: ty, halfWidth, halfHeight, star: isStar };
    };
    // From the rim towards the middle; elsewhere on the side away from the player, or else on the other.
    const off = half + halfHeight + 1, side = half + halfWidth + 1, away = m.y > 0 ? 1 : -1, c = Math.cos(m.turn), s = Math.sin(m.turn), pull = Math.min(side / Math.max(Math.abs(c), 1e-6), off / Math.max(Math.abs(s), 1e-6));
    const tries = [...(m.outside ? [inside(m.x - c * pull, m.y - s * pull)] : []), inside(m.x, m.y + away * off), inside(m.x, m.y - away * off), ...(isStar ? [inside(m.x + side, m.y), inside(m.x - side, m.y)] : [])];
    const own = square(m.x, m.y, half - 1), fits = (all: Name[]) => all.filter((n) => !touch(n, own) && ![...taken, ...placed].some((o) => touch(n, o)) && (isStar || !boss || gap(n, boss) - REACH.boss > gap(n, m) - HALF_MARK));
    const usual = fits(tries), clear = (n: Name) => !ticks.some((t) => touch(n, square(t.x, t.y, REACH.tick)));
    // Only a tick sends a name all round its mark, the nearest places to the usual one first.
    const round = (): Name[] => { const { x, y } = usual[0] ?? tries[0]; return fits((isStar ? STEP.star : STEP.other).flatMap((step) => AROUND.map(({ c: a, s: b }) => { const far = step * Math.min(side / Math.max(Math.abs(a), 1e-6), off / Math.max(Math.abs(b), 1e-6)); return inside(m.x + a * far, m.y + b * far); }))).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)); };
    // The name of the star stands nearer to it than to any tick, or it would seem to name that one. Where no such place is free, it is enough that no tick lies on it.
    const its = (n: Name) => clear(n) && !ticks.some((t) => gap(n, t) <= gap(n, m));
    let free = usual.find(isStar ? its : clear);
    if (!free && isStar && ticks.length) free = round().find(its) ?? usual.find(clear);
    if (!free && (usual.length || isStar) && ticks.length) free = round().find(clear);
    if (free) placed.push(free);
    else if (isStar) { const open = (n: Name) => Math.min(...ticks.map((t) => Math.hypot(t.x - n.x, t.y - n.y))); placed.push(usual.length ? usual.reduce((a, b) => (open(b) > open(a) ? b : a)) : tries[0]); }
  }
  return placed;
}
