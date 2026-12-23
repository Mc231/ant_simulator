import type { Body } from '../game/run';
import type { Vec3 } from './food';
import { DT, type Layout } from './config';

/** Moves on a flat floor without turning or ramps. */
export class FlatBody implements Body {
  position: Vec3;
  speed = 0;
  constructor(x = 0, z = 0) { this.position = { x, y: 0, z }; }
  step(move: Vec3, maxSpeed: number): void {
    const l = Math.hypot(move.x, move.z);
    this.speed = l ? maxSpeed : 0;
    if (l) this.position = { x: this.position.x + (move.x / l) * maxSpeed * DT, y: 0, z: this.position.z + (move.z / l) * maxSpeed * DT };
  }
}
export const OPEN: Layout = { sources: [{ id: 'A', x: 20, z: 0, units: 12, raised: false }, { id: 'B', x: 0, z: 90, units: 20, raised: true }], obstacles: [] };
