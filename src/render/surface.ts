import * as THREE from 'three/webgpu';
import { MeshBVH } from 'three-mesh-bvh';
import type { Frame } from '../sim/gait';
import type { World } from '../sim/locomotion';
import { add, len, norm, scale, sub, type Vec3 } from '../sim/vec';
import type { Ground } from './ground';
import { simplified } from './scenery';

export interface ClimbWorld extends World {
  /** Where a foot stands that wants to be at `at`. */
  plant(at: Vec3, frame: Frame): Vec3;
}

const CELL = 0.22, SOLE = 0.004;
/** How far below its resting height a foot can reach. */
const DROP = 0.2;

/** Everything the ant can walk on, as one simplified mesh that is quick to search. */
export function createClimbWorld(ground: Ground, solids: THREE.Mesh[], half: number): ClimbWorld {
  const pos: number[] = [], index: number[] = [];
  // The body follows a softened copy of the ground; the feet find the exact one.
  const n = Math.round((2 * half) / CELL), w = n + 1, raw = new Float32Array(w * w);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) raw[j * w + i] = ground.height(i * CELL - half, j * CELL - half);
  const at = (i: number, j: number) => raw[Math.min(n, Math.max(0, j)) * w + Math.min(n, Math.max(0, i))];
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    pos.push(i * CELL - half, (at(i, j) * 2 + at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) / 6, j * CELL - half);
    if (i < n && j < n) { const a = j * w + i, b = a + w; index.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const v = new THREE.Vector3();
  for (const m of solids) {
    m.updateWorldMatrix(true, false);
    const small = (m.geometry.index?.count ?? 0) <= 36000, g = small ? m.geometry : simplified(m.geometry, 12000), p = g.getAttribute('position'), base = pos.length / 3;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z); }
    if (g.index) for (let i = 0; i < g.index.count; i++) index.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) index.push(base + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  const bvh = new MeshBVH(g), r = new THREE.Ray();

  const ray: World['ray'] = (origin, direction, max) => {
    r.origin.set(origin.x, origin.y, origin.z); r.direction.set(direction.x, direction.y, direction.z);
    const h = bvh.raycastFirst(r, THREE.FrontSide, 0, max);
    if (!h?.face) return null;
    const { x, y, z } = h.face.normal;
    return { point: { x: h.point.x, y: h.point.y, z: h.point.z }, normal: { x, y, z }, distance: h.distance };
  };
  const exact = (p: Vec3, normal: Vec3): Vec3 => {
    const y = ground.height(p.x, p.z);
    return normal.y > 0.4 && Math.abs(y - p.y) < 0.3 ? { x: p.x, y: y + SOLE, z: p.z } : add(p, normal, SOLE);
  };
  const plant: ClimbWorld['plant'] = (want, f) => {
    // First whatever lies between the body and the foot, such as a wall; then the surface below the foot.
    const from = add(f.position, f.up, 0.12), reach = sub(want, from), side = ray(from, norm(reach), len(reach) * 1.05);
    const hit = side ?? ray(add(want, f.up, 0.4), scale(f.up, -1), 0.4 + DROP);
    return hit ? exact(hit.point, hit.normal) : want;
  };
  return { ray, plant, terrain: ground.height };
}
