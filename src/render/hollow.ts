import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, cross, float, Fn, mix, normalWorld, positionGeometry, positionLocal, positionWorld, uv, vec3 } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { LAYOUT } from '../sim/config';
import { vec, type Vec3 } from '../sim/vec';
import { isEye, isHair, meshes } from './characters';
import { micro } from './micro';
import { noise2, rng, smoothstep } from './noise';
import { simplified } from './scenery';
import { carried } from './sets';
import { reliefNormal, type N } from './tsl-util';

/** Where Longshadow lives. `r` is the floor covered with silk, `rim` the bank of soil round it, `depth` how deep the floor lies below `level`, the height of the even ground round it, and `bare` how far no loose litter lies. */
export const HOLLOW = { ...LAYOUT.hollow, r: 2.9, rim: 3.7, depth: 0.55, level: 2.2, bare: 4.6 };
const TAU = Math.PI * 2, SHEET = 3.1;
/** Threads that lie in the silk of the floor, that run out over the bank, and that hang loose over the shells. */
const LYING = 2600, GUYS = 95, HUNG = 130;
/** What is left of its meals: distance from the middle, angle, turn, how far on its side, and which parts are still there. */
const WHOLE = /mesosoma|petiole|gaster|skull|mandible/, HUSKS: [number, number, number, number, RegExp][] = [
  [2.25, 0.55, 0.4, 1.3, WHOLE], [2.65, 1.25, 2.2, 0.5, /mesosoma|skull|mandible/], [2.3, 2.35, 4.0, 2.7, WHOLE], [2.9, 3.0, 1.1, 0.9, /gaster|petiole/],
  [2.45, 3.95, 5.3, 1.9, WHOLE], [2.75, 5.15, 3.1, 0.3, /skull|mandible/], [3.0, 5.75, 0.2, 2.2, /mesosoma|petiole|gaster/],
];

/** Height of the large shapes of the ground with the hollow in it: even ground round the bank, lower in the middle. @param hills how high it would be there without it */
export const hollowed = (x: number, z: number, hills: number): number => {
  const away = Math.hypot(x - HOLLOW.x, z - HOLLOW.z);
  if (away >= HOLLOW.rim * 2) return hills;
  return hills + (HOLLOW.level - hills) * (1 - smoothstep(HOLLOW.rim, HOLLOW.rim * 2, away)) - HOLLOW.depth * (1 - smoothstep(HOLLOW.r * 0.45, HOLLOW.rim * 1.15, away));
};

export interface Hollow { group: THREE.Group; at: Vec3 }

