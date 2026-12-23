import * as THREE from 'three/webgpu';
import { attribute, float, positionLocal, vec3 } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Surface } from './ground';
import { micro } from './micro';
import { reliefNormal, type N } from './tsl-util';

/** The model is in millimetres, the world in centimetres. */
const SCALE = 0.1;
/** Height of the body centre above the feet, in model units. */
const STANCE = 1.55;

interface LegRig { hip: number[]; coxa: number; femur: number; tibia: number; tarsus: number; foot: number[]; coxaDir: number[] }

// Blender (+Y forward, +Z up) to glTF (-Z forward, +Y up).
const conv = (v: number[]) => new THREE.Vector3(v[0], v[2], -v[1]);

function materials(): Record<string, THREE.Material> {
  const p: N = positionLocal;
  const cuticle = new THREE.MeshPhysicalNodeMaterial();
  const col: N = attribute('color', 'vec4');
  // Real cuticle is covered by a net of cells about 0.03 mm across; broader dents and colour drift sit on top.
  const fine: N = micro(p, 46), broad: N = micro(p, 9);
  const cells: N = fine.r;
  const mottle: N = broad.g.sub(0.5).mul(0.5).add(broad.b.sub(0.5).mul(0.3)).add(1);
  const dents: N = broad.g.mul(0.0045).add(fine.g.mul(0.0008));
  cuticle.colorNode = col.rgb.mul(mottle).mul(cells.mul(0.22).add(0.86));
  cuticle.normalNode = reliefNormal(cells.mul(0.0007).add(dents).mul(SCALE));
  cuticle.roughnessNode = broad.g.sub(0.5).mul(0.22).add(0.40).add(cells.mul(0.10));
  cuticle.specularIntensity = 0.9;
  cuticle.sheen = 0.25;
  cuticle.sheenRoughness = 0.5;
  cuticle.sheenColor.setRGB(0.5, 0.36, 0.22);

  const eye = new THREE.MeshPhysicalNodeMaterial();
  const facet: N = micro(p, 15).r;
  eye.colorNode = vec3(0.010, 0.007, 0.006).add(vec3(0.075, 0.045, 0.030).mul(facet.oneMinus().clamp(0, 1).pow(3)));
  eye.normalNode = reliefNormal(facet.mul(facet).mul(-0.0026));
  eye.roughnessNode = float(0.34);
  eye.clearcoat = 0.25;
  eye.clearcoatRoughness = 0.18;

  const hair = new THREE.MeshPhysicalNodeMaterial({ color: new THREE.Color(0.26, 0.17, 0.085), roughness: 0.5 });
  return { cuticle, eye, hair };
}

export interface Ant { root: THREE.Group; update(t: number): void }

export interface AntPose { x: number; z: number; yaw: number; phase?: number; carry?: THREE.Object3D; bite?: boolean; feel?: THREE.Vector3 }

let mats: Record<string, THREE.Material> | undefined;

