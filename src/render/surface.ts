import * as THREE from 'three/webgpu';
import { MeshBVH } from 'three-mesh-bvh';
import type { Frame, Plant } from '../sim/gait';
import { airWorld } from '../sim/airworld';
import { NEST_RADIUS } from '../sim/config';
import type { World } from '../sim/locomotion';
import type { Nest } from '../sim/nest';
import { add, len, norm, scale, sub, vec, type Vec3 } from '../sim/vec';
import type { Surface } from './ground';
import { simplified } from './scenery';

export interface ClimbWorld extends World {
  /** Where a foot stands that wants to be at `at`, and on what. */
  plant: Plant;
}

const CELL = 0.22, SOLE = 0.004;
/** How far below its resting height a foot can reach. */
const DROP = 0.2;

/** The thatch of the nest carries the ants a little above the soil. */
export const mound = (x: number, z: number): number => { const r = Math.hypot(x, z); return 0.25 * Math.min(1, Math.max(0, (NEST_RADIUS - r) / 0.8)) * Math.min(1, Math.max(0, (r - 0.8) / 0.3)); };

/**
 * Everything the ant can walk on. The body follows a softened copy of the ground, worked out only where it is needed;
 * the feet find the exact one. Solid things are searched as one simplified mesh.
 * @param half half the side of the area, @param cover thickness of loose material on the ground that carries the ant
 */
export function createClimbWorld(ground: Surface, solids: THREE.Mesh[], half: number, cover: (x: number, z: number) => number = () => 0, stems?: World['stems'], nest?: Nest): ClimbWorld {
  const n = Math.ceil((2 * half) / CELL) + 1, known = new Float32Array(n * n).fill(NaN);
  const knot = (i: number, j: number): number => {
    i = Math.min(n - 1, Math.max(0, i)); j = Math.min(n - 1, Math.max(0, j));
    const k = j * n + i;
    if (Number.isNaN(known[k])) {
      const x = i * CELL - half, z = j * CELL - half, e = 0.15, h = ground.height;
      known[k] = (h(x, z) * 2 + h(x - e, z) + h(x + e, z) + h(x, z - e) + h(x, z + e)) / 6 + cover(x, z);
    }
    return known[k];
  };
  const soft = (x: number, z: number): number => {
    const u = (x + half) / CELL, v = (z + half) / CELL, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    return (knot(i, j) * (1 - f) + knot(i + 1, j) * f) * (1 - g) + (knot(i, j + 1) * (1 - f) + knot(i + 1, j + 1) * f) * g;
  };
  const air = airWorld(soft, nest);

  const pos: number[] = [], index: number[] = [], v = new THREE.Vector3();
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

  const ray: World['ray'] = (o, d, max) => {
    const floor = air.ray(o, d, max);
    r.origin.set(o.x, o.y, o.z); r.direction.set(d.x, d.y, d.z);
    const h = bvh.raycastFirst(r, THREE.FrontSide, 0, floor?.distance ?? max);
    // The buried part of a stone or branch is out of reach.
    if (!h?.face || h.point.y < soft(h.point.x, h.point.z) - 0.03) return floor;
    const { x, y, z } = h.face.normal;
    return { point: vec(h.point.x, h.point.y, h.point.z), normal: vec(x, y, z), distance: h.distance, solid: true };
  };
  const exact = (p: Vec3, normal: Vec3): Vec3 => {
    if (nest && Math.hypot(p.x, p.z) < 18 && nest.distance(p) < 0.15) return add(p, normal, SOLE);
    const y = ground.height(p.x, p.z) + cover(p.x, p.z);
    return normal.y > 0.4 && Math.abs(y - p.y) < 0.3 ? vec(p.x, y + SOLE, p.z) : add(p, normal, SOLE);
  };
  const plant: Plant = (want, f: Frame) => {
    // First whatever lies between the body and the foot, such as a wall; then the surface below the foot.
    const from = add(f.position, f.up, 0.12), reach = sub(want, from), side = ray(from, norm(reach), len(reach) * 1.05);
    const hit = side ?? ray(add(want, f.up, 0.4), scale(f.up, -1), 0.4 + DROP);
    return { at: hit ? exact(hit.point, hit.normal) : want, ground: hit?.solid ? 'wood' : 'soil' };
  };
  return { ray, plant, terrain: soft, depth: air.depth, stems };
}

/** Whether something solid that the layout of the forest does not know lies on the ground at a place, such as a slab of bark. Every place is looked at once. */
export function litterOn(ground: ClimbWorld): (x: number, z: number) => boolean {
  const CELL = 0.25, known = new Map<number, boolean>();
  return (x, z) => {
    const i = Math.round(x / CELL), k = Math.round(z / CELL), key = (i + 4096) * 8192 + k + 4096;
    let there = known.get(key);
    if (there === undefined) { const at = vec(i * CELL, ground.terrain(i * CELL, k * CELL) + 1.6, k * CELL), hit = ground.ray(at, vec(0, -1, 0), 1.4); known.set(key, there = hit !== null); }
    return there;
  };
}
