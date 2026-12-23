import type { Body } from '../game/session';
import type { Hit, World } from './locomotion';
import { add, scale, vec, type Vec3 } from './vec';
import { DT, type Layout } from './config';
import { makeStem, type Stem } from './stems';

/** Moves on a flat floor without turning or ramps. */
export class FlatBody implements Body {
  position: Vec3;
  speed = 0;
  heading: Vec3 = { x: 1, y: 0, z: 0 };
  stem: Stem | null = null;
  falling = false;
  constructor(x = 0, z = 0) { this.position = { x, y: 0, z }; }
  place(p: Vec3): void { this.position = p; }
  step(move: Vec3, maxSpeed: number): void {
    const l = Math.hypot(move.x, move.z);
    this.speed = l ? maxSpeed : 0;
    if (l) this.position = { x: this.position.x + (move.x / l) * maxSpeed * DT, y: 0, z: this.position.z + (move.z / l) * maxSpeed * DT };
  }
}
export const OPEN: Layout = { sources: [{ id: 'A', kind: 'fruit', x: 20, z: 0, units: 12, raised: false }, { id: 'B', kind: 'meat', x: 0, z: 90, units: 20, raised: true }], obstacles: [] };

export interface Box { min: Vec3; max: Vec3 }
/** Solid boxes, hit from outside only. */
export class Boxes implements World {
  constructor(private readonly boxes: Box[]) {}
  terrain(): number { return 0; }
  ray(o: Vec3, d: Vec3, max: number): Hit | null {
    let best: Hit | null = null;
    for (const b of this.boxes) {
      let near = -Infinity, far = Infinity, normal = vec(0, 0, 0);
      for (const k of ['x', 'y', 'z'] as const) {
        if (Math.abs(d[k]) < 1e-12) { if (o[k] < b.min[k] || o[k] > b.max[k]) near = Infinity; continue; }
        const a = (b.min[k] - o[k]) / d[k], c = (b.max[k] - o[k]) / d[k];
        if (Math.min(a, c) > near) { near = Math.min(a, c); normal = { ...vec(0, 0, 0), [k]: -Math.sign(d[k]) }; }
        far = Math.min(far, Math.max(a, c));
      }
      if (near < 0 || near > far || near > (best?.distance ?? max)) continue;
      best = { point: add(o, scale(d, near)), normal, distance: near };
    }
    return best;
  }
}
export const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box => ({ min: vec(x0, y0, z0), max: vec(x1, y1, z1) });
export const FLOOR = box(-200, -10, -200, 200, 0, 200);
/** A straight blade of grass, 10 long. */
export const grass = (x: number, z: number, height = 10): Stem => {
  const n = 9, at = Array.from({ length: n }, (_, i) => vec(x, (i / (n - 1)) * height, z));
  return makeStem(at, vec(1, 0, 0), at.map(() => 0.15), at.map(() => 0.02));
};