/** @param pose where it stands; `carry` is held in the mandibles, `feel` is a world point the antennae reach for */
export async function createAnt(ground: Surface, pose: AntPose = { x: 0, z: 0, yaw: 0 }): Promise<Ant> {
  const gltf = await new GLTFLoader().loadAsync('/ant.glb');
  mats ??= materials();
  const parts = new Map<string, THREE.Object3D>();
  let rig: Record<string, LegRig> = {};
  gltf.scene.traverse((o) => {
    parts.set(o.name, o);
    if (typeof o.userData.rig === 'string') rig = JSON.parse(o.userData.rig) as Record<string, LegRig>;
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.material = mats![(m.material as THREE.Material).name] ?? mats!.cuticle;
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
    }
  });
  const part = (n: string) => { const o = parts.get(n); if (!o) throw new Error(`Ant part missing: ${n}`); return o; };

  const root = new THREE.Group();
  root.add(gltf.scene);
  root.scale.setScalar(SCALE);
  const n = new THREE.Vector3();
  // Average the ground over the footprint so the body follows the slope, not single crumbs.
  let sum = 0;
  const slope = new THREE.Vector3();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, x = pose.x + Math.cos(a) * 0.3, z = pose.z + Math.sin(a) * 0.32; sum += ground.height(x, z); slope.add(ground.normal(x, z)); }
  n.copy(slope).normalize();
  root.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.yaw));
  root.position.set(pose.x, sum / 12, pose.z).addScaledVector(n, STANCE * SCALE);
  root.updateMatrixWorld(true);

  const mtx = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  /** Parts run along local -Z. */
  const aim = (o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) => {
    Z.subVectors(a, b).normalize(); X.crossVectors(up, Z).normalize(); Y.crossVectors(Z, X);
    o.position.copy(a); o.quaternion.setFromRotationMatrix(mtx.makeBasis(X, Y, Z));
  };

  const feet = new Map<string, THREE.Vector3>();
  for (const [k, l] of Object.entries(rig)) {
    // Plant each foot on the real surface.
    const f = conv(l.foot).applyMatrix4(root.matrixWorld);
    f.y = ground.height(f.x, f.z) + 0.004;
    feet.set(k, root.worldToLocal(f));
  }
  const legs = (sway: THREE.Vector3) => {
    for (const [k, l] of Object.entries(rig)) {
      const hip = conv(l.hip), foot = feet.get(k)!.clone().sub(sway), c1 = hip.clone().addScaledVector(conv(l.coxaDir), l.coxa);
      const out = foot.clone().sub(c1).setY(0).normalize();
      const ankle = foot.clone().addScaledVector(out, -l.tarsus * 0.9);
      ankle.y += l.tarsus * 0.42;
      const d = ankle.clone().sub(c1), D = Math.min(d.length(), (l.femur + l.tibia) * 0.998);
      d.normalize();
      const c = THREE.MathUtils.clamp((l.femur ** 2 + D * D - l.tibia ** 2) / (2 * l.femur * D), -1, 1);
      const pole = up.clone().addScaledVector(d, -d.y).normalize();
      const knee = c1.clone().addScaledVector(d, l.femur * c).addScaledVector(pole, l.femur * Math.sqrt(1 - c * c));
      aim(part(`coxa_${k}`), hip, c1); aim(part(`femur_${k}`), c1, knee); aim(part(`tibia_${k}`), knee, ankle); aim(part(`tarsus_${k}`), ankle, foot);
    }
  };

  const head = part('head'), gaster = part('gaster'), headQ = head.quaternion.clone(), gasterQ = gaster.quaternion.clone();
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  const base = root.position.clone(), sway = new THREE.Vector3();
  if (pose.carry) { pose.carry.scale.setScalar(1 / SCALE); pose.carry.position.set(0, -0.32, -2.55); head.add(pose.carry); }
  const reach = pose.feel ? head.worldToLocal(pose.feel.clone()) : undefined;
  const update = (time: number) => {
    const t = time + (pose.phase ?? 0);
    sway.set(Math.sin(t * 0.7) * 0.05, Math.sin(t * 1.1) * 0.035, Math.sin(t * 0.43) * 0.05);
    root.position.copy(base).add(sway.clone().multiplyScalar(SCALE).applyQuaternion(root.quaternion));
    legs(sway);
    head.quaternion.copy(headQ).multiply(q.setFromEuler(e.set((pose.bite ? -0.42 : -0.10) + Math.sin(t * 0.8) * 0.05, Math.sin(t * 0.5) * 0.10, 0)));
    gaster.quaternion.copy(gasterQ).multiply(q.setFromEuler(e.set(0.05 + Math.sin(t * 1.3) * 0.015, 0, 0)));
    for (const [s, tag] of [[-1, 'L'], [1, 'R']] as const) {
      const w = t * 2.1 + s * 0.9;
      const a = new THREE.Vector3(s * 0.27, 0.33, -1.22);
      const el = a.clone().add(new THREE.Vector3(s * (1.02 + Math.sin(w) * 0.16), 0.72 + Math.sin(w * 0.7) * 0.16, -0.95).normalize().multiplyScalar(1.62));
      const tip = el.clone().add(new THREE.Vector3(s * (0.30 + Math.sin(w * 1.3) * 0.3), -0.95 + Math.sin(w * 1.7) * 0.28, -1.45));
      if (reach) tip.copy(el).add(reach.clone().sub(el).normalize().multiplyScalar(2.0)).add(new THREE.Vector3(s * 0.22, Math.sin(w * 1.7) * 0.12, 0));
      aim(part(`scape_${tag}`), a, el); aim(part(`funiculus_${tag}`), el, tip);
    }
  };
  update(0);
  return { root, update };
}
