import * as THREE from 'three/webgpu';
import { float, hash, mix, mx_noise_float, positionLocal, texture, uv, vec3 } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import type { Ground } from './ground';
import { micro } from './micro';
import { noise2, rng } from './noise';
import { pieceIndex } from './parts';
import { flake, strand } from './shapes';
import { keepsViewClear, loadTexture, reliefNormal, type N } from './tsl-util';

const UP = new THREE.Vector3(0, 1, 0);
const load = (id: string) => new GLTFLoader().loadAsync(`/assets/models/${id}/${id}.gltf`).then((g) => g.scene);

export function meshNamed(root: THREE.Object3D, name: string): THREE.Mesh {
  let hit: THREE.Mesh | undefined;
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o.name === name || o.parent?.name === name)) hit ??= o as THREE.Mesh; });
  if (!hit) throw new Error(`Model part not found: ${name}`);
  return hit;
}

/** Leaves and moss glow when the sun is behind them. */
function translucent(src: THREE.MeshStandardMaterial | null, tint: N, strength: number, makeWay = true): THREE.MeshSSSNodeMaterial {
  const m = new THREE.MeshSSSNodeMaterial();
  if (makeWay) m.maskNode = keepsViewClear() as N;
  if (src) { m.map = src.map; m.normalMap = src.normalMap; m.roughnessMap = src.roughnessMap; m.aoMap = src.aoMap; m.metalness = 0; }
  m.side = THREE.DoubleSide;
  m.thicknessColorNode = tint;
  m.thicknessDistortionNode = float(0.25) as N;
  m.thicknessAmbientNode = float(0.04) as N;
  m.thicknessAttenuationNode = float(1) as N;
  m.thicknessPowerNode = float(3) as N;
  m.thicknessScaleNode = float(strength) as N;
  return m;
}

/** A lighter copy of a scan that keeps its texture coordinates. */
export function simplified(geo: THREE.BufferGeometry, triangles: number): THREE.BufferGeometry {
  const [index] = MeshoptSimplifier.simplify(new Uint32Array(geo.index!.array), new Float32Array(geo.attributes.position.array), 3, triangles * 3, 0.2);
  return packed(geo, index);
}

/** The same triangles in an order that suits the graphics card, without the corners that none of them uses. */
export function packed(geo: THREE.BufferGeometry, triangles: Uint32Array = new Uint32Array(geo.index!.array)): THREE.BufferGeometry {
  const index = triangles.slice(), [remap, count] = MeshoptEncoder.reorderMesh(index, true, false), g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(geo.attributes)) {
    const b = new THREE.BufferAttribute(new Float32Array(count * a.itemSize), a.itemSize);
    remap.forEach((to, from) => { if (to < count) for (let c = 0; c < a.itemSize; c++) b.setComponent(to, c, a.getComponent(from, c)); });
    g.setAttribute(name, b);
  }
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

function scatter(geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[]): THREE.InstancedMesh {
  const im = new THREE.InstancedMesh(geo, mat, mats.length);
  mats.forEach((m, i) => im.setMatrixAt(i, m));
  im.castShadow = im.receiveShadow = true;
  im.frustumCulled = false;
  return im;
}

/** Shape of a grass blade one unit long. */
export const BLADE = { width: 0.016, thick: 0.0016, bend: 0.42, taper: (t: number) => Math.min(1, 0.45 + t * 2.2) * (1 - t) ** 0.55 };

let kit: ReturnType<typeof buildKit> | undefined;
/** Materials and shapes of everything that lies or grows on the forest floor. */
export const sceneryKit = (): ReturnType<typeof buildKit> => (kit ??= buildKit());

