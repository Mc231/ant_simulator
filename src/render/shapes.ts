import * as THREE from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise2 } from './noise';

/** A bent, tapering tube or blade along +Y, one unit long. */
export function strand(width: number, thick: number, bend: number, sides: number, rows: number, taper: (t: number) => number): THREE.BufferGeometry {
  const v: number[] = [], t: number[] = [], ix: number[] = [];
  for (let r = 0; r <= rows; r++) for (let s = 0; s <= sides; s++) {
    const u = r / rows, a = (s / sides) * Math.PI * 2, w = Math.max(taper(u), 0.02);
    v.push(Math.cos(a) * width * w, u - bend * bend * u * u * 0.4, Math.sin(a) * thick * w + bend * u * u);
    t.push(s / sides, u);
    if (r < rows && s < sides) { const i = r * (sides + 1) + s, j = i + sides + 1; ix.push(i, j, i + 1, j, j + 1, i + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

/** Middle line of a strand with the same bend. */
export const strandAt = (bend: number, u: number): THREE.Vector3 => new THREE.Vector3(0, u - bend * bend * u * u * 0.4, bend * u * u);

/** A curled scrap of dead leaf, about one unit across. */
export function flake(seed: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, 26, 26), p = g.attributes.position, s = (k: number) => Math.sin(seed * 12.9 + k * 78.2);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) * 2, m = Math.max(Math.abs(u), Math.abs(v)) || 1, l = Math.hypot(u, v) || 1;
    const a = Math.atan2(v, u), edge = 0.5 * (0.78 + 0.16 * Math.sin(a * 2 + s(1) * 3) + 0.09 * Math.sin(a * 5 + s(2) * 3) + 0.05 * Math.sin(a * 11 + s(3) * 3));
    const x = (u / l) * m * edge, y = (v / l) * m * edge * 0.75;
    const curl = 0.55 * x * x * (1 + s(4)) + 0.9 * y * y * (0.7 + s(5)) + 0.030 * Math.sin(x * 7 + y * 4 + s(6) * 3) + 0.018 * Math.sin(y * 13 - x * 5 + s(7) * 3);
    p.setXYZ(i, x, curl, y);
  }
  g.computeVertexNormals();
  return g;
}

/** A flat chip of stone, uneven and split at its edges. */
export function chip(): THREE.BufferGeometry {
  const ball = new THREE.IcosahedronGeometry(1, 12), v = new THREE.Vector3();
  // It comes with three corners of its own for every triangle, which would then be lit as if it were flat.
  ball.deleteAttribute('normal'); ball.deleteAttribute('uv');
  const g = mergeVertices(ball, 1e-5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const cut = Math.min(1.05 / Math.max(0.2, Math.abs(v.x * 0.8 + v.z * 0.6)), 0.95 / Math.max(0.2, Math.abs(v.z * 0.9 - v.x * 0.35)), 1.25), rough = 1 + 0.10 * noise2(v.x * 2.3 + 7, v.z * 2.3 + v.y * 1.7) + 0.035 * noise2(v.x * 9, v.z * 9 + v.y * 7);
    v.multiplyScalar(cut * rough);
    // Cut off above and below on the line to the middle: moved straight down, corners would fold over each other at the edge.
    const top = 0.40 + 0.12 * v.x + 0.13 * noise2(v.x * 3 + 3, v.z * 3), over = v.y > top ? top / v.y : v.y < -0.42 ? -0.42 / v.y : 1;
    v.multiplyScalar(over);
    p.setXYZ(i, v.x * 0.34, v.y * 0.30, v.z * 0.25);
  }
  g.computeVertexNormals();
  return g;
}
