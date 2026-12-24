import * as THREE from 'three/webgpu';
import { positionWorld, smoothstep, vec3 } from 'three/tsl';
import type { Nest } from '../sim/nest';
import { DUG } from '../sim/nest';
import { nestShape } from '../sim/nest-mesh';
import { len, sub } from '../sim/vec';
import { rng } from './noise';
import { simplified, type sceneryKit } from './scenery';
import { carried } from './sets';
import { soiled } from './soil';
import type { N } from './tsl-util';

/** Loose clods in the heap where somebody digs. */
const HEAP = 130;

/** How freshly dug the soil is at a point of the world: 0 from the middle of the tunnel on, 1 in room D. There is no edge where the two walls meet. */
export function freshness(nest: Nest): N {
  const D = nest.at('D'), t = nest.tunnels.find((v) => v.to === 'D')!, half = len(sub(t.points[8], D));
  return smoothstep(half - 0.6, half - 2.4, (positionWorld as N).sub(vec3(D.x, D.y, D.z)).length()) as N;
}

/** Room D with its half of the tunnel, in the 4 stages of digging (chapter-1 §4). All are made at load; `show` changes to another. @param lived whether something would lie where the young will be */
export function createDug(nest: Nest, soil: (x: number, z: number) => number, earth: THREE.Material, grit: THREE.Material, kit: Awaited<ReturnType<typeof sceneryKit>>, lived: (centre: THREE.Vector3, radius: number) => boolean): { group: THREE.Group; show(): void } {
  const group = new THREE.Group(), was = nest.digStage, clod = carried('soil'), crumb = simplified(clod.geometry, 90), grain = simplified(clod.geometry, 40), chip = simplified(kit.st.geometry, 220), chips = soiled(kit.chipMat), clods = soiled(clod.material as THREE.Material);
  const stages = DUG.map((_, stage) => {
    nest.digStage = stage;
    const shape = nestShape(nest, soil, 'dug'), g = new THREE.BufferGeometry(), all = new THREE.Group(), rand = rng(31 + stage), count = shape.position.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(shape.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(shape.normal, 3)); g.setIndex(new THREE.BufferAttribute(shape.index, 1));
    all.add(new THREE.Mesh(g, earth));
    /** Pieces in the wall, `low` of them only on the floor, where they fell. */
    const strew = (geometry: THREE.BufferGeometry, material: THREE.Material, amount: number, low: number, size: () => number, sink: number) => {
      const im = new THREE.InstancedMesh(geometry, material, amount), p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
      for (let i = 0; i < amount;) {
        const k = Math.floor(rand() * count) * 3, s = size();
        p.fromArray(shape.position, k); n.fromArray(shape.normal, k);
        if ((i < low && n.y < 0.55) || lived(p, s * 0.1)) continue;
        im.setMatrixAt(i++, new THREE.Matrix4().compose(p.addScaledVector(n, sink * s), q.setFromEuler(e.set(rand() * 6, rand() * 6, rand() * 6)), new THREE.Vector3(s, s * (0.75 + rand() * 0.6), s)));
      }
      im.computeBoundingSphere();
      all.add(im);
    };
    const wide = 1 + stage * 0.35;
    // Crumbs of the same soil lie where they fell, and some hang in the wall.
    strew(crumb, clods, Math.round(1500 * wide), Math.round(1050 * wide), () => 0.08 + 0.55 * rand() ** 5, 0.03);
    strew(grain, grit, Math.round(5200 * wide), Math.round(3900 * wide), () => 0.09 + 0.25 * rand() ** 3, 0.02);
    strew(chip, chips, Math.round(34 * wide), Math.round(12 * wide), () => 0.9 + 2.6 * rand() ** 2, -0.004);
    // While there is still something to dig, a heap of loose clods lies at the foot of the wall that is being dug away, across from the tunnel: so one sees where to go on.
    if (stage < DUG.length - 1) {
      const D = nest.at('D'), t = nest.tunnels.find((v) => v.to === 'D')!, from = t.points[t.points.length - 3], l = Math.hypot(D.x - from.x, D.z - from.z), ax = (D.x - from.x) / l, az = (D.z - from.z) / l, reach = DUG[stage].x * 0.62;
      const heap = new THREE.InstancedMesh(simplified(clod.geometry, 260), clods, HEAP), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      for (let i = 0; i < HEAP; i++) {
        // Wide along the wall, narrow towards the room; the large ones below, the small ones above.
        const wideways = (rand() + rand() - 1) * reach * 1.05, near = (rand() - 0.35) * 0.42, s = 0.45 + 1.15 * (1 - i / HEAP) ** 1.6 * (0.6 + 0.4 * rand()), p = nest.floor('D', ax * (reach + near) - az * wideways, az * (reach + near) + ax * wideways);
        const high = 0.20 * (i / HEAP) * Math.max(0, 1 - (Math.abs(wideways) / reach) ** 2);
        heap.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y + s * 0.035 + high, p.z), q.setFromEuler(e.set(rand() * 6, rand() * 6, rand() * 6)), new THREE.Vector3(s, s * (0.8 + rand() * 0.4), s)));
      }
      heap.computeBoundingSphere();
      all.add(heap);
    }
    all.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    group.add(all);
    return all;
  });
  nest.digStage = was;
  // All of them are drawn in the first pictures, one behind the other, so that no change has to be prepared later.
  let warming = 4;
  const show = () => { if (warming) { warming--; return; } stages.forEach((s, i) => { s.visible = i === nest.digStage; }); };
  return { group, show };
}
