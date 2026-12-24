import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, cross, float, Fn, mix, normalLocal, normalView, positionGeometry, positionPrevious, positionViewDirection, storage, transformNormal, uniform, varying, vec3 } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { micro } from './micro';
import { rng } from './noise';
import { reliefNormal, type N } from './tsl-util';

/** The model is in millimetres, the world in centimetres. */
const SCALE = 0.1;
/** Hairs at the nearest, and the share of them that is left far away. They grow wider as they become fewer, so that the coat stays closed. */
const HAIRS = 190000, FEWEST = 0.02, NEAR = 1.6;
const FILE = '/spider.glb';

/**
 * How the coat grows on a part: hairs per area (relative), length, how far it lies down along the part (0 stands up),
 * and which way it lies, in the axes of the part.
 */
interface Growth { dense: number; long: number; lies: number; way: readonly [number, number, number] }
const GROWTH: Record<string, Growth> = {
  chest: { dense: 1.15, long: 0.062, lies: 1.9, way: [0, 0, 1] },
  hind: { dense: 1.0, long: 0.098, lies: 1.7, way: [0, -0.10, 1] },
  jaw: { dense: 1.5, long: 0.075, lies: 1.3, way: [0, 0, -1] },
  coxa: { dense: 0.6, long: 0.055, lies: 1.5, way: [0, 0, -1] },
  femur: { dense: 0.95, long: 0.062, lies: 1.7, way: [0, 0, -1] },
  patella: { dense: 1.0, long: 0.062, lies: 1.5, way: [0, 0, -1] },
  tibia: { dense: 1.0, long: 0.066, lies: 1.4, way: [0, 0, -1] },
  heel: { dense: 1.1, long: 0.044, lies: 1.4, way: [0, 0, -1] },
  foot: { dense: 1.5, long: 0.036, lies: 1.2, way: [0, 0, -1] },
  palp: { dense: 1.4, long: 0.064, lies: 1.2, way: [0, 0, -1] },
};

/** Parts of the animal and the shape in the file that each uses. */
export const SEGMENTS = ['coxa', 'femur', 'patella', 'tibia', 'heel', 'foot'] as const;
const PARTS: readonly (readonly [string, string])[] = [
  ['chest', 'chest'], ['hind', 'hind'],
  ...['L', 'R'].flatMap((s) => [[`jaw${s}`, 'jaw'], [`fang${s}`, 'fang'], ...[0, 1, 2].map((k) => [`palp${k}${s}`, `palp_${k}`] as const)] as const),
  ...[0, 1, 2, 3].flatMap((row) => ['L', 'R'].flatMap((s) => SEGMENTS.map((k) => [`${k}${row}${s}`, `${k}_${row}`] as const))),
];

export interface Coat {
  group: THREE.Group;
  /** Lengths of the leg segments from the file, thigh to foot, for each of the four pairs. */
  legs: number[][];
  /** Where a part is in the world. All are given anew for every frame. */
  part(name: string): THREE.Matrix4;
  /** Sends the places of the parts. @param at middle of the animal @param away distance of the camera */
  show(at: THREE.Vector3, away: number): void;
  /** 0 to 1: acid on the eyes. */
  clouded: { value: number };
  triangles(): { skin: number; hair: number };
}

