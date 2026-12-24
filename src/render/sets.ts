import type { Load } from '../sim/food';
import * as THREE from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { attribute, float, hash, instanceIndex, mix, normalMap, positionGeometry, positionLocal, positionWorld, smoothstep as sstep, texture, uv, vec3 } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Surface } from './ground';
import { micro } from './micro';
import { rng } from './noise';
import { pieceIndex, split } from './parts';
import { strand } from './shapes';
import { reliefNormal, type N } from './tsl-util';

const UP = new THREE.Vector3(0, 1, 0);
const solid = (o: THREE.Mesh) => { o.castShadow = o.receiveShadow = true; return o; };

/** Juicy flesh: shared by the berry's bitten side and the pieces ants carry. */
function flesh(): THREE.MeshSSSNodeMaterial {
  const m = new THREE.MeshSSSNodeMaterial({ roughness: 0.38 });
  const p: N = positionLocal;
  m.colorNode = mix(vec3(0.13, 0.006, 0.010), vec3(0.30, 0.045, 0.028), micro(p, 9).g.mul(0.6).add(micro(p, 23).r.mul(0.5)).clamp(0, 1));
  m.normalNode = reliefNormal(micro(p, 11).g.mul(0.020).add(micro(p, 6).b.mul(0.012)).add(micro(p, 26).r.mul(0.006)));
  m.thicknessColorNode = vec3(0.55, 0.03, 0.015) as N;
  m.thicknessScaleNode = float(0.5) as N; m.thicknessPowerNode = float(3) as N; m.thicknessAmbientNode = float(0.012) as N;
  m.thicknessDistortionNode = float(0.3) as N; m.thicknessAttenuationNode = float(1) as N;
  return m;
}

/** A piece of food about as large as the ant's head. */
export function foodPiece(size = 0.11): THREE.Mesh {
  const g = new THREE.IcosahedronGeometry(size, 12), a = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i);
    const n = v.clone().normalize();
    v.multiplyScalar(1 + 0.16 * Math.sin(n.x * 5 + 1) * Math.cos(n.y * 4) + 0.09 * Math.sin(n.z * 9 + n.x * 6));
    a.setXYZ(i, v.x, v.y * 0.85, v.z);
  }
  g.computeVertexNormals();
  return solid(new THREE.Mesh(g, flesh()));
}

/** Fallen lingonberry, 1.1 cm wide. `eaten` runs from 0 (whole) to 1 (only a skin is left). */
export function berry(s: Surface, x: number, z: number, eaten: number): THREE.Group {
  const R = 0.56, g = new THREE.SphereGeometry(R, 160, 110), a = g.attributes.position, v = new THREE.Vector3();
  const bite = new Float32Array(a.count), dir = new THREE.Vector3(0.25, 0.35, 1).normalize();
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i);
    const n = v.clone().normalize();
    let r = 1 - 0.10 * Math.exp(-((n.y - 1) ** 2) / 0.004) + 0.012 * Math.sin(n.x * 7 + n.z * 5);
    // Overlapping mouth-sized scoops.
    const lip = n.dot(dir) - (1 - eaten * 1.5) + 0.05 * Math.sin(n.x * 21) * Math.cos(n.y * 17);
    if (eaten > 0 && lip > 0) { const k = Math.min(1, lip * 9); r -= k * (0.12 + 0.75 * eaten * Math.min(1, lip * 1.6)); bite[i] = k; }
    a.setXYZ(i, n.x * R * r, n.y * R * r * 0.94, n.z * R * r);
  }
  g.setAttribute('bite', new THREE.BufferAttribute(bite, 1));
  g.computeVertexNormals();
  const m = flesh(), p: N = positionLocal, b: N = attribute('bite', 'float'), inside: N = sstep(0.35, 0.65, b);
  const skin: N = mix(vec3(0.20, 0.004, 0.007), vec3(0.09, 0.003, 0.007), micro(p, 5).g).add(sstep(0.80, 0.95, micro(p, 26).r.oneMinus()).mul(0.02));
  m.colorNode = mix(skin, m.colorNode as N, inside);
  m.normalNode = reliefNormal(micro(p, 12).g.mul(0.018).add(micro(p, 7).b.mul(0.010)).mul(inside).add(micro(p, 30).g.mul(0.0012)));
  m.roughnessNode = mix(float(0.22), float(0.32), inside);
  if (eaten > 0.6) {
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).normalize();
      const an = Math.atan2(v.z, v.x), rim = 0.80 + 0.12 * Math.sin(an * 3 + 1) + 0.06 * Math.sin(an * 8), t = Math.acos(v.y) / Math.PI, fold = Math.sin(an * 5 + t * 6);
      a.setXYZ(i, Math.cos(an) * R * rim * t, R * (0.30 * t ** 3 + 0.045 * fold * t), Math.sin(an) * R * rim * t);
    }
    g.computeVertexNormals();
    m.side = THREE.DoubleSide; m.thicknessScaleNode = float(0.15) as N;
    m.colorNode = mix(vec3(0.060, 0.008, 0.007), vec3(0.020, 0.006, 0.005), micro(p, 9).g); m.roughnessNode = float(0.55);
    m.normalNode = reliefNormal(micro(p, 16).g.mul(0.012));
  }
  const root = new THREE.Group(), body = solid(new THREE.Mesh(g, m));
  // Dry crown: five curled sepals grown out of the flower end. Nothing is left of it on an empty skin.
  if (eaten < 0.6) {
    const crown = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, side: THREE.DoubleSide });
    crown.colorNode = mix(vec3(0.16, 0.060, 0.030), vec3(0.055, 0.024, 0.014), (uv() as N).y).mul(micro(positionLocal, 40).g.add(0.5));
    const sepal = new THREE.PlaneGeometry(1, 1, 10, 14), q = sepal.attributes.position;
    for (let k = 0; k < q.count; k++) {
      const u = q.getX(k), t = q.getY(k) + 0.5, w = 0.062 * Math.sin(Math.PI * Math.min(1, 0.32 + t * 0.68)) ** 0.8;
      q.setXYZ(k, u * 2 * w, 0.13 * Math.sin(t * 1.9), 0.055 + 0.10 * t - 0.05 * t * t + 1.6 * (u * w) ** 2 / 0.06);
    }
    sepal.computeVertexNormals();
    for (let k = 0; k < 5; k++) { const c = solid(new THREE.Mesh(sepal, crown)); c.position.y = R * 0.83; c.rotation.y = (k / 5) * 6.283 + 0.2 * Math.sin(k * 3); body.add(c); }
  }
  body.rotation.set(0.5, 0.3, -1.0);
  root.add(body);
  root.position.set(x, s.height(x, z) + R * (eaten > 0.6 ? 0.06 : 0.80), z);
  if (eaten > 0.6) body.rotation.set(0.06, 0.4, 0.05);
  return root;
}

