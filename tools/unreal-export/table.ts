import { Bytes } from './bytes';

/** Heights on a square grid, with straight lines between the knots, as `soft` in `render/surface.ts` reads them. */
export class HeightTable {
  constructor(readonly x0: number, readonly z0: number, readonly spacing: number, readonly side: number, readonly heights: Float32Array) {
    if (heights.length !== side * side || heights.some((h) => !Number.isFinite(h))) throw new Error('Heights are missing');
  }

  readonly at = (x: number, z: number): number => {
    const { side: n, heights: h } = this, u = (x - this.x0) / this.spacing, v = (z - this.z0) / this.spacing, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    const knot = (a: number, b: number) => h[Math.min(n - 1, Math.max(0, b)) * n + Math.min(n - 1, Math.max(0, a))];
    return (knot(i, j) * (1 - f) + knot(i + 1, j) * f) * (1 - g) + (knot(i, j + 1) * (1 - f) + knot(i + 1, j + 1) * f) * g;
  };

  /** The same table with something taken off at every knot. */
  without(cover: (x: number, z: number) => number): HeightTable {
    return new HeightTable(this.x0, this.z0, this.spacing, this.side, this.heights.map((h, k) => h - cover(this.x0 + (k % this.side) * this.spacing, this.z0 + Math.floor(k / this.side) * this.spacing)));
  }

  /** @param y0 height of the soil at the entrance, from which the nest is measured */
  file(y0: number): Uint8Array { return new Bytes('ANTH', 1).whole(this.side, this.side).exact(this.x0, this.z0, this.spacing, y0).numbers(this.heights).all; }
}