async function buildKit() {
  await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
  const [stone, branches, moss, bark, weed] = await Promise.all(['stone_01', 'dry_branches_medium_01', 'moss_01', 'bark_debris_01', 'weed_plant_02'].map(load));
  const cutout = async (id: string) => { const t = await loadTexture(`/assets/models/${id}/textures/alpha.png`); t.flipY = false; return t; };
  const [mossCut, weedCut] = await Promise.all([cutout('moss_01'), cutout('weed_plant_02')]);
  const st = meshNamed(stone, 'stone_01');
  const src = st.material as THREE.MeshStandardMaterial;
  const chipMat = new THREE.MeshStandardNodeMaterial({ normalMap: src.normalMap, roughnessMap: src.roughnessMap, aoMap: src.aoMap });
  const rock: N = texture(src.map!), grey: N = rock.rgb.dot(vec3(0.3, 0.55, 0.15));
  // Pull the red desert stone towards the greys and browns of the soil.
  chipMat.colorNode = mix(rock.rgb, vec3(grey).mul(vec3(1.02, 0.95, 0.84)), 0.82).mul(mix(float(0.55), float(1.25), hash(pieceIndex)));
  const bigMat = new THREE.MeshStandardNodeMaterial({ normalMap: src.normalMap, roughnessMap: src.roughnessMap, aoMap: src.aoMap });
  bigMat.colorNode = mix(rock.rgb, vec3(grey).mul(vec3(1.0, 0.97, 0.88)), 0.85).mul(0.9);
  const crumbMat = new THREE.MeshStandardNodeMaterial({ normalMap: src.normalMap, roughness: 0.95 });
  crumbMat.colorNode = vec3(grey).mul(mix(vec3(0.55, 0.40, 0.27), vec3(1.05, 0.93, 0.74), hash(pieceIndex.add(7)))).mul(0.8);
  const flakeMat = translucent(null, vec3(0.32, 0.13, 0.03), 0.5, false), fp: N = positionLocal;
  const side: N = fp.x.mul(17).add(fp.z.abs().mul(-15)).add(micro(fp, 5).g.mul(1.6)).sin().abs().oneMinus().pow(9);
  const vein: N = fp.z.abs().mul(-55).exp().max(side.mul(0.45));
  flakeMat.colorNode = mix(mix(vec3(0.050, 0.027, 0.015), vec3(0.150, 0.082, 0.038), hash(pieceIndex.add(31))), vec3(0.022, 0.013, 0.008), micro(fp, 9).g.mul(micro(fp, 26).g).mul(2.6).clamp(0, 1)).mul(vein.mul(0.45).add(0.9));
  flakeMat.normalNode = reliefNormal(vein.mul(0.004).add(micro(fp, 30).g.mul(0.008)).add(micro(fp, 60).b.mul(0.004)));
  flakeMat.roughness = 0.72;
  const mossSrc = (meshNamed(moss, 'moss_01_a_LOD0').material as THREE.MeshStandardMaterial);
  const mossMat = translucent(mossSrc, vec3(0.30, 0.42, 0.05), 2.2);
  mossMat.alphaMap = mossCut; mossMat.alphaTest = 0.45;
  const kinds = 'abcdefgh'.split('').map((c) => packed(meshNamed(moss, `moss_01_${c}_LOD0`).geometry));
  const needle = strand(0.0072, 0.0042, 0.10, 8, 24, (t) => Math.min(1, 8 * t + 0.55) * Math.min(1, (1 - t) * 7 + 0.08));
  const needleMat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.48 });
  const tone: N = hash(pieceIndex);
  const streak: N = mx_noise_float((positionLocal as N).mul(vec3(220, 9, 220)));
  needleMat.colorNode = mix(mix(vec3(0.115, 0.042, 0.014), vec3(0.30, 0.135, 0.040), tone), vec3(0.07, 0.035, 0.018), (uv() as N).y.oneMinus().pow(14).mul(0.9)).mul(streak.mul(0.35).add(1));
  const blade = strand(BLADE.width, BLADE.thick, BLADE.bend, 10, 22, BLADE.taper);
  const gTone: N = hash(pieceIndex.add(91));
  const rib: N = (uv() as N).x.mul(6.283 * 14).sin().mul(0.5).add(0.5);
  const grassCol: N = mix(vec3(0.075, 0.155, 0.020), vec3(0.17, 0.22, 0.045), gTone).mul(rib.mul(0.22).add(0.86));
  const grassMat = translucent(null, grassCol.mul(1.7), 1.7);
  grassMat.colorNode = mix(vec3(0.24, 0.23, 0.10), grassCol, (uv() as N).y.mul(5).clamp(0, 1));
  grassMat.roughness = 0.42;
  grassMat.normalNode = reliefNormal(rib.mul(0.0035));
  const weedA = meshNamed(weed, 'weed_plant_02_a_LOD0');
  const weedMat = translucent(weedA.material as THREE.MeshStandardMaterial, vec3(0.30, 0.38, 0.06), 1.5);
  weedMat.alphaMap = weedCut; weedMat.alphaTest = 0.5;
  const weedOf = (id: string) => packed(meshNamed(weed, `weed_plant_02_${id}_LOD0`).geometry);
  return { branches, bark, st, chipMat, bigMat, crumbMat, flakeMat, mossMat, kinds, needle, needleMat, blade, grassMat, weedMat, weedOf };
}