/** A load of soil: a clod of crumbs that stick together. */
function clod(): THREE.Mesh {
  const g = new THREE.IcosahedronGeometry(0.105, 6), a = g.attributes.position, r = rng(12), v = new THREE.Vector3();
  // Lumps of several sizes grow out of the middle; every point belongs to the one that reaches farthest there.
  const lumps = Array.from({ length: 26 }, () => { const at = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(0.035 + r() * 0.045); return { at, size: 0.026 + r() * 0.030 }; });
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i).normalize();
    let far = 0.055;
    for (const { at, size } of lumps) { const along = at.dot(v), off = at.lengthSq() - along * along; if (off < size * size) far = Math.max(far, along + Math.sqrt(size * size - off)); }
    a.setXYZ(i, v.x * far * 1.0, v.y * far * 0.86, v.z * far * 0.92);
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const whole = mergeVertices(g, 1e-5); whole.computeVertexNormals();
  // Round grains of three sizes that stick together, dark and moist between them.
  const m = new THREE.MeshStandardNodeMaterial(), p: N = positionLocal, grains = (cells: number): N => (micro(p.add(cells), cells) as N).r.oneMinus().clamp(0, 1).pow(1.3), big: N = grains(34).toVar(), small: N = grains(82).toVar(), dust: N = grains(190).toVar();
  m.colorNode = mix(vec3(0.030, 0.018, 0.010), vec3(0.205, 0.130, 0.075), big.mul(0.55).add(small.mul(0.45)).add(dust.mul(0.25)).clamp(0, 1)).mul((micro(p, 11) as N).g.mul(0.8).add(0.6));
  m.normalNode = reliefNormal(big.mul(0.017).add(small.mul(0.0075)).add(dust.mul(0.0025))); m.roughnessNode = float(0.95);
  return solid(new THREE.Mesh(whole, m));
}

/** What an ant carries away from each kind of food, and from digging. */
export function carried(kind: Load): THREE.Mesh {
  if (kind === 'soil') return clod();
  if (kind === 'fruit') return foodPiece();
  if (kind === 'seed') {
    const one = seeds({ height: () => 0, normal: () => UP }, 0, 0, 1), g = one.geometry.clone();
    g.rotateZ(Math.PI / 2); g.scale(0.62, 0.62, 0.62);
    return solid(new THREE.Mesh(g, one.material));
  }
  const m = foodPiece(0.1), dry = new THREE.MeshPhysicalNodeMaterial(), p: N = positionLocal;
  dry.colorNode = mix(vec3(0.34, 0.24, 0.13), vec3(0.12, 0.055, 0.025), micro(p, 12).g);
  dry.normalNode = reliefNormal(micro(p, 16).g.mul(0.018)); dry.roughnessNode = float(0.5);
  m.material = dry;
  return m;
}