/** The spider's place: silk on the floor and over the bank, empty shells, soil that it has pushed aside. */
export async function createHollow(soil: (x: number, z: number) => number): Promise<Hollow> {
  await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
  const load = (file: string) => new GLTFLoader().loadAsync(file).then((g) => g.scene), [ant, beetle] = await Promise.all([load('/ant.glb'), load('/beetle.glb')]), group = new THREE.Group(), r = rng(73);
  const place = (d: number, a: number) => { const x = HOLLOW.x + d * Math.cos(a), z = HOLLOW.z + d * Math.sin(a); return new THREE.Vector3(x, soil(x, z), z); };
  const show = (m: THREE.Mesh, casts = true) => { m.castShadow = casts; m.receiveShadow = true; group.add(m); return m; };

  // --- The bank: clods, thrown out and never taken away.
  const clod = carried('soil'), COUNT = 460, bank = new THREE.InstancedMesh(simplified(clod.geometry, 520), clod.material, COUNT), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < COUNT; i++) {
    const s = 0.30 + 1.5 * r() ** 3, p = place(HOLLOW.rim + (r() + r() - 1) * 1.05, r() * TAU);
    p.y += 0.02 * s * (2 * r() - 1);
    bank.setMatrixAt(i, m.compose(p, q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6)), new THREE.Vector3(s, s * (0.5 + 0.5 * r()), s * (0.7 + 0.5 * r()))));
  }
  bank.computeBoundingSphere();
  show(bank);

  // --- Shells: dry, pale and empty, joined into one mesh.
  const husks: { g: THREE.BufferGeometry; at: THREE.Matrix4 }[] = [], tops: THREE.Vector3[] = [], thin = new Map<string, THREE.BufferGeometry>(), size = new THREE.Vector3(0.1, 0.1, 0.1);
  ant.updateMatrixWorld(true);
  for (const [d, a, turn, tilt, keeps] of HUSKS) {
    const p = place(d, a), at = new THREE.Matrix4().compose(p.setY(p.y + 0.075), q.setFromEuler(e.set(0.15 * Math.sin(turn * 3), turn, tilt, 'YXZ')), size);
    tops.push(p.clone().setY(p.y + 0.07));
    for (const part of meshes(ant)) {
      if (isHair(part) || isEye(part) || !keeps.test(`${part.name} ${part.parent?.name ?? ''}`)) continue;
      let g = thin.get(part.name);
      if (!g) thin.set(part.name, g = simplified(part.geometry, 1400));
      husks.push({ g, at: at.clone().multiply(part.matrixWorld) });
    }
  }
  // Legs lie about.
  const limbs = meshes(ant).filter((o) => /^(femur|tibia)/.test(o.name) && !isHair(o));
  for (let i = 0; i < 26; i++) {
    const part = limbs[Math.floor(r() * limbs.length)], p = place(1.5 + 1.9 * r(), r() * TAU);
    let g = thin.get(part.name);
    if (!g) thin.set(part.name, g = simplified(part.geometry, 220));
    husks.push({ g, at: new THREE.Matrix4().compose(p.setY(p.y + 0.02), q.setFromEuler(e.set((r() - 0.5) * 0.5, r() * 6, r() * 6, 'YXZ')), size) });
  }
  const dry = new THREE.MeshPhysicalNodeMaterial(), p: N = positionGeometry, col: N = attribute('color', 'vec4'), broad: N = micro(p, 34), fine: N = micro(p, 190), lies: N = (normalWorld as N).y.smoothstep(0.2, 0.9);
  dry.colorNode = mix(col.rgb.mul(vec3(0.9, 1.4, 1.6)).add(vec3(0.070, 0.048, 0.028)), vec3(0.30, 0.245, 0.175), broad.g.mul(0.9).add(0.1)).mul(fine.r.mul(0.35).add(0.75)).mul(lies.mul(0.25).add(0.85));
  dry.normalNode = reliefNormal(broad.g.mul(0.010).add(fine.r.mul(0.0012))); dry.roughnessNode = broad.b.mul(0.3).add(0.42);
  show(new THREE.Mesh(merged(husks), dry));
  // A beetle's wing cases, sunk into the floor.
  const wing = meshes(beetle).find((o) => /elytra/.test(o.name) || /elytra/.test(o.parent?.name ?? ''))!, shell = new THREE.MeshPhysicalNodeMaterial(), b: N = micro(positionGeometry, 3), w = place(2.75, 1.85);
  shell.colorNode = mix(vec3(0.020, 0.016, 0.014), vec3(0.16, 0.12, 0.085), b.g.mul(1.6).sub(0.75).clamp(0, 1)); shell.normalNode = reliefNormal(b.r.mul(0.004).add(b.g.mul(0.006))); shell.roughnessNode = b.g.mul(0.4).add(0.32);
  const cases = show(new THREE.Mesh(simplified(wing.geometry, 14000), shell));
  cases.scale.setScalar(0.082); cases.position.copy(w).setY(w.y - 0.05); cases.rotation.set(0.35, 2.5, 0.5, 'YXZ');

  // --- Silk. Threads are ribbons that turn to the eye; they rest on whatever ground lies under them.
  const points: number[] = [], next: number[] = [], sides: number[] = [], index: number[] = [];
  const thread = (a: THREE.Vector3, z: THREE.Vector3, sag: number, width: number, n: number) => {
    const bow = (r() - 0.5) * 0.22 * (sag ? 1 : 0), at = (t: number) => { const v = a.clone().lerp(z, t); v.x += (z.z - a.z) * bow * 4 * t * (1 - t); v.z -= (z.x - a.x) * bow * 4 * t * (1 - t); v.y = Math.max(v.y - sag * 4 * t * (1 - t), soil(v.x, v.z) + 0.018); return v; };
    for (let i = 0; i <= n; i++) {
      const here = at(i / n), on = at(Math.min(1, i / n + 0.01)).sub(at(Math.max(0, i / n - 0.01))).normalize(), k = points.length / 3;
      for (const s of [-1, 1]) { points.push(here.x, here.y, here.z); next.push(on.x, on.y, on.z); sides.push(s * width); }
      if (i < n) index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
  };
  for (let i = 0; i < LYING; i++) {
    // Chords across the floor, most of them near the edge of the place where it sits.
    const a = r() * TAU, d = SHEET * Math.sqrt(r()), long = 0.5 + 1.5 * r(), turn = a + Math.PI / 2 + (r() - 0.5) * 2.4, from = place(d, a), to = new THREE.Vector3(from.x + Math.cos(turn) * long, 0, from.z + Math.sin(turn) * long);
    to.y = soil(to.x, to.z); from.y += 0.02 + 0.05 * r(); to.y += 0.02 + 0.05 * r();
    thread(from, to, 0.02, 0.0004 + 0.0008 * r() ** 2, 9);
  }
  for (let i = 0; i < GUYS; i++) {
    const a = r() * TAU, from = place(HOLLOW.r * (0.55 + 0.35 * r()), a), to = place(HOLLOW.rim + 0.3 + 1.7 * r() ** 1.5, a + (r() - 0.5) * 0.7);
    from.y += 0.03; to.y += 0.10 + 0.25 * r();
    thread(from, to, 0.03 + 0.05 * r(), 0.0007 + 0.0008 * r(), 12);
    // It is fixed with several short threads.
    for (let k = 0; k < 3; k++) { const foot = new THREE.Vector3(to.x + (r() - 0.5) * 0.4, 0, to.z + (r() - 0.5) * 0.4); foot.y = soil(foot.x, foot.z); thread(to, foot, 0, 0.0006, 3); }
  }
  for (let i = 0; i < HUNG; i++) {
    const top = tops[i % tops.length].clone().add(new THREE.Vector3((r() - 0.5) * 0.22, 0.03 * r(), (r() - 0.5) * 0.22)), a = r() * TAU, d = 0.25 + 0.5 * r(), foot = new THREE.Vector3(top.x + Math.cos(a) * d, 0, top.z + Math.sin(a) * d);
    foot.y = soil(foot.x, foot.z);
    thread(top, foot, 0.01, 0.0006 + 0.0005 * r(), 6);
  }
  const lines = new THREE.BufferGeometry();
  lines.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); lines.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  lines.setAttribute('along', new THREE.Float32BufferAttribute(next, 3)); lines.setAttribute('side', new THREE.Float32BufferAttribute(sides, 1)); lines.setIndex(index);
  const silk = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide, roughness: 0.36, transparent: true });
  silk.positionNode = (Fn as N)(() => { const at: N = positionLocal, eye: N = (cameraPosition as N).sub(at), s: N = attribute('side', 'float'); return at.add(cross(attribute('along', 'vec3') as N, eye).normalize().mul(s.sign()).mul(s.abs().max(eye.length().mul(0.00019)))); })();
  // It glints in places, and in others is grey with dust.
  const glint: N = micro(positionGeometry, 26).g.smoothstep(0.35, 0.75);
  silk.colorNode = mix(vec3(0.34, 0.32, 0.28), vec3(0.85, 0.84, 0.80), glint); silk.opacityNode = glint.mul(0.50).add(0.16).mul((positionWorld as N).distance(cameraPosition).smoothstep(0.1, 1.3).mul(0.85).add(0.15)); silk.depthWrite = false;
  show(new THREE.Mesh(lines, silk), false);

  // The film that the finest threads make together.
  const film = new THREE.PlaneGeometry(2 * SHEET, 2 * SHEET, 110, 110).rotateX(-Math.PI / 2), f = film.attributes.position;
  for (let i = 0; i < f.count; i++) { const x = f.getX(i) + HOLLOW.x, z = f.getZ(i) + HOLLOW.z, y = Math.max(soil(x, z), (soil(x - 0.12, z) + soil(x + 0.12, z) + soil(x, z - 0.12) + soil(x, z + 0.12)) / 4); f.setXYZ(i, x, y + 0.016 + 0.03 * noise2(x * 3, z * 3), z); }
  film.computeVertexNormals();
  const veil = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.5 }), P: N = positionGeometry, out: N = (uv() as N).sub(0.5).length().mul(2);
  // Threads finer than any that are drawn one by one: stretched noise in three directions.
  const strands = (a: number, k: number): N => micro(vec3(P.x.mul(Math.cos(a)).add(P.z.mul(Math.sin(a))).mul(k), P.x.mul(-Math.sin(a)).add(P.z.mul(Math.cos(a))).mul(0.9), float(a)), 10).b.smoothstep(0.52, 0.80);
  const web: N = strands(0.4, 9).add(strands(1.5, 11)).add(strands(2.6, 8)), patches: N = micro(P, 3.1).g.smoothstep(0.30, 0.70);
  veil.colorNode = vec3(0.62, 0.59, 0.52); veil.opacityNode = web.mul(0.26).add(0.10).mul(patches.mul(0.8).add(0.2)).mul((out.smoothstep(0.62, 1.0) as N).oneMinus()).clamp(0, 0.62);
  show(new THREE.Mesh(film, veil), false);

  return { group, at: vec(HOLLOW.x, soil(HOLLOW.x, HOLLOW.z), HOLLOW.z) };
}

/** Shapes put in their places and joined into one. */
function merged(list: { g: THREE.BufferGeometry; at: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], index: number[] = [], v = new THREE.Vector3(), turn = new THREE.Matrix3();
  for (const { g, at } of list) {
    const base = pos.length / 3, p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
    turn.getNormalMatrix(at);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(at); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize(); nor.push(v.x, v.y, v.z);
      col.push(c.getX(i), c.getY(i), c.getZ(i), 1);
    }
    for (let i = 0; i < g.index!.count; i++) index.push(base + g.index!.getX(i));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  out.setIndex(index);
  return out;
}