/** The spider's skin, eyes and fur: all parts are three meshes, moved by one block of matrices. */
export async function createCoat(): Promise<Coat> {
  const model = (await new GLTFLoader().loadAsync(FILE)).scene, shapes = new Map<string, THREE.BufferGeometry>();
  let legs: number[][] = [];
  model.traverse((o) => {
    if (typeof o.userData.legs === 'string') legs = (JSON.parse(o.userData.legs) as number[][]).map((l) => l.map((v) => v * SCALE));
    if ((o as THREE.Mesh).isMesh) shapes.set(o.name, (o as THREE.Mesh).geometry);
  });
  const shape = (name: string) => { const g = shapes.get(name); if (!g) throw new Error(`Spider part missing: ${name}`); return g; };

  // --- One block of matrices, for this frame and the one before it; the difference is the motion in the picture.
  const count = PARTS.length, places = new THREE.StorageBufferAttribute(count * 2, 16), all: N = ((storage as N)(places, 'mat4', count * 2) as N).toReadOnly(), now = uniform(0, 'uint'), before = uniform(0, 'uint');
  const matrices = new Map(PARTS.map(([name]) => [name, new THREE.Matrix4()]));
  const limb: N = (attribute('limb', 'float') as N).add(0.5).toUint();
  const jointed = () => (Fn as N)((_: N, builder: N) => {
    const m: N = all.element(limb.add(now)).toVar(), p: N = positionGeometry;
    if (builder.needsPreviousData()) (positionPrevious as N).assign(all.element(limb.add(before)).mul(p).xyz);
    (normalLocal as N).assign((transformNormal as N)(normalLocal, m));
    return m.mul(p).xyz;
  })();

  // --- Skin: felt where fur grows, horn where it does not.
  const p: N = positionGeometry, col: N = attribute('color', 'vec4'), fine: N = micro(p, 420), broad: N = micro(p, 70), felt: N = col.a.clamp(0, 1);
  const skin = new THREE.MeshPhysicalNodeMaterial();
  skin.positionNode = jointed();
  skin.colorNode = col.rgb.mul(mix(float(1.0), float(0.62), felt)).mul(broad.g.sub(0.5).mul(0.7).add(1)).mul(fine.r.mul(0.4).add(0.72));
  skin.normalNode = reliefNormal(fine.r.mul(mix(float(0.0004), float(0.0010), felt)).add(broad.g.mul(0.0022)).add(broad.b.mul(0.0012)));
  skin.roughnessNode = mix(broad.g.mul(0.22).add(0.24), float(0.88), felt.pow(0.6));
  skin.specularIntensity = 0.8;
  const body = joined(PARTS.map(([, s]) => shape(s))), hide = new THREE.Mesh(body, skin);
  hide.castShadow = hide.receiveShadow = true;

  // --- Eyes: black lenses; a faint green shine comes back out of them when one looks straight in.
  const clouded = uniform(0), lens = new THREE.MeshPhysicalNodeMaterial(), facing: N = (normalView as N).dot(positionViewDirection as N).clamp(0, 1), depth: N = col.r;
  lens.positionNode = jointed();
  lens.colorNode = mix(vec3(0.006, 0.005, 0.004).add(vec3(0.030, 0.014, 0.006).mul(depth.oneMinus().pow(2))), vec3(0.115, 0.105, 0.075), (clouded as N).mul(0.8).mul(broad.g.add(0.35)));
  lens.emissiveNode = vec3(0.022, 0.040, 0.026).mul(facing.pow(9)).mul(depth.pow(5)).mul(col.g).mul((clouded as N).oneMinus());
  lens.roughnessNode = (clouded as N).mul(0.22).add(0.06);
  lens.ior = 1.6; lens.clearcoat = 1; lens.clearcoatRoughness = 0.03;
  const eyes = new THREE.Mesh(joined([shape('eyes')]), lens);
  eyes.receiveShadow = true;

  // --- Fur.
  const { geometry: fur, material: hair, wide } = grow(PARTS.map(([, s]) => ({ geometry: shape(s), growth: GROWTH[s.split('_')[0]] })), all, now, before), coat = new THREE.Mesh(fur, hair);
  coat.receiveShadow = true;

  const group = new THREE.Group(), meshes = [hide, eyes, coat], sphere = new THREE.Sphere(new THREE.Vector3(), 3.6);
  for (const m of meshes) { m.geometry.boundingSphere = sphere; group.add(m); }
  let turn = 0;
  const show: Coat['show'] = (at, away) => {
    turn = 1 - turn;
    now.value = turn * count; before.value = (1 - turn) * count;
    let i = now.value;
    for (const m of matrices.values()) m.toArray(places.array as Float32Array, i++ * 16);
    places.addUpdateRange(now.value * 16, count * 16);
    places.needsUpdate = true;
    sphere.center.copy(at);
    // The hairs lie in the file in no order, so that any number of them from the start covers the animal evenly.
    const share = Math.max(FEWEST, Math.min(1, (NEAR / Math.max(NEAR, away)) ** 1.7));
    fur.instanceCount = Math.round(HAIRS * share); wide.value = share ** -0.62;
    coat.visible = away < 60;
  };
  return { group, legs, part: (name) => matrices.get(name)!, show, clouded, triangles: () => ({ skin: (body.index!.count + eyes.geometry.index!.count) / 3, hair: fur.instanceCount * 3 }) };
}

