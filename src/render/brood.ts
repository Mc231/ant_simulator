import * as THREE from 'three/webgpu';
import { attribute, float, mix, normalView, positionLocal, positionViewDirection, smoothstep, uniform, vec3 } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Vec3 } from '../sim/vec';
import { micro } from './micro';
import { shelter } from './shelter';
import { reliefNormal, type N } from './tsl-util';

export type BroodStage = 'egg' | 'larva' | 'cocoon';
export interface BroodItem {
  id: number; stage: BroodStage;
  /** 0 to 1 within the stage. */
  progress: number;
  /** Place on the floor. */
  at: Vec3;
  /** Away from the floor; straight up when left out. */
  up?: Vec3;
}
export interface BroodView {
  group: THREE.Group;
  /** Shows exactly these items. One that is no longer in the list fades out where it lay. */
  draw(dt: number, time: number, items: readonly BroodItem[]): void;
}

/** The models are in millimetres. */
const SCALE = 0.1;
/** Seconds from one stage to the next, and most eggs in one heap. */
const CHANGE = 1.1, HEAP = 8;
/** Room for items that are just fading out. */
const LEAVING = 8;

/** Shared by the brood and by the egg that the nurse carries. The egg's shape is already in world units. */
interface Kit { egg: THREE.BufferGeometry; larva: THREE.BufferGeometry; hair: THREE.BufferGeometry; cocoon: THREE.BufferGeometry; material: Record<BroodStage | 'hair', THREE.NodeMaterial>; clock: { value: number } }
let kit: Promise<Kit> | undefined;

export const broodShapes = (): Promise<Kit> => (kit ??= build());

async function build(): Promise<Kit> {
  const { scene } = await new GLTFLoader().loadAsync('/brood.glb'), shapes = new Map<string, THREE.BufferGeometry>(), clock = uniform(0);
  scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) shapes.set(m.name, m.geometry.scale(SCALE, SCALE, SCALE)); });
  const shape = (n: string) => { const g = shapes.get(n); if (!g) throw new Error(`Brood part missing: ${n}`); return g; };
  const p: N = positionLocal, col: N = attribute('color', 'vec4');

  /** Light passes through: the side turned away from the lamp stays bright and warm. */
  const wet = (through: N, ambient: number) => {
    const m = new THREE.MeshSSSNodeMaterial();
    m.thicknessColorNode = through; m.thicknessAmbientNode = float(ambient); m.thicknessDistortionNode = float(0.4); m.thicknessScaleNode = float(7);
    return m;
  };
  const egg = wet(vec3(0.42, 0.34, 0.22), 0.35), soft: N = micro(p, 60);
  // The rim is clear like jelly, the yolk behind it milky.
  const rim: N = (normalView as N).dot(positionViewDirection).clamp(0, 1).oneMinus().pow(1.8);
  egg.colorNode = mix(col.rgb, col.rgb.mul(vec3(0.62, 0.52, 0.38)), rim).mul(soft.g.mul(0.30).add(0.82));
  egg.normalNode = reliefNormal(soft.g.mul(0.0012));
  egg.roughnessNode = soft.b.mul(0.14).add(0.24);

  const larva = wet(vec3(0.46, 0.29, 0.13), 0.30), pores: N = micro(p, 230), lumps: N = micro(p, 42);
  larva.colorNode = col.rgb.mul(lumps.g.mul(0.30).add(0.84));
  larva.normalNode = reliefNormal(lumps.g.mul(0.0022).add(pores.g.mul(0.0004)));
  larva.roughnessNode = lumps.b.mul(0.16).add(0.20);
  // It draws its head in and stretches again, very slowly. The head end is where the body has bent round.
  const phase: N = attribute('phase', 'float'), end: N = smoothstep(0.10, 0.26, p.x), slow: N = (clock as N).mul(0.7).add(phase.mul(6.28)).sin();
  const alive: N = p.add(vec3(slow.mul(-0.008), slow.mul(0.6).add(1).mul(0.003), slow.mul(0.010)).mul(end));
  larva.positionNode = alive;
  const hair = new THREE.MeshPhysicalNodeMaterial({ color: new THREE.Color(0.75, 0.62, 0.42), roughness: 0.5 });
  hair.positionNode = alive;

  // Silk: threads laid round and round, matt, with a little light coming through.
  const cocoon = wet(vec3(0.30, 0.18, 0.08), 0.12), open: N = attribute('open', 'float');
  const around: N = vec3(p.x.add(p.z.mul(0.5)), p.y, p.z.sub(p.x.mul(0.5))), counter: N = vec3(p.x.sub(p.z.mul(0.7)), p.y, p.z.add(p.x.mul(0.7)));
  const thread = (q: N, d: N): N => (micro(q.mul(d), 150) as N).b.sub(0.5).abs().mul(3.2).clamp(0, 1).oneMinus(), threads: N = thread(around, vec3(1, 1, 0.09)).max(thread(counter, vec3(0.09, 0.8, 1)).mul(0.8)), strand = (q: N, d: N): N => smoothstep(0.10, 0.02, (micro(q.mul(d), 88) as N).b.sub(0.5).abs()), strands: N = strand(around, vec3(1, 1, 0.035)).max(strand(counter, vec3(0.035, 0.8, 1))).max(strand(p.add(0.31), vec3(0.8, 0.6, 0.06))), blot: N = micro(p, 14);
  cocoon.colorNode = col.rgb.mul(threads.mul(0.40).add(0.62)).mul(strands.mul(0.26).add(0.90)).mul(blot.g.mul(0.6).add(0.70));
  cocoon.normalNode = reliefNormal(threads.mul(0.0007).add(strands.mul(0.0006)).add(blot.g.mul(0.006)));
  cocoon.roughnessNode = float(0.78);
  cocoon.sheen = 0.35; cocoon.sheenRoughness = 0.5; cocoon.sheenColor.setRGB(0.8, 0.66, 0.42);
  cocoon.side = THREE.DoubleSide;
  // It is spun, and later torn, thread by thread.
  cocoon.maskNode = (mix(threads, blot.g, 0.5) as N).mul(1.5).sub(0.25).lessThan((open as N).oneMinus().mul(1.6).sub(0.05)).or((open as N).lessThan(0.001)) as N;
  return { egg: shape('egg'), larva: shape('larva'), hair: shape('larva_hair'), cocoon: shape('cocoon'), material: { egg, larva, hair, cocoon }, clock };
}

