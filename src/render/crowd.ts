import * as THREE from 'three/webgpu';
import { attribute, Fn, normalLocal, positionLocal, positionPrevious, storage, transformNormal, uniform } from 'three/tsl';
import type { N } from './tsl-util';

/** A rigid part of a figure: its shape in every level of detail, and its material. */
export interface Limb { shapes: THREE.BufferGeometry[]; material: THREE.NodeMaterial }

/**
 * Many copies of one jointed figure. All limbs of the same material are one mesh, and the places of all limbs of all
 * figures are one block of numbers, so that a frame needs one upload and few draw calls however many limbs there are.
 */
export class Crowd {
  readonly meshes: THREE.Mesh[] = [];
  private readonly places: THREE.StorageBufferAttribute;
  /** The block holds this frame and the one before it, taking turns; the difference is the motion in the picture. */
  private readonly now = uniform(0, 'uint');
  private readonly before = uniform(0, 'uint');
  private readonly who: THREE.InstancedBufferAttribute[];
  private readonly drawn: number[];
  private readonly half: number;
  private turn = 0;

  /** @param most number of figures there is room for */
  constructor(private readonly limbs: Limb[], most: number) {
    this.half = most * limbs.length;
    this.places = new THREE.StorageBufferAttribute(this.half * 2, 16);
    const levels = limbs[0].shapes.length, all: N = ((storage as N)(this.places, 'mat4', this.half * 2) as N).toReadOnly();
    this.who = Array.from({ length: levels }, () => new THREE.InstancedBufferAttribute(new Float32Array(most), 1));
    this.drawn = Array.from({ length: levels }, () => 0);
    const slot: N = (attribute('who', 'float') as N).add(0.5).toUint().mul(limbs.length).add((attribute('limb', 'float') as N).add(0.5).toUint());
    for (const source of new Set(limbs.map((l) => l.material))) {
      const material = source.clone();
      material.positionNode = (Fn as N)((_: N, builder: N) => {
        const m: N = all.element(slot.add(this.now)).toVar();
        if (builder.needsPreviousData()) (positionPrevious as N).assign(all.element(slot.add(this.before)).mul(positionPrevious).xyz);
        (normalLocal as N).assign((transformNormal as N)(normalLocal, m));
        return m.mul(positionLocal).xyz;
      })();
      for (let level = 0; level < levels; level++) {
        const g = joined(limbs.map((l) => (l.material === source ? l.shapes[level] : null)));
        g.setAttribute('who', this.who[level]);
        g.instanceCount = 0;
        const mesh = new THREE.Mesh(g, material);
        mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.level = level;
        this.meshes.push(mesh);
      }
    }
  }

  /** Starts a new frame without any figures. */
  begin(): void {
    this.turn = 1 - this.turn;
    this.now.value = this.turn * this.half; this.before.value = (1 - this.turn) * this.half;
    this.drawn.fill(0);
  }

  /** Shows a figure. @param id its number, the same in every frame; @param matrixOf world matrix of each limb */
  show(id: number, level: number, matrixOf: (limb: number) => THREE.Matrix4): void {
    this.who[level].setX(this.drawn[level]++, id);
    for (let l = 0; l < this.limbs.length; l++) matrixOf(l).toArray(this.places.array as Float32Array, (this.now.value + id * this.limbs.length + l) * 16);
  }

  end(): void {
    for (const m of this.meshes) (m.geometry as THREE.InstancedBufferGeometry).instanceCount = this.drawn[m.userData.level as number];
    this.who.forEach((w, i) => { if (this.drawn[i]) w.needsUpdate = true; });
    // The motion needs this block again in the next frame, so it is sent even when nobody is in it.
    this.places.addUpdateRange(this.now.value * 16, this.half * 16);
    this.places.needsUpdate = true;
  }
}

/** Shapes joined into one, each corner marked with the number of its limb. Corners that no triangle uses are dropped. */
function joined(shapes: (THREE.BufferGeometry | null)[]): THREE.InstancedBufferGeometry {
  const out = new THREE.InstancedBufferGeometry(), index: number[] = [], limb: number[] = [], first = shapes.find((s) => s !== null)!;
  const columns = Object.entries(first.attributes).map(([name, a]) => ({ name, size: a.itemSize, values: [] as number[] }));
  shapes.forEach((g, l) => {
    if (!g) return;
    const moved = new Map<number, number>(), from = g.index;
    for (let k = 0, n = from?.count ?? g.attributes.position.count; k < n; k++) {
      const v = from ? from.getX(k) : k;
      let to = moved.get(v);
      if (to === undefined) {
        moved.set(v, to = limb.length); limb.push(l);
        for (const { name, size, values } of columns) for (let c = 0; c < size; c++) values.push(g.attributes[name].getComponent(v, c));
      }
      index.push(to);
    }
  });
  for (const { name, size, values } of columns) out.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  out.setAttribute('limb', new THREE.Float32BufferAttribute(limb, 1));
  out.setIndex(index);
  return out;
}
