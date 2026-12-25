/** Runs in the page of the web version, where alone the ground, the thatch and the drawn ant exist. `export.ts` calls it. */
import * as THREE from 'three/webgpu';
import { createAnt } from '../../src/render/ant';
import { behindEyes } from '../../src/render/feelers';
import { mound, type ClimbWorld } from '../../src/render/surface';
import type { GameWorld } from '../../src/render/world';
import type { FollowCamera } from '../../src/game/camera';
import { airWorld } from '../../src/sim/airworld';
import { LEGS, type Frame } from '../../src/sim/gait';
import { add, len, sub, type Vec3 } from '../../src/sim/vec';
import { knotsOf, RINGS, type Tube } from './ground';
import { planter } from './plant';
import { poseOf } from './pose';
import type { Rig } from './rig';
import type { PoseCase } from './walks';

const hook = () => (window as unknown as { __ant: { world: GameWorld; ground: ClimbWorld } }).__ant;
/** Numbers of 32 bits as text, which is how they get out of the page. */
const packed = (v: ArrayLike<number>): string => { const b = new Uint8Array(Float32Array.from(v).buffer); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };

/** The knots on which the body walks. @param first number of the first one, @param half of the area in the game */
export const soft = (first: number, side: number, cell: number, half: number): string => packed(Array.from({ length: side * side }, (_, k) => hook().ground.terrain((first + (k % side)) * cell - half, (first + Math.floor(k / side)) * cell - half)));
/** The ground with thatch on a grid in hundredths. */
export const exact = (half: number, step: number): string => { const n = (2 * half) / step + 1, { terrain } = hook().world; return packed(Array.from({ length: n * n }, (_, k) => { const x = ((k % n) * step - half) / 100, z = (Math.floor(k / n) * step - half) / 100; return terrain.height(x, z) + mound(x, z); })); };
export const places = (xz: number[]): string => { const { terrain } = hook().world; return packed(xz.filter((_, i) => i % 2 === 0).map((x, i) => terrain.height(x, xz[i * 2 + 1]) + mound(x, xz[i * 2 + 1]))); };
export const rings = (): { heights: string; litter: string }[] => { const { terrain } = hook().world; return RINGS.map((_, r) => { const k = knotsOf(r); return { heights: packed(k.map(([x, z]) => terrain.height(x / 100, z / 100))), litter: packed(k.map(([x, z]) => terrain.leafiness(x / 100, z / 100))) }; }); };

/** Height of the soil at the entrance, and the tube that `world.ts` cuts out there. */
export const entrance = (): { y0: number; tube: Tube } => { const { nest } = hook().world, way = nest.tunnels[0]; return { y0: nest.y0, tube: { a: way.points[1], b: way.points[5], r: way.radius[3] - 0.03 } }; };

/** Every piece of the thatch in the order in which it was made: place, turn and size; and the shape of a strand. */
export function thatch(): { pieces: string; position: string; normal: string; uv: string; index: number[]; off: number } {
  const found: THREE.InstancedMesh[] = [];
  hook().world.group.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh && m.geometry.hasAttribute('piece') && m.geometry.getAttribute('position').count === 15 * 9) found.push(m); });
  if (found.length !== 1) throw new Error(`${found.length} meshes look like the thatch`);
  const [im] = found, g = im.geometry, order = g.getAttribute('piece'), m = new THREE.Matrix4(), back = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pieces = new Float32Array(im.count * 10); let off = 0;
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, m); m.decompose(p, q, s); back.compose(p, q, s);
    m.elements.forEach((e, k) => { off = Math.max(off, Math.abs(e - back.elements[k])); });
    pieces.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z], order.getX(i) * 10);
  }
  return { pieces: packed(pieces), position: packed(g.getAttribute('position').array), normal: packed(g.getAttribute('normal').array), uv: packed(g.getAttribute('uv').array), index: [...g.index!.array], off };
}

/** Holds the copy of `plant` against the one of the game. @returns the largest distance between the two, and how many feet stood on wood, which the copy does not know */
export function checkPlant(cases: { want: Vec3; frame: Frame }[]): { off: number; wood: number; missed: number } {
  const { ground, world } = hook(), copy = planter(airWorld(ground.terrain, world.nest), (x, z) => world.terrain.height(x, z) + mound(x, z), world.nest, false); let off = 0, wood = 0, missed = 0;
  for (const { want, frame } of cases) { const real = ground.plant(want, frame); if (real.ground === 'wood') { wood++; continue; } if (real.at === want) missed++; off = Math.max(off, len(sub(real.at, copy(want, frame)))); }
  return { off, wood, missed };
}

/** Holds the copy of the poses against the ant that the game draws. @returns the largest distance of a joint, and of the ends of the axes of body and head */
export async function checkPose(rig: Rig, cases: PoseCase[]): Promise<{ joints: number; axes: number; home: number }> {
  const ant = await createAnt(hook().world.terrain), part = (n: string) => ant.root.getObjectByName(n)!; let joints = 0, axes = 0;
  for (const { time, frame, feet, eyes } of cases) {
    ant.drive({ time, frame, feet });
    if (eyes) behindEyes(ant.root, eyes as FollowCamera);
    ant.root.updateMatrixWorld(true);
    const mine = poseOf(rig, time, frame, feet, eyes), at = (name: string) => new THREE.Vector3().setFromMatrixPosition(part(name).matrixWorld), near = (name: string, p: Vec3) => { joints = Math.max(joints, len(sub(at(name), p))); };
    for (const l of LEGS) { near(`femur_${l}`, mine.legs[l].hip); near(`tibia_${l}`, mine.legs[l].knee); near(`tarsus_${l}`, mine.legs[l].ankle); }
    ['L', 'R'].forEach((s, k) => {
      const [a, elbow, tip] = mine.antennae[k], whip = part(`funiculus_${s}`), way = new THREE.Vector3(0, 0, -1).transformDirection(whip.matrixWorld);
      near(`scape_${s}`, a); near(`funiculus_${s}`, elbow);
      // The whip is not as long as the way to the point it is aimed at; only its direction counts.
      joints = Math.max(joints, len(sub(add(elbow, way, len(sub(tip, elbow))), tip)));
    });
    for (const [name, p] of [['', mine.root], ['head', mine.head]] as const) { const o = name ? part(name) : ant.root; [p.x, p.y, p.z].forEach((axis, k) => { axes = Math.max(axes, len(sub(new THREE.Vector3().setFromMatrixColumn(o.matrixWorld, k).normalize(), axis))); }); joints = Math.max(joints, len(sub(new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), p.at))); }
  }
  return { joints, axes, home: Math.max(...LEGS.map((l) => len(sub(ant.home[l], rig.legs[l].home)))) };
}
