import * as THREE from 'three/webgpu';
import { texture3D } from 'three/tsl';
import { rng } from './noise';
import type { N } from './tsl-util';

const SIZE = 80, CELLS = 14;

/**
 * Tiling 3D texture that replaces per-pixel procedural noise.
 * R: distance to the nearest of 14³ random points (cells). G: smooth noise, 7 periods. B: smooth noise, 20 periods.
 */
function build(): THREE.Data3DTexture {
  const rand = rng(5), pts = Float32Array.from({ length: CELLS ** 3 * 3 }, () => rand());
  const lattice = (n: number) => {
    const v = Float32Array.from({ length: n ** 3 }, () => rand());
    const at = (x: number, y: number, z: number) => v[(z % n) * n * n + (y % n) * n + (x % n)];
    const f = (t: number) => t * t * (3 - 2 * t);
    return (x: number, y: number, z: number) => {
      x *= n; y *= n; z *= n;
      const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), u = f(x - a), w = f(y - b), q = f(z - c);
      const l = (p: number, r: number, t: number) => p + (r - p) * t;
      return l(l(l(at(a, b, c), at(a + 1, b, c), u), l(at(a, b + 1, c), at(a + 1, b + 1, c), u), w),
        l(l(at(a, b, c + 1), at(a + 1, b, c + 1), u), l(at(a, b + 1, c + 1), at(a + 1, b + 1, c + 1), u), w), q);
    };
  };
  const low = lattice(7), high = lattice(20), d = new Uint8Array(SIZE ** 3 * 4);
  for (let z = 0, k = 0; z < SIZE; z++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, k += 4) {
    const px = (x / SIZE) * CELLS, py = (y / SIZE) * CELLS, pz = (z / SIZE) * CELLS;
    const cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
    let best = 9;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let l = -1; l < 2; l++) {
      const o = (((cz + l + CELLS) % CELLS) * CELLS * CELLS + ((cy + j + CELLS) % CELLS) * CELLS + ((cx + i + CELLS) % CELLS)) * 3;
      const dx = cx + i + pts[o] - px, dy = cy + j + pts[o + 1] - py, dz = cz + l + pts[o + 2] - pz;
      best = Math.min(best, dx * dx + dy * dy + dz * dz);
    }
    d[k] = Math.min(1, Math.sqrt(best)) * 255;
    d[k + 1] = low(x / SIZE, y / SIZE, z / SIZE) * 255;
    d[k + 2] = high(x / SIZE, y / SIZE, z / SIZE) * 255;
    d[k + 3] = 255;
  }
  const t = new THREE.Data3DTexture(d, SIZE, SIZE, SIZE);
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  // No mipmaps: three.js cannot generate them for 3D textures on WebGPU.
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

let shared: THREE.Data3DTexture | undefined;

/** @param cellsPerUnit density of the cell pattern at position p */
export function micro(p: N, cellsPerUnit: number): N {
  shared ??= build();
  return texture3D(shared, p.mul(cellsPerUnit / CELLS));
}
