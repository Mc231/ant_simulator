import * as THREE from 'three/webgpu';
import { rng } from './noise';

const GONE = new THREE.Matrix4().makeScale(0, 0, 0);

export interface FieldKind {
  meshes: { geometry: THREE.BufferGeometry; material: THREE.Material }[];
  /** Size of a square cell, cells per side (odd), pieces per cell and mesh. */
  cell: number; across: number; count: number;
  shadow?: boolean;
  /** Puts one piece somewhere in the cell that starts at (x, z), or leaves it out. */
  place(rand: () => number, x: number, z: number, mesh: number, n: number): THREE.Matrix4 | null;
}

/**
 * Litter around the ant. Every cell of the world has its own fixed content, but only the cells near the ant exist;
 * a cell that drops out on one side gives its place in memory to the one that comes in on the other.
 */
export class Field {
  readonly meshes: THREE.InstancedMesh[];
  private readonly holds: string[];

  constructor(private readonly kind: FieldKind, private readonly seed: number) {
    const n = kind.across ** 2;
    this.holds = Array.from({ length: n }, () => '');
    this.meshes = kind.meshes.map(({ geometry, material }) => {
      const m = new THREE.InstancedMesh(geometry, material, n * kind.count);
      m.castShadow = kind.shadow !== false;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return m;
    });
  }

  /** Content of a cell, per mesh; always the same for the same cell. */
  pieces(i: number, j: number): (THREE.Matrix4 | null)[][] {
    const { cell, count, meshes, place } = this.kind, rand = rng((Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ this.seed) >>> 0);
    return meshes.map((_, k) => Array.from({ length: count }, (_, n) => place(rand, i * cell, j * cell, k, n)));
  }

  /** Fills missing cells, nearest first. @param budget most cells to fill now */
  update(x: number, z: number, budget: number): number {
    const { cell, across, count } = this.kind, half = (across - 1) / 2, ci = Math.floor(x / cell), cj = Math.floor(z / cell);
    const missing: [number, number, number, number][] = [], wrap = (v: number) => ((v % across) + across) % across;
    for (let j = cj - half; j <= cj + half; j++) for (let i = ci - half; i <= ci + half; i++) {
      const slot = wrap(j) * across + wrap(i);
      if (this.holds[slot] !== `${i},${j}`) missing.push([Math.hypot(i - ci, j - cj), i, j, slot]);
    }
    if (!missing.length) return 0;
    missing.sort((a, b) => a[0] - b[0]);
    for (const [, i, j, slot] of missing.slice(0, budget)) {
      this.holds[slot] = `${i},${j}`;
      this.pieces(i, j).forEach((list, k) => { list.forEach((p, c) => { this.meshes[k].setMatrixAt(slot * count + c, p ?? GONE); }); });
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
    return Math.min(budget, missing.length);
  }
}