/** Shapes joined into one, in the size of the world, each corner marked with the number of its part. */
function joined(shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const columns: Record<string, { size: number; values: number[] }> = { position: { size: 3, values: [] }, normal: { size: 3, values: [] }, color: { size: 4, values: [] }, limb: { size: 1, values: [] } }, index: number[] = [];
  shapes.forEach((g, l) => {
    const base = columns.limb.values.length;
    for (let v = 0; v < g.attributes.position.count; v++) {
      for (const name of ['position', 'normal', 'color']) for (let c = 0; c < columns[name].size; c++) columns[name].values.push(g.attributes[name].getComponent(v, c) * (name === 'position' ? SCALE : 1));
      columns.limb.values.push(l);
    }
    for (let k = 0; k < g.index!.count; k++) index.push(base + g.index!.getX(k));
  });
  const out = new THREE.BufferGeometry();
  for (const [name, { size, values }] of Object.entries(columns)) out.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  out.setIndex(index);
  return out;
}

/** Hairs on all parts that have a coat: narrow ribbons that always turn their flat side to the camera. */
function grow(parts: { geometry: THREE.BufferGeometry; growth?: Growth }[], all: N, now: N, before: N) {
  const r = rng(17), faces: { part: number; a: number; b: number; c: number }[] = [], sums: number[] = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), Q = new THREE.Vector3(), normal = new THREE.Vector3(), way = new THREE.Vector3(), other = new THREE.Vector3();
  let sum = 0;
  parts.forEach(({ geometry: g, growth }, part) => {
    if (!growth) return;
    const at = g.attributes.position, col = g.attributes.color, ix = g.index!;
    for (let t = 0; t < ix.count; t += 3) {
      const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2), bare = (col.getW(a) + col.getW(b) + col.getW(c)) / 3;
      if (bare < 0.06) continue;
      A.fromBufferAttribute(at, a); B.fromBufferAttribute(at, b); C.fromBufferAttribute(at, c);
      sum += B.sub(A).cross(C.sub(A)).length() * growth.dense * bare;
      faces.push({ part, a, b, c }); sums.push(sum);
    }
  });
  const root = new Float32Array(HAIRS * 4), dir = new Float32Array(HAIRS * 4), up = new Int8Array(HAIRS * 4), tint = new Uint8Array(HAIRS * 4);
  for (let i = 0; i < HAIRS; i++) {
    // The triangle by its share of the furry skin.
    const want = r() * sum;
    let lo = 0, hi = sums.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sums[m] < want) lo = m + 1; else hi = m; }
    const { part, a, b, c } = faces[lo], { geometry: g, growth } = parts[part], { long, lies, way: lie } = growth!, at = g.attributes.position, nor = g.attributes.normal, col = g.attributes.color;
    let u = r(), v = r();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v, blend = (k: number) => col.getComponent(a, k) * w + col.getComponent(b, k) * u + col.getComponent(c, k) * v;
    Q.fromBufferAttribute(at, a).multiplyScalar(w).addScaledVector(B.fromBufferAttribute(at, b), u).addScaledVector(C.fromBufferAttribute(at, c), v).multiplyScalar(SCALE);
    normal.fromBufferAttribute(nor, a).multiplyScalar(w).addScaledVector(B.fromBufferAttribute(nor, b), u).addScaledVector(C.fromBufferAttribute(nor, c), v).normalize();
    // Most hairs lie down along the part; a few long ones stand between them and feel the air.
    const stands = r() < 0.035, flow = way.set(...lie).addScaledVector(normal, -normal.dot(way)), clump = Math.sin(Q.x * 41 + Q.z * 23) * Math.sin(Q.y * 37 - Q.z * 31) * 0.30;
    flow.multiplyScalar(stands ? 0.35 : lies * (0.65 + 0.7 * r())).add(normal).add(other.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.75).addScalar(clump * 0.4));
    const length = long * blend(3) ** 0.5 * (stands ? 1.7 + r() : 0.55 + 0.85 * r());
    flow.normalize().multiplyScalar(length);
    root.set([Q.x, Q.y, Q.z, part], i * 4);
    dir.set([flow.x, flow.y, flow.z, stands ? 0.0022 : 0.0022 + 0.0018 * r()], i * 4);
    up.set([normal.x * 127, normal.y * 127, normal.z * 127, 0], i * 4);
    // Here and there a pale or a black hair among the others.
    const odd = r(), tone = stands ? 0.35 : odd < 0.10 ? 1.9 : odd > 0.86 ? 0.40 : 0.75 + 0.55 * r(), grey = odd < 0.10 ? 0.45 : 0.1, light = (blend(0) + blend(1) + blend(2)) / 3;
    // Stored as square roots, which keeps the dark tones apart.
    tint.set([0, 1, 2].map((k) => Math.min(255, Math.sqrt(Math.max(0, (blend(k) * (1 - grey) + light * grey) * tone)) * 255)), i * 4);
    tint[i * 4 + 3] = r() * 255;
  }
  const g = new THREE.InstancedBufferGeometry();
  // Which side of the hair, and how far along it.
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, 0, 1, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  g.setAttribute('root', new THREE.InstancedBufferAttribute(root, 4));
  g.setAttribute('dir', new THREE.InstancedBufferAttribute(dir, 4));
  g.setAttribute('up', new THREE.InstancedBufferAttribute(up, 4, true));
  g.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 4, true));
  g.instanceCount = HAIRS;

  const wide = uniform(1), corner: N = positionGeometry, from: N = attribute('root', 'vec4'), to: N = attribute('dir', 'vec4'), n: N = attribute('up', 'vec4'), shade: N = varying(attribute('tint', 'vec4') as N), t: N = corner.y;
  const slot: N = from.w.add(0.5).toUint(), m = new THREE.MeshSSSNodeMaterial();
  m.side = THREE.FrontSide;
  m.positionNode = (Fn as N)((_: N, builder: N) => {
    const M: N = all.element(slot.add(now)).toVar();
    // It bends down towards its tip.
    const middle: N = from.xyz.add(to.xyz.mul(t)).sub(n.xyz.mul(t.mul(t)).mul(to.xyz.length()).mul(0.22)).toVar();
    const at: N = M.mul(middle).xyz.toVar(), along: N = (transformNormal as N)(to.xyz, M).toVar(), eye: N = (cameraPosition as N).sub(at).toVar(), away: N = eye.length();
    // Never thinner than a pixel or so: thinner ones would only flicker.
    const half: N = to.w.mul(wide).mul(0.5).max(away.mul(0.00034)).mul(corner.x).mul(t.mul(-0.45).add(1)), aside: N = cross(along, eye).normalize().mul(half).toVar();
    if (builder.needsPreviousData()) (positionPrevious as N).assign(all.element(slot.add(before)).mul(middle).xyz.add(aside));
    // Lit like the body under it, a little like a hair of its own.
    (normalLocal as N).assign((transformNormal as N)(n.xyz, M).mul(0.75).add(along.mul(0.35)).add(eye.div(away).mul(0.2)).normalize());
    return at.add(aside);
  })();
  const tone: N = shade.rgb.mul(shade.rgb), deep: N = varying(t);
  m.colorNode = tone.mul(mix(float(0.42), float(1.3), deep.pow(0.8)));
  m.roughnessNode = float(0.62);
  // Light from behind makes the tips glow.
  m.thicknessColorNode = tone.mul(deep).mul(1.4).add(vec3(0.05, 0.035, 0.02).mul(deep));
  m.thicknessDistortionNode = float(0.3) as N; m.thicknessAmbientNode = float(0.02) as N; m.thicknessAttenuationNode = float(1) as N; m.thicknessPowerNode = float(4) as N; m.thicknessScaleNode = float(1.6) as N;
  return { geometry: g, material: m, wide };
}
