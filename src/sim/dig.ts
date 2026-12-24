import type { Vec2 } from './config';
import { fall, falling, resettle, type Loose, type Soil } from './food';
import type { Nest } from './nest';
import type { Rest } from './rest';
import { vec, type Vec3 } from './vec';

/** Loads of soil in room D in all, and after how many of them it grows. */
export const LOADS = 12, STAGE = 4;
/** How far the room is dug once so many loads are out. */
export const stageOf = (dumped: number): number => Math.floor(dumped / STAGE);
/** From how near the wall one can dig. */
const REACH = 0.9;
/** How far from the entrance soil has to go; what is dropped nearer keeps out of the hole. */
export const OUT = 5;
const RIM = 1.6;
/** Depth below the soil from which on a place is in the nest. */
const DEEP = 0.5;
/** Where helpers put their loads, and the player is led to: beside the way to no food. */
export const HEAP: Vec2 = { x: 6.6, z: 0.9 };

/**
 * The soil of room D (chapter-1 §4). Each of the 12 loads is in exactly one place: in the wall, taken by a helper who
 * works on it, in the player's mandibles, lying loose, or dumped.
 */
export class Digging implements Soil {
  /** Loads that nobody has taken yet. */
  wall: number;
  /** Loads let go of where they do not count; they can be picked up again. */
  readonly loose: Loose[] = [];
  /** Crumbs of the dumped loads, only for the picture. */
  readonly heap: Loose[] = [];
  /** The room has grown in this tick. */
  grew = false;
  private nextId = 0;

  /** @param soil height of the ground @param rest where something comes to rest that is let go */
  constructor(public dumped: number, private readonly nest: Nest, private readonly soil: (x: number, z: number) => number, private readonly rest: (p: Vec3, lying: readonly Vec3[], zone?: number) => Rest) {
    this.wall = LOADS - dumped;
    nest.digStage = stageOf(dumped);
    for (let i = 0; i < dumped; i++) this.pour(this.onHeap, true);
  }

  /** Height of the ground. */
  level(p: Vec2): number { return this.soil(p.x, p.z); }
  private get onHeap(): Vec3 { return vec(HEAP.x, this.level(HEAP), HEAP.z); }
  private get lying(): Vec3[] { return [...this.loose, ...this.heap]; }

  diggable(p: Vec3): boolean { const d = this.nest.distance(p); return d < 0 && d > -REACH && this.nest.inRoom('D', p); }
  /** Whether soil put down here is out of the way. */
  counts(p: Vec3): boolean { return Math.hypot(p.x, p.z) >= OUT && this.soil(p.x, p.z) - p.y < DEEP; }

  take(): boolean { if (!this.wall) return false; this.wall--; return true; }
  /** A load that was taken is in the wall again. */
  back(): void { this.wall++; }
  /** A helper has carried its load out. */
  finish(): void { this.pour(this.onHeap, true); this.count(); }

  putDown(p: Vec3): boolean {
    if (!this.counts(p)) { this.lose(p); return false; }
    this.pour(p);
    this.count();
    return true;
  }
  /** Lets go of a load without counting it, wherever that is. */
  lose(p: Vec3): void { this.loose.push(falling(p, this.rest(p, this.lying, RIM), this.nextId++)); }
  pickUp(l: Loose): void { this.loose.splice(this.loose.indexOf(l), 1); }

  /** One tick, before anybody digs. */
  step(): void { this.grew = false; fall(this.loose); fall(this.heap); }
  /** The floor has moved away below some loads. */
  settle(moved: (p: Vec3) => boolean): void { resettle(this.loose, moved, this.rest); }

  private pour(p: Vec3, lies = false): void { this.heap.push(falling(p, this.rest(p, this.lying, OUT), this.nextId++, lies)); }
  private count(): void {
    const stage = stageOf(++this.dumped);
    this.grew ||= stage !== this.nest.digStage;
    this.nest.digStage = stage;
  }

  /** Numbers for the fingerprint of the session. */
  get state(): number[] { return [this.wall, this.dumped, ...this.loose.flatMap((l) => [l.id, l.x, l.y, l.z, l.time])]; }
}
