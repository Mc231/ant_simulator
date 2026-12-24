import * as THREE from 'three/webgpu';
import type { Session } from '../game/session';
import { flying, landed, MOST_LOOSE, type Load, type Loose } from '../sim/food';
import { KINDS } from '../sim/store';
import { carried } from './sets';

export interface LooseThings { group: THREE.Group; draw(alpha: number): void }

/** Loose food and soil. Each list is sent to the graphics card only when a piece comes, goes or falls. */
export function createLoose(game: () => Session): LooseThings {
  const group = new THREE.Group(), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), way = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3();
  const meshes = Object.fromEntries([...KINDS, 'soil' as const].map((kind) => {
    const { geometry, material } = carried(kind), m = new THREE.InstancedMesh(geometry, material, MOST_LOOSE);
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0;
    group.add(m);
    return [kind, m];
  })) as Record<Load, THREE.InstancedMesh>;
  /** Draws pieces of the given kinds, if anything about them has changed. */
  const list = <T extends Loose>(kinds: readonly Load[], kindOf: (p: T) => Load) => {
    let shown = '', of: unknown = null;
    return (pieces: readonly T[], owner: unknown, alpha: number) => {
      // While one falls also how far: in a pause nothing moves.
      const falls = pieces.some((p) => !landed(p)), now = falls ? `${pieces.map((p) => `${p.id}:${p.time}`).join()} ${alpha}` : pieces.map((p) => p.id).join();
      // Another colony has another list, whose numbers begin anew.
      if (now === shown && of === owner) return;
      shown = now; of = owner;
      for (const k of kinds) meshes[k].count = 0;
      for (const p of pieces.slice(-MOST_LOOSE)) {
        const kind = kindOf(p), m = meshes[kind], q = flying(p, alpha), left = landed(p) ? 0 : 1 - Math.min(1, (p.time + alpha) / p.flight);
        // Each lies in its own way, and tumbles until it does. No two loads of soil are of one size.
        turn.setFromEuler(way.set(left * 5, p.id * 2.4, left * 3));
        m.setMatrixAt(m.count++, matrix.compose(at.set(q.x, q.y, q.z), turn, size.setScalar(kind === 'soil' ? 0.9 + 0.35 * ((p.id * 0.618) % 1) : 1)));
      }
      for (const k of kinds) if (meshes[k].count) { meshes[k].instanceMatrix.clearUpdateRanges(); meshes[k].instanceMatrix.addUpdateRange(0, meshes[k].count * 16); meshes[k].instanceMatrix.needsUpdate = true; }
    };
  };
  const food = list<Session['food']['loose'][number]>(KINDS, (p) => p.kind), soil = list(['soil'], () => 'soil');
  const draw = (alpha: number) => {
    const { food: f, digging } = game();
    food(f.loose, f, alpha);
    soil([...digging.heap, ...digging.loose], digging, alpha);
  };
  return { group, draw };
}
