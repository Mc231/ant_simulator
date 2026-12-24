import * as THREE from 'three/webgpu';
import { float, Fn, Loop, mix, output, uniform, uniformArray, vec4 } from 'three/tsl';
import type { Vec3 } from '../sim/vec';
import type { N } from './tsl-util';

/** Most balls that darken the soil at a time. */
const MOST = 28;
/** How much of the light a body takes away at most, and how dark a crevice gets. */
const DEEPEST = 0.80, CREVICE = 1.35;

const balls = Array.from({ length: MOST }, () => new THREE.Vector4(0, -1e4, 0, 0)), list = uniformArray(balls, 'vec4'), count = uniform(0, 'int');
/** 0 above ground, 1 deep in the nest. */
export const deep = uniform(0);

/** What a body keeps from the soil round it: a ball for each of its thick parts, gathered anew in every picture. */
interface Ball { x: number; y: number; z: number; r: number; far: number }
let gathered: Ball[] = [], eye: Vec3 = { x: 0, y: 0, z: 0 };
const at = new THREE.Vector3(), size = new THREE.Vector3();
const measured = new WeakMap<THREE.BufferGeometry, { centre: THREE.Vector3; radius: number }>();

/**
 * Shadows where something touches the soil of the nest. The only lamp down there is at the ant's own head, so that every shadow lies hidden behind what
 * casts it, and the light from the walls, in which bodies would stand out from the ground, is not worked out. Two cheap things take its place:
 * - balls for the bodies: the soil works out how much of its sky each of them covers. It follows any slope, moves with the body and cannot flicker;
 * - the ambient occlusion that is there anyway (`Stage`) dims the lamps too, deep in the nest. That is what seats legs, clods, eggs and stones.
 */
export const shelter = {
  /** Before every picture. @param from where it is taken from: the nearest bodies count @param k 0 above ground, 1 deep in the nest */
  begin(from: Vec3, k: number): void { gathered = []; eye = from; deep.value = k; },
  /** A round body in the world. */
  ball(p: Vec3, r: number): void { if (deep.value > 0) gathered.push({ x: p.x, y: p.y, z: p.z, r, far: Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) - r * 3 }); },
  /** A part of a body, once its matrix is right: a ball of the size of its shape. */
  part(m: THREE.Mesh): void {
    if (deep.value <= 0) return;
    m.updateWorldMatrix(true, false);
    let known = measured.get(m.geometry);
    if (!known) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const box = m.geometry.boundingBox!; box.getSize(size);
      measured.set(m.geometry, known = { centre: box.getCenter(new THREE.Vector3()), radius: Math.cbrt(size.x * size.y * size.z) / 2 });
    }
    shelter.ball(at.copy(known.centre).applyMatrix4(m.matrixWorld), known.radius * m.matrixWorld.getMaxScaleOnAxis());
  },
  /** After everybody is in their place. */
  end(): void {
    if (gathered.length > MOST) gathered.sort((a, b) => a.far - b.far).length = MOST;
    gathered.forEach(({ x, y, z, r }, i) => balls[i].set(x, y, z, r));
    count.value = gathered.length;
  },
};

/** How much light reaches a point of the soil past the bodies near it. @param p in the world @param n away from the soil */
export function sheltered(p: N, n: N): N {
  return (Fn as N)(() => {
    const open: N = float(1).toVar();
    Loop({ start: 0, end: count as N, type: 'int' }, ({ i }: N) => {
      // The share of its sky that a ball covers, seen from there.
      const ball: N = (list as N).element(i), to: N = ball.xyz.sub(p).toVar(), l2: N = to.dot(to), cover: N = n.dot(to).div(l2.sqrt()).mul(0.75).add(0.25).max(0).mul(ball.w.mul(ball.w).mul(1.7).div(l2.max(1e-4))).clamp(0, 1);
      open.mulAssign(cover.mul(DEEPEST).oneMinus());
    });
    return open;
  })();
}

/** What a material shows in the end, dimmed in crevices where the lamps of the nest shine alone. The pass that finds the crevices has no such light itself. */
export const dimmed: N = (Fn as N)((_: N, builder: N) => {
  const ao: N = builder.context.ao;
  return ao ? vec4((output as N).rgb.mul(mix(float(1), (ao as N).pow(CREVICE), deep)), (output as N).a) : output;
})();