/** @param clear circles (x, z, radius) kept free of loose pieces */
export async function createScenery(ground: Ground, clear: [number, number, number][] = []): Promise<THREE.Group> {
  const group = new THREE.Group();
  const { branches, bark, st, chipMat, bigMat, crumbMat, flakeMat, mossMat, kinds, needle, needleMat, blade, grassMat, weedMat, weedOf } = await sceneryKit();
  const rand = rng(11);
  const at = (x: number, z: number, sink: number, s: number | THREE.Vector3, q: THREE.Quaternion) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, ground.height(x, z) - sink, z), q, typeof s === 'number' ? new THREE.Vector3(s, s, s) : s);
  const free = (x: number, z: number) => clear.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r);
  const lie = (x: number, z: number, yaw: number, amount = 1) =>
    new THREE.Quaternion().setFromUnitVectors(UP, UP.clone().lerp(ground.normal(x, z), amount).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw));
  const put = (src: THREE.Mesh, m: THREE.Matrix4) => {
    const o = new THREE.Mesh(src.geometry, src.material);
    o.applyMatrix4(m); o.castShadow = o.receiveShadow = true; o.userData.climb = true; group.add(o);
  };

  // Large pieces, placed by hand around the ant at the origin.
  const euler = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  put(st, at(-7.5, -8, 0.6, 62, euler(0, 0.7, 0)));
  put(st, at(11, -13, 0.8, 85, euler(0.1, 2.6, 0.1)));
  put(meshNamed(branches, 'dry_branches_medium_01_b'), at(1, -17, -0.8, 48, euler(0.03, 1.25, 0)));
  put(meshNamed(branches, 'dry_branches_medium_01_c'), at(-3.6, 2.6, -0.12, 9, euler(0, 0.9, 0.05)));
  put(meshNamed(bark, 'bark_debris_01_b'), at(6.2, -3.6, 0.1, 13, euler(0, 0.5, 0.1)));
  put(meshNamed(bark, 'bark_debris_01_d'), at(-13, 3, 0.1, 24, euler(0, 1.9, 0)));

  // Stone chips from the same scan.
  const chips: THREE.Matrix4[] = [], pebbles: THREE.Matrix4[] = [];
  for (let i = 0; i < 420; i++) {
    const r = 1.1 + 34 * rand() ** 1.6, a = rand() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const s = 0.8 + 4.5 * rand() ** 5;
    if (!free(x, z)) continue;
    (s > 1.8 ? pebbles : chips).push(at(x, z, s * 0.006, new THREE.Vector3(s, s * (0.7 + rand() * 0.8), s * (0.7 + rand() * 0.6)), euler(rand() * 6, rand() * 6, rand() * 6)));
  }
  for (const o of group.children) if ((o as THREE.Mesh).geometry === st.geometry) (o as THREE.Mesh).material = bigMat;
  group.add(scatter(simplified(st.geometry, 350), chipMat, chips), scatter(simplified(st.geometry, 2500), chipMat, pebbles));

  // Loose soil crumbs: real pieces that catch light and cast shadows, instead of a flat picture of them.
  const crumbs: THREE.Matrix4[] = [];
  for (let i = 0; i < 9000; i++) {
    const r = 0.15 + 11 * rand() ** 0.8, a = rand() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const s = 0.12 + 0.75 * rand() ** 4;
    if (!free(x, z)) continue;
    crumbs.push(at(x, z, s * 0.004, new THREE.Vector3(s, s * (0.8 + rand() * 0.9), s * (0.8 + rand() * 0.9)), euler(rand() * 6, rand() * 6, rand() * 6)));
  }
  group.add(scatter(simplified(st.geometry, 130), crumbMat, crumbs));

  // Curled scraps of dead leaf overlapping the soil.
  for (let k = 0; k < 4; k++) {
    const ms: THREE.Matrix4[] = [];
    for (let i = 0; i < 70; i++) {
      const r = 1.0 + 15 * rand() ** 1.1, a = rand() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.20 + 0.85 * rand() ** 2.4;
      // Large scraps stay out of the ant's immediate surroundings.
      if (!free(x, z) || (s > 0.4 && r < 3.4)) continue;
      ms.push(at(x, z, -0.01 - s * 0.02, new THREE.Vector3(s, s * (rand() < 0.35 ? -1 : 1), s), lie(x, z, rand() * 6.283, 0.8).multiply(euler((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.5))));
    }
    group.add(scatter(flake(k + 1), flakeMat, ms));
  }

  // Moss cushions.
  const beds: [number, number, number, number][] = [[-5.2, -5.2, 3.6, 260], [8.5, -8.5, 4.6, 260], [-9.5, 5.5, 4, 120], [2.5, -15, 6, 260], [-16, -14, 8, 260], [20, -20, 9, 260], [0, -32, 15, 380], [-6.2, 4.6, 3.4, 260], [-3.2, 9.5, 4.2, 220], [-13, 12, 7, 300]];
  const mossAt = kinds.map((): THREE.Matrix4[] => []);
  for (const [cx, cz, rad, count] of beds) for (let i = 0; i < count; i++) {
    const r = rad * Math.sqrt(rand()), a = rand() * 6.283, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (noise2(x * 0.7, z * 0.7) < 0.3 || Math.hypot(x, z) < 1.8) continue;
    const s = (60 + rand() * 50) * (1 - 0.45 * (r / rad) ** 2);
    mossAt[i % kinds.length].push(at(x, z, 0.15, s, lie(x, z, rand() * 6.283, 0.6)));
  }
  kinds.forEach((g, i) => group.add(scatter(g, mossMat, mossAt[i])));

  // Fallen pine needles: the building material of a wood-ant nest.
  const needles: THREE.Matrix4[] = [];
  for (let i = 0; i < 620; i++) {
    const r = 2.2 + 38 * rand() ** 1.25, a = rand() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const yaw = rand() * 6.283, L = 2.2 + rand() * 2.8;
    // Rest the needle on the ground at both ends.
    const d = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const p0 = new THREE.Vector3(x, ground.height(x, z), z), p1 = p0.clone().addScaledVector(d, L);
    p1.y = ground.height(p1.x, p1.z);
    let lift = 0;
    for (let t = 0.1; t < 1; t += 0.1) lift = Math.max(lift, ground.height(x + d.x * L * t, z + d.z * L * t) - (p0.y + (p1.y - p0.y) * t));
    p0.y += Math.min(lift, 0.5) * rand() + 0.03;
    if (Math.hypot(x + d.x * L * 0.5, z + d.z * L * 0.5) < 1.9 || Math.hypot(p1.x, p1.z) < 1.5) continue;
    const dir = p1.sub(p0).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rand() * 6.283));
    if (!free(x, z) || !free(p1.x + p0.x, p1.z + p0.z)) continue;
    needles.push(new THREE.Matrix4().compose(p0, q, new THREE.Vector3(L * 0.75 + 0.8, L, L)));
  }
  group.add(scatter(needle, needleMat, needles));

  // Grass blades.
  const blades: THREE.Matrix4[] = [];
  const tufts: [number, number, number][] = [[-3.1, -7.4, 14], [6.6, -7, 16], [-9, -1.5, 14], [12, -4, 14], [-12, -11, 22], [3, -21, 26], [17, -13, 24], [-22, -20, 30], [24, -30, 34], [-6, -34, 34], [-6.5, 7.5, 18], [-10, 7, 20], [-4, 14, 24], [-16, 16, 34], [-12, 20, 34], [-22, 14, 30]];
  for (const [cx, cz, count] of tufts) for (let i = 0; i < count; i++) {
    const x = cx + (rand() - 0.5) * 2.6, z = cz + (rand() - 0.5) * 2.6, h = 6 + rand() * 11;
    blades.push(at(x, z, 0.2, new THREE.Vector3(h * 1.4, h, h * (0.5 + rand())), euler((rand() - 0.5) * 0.4, rand() * 6.283, (rand() - 0.5) * 0.4)));
  }
  group.add(scatter(blade, grassMat, blades));

  // Low plants in the soft background.
  const spots: [string, number, number, number, number][] = [['a', -14, -17, 70, 0.4], ['b', 14, -23, 80, 2.1], ['c', -2, -26, 75, 4], ['d', 15, 2, 45, 1], ['e', -17, -3, 50, 3], ['a', -13, 14, 60, 2], ['c', -7, 18, 60, 5]];
  for (const [id, x, z, s, yaw] of spots) {
    const o = new THREE.Mesh(weedOf(id), weedMat);
    o.applyMatrix4(at(x, z, 0, s, euler(0, yaw, 0))); o.castShadow = o.receiveShadow = true; group.add(o);
  }
  return group;
}