export function seeds(s: Surface, x: number, z: number, count: number): THREE.InstancedMesh {
  const g = new THREE.SphereGeometry(0.17, 40, 28), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) { const y = a.getY(i) / 0.17, k = 1 - 0.30 * Math.max(0, y) ** 1.5 + 0.16 * Math.exp(-((y - 0.9) ** 2) / 0.012); a.setXYZ(i, a.getX(i) * k * 0.72, a.getY(i) * 1.55, a.getZ(i) * k * 0.55); }
  g.computeVertexNormals();
  const m = new THREE.MeshPhysicalNodeMaterial(), ends: N = (uv() as N).y.mul(Math.PI).sin().pow(1.5), rib: N = (uv() as N).x.mul(6.283 * 9).add(micro(positionLocal, 12).g.mul(2.5)).sin().mul(ends), cap: N = sstep(0.83, 0.93, (uv() as N).y);
  m.colorNode = mix(vec3(0.20, 0.105, 0.042), vec3(0.36, 0.22, 0.10), hash(instanceIndex as N)).mul(rib.mul(0.10).add(0.9)).mul(micro(positionLocal, 18).g.mul(0.9).add(0.5));
  m.colorNode = mix(m.colorNode as N, vec3(0.50, 0.42, 0.27), cap);
  m.normalNode = reliefNormal(rib.mul(0.004)); m.roughnessNode = float(0.46);
  const r = rng(3), im = new THREE.InstancedMesh(g, m, count);
  for (let i = 0; i < count; i++) {
    const d = 0.62 * Math.sqrt(r()), an = r() * 6.283, px = x + Math.cos(an) * d, pz = z + Math.sin(an) * d;
    im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(px, s.height(px, pz) + 0.08 + (i % 4 === 0 ? 0.13 : 0), pz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(1.35 + r() * 0.35, r() * 6.283, r() * 0.5)), new THREE.Vector3(1, 1, 1).multiplyScalar(0.85 + r() * 0.35)));
  }
  im.castShadow = im.receiveShadow = true; im.frustumCulled = false;
  return im;
}

export async function beetle(at: THREE.Vector3, normal: THREE.Vector3, yaw: number): Promise<THREE.Object3D> {
  const o = (await new GLTFLoader().loadAsync('/beetle.glb')).scene, m = new THREE.MeshPhysicalNodeMaterial();
  const p: N = positionLocal, col: N = attribute('color', 'vec4');
  m.colorNode = col.rgb.mul(micro(p, 3).g.mul(0.5).add(0.8)); m.normalNode = reliefNormal(micro(p, 5).r.mul(0.0025));
  m.roughnessNode = micro(p, 1.2).g.mul(0.16).add(0.24); m.iridescence = 0.22; m.iridescenceIOR = 1.5; m.iridescenceThicknessMinimum = 200; m.iridescenceThicknessMaximum = 300;
  const hair = new THREE.MeshStandardNodeMaterial({ color: new THREE.Color(0.10, 0.05, 0.02), roughness: 0.6 });
  o.traverse((c) => { const k = c as THREE.Mesh; if (k.isMesh) { k.material = (k.material as THREE.Material).name === 'hair' ? hair : m; solid(k); } });
  o.scale.setScalar(0.1);
  o.quaternion.setFromUnitVectors(UP, normal).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, yaw, 0.22)));
  o.position.copy(at).addScaledVector(normal, 0.06);
  return o;
}

