import * as THREE from 'three/webgpu';
import { attribute, float, normalViewGeometry, positionLocal, vec3 } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LEGS, sweep, type Frame, type Leg } from '../sim/gait';
import type { Vec3 } from '../sim/vec';
import type { Surface } from './ground';
import { micro } from './micro';
import { reliefNormal, type N } from './tsl-util';

/** The model is in millimetres, the world in centimetres. */
const SCALE = 0.1;
/** Height of the body centre above the feet, in model units. */
const STANCE = 1.55;

/** Which model is drawn as an ant, how large, and how high its body centre is above the feet (in units of the model). */
export interface AntModel { file: string; scale: number; stance: number }
const WORKER: AntModel = { file: '/ant.glb', scale: SCALE, stance: STANCE };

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
  eye.colorNode = vec3(0.010, 0.007, 0.006).add(vec3(0.040, 0.022, 0.014).mul(facet.oneMinus().clamp(0, 1).pow(3)));
  eye.normalNode = reliefNormal(facet.mul(facet).mul(-0.0012));
  // Dark and wet: the facets themselves send little light back, a smooth skin over them shows one bright spot.
  eye.roughnessNode = float(0.42);
  eye.specularIntensity = 0.35;
  eye.clearcoat = 1;
  eye.clearcoatRoughness = 0.10;
  eye.clearcoatNormalNode = normalViewGeometry;

  const hair = new THREE.MeshPhysicalNodeMaterial({ color: new THREE.Color(0.26, 0.17, 0.085), roughness: 0.5 });
  return { cuticle, eye, hair };
}

export interface Drive { time: number; frame: Frame; feet: Record<Leg, Vec3>; feel?: Vec3; bite?: boolean }
export interface Ant {
  root: THREE.Group;
  /** Resting places of the feet for the gait, in world units: x right, y up, z forward. */
  home: Record<Leg, Vec3>;
  /** Idle animation on the spot. */
  update(t: number): void;
  /** Body, feet and antennae from the simulation. */
  drive(d: Drive): void;
  /** Something to hold in the mandibles, or nothing. */
  hold(o: THREE.Object3D | null): void;
}

export interface AntPose { x: number; z: number; yaw: number; phase?: number; carry?: THREE.Object3D; bite?: boolean; feel?: THREE.Vector3 }

let mats: Record<string, THREE.Material> | undefined;

/** @param pose where it stands; `carry` is held in the mandibles, `feel` is a world point the antennae reach for */
export async function createAnt(ground: Surface, pose: AntPose = { x: 0, z: 0, yaw: 0 }, { file, scale, stance }: AntModel = WORKER): Promise<Ant> {
  const gltf = await new GLTFLoader().loadAsync(file);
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
    }
  });
  const part = (n: string) => { const o = parts.get(n); if (!o) throw new Error(`Ant part missing: ${n}`); return o; };

  const root = new THREE.Group();
  root.add(gltf.scene);
  root.scale.setScalar(scale);
  const n = new THREE.Vector3();
  // Average the ground over the footprint so the body follows the slope, not single crumbs.
  let sum = 0;
  const slope = new THREE.Vector3();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, x = pose.x + Math.cos(a) * 0.3, z = pose.z + Math.sin(a) * 0.32; sum += ground.height(x, z); slope.add(ground.normal(x, z)); }
  n.copy(slope).normalize();
  root.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.yaw));
  root.position.set(pose.x, sum / 12, pose.z).addScaledVector(n, stance * scale);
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
  let held: THREE.Object3D | null = null;
  const hold = (o: THREE.Object3D | null) => {
    if (held && held !== o) head.remove(held);
    held = o;
    if (o) { o.scale.setScalar(1 / scale); o.position.set(0, -0.32, -2.55); head.add(o); }
  };
  hold(pose.carry ?? null);
  const reach = pose.feel ? head.worldToLocal(pose.feel.clone()) : undefined;
  const antennae = (t: number, target?: THREE.Vector3) => {
    for (const [s, tag] of [[-1, 'L'], [1, 'R']] as const) {
      const { across, lift } = sweep(t, s);
      const a = new THREE.Vector3(s * 0.27, 0.33, -1.22);
      const el = a.clone().add(new THREE.Vector3(s * (1.02 + across * 0.16), 0.72 + lift * 0.16, -0.95).normalize().multiplyScalar(1.62));
      const tip = el.clone().add(new THREE.Vector3(s * (0.25 + across * 0.35), -0.55 + lift * 0.35, -1.75));
      // Point at the target, but never bend backwards through the head.
      if (target) { const d = target.clone().sub(el); d.z = Math.min(d.z, -0.35 * d.length()); tip.copy(el).add(d.normalize().multiplyScalar(2.0)).add(new THREE.Vector3(s * 0.22 + across * 0.18, lift * 0.18, 0)); }
      aim(part(`scape_${tag}`), a, el); aim(part(`funiculus_${tag}`), el, tip);
    }
  };
  const update = (time: number) => {
    const t = time + (pose.phase ?? 0);
    sway.set(Math.sin(t * 0.7) * 0.05, Math.sin(t * 1.1) * 0.035, Math.sin(t * 0.43) * 0.05);
    root.position.copy(base).add(sway.clone().multiplyScalar(scale).applyQuaternion(root.quaternion));
    legs(sway);
    head.quaternion.copy(headQ).multiply(q.setFromEuler(e.set((pose.bite ? -0.42 : -0.10) + Math.sin(t * 0.8) * 0.05, Math.sin(t * 0.5) * 0.10, 0)));
    gaster.quaternion.copy(gasterQ).multiply(q.setFromEuler(e.set(0.05 + Math.sin(t * 1.3) * 0.015, 0, 0)));
    antennae(t, reach);
  };
  update(0);

  const home = Object.fromEntries(LEGS.map((l) => { const f = rig[l].foot; return [l, { x: f[0] * scale, y: f[2] * scale, z: f[1] * scale * (l[0] === 'F' ? 0.9 : 1) }]; })) as Record<Leg, Vec3>;
  const none = new THREE.Vector3(), feel = new THREE.Vector3();
  const drive = ({ time: t, frame, feet: f, feel: target, bite }: Drive) => {
    Y.copy(frame.up as THREE.Vector3); Z.copy(frame.heading as THREE.Vector3).negate(); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y);
    root.quaternion.setFromRotationMatrix(mtx.makeBasis(X, Y, Z));
    // A slight bob and roll with the steps keeps the body from gliding.
    const run = Math.min(1, frame.speed / 5);
    root.position.copy(frame.position as THREE.Vector3).addScaledVector(Y, (Math.sin(t * 1.1) * 0.0035) * (1 - run));
    root.updateMatrixWorld(true);
    for (const l of LEGS) root.worldToLocal(feet.get(l)!.copy(f[l] as THREE.Vector3));
    legs(none);
    head.quaternion.copy(headQ).multiply(q.setFromEuler(e.set((bite ? -0.42 : -0.10) + Math.sin(t * 0.8) * 0.05, Math.sin(t * 0.5) * 0.10, 0)));
    gaster.quaternion.copy(gasterQ).multiply(q.setFromEuler(e.set(0.05 + Math.sin(t * 1.3) * 0.015, Math.sin(t * 9) * 0.02 * run, 0)));
    head.updateMatrixWorld(true);
    antennae(t, target ? head.worldToLocal(feel.copy(target as THREE.Vector3)) : undefined);
  };
  return { root, home, update, drive, hold };
}
