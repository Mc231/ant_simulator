import { Locomotion, STANCE, type World } from '../sim/locomotion';
import type { Capsule } from '../sim/queen';
import type { Stem } from '../sim/stems';
import { add, vec, type Vec3 } from '../sim/vec';
import type { Body } from './session';

/** The player's body, walking on anything. */
export class PlayerBody implements Body {
  /** @param face where the player looks; in first person the body turns there. Undefined: it walks head first */
  constructor(readonly walk: Locomotion, private readonly world: World, private readonly face: () => Vec3 | undefined = () => undefined) {}
  get position(): Vec3 { return this.walk.position; }
  get speed(): number { return this.walk.speed; }
  get heading(): Vec3 { return this.walk.heading; }
  get up(): Vec3 { return this.walk.up; }
  get falling(): boolean { return this.walk.falling; }
  get stem(): Stem | null { return this.walk.stem; }
  climb(): void { this.walk.climb(); }
  release(): void { this.walk.release(); }
  avoid(solid: readonly Capsule[]): void { this.walk.solid = solid; }
  place(p: Vec3): void { const floor = this.world.ray(p, vec(0, -1, 0), 20); this.walk.place(add(floor?.point ?? p, vec(0, STANCE, 0)), vec(-1, 0, 0)); }
  step(move: Vec3, maxSpeed: number): void { this.walk.step(move, maxSpeed, this.face()); }
}