/** Thatch around the nest entrance. @param bare a place that somebody keeps free of needles */
export function thatch(s: Surface, x: number, z: number, rim = 0.62, bare?: { x: number; z: number; r: number }): THREE.InstancedMesh {
  const g = strand(0.019, 0.012, 0.13, 8, 14, (t) => Math.min(1, 9 * t + 0.6) * Math.min(1, (1 - t) * 9 + 0.35));
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.78 });
  // Dry needles are grooved along their length and flaking.
  const grain: N = (positionGeometry as N).mul(vec3(45, 0.12, 45));
  m.normalNode = reliefNormal(micro(grain, 9).g.mul(0.006).add(micro(grain, 21).r.mul(0.002)));
  const tone: N = hash(pieceIndex), age: N = hash(pieceIndex.add(50));
  m.colorNode = mix(mix(vec3(0.045, 0.022, 0.012), vec3(0.20, 0.092, 0.034), tone), vec3(0.17, 0.145, 0.115), age.pow(4)).mul(sstep(0.0, 0.10, (uv() as N).y).mul(0.65).add(0.35)).mul(micro((positionGeometry as N).mul(vec3(6, 0.6, 6)), 9).g.mul(0.7).add(0.65));
  const r = rng(21), ms: THREE.Matrix4[] = [];
  for (let i = 0; i < 4600; i++) {
    const d = rim + 3.6 * r() ** 1.2, an = r() * 6.283, px = x + Math.cos(an) * d, pz = z + Math.sin(an) * d, L = 0.6 + r() * 1.5;
    const yaw = an + 1.57 + (r() - 0.5) * 2.0, q = new THREE.Vector3(px + Math.cos(yaw) * L, 0, pz + Math.sin(yaw) * L);
    if (Math.hypot(q.x - x, q.z - z) < rim - 0.02) continue;
    q.y = s.height(q.x, q.z) + r() * 0.16;
    const o = new THREE.Vector3(px, s.height(px, pz) + r() * 0.16, pz), dir = q.sub(o).normalize();
    const piece = new THREE.Matrix4().compose(o, new THREE.Quaternion().setFromUnitVectors(UP, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, r() * 6.283)), new THREE.Vector3(0.55 + r() ** 2 * 1.3, L, 0.7 + r() * 0.8));
    const near = bare ? Math.max(0, Math.min(L, (bare.x - px) * dir.x + (bare.z - pz) * dir.z)) : 0;
    if (!bare || Math.hypot(px + dir.x * near - bare.x, pz + dir.z * near - bare.z) > bare.r) ms.push(piece);
  }
  const im = new THREE.InstancedMesh(g, m, ms.length); ms.forEach((q, i) => im.setMatrixAt(i, q));
  im.castShadow = im.receiveShadow = true;
  split(im, 1);
  return im;
}

/** Scent as the ant perceives it: a glowing mist lying on the ground, strongest where it was laid last. */
export function scentTrail(s: Surface, path: THREE.Vector2[]): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(p.x, 0, p.y))), rows = 260, cols = 10, W = 0.5;
  const v: number[] = [], t: number[] = [], ix: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const c = curve.getPointAt(i / rows), d = curve.getTangentAt(i / rows);
    for (let j = 0; j <= cols; j++) {
      const k = (j / cols - 0.5) * 2 * W, x = c.x - d.z * k, z = c.z + d.x * k;
      v.push(x, s.height(x, z) + 0.05, z); t.push(j / cols, i / rows);
      if (i < rows && j < cols) { const a = i * (cols + 1) + j, b = a + cols + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), u: N = uv(), p: N = positionLocal;
  const across: N = u.x.sub(0.5).mul(2).abs().oneMinus().clamp(0, 1).pow(1.6), mist: N = micro(p, 4).g.mul(micro(p, 11).g).mul(2.4);
  m.colorNode = mix(vec3(1.0, 0.42, 0.06), vec3(1.0, 0.72, 0.25), across).mul(across).mul(mist).mul(mix(float(0.35), float(1.5), u.y));
  return new THREE.Mesh(g, m);
}

/** Bark-covered branch to stand on, from the scan; its surface is found by casting rays down. */
export async function branch(): Promise<{ mesh: THREE.Mesh; over(ground: Surface): Surface }> {
  const g = (await new GLTFLoader().loadAsync('/assets/models/dry_branches_medium_01/dry_branches_medium_01.gltf')).scene;
  let src: THREE.Mesh | undefined;
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.name.endsWith('_b')) src = o as THREE.Mesh; });
  const from = src!.material as THREE.MeshStandardMaterial, m = new THREE.MeshStandardNodeMaterial({ map: from.map, normalMap: from.normalMap, roughnessMap: from.roughnessMap });
  const w: N = positionWorld, bark: N = micro(w.mul(vec3(1, 1, 0.35)), 16), grit: N = micro(w, 34);
  m.colorNode = (texture(from.map!) as N).rgb.mul(bark.g.mul(0.9).add(0.55)).mul(grit.b.mul(0.5).add(0.75)).mul(1.1);
  m.normalNode = reliefNormal(bark.g.mul(0.045).add(bark.r.mul(0.012)).add(grit.g.mul(0.008)), normalMap(texture(from.normalMap!)) as N);
  const mesh = solid(new THREE.Mesh(src!.geometry, m));
  mesh.scale.setScalar(44); mesh.rotation.set(0, 0.35, 0); mesh.position.set(0, 1.1, 0);
  mesh.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
  const over = (ground: Surface): Surface => {
    const height = (x: number, z: number) => { ray.set(new THREE.Vector3(x, 40, z), down); const h = ray.intersectObject(mesh, false)[0]; return Math.max(h?.point.y ?? -99, ground.height(x, z)); };
    return { height, normal: (x, z) => { const e = 0.25; return new THREE.Vector3(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); } };
  };
  return { mesh, over };
}
