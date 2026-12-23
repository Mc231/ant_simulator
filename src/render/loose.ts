import * as THREE from 'three/webgpu';
import type { FoodKind } from '../sim/config';
import { flying, landed, MOST_LOOSE, type Piece } from '../sim/food';
import { KINDS } from '../sim/store';
import { carried } from './sets';

export interface LooseFood { group: THREE.Group; draw(pieces: readonly Piece[], alpha: number): void }

/** All loose food, one mesh per kind. It is sent to the graphics card only when a piece comes, goes or falls. */
export function createLoose(): LooseFood {
  const group = new THREE.Group(), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), way = new THREE.Euler(), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const meshes = Object.fromEntries(KINDS.map((kind) => {
    const { geometry, material } = carried(kind), m = new THREE.InstancedMesh(geometry, material, MOST_LOOSE);
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0;
    group.add(m);
    return [kind, m];
  })) as Record<FoodKind, THREE.InstancedMesh>;
  let shown = '', of: readonly Piece[] = [];
  const draw = (pieces: readonly Piece[], alpha: number) => {
    const falls = pieces.some((p) => !landed(p)), now = falls ? '' : pieces.map((p) => p.id).join();
    // Another colony has another list, whose numbers begin anew.
    if (!falls && now === shown && of === pieces) return;
    shown = falls ? 'falling' : now; of = pieces;
    for (const k of KINDS) meshes[k].count = 0;
    for (const p of pieces) {
      const m = meshes[p.kind], q = flying(p, alpha), left = landed(p) ? 0 : 1 - Math.min(1, (p.time + alpha) / p.flight);
      // Each lies in its own way, and tumbles until it does.
      turn.setFromEuler(way.set(left * 5, p.id * 2.4, left * 3));
      m.setMatrixAt(m.count++, matrix.compose(at.set(q.x, q.y, q.z), turn, one));
    }
    for (const k of KINDS) if (meshes[k].count) { meshes[k].instanceMatrix.clearUpdateRanges(); meshes[k].instanceMatrix.addUpdateRange(0, meshes[k].count * 16); meshes[k].instanceMatrix.needsUpdate = true; }
  };
  return { group, draw };
}
