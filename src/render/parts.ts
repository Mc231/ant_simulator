import * as THREE from 'three/webgpu';
import { attribute, Fn, instanceIndex } from 'three/tsl';
import type { N } from './tsl-util';

/** What the graphics card is told per draw: indices, instances, first index, base vertex, first instance. */
const WORDS = 5, BYTES = WORDS * 4;
/**
 * All draw commands lie in one buffer: the browser checks each buffer of commands in a step of its own before every
 * pass, and twenty of those cost the graphics card more than the drawing.
 */
const ROOM = 1 << 16, commands = new THREE.IndirectStorageBufferAttribute(new Uint32Array(ROOM * WORDS), WORDS);
let taken = 0;

/** Number of a piece among its kind. It stays the same when `split` changes the order in memory, and with it the piece's colour. */
export const pieceIndex: N = (Fn as N)((_: N, builder: N) => (builder.hasGeometryAttribute('piece') ? (attribute('piece', 'float') as N).add(0.5).toUint() : instanceIndex))();

/** The same shape as an object of its own, so that it can be drawn in parts; the numbers in it are shared. */
function shared(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = new THREE.BufferGeometry();
  c.index = g.index;
  for (const [name, a] of Object.entries(g.attributes)) c.setAttribute(name, a);
  if (!g.boundingSphere) g.computeBoundingSphere();
  c.boundingSphere = g.boundingSphere!.clone();
  return c;
}

/**
 * Draws of a large mesh only the parts that the camera of the present pass can see, for the picture as well as for the shadows.
 * A part is a stretch of the instances or of the triangles, with a sphere round it. Nothing is moved or copied for this:
 * every stretch of neighbouring parts has its ready-made draw command, and per pass only the choice of commands changes.
 */
export class Parts {
  /** Centre and radius per part; a negative radius means that it is empty. */
  readonly spheres: Float32Array;
  /** Parts that are left out for now, whatever the camera sees. */
  hidden: Uint8Array | null = null;
  /** Parts farther away from the camera than this are left out. */
  reach = Infinity;
  private readonly first: number;
  private readonly frustum = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly eye = new THREE.Vector3();

  /**
   * @param starts first instance (or index) of every part, and the end of the last one
   * @param of what the parts consist of
   * @param longest most parts per draw command
   */
  constructor(readonly mesh: THREE.Mesh, starts: ArrayLike<number>, of: 'instances' | 'indices', private readonly longest = 16) {
    const n = starts.length - 1, g = mesh.geometry = shared(mesh.geometry), all = g.index!.count;
    this.first = taken;
    if ((taken += n * longest) > ROOM) throw new Error('No room for more draw commands');
    this.spheres = new Float32Array(n * 4).fill(-1);
    for (let i = 0, w = this.first * WORDS; i < n; i++) for (let k = 0; k < longest; k++, w += WORDS) {
      const first = starts[i], count = starts[Math.min(n, i + k + 1)] - first;
      (commands.array as Uint32Array).set(of === 'instances' ? [all, count, 0, 0, first] : [count, 1, first, 0, 0], w);
    }
    g.setIndirect(commands, []);
    commands.needsUpdate = true;
    mesh.frustumCulled = false;
    // Called for every pass, with the camera of the shadow map as well.
    mesh.onBeforeRender = (renderer, _scene, camera) => {
      // A device that cannot start a draw at a later instance draws all of them.
      if (of === 'instances' && !(renderer as unknown as THREE.WebGPURenderer).hasFeature('indirect-first-instance')) g.indirect = null;
      else g.indirectOffset = this.seen(camera);
    };
  }