/** How large each of them is for the shadow under it: radius, and how high its middle lies. */
const WIDE: Record<BroodStage, readonly [number, number]> = { egg: [0.085, 0.04], larva: [0.13, 0.08], cocoon: [0.17, 0.12] };

/** What is known about an item from the frames before. `stay` runs from 0 to 1 when it is new and back when it is gone. */
interface Known { item: BroodItem; before: BroodStage | null; change: number; stay: number; here: boolean }

/** A number from 0 to 1 that belongs to an item and stays the same. */
const lot = (id: number, k: number): number => { const s = Math.sin(id * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Instances of one shape that is filled anew when something moves or grows. */
class Heap {
  readonly mesh: THREE.InstancedMesh;
  readonly extra: THREE.InstancedBufferAttribute;
  private n = 0;
  constructor(shape: THREE.BufferGeometry, material: THREE.Material, most: number, name: string) {
    const g = shape.clone();
    g.setAttribute(name, this.extra = new THREE.InstancedBufferAttribute(new Float32Array(most), 1));
    this.mesh = new THREE.InstancedMesh(g, material, most);
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.visible = false;
    this.mesh.boundingSphere = new THREE.Sphere();
  }
  begin(): void { this.n = 0; }
  add(m: THREE.Matrix4, value = 0): void { this.extra.setX(this.n, value); this.mesh.setMatrixAt(this.n++, m); }
  end(around: THREE.Sphere): void {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.boundingSphere!.copy(around);
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = this.extra.needsUpdate = true;
  }
}

/** Eggs, larvae and cocoons on the floor. @param most items at a time */
export async function createBrood(most: number): Promise<BroodView> {
  const k = await broodShapes(), room = most + LEAVING, group = new THREE.Group();
  const eggs = new Heap(k.egg, k.material.egg, room * HEAP, 'phase'), larvae = new Heap(k.larva, k.material.larva, room, 'phase'), hairs = new Heap(k.hair, k.material.hair, room, 'phase'), cocoons = new Heap(k.cocoon, k.material.cocoon, room, 'open');
  const heaps = [eggs, larvae, hairs, cocoons];
  hairs.mesh.castShadow = false;
  group.add(...heaps.map((h) => h.mesh));
  const known = new Map<number, Known>(), base = new THREE.Matrix4(), m = new THREE.Matrix4(), at = new THREE.Vector3(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), tilt = new THREE.Quaternion(), q = new THREE.Quaternion(), size = new THREE.Vector3(), e = new THREE.Euler(), box = new THREE.Box3(), around = new THREE.Sphere(), centre = new THREE.Vector3();

  const local = (x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number) => m.compose(at.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), size.setScalar(s)).premultiply(base);

  /** @param there 0 to 1, how much of this stage is to be seen, and @param grown its progress */
  const show = (w: Known, stage: BroodStage, there: number, grown: number, coming: boolean) => {
    const { id } = w.item;
    if (stage === 'egg') {
      const n = 5 + Math.floor(lot(id, 1) * 4);
      for (let i = 0; i < n; i++) {
        // Five to six on the floor, the others on top of them. They come and go one by one.
        const low = i < 6, a = i * (low ? 2.4 : 2.9) + lot(id, i + 9) * 0.7, r = low ? (i ? 0.075 + 0.030 * (i % 2) + 0.012 * i / 5 : 0) : 0.032, s = (0.86 + 0.20 * grown + 0.10 * lot(id, i + 20)) * ease(there * 1.8 - (i / n) * 0.8);
        if (s > 0.01) eggs.add(local(Math.cos(a) * r, low ? 0.034 * s : 0.082, Math.sin(a) * r, (lot(id, i + 40) - 0.5) * 0.3, lot(id, i + 30) * 6.28, (lot(id, i + 50) - 0.5) * 0.3, s), lot(id, i));
      }
    } else if (stage === 'larva') {
      // It curls up small inside its cocoon, and is gone once the silk is closed.
      const s = (0.50 + 0.52 * grown) * (coming ? 0.25 + 0.75 * ease(there) : 0.32 + 0.68 * ease((there - 0.45) / 0.55));
      if (there <= (coming ? 0 : 0.2)) return;
      const l = local(0, -0.004, 0, 0, 0, (lot(id, 3) - 0.5) * 0.25, s);
      larvae.add(l, lot(id, 2)); hairs.add(l, lot(id, 2));
    } else {
      const s = (0.93 + 0.07 * grown) * (coming ? 0.90 + 0.10 * ease(there) : 1);
      if (there > 0) cocoons.add(local(0, -0.004, 0, 0, 0, 0, s), 1 - Math.min(1, there));
    }
  };

  const draw = (dt: number, time: number, items: readonly BroodItem[]) => {
    k.clock.value = time;
    for (const w of known.values()) w.here = false;
    for (const item of items) {
      let w = known.get(item.id);
      // Whatever is there at the very first picture has been there for long.
      if (!w) known.set(item.id, w = { item, before: null, change: 1, stay: first ? 1 : 0, here: true });
      else if (w.item.stage !== item.stage) { w.before = w.item.stage; w.change = 0; }
      w.item = { ...item }; w.here = true;
    }
    first = false;
    for (const h of heaps) h.begin();
    box.makeEmpty();
    let n = 0;
    for (const [id, w] of known) {
      w.stay += (w.here ? dt : -dt) / CHANGE; w.change = Math.min(1, w.change + dt / CHANGE);
      if (w.stay <= 0 || n >= room) { if (!w.here) known.delete(id); continue; }
      w.stay = Math.min(1, w.stay); n++;
      const { stage, progress, at: p } = w.item;
      tilt.setFromUnitVectors(Y, w.item.up ? up.copy(w.item.up as THREE.Vector3) : Y).multiply(q.setFromAxisAngle(Y, lot(id, 0) * Math.PI * 2));
      base.compose(centre.set(p.x, p.y, p.z), tilt, size.setScalar(1));
      box.expandByPoint(centre);
      const [r, high] = WIDE[stage]; shelter.ball(high ? { x: p.x, y: p.y + high * w.stay, z: p.z } : p, r * w.stay * (0.6 + 0.4 * progress));
      if (w.before && w.change < 1) show(w, w.before, 1 - w.change, 1, false);
      show(w, stage, w.before ? w.change * w.stay : w.stay, Math.min(1, Math.max(0, progress)), true);
    }
    box.getBoundingSphere(around); around.radius += 0.5;
    for (const h of heaps) h.end(around);
  };
  let first = true;
  return { group, draw };
}