  private seen(camera: THREE.Camera): number[] {
    const { spheres: s, hidden, longest } = this, draws: number[] = [], n = s.length / 4;
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const planes = this.frustum.planes;
    const { x: ex, y: ey, z: ez } = this.eye.setFromMatrixPosition(camera.matrixWorld);
    let from = -1;
    for (let i = 0; i <= n; i++) {
      let visible = i < n && s[i * 4 + 3] >= 0 && !hidden?.[i] && (this.reach === Infinity || Math.hypot(s[i * 4] - ex, s[i * 4 + 1] - ey, s[i * 4 + 2] - ez) - s[i * 4 + 3] < this.reach);
      for (let p = 0; visible && p < 6; p++) { const { normal: v, constant } = planes[p]; visible = v.x * s[i * 4] + v.y * s[i * 4 + 1] + v.z * s[i * 4 + 2] + constant >= -s[i * 4 + 3]; }
      if (visible && from < 0) from = i;
      if (from >= 0 && (!visible || i - from === longest)) { draws.push((this.first + from * longest + i - from - 1) * BYTES); from = visible ? i : -1; }
    }
    return draws;
  }
}

const centre = new THREE.Vector3();

/** Smallest box round pieces, collected one by one, as the sphere of a part. */
export class Hull {
  private readonly box = new THREE.Box3();
  add(m: THREE.Matrix4, sphere: THREE.Sphere): void {
    const r = sphere.radius * m.getMaxScaleOnAxis();
    centre.copy(sphere.center).applyMatrix4(m);
    this.box.expandByPoint(centre.clone().addScalar(r)).expandByPoint(centre.addScalar(-r));
  }
  write(spheres: Float32Array, part: number): void {
    if (this.box.isEmpty()) { spheres[part * 4 + 3] = -1; return; }
    this.box.getCenter(centre).toArray(spheres, part * 4);
    spheres[part * 4 + 3] = centre.distanceTo(this.box.max);
  }
}

/** Sorts the pieces of a mesh that never changes into cubes of space and draws it in parts. */
export function split(im: THREE.InstancedMesh, size: number): Parts {
  const at = new THREE.Vector3(), all = Array.from({ length: im.count }, (_, i) => {
    const m = new THREE.Matrix4();
    im.getMatrixAt(i, m); at.setFromMatrixPosition(m).divideScalar(size).floor();
    return { i, m, cube: `${at.x},${at.y},${at.z}`, order: ((at.y + 512) * 1024 + at.z + 512) * 1024 + at.x + 512 };
  }).sort((a, b) => a.order - b.order || a.i - b.i);
  const starts = all.flatMap(({ cube }, k) => (k && all[k - 1].cube === cube ? [] : [k])).concat(all.length), parts = new Parts(im, starts, 'instances'), sphere = im.geometry.boundingSphere!;
  all.forEach(({ m }, k) => im.setMatrixAt(k, m));
  im.geometry.setAttribute('piece', new THREE.InstancedBufferAttribute(Float32Array.from(all, ({ i }) => i), 1));
  for (let p = 0; p + 1 < starts.length; p++) {
    const hull = new Hull();
    for (let k = starts[p]; k < starts[p + 1]; k++) hull.add(all[k].m, sphere);
    hull.write(parts.spheres, p);
  }
  return parts;
}

/** Sorts the triangles of a shape that never changes into cubes of space and draws it in parts. */
export function carve(mesh: THREE.Mesh, size: number): Parts {
  const { index, attributes } = mesh.geometry, from = index!.array, p = attributes.position, corner = new THREE.Vector3(), cubes = new Map<string, number[]>();
  for (let t = 0; t < from.length; t += 3) {
    corner.fromBufferAttribute(p, from[t]).divideScalar(size).floor();
    const cube = `${corner.x},${corner.y},${corner.z}`, list = cubes.get(cube);
    if (list) list.push(from[t], from[t + 1], from[t + 2]); else cubes.set(cube, [from[t], from[t + 1], from[t + 2]]);
  }
  const starts = [0], sorted = new Uint32Array(from.length);
  for (const list of cubes.values()) { sorted.set(list, starts[starts.length - 1]); starts.push(starts[starts.length - 1] + list.length); }
  mesh.geometry.setIndex(new THREE.BufferAttribute(sorted, 1));
  const parts = new Parts(mesh, starts, 'indices'), box = new THREE.Box3();
  [...cubes.values()].forEach((list, k) => {
    box.makeEmpty();
    for (const i of list) box.expandByPoint(corner.fromBufferAttribute(p, i));
    box.getCenter(corner).toArray(parts.spheres, k * 4);
    parts.spheres[k * 4 + 3] = corner.distanceTo(box.max);
  });
  return parts;
}
