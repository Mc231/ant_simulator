import * as THREE from 'three/webgpu';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { attribute, cameraViewMatrix, float, mix, normalView, normalWorld, positionGeometry, positionViewDirection, smoothstep, vec3, vec4 } from 'three/tsl';
import type { FollowCamera } from '../game/camera';
import { dot, sub } from '../sim/vec';
import { micro } from './micro';
import { rng } from './noise';
import { deep } from './shelter';
import { reliefNormal, type N } from './tsl-util';

/** The antennae are thinner here than on the model: the eye is so close behind them that they would look like fingers. */
const THIN = 0.78;
/** Fine hairs on a shaft and on a whip, their length and half their width in the model's millimetres, and how far they lean towards the tip. */
const COAT = { scape: { count: 1500, long: 0.052, wide: 0.0021, lean: 1.0 }, funiculus: { count: 1300, long: 0.020, wide: 0.0017, lean: 0.9 } } as const;

/** Where the joints of the whip are: 0 between two of them, 1 at one. The lengths are those of `funiculus` in ant.py. */
function joints(): N {
  const along: N = (positionGeometry as N).z.negate(), k: N = along.sub(0.27).div(0.1865), i: N = k.add(k.mul(k).mul(0.00934)), off: N = i.sub(i.add(0.5).floor()).abs();
  return smoothstep(0.21, 0.09, off).mul(smoothstep(0.2, 0.27, along)).mul(smoothstep(2.16, 2.10, along));
}

/** Dark brown cuticle, dull with the finest down. */
function cuticle(whip: boolean): THREE.NodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial(), p: N = positionGeometry, cells: N = micro(p, 60), broad: N = micro(p, 11), joint: N = whip ? joints() : float(0), tip: N = smoothstep(0.2, 2.2, p.z.negate());
  const edge: N = (normalView as N).dot(positionViewDirection).clamp(0, 1).oneMinus().pow(2.5), top: N = smoothstep(-0.5, 0.95, (normalWorld as N).y);
  const shell: N = mix(whip ? vec3(0.110, 0.045, 0.024) : vec3(0.060, 0.021, 0.010), whip ? vec3(0.070, 0.031, 0.018) : vec3(0.040, 0.016, 0.009), tip);
  m.colorNode = shell.mul(broad.g.mul(0.7).add(0.62)).mul(cells.r.mul(0.35).add(0.78)).mul(joint.mul(-0.88).add(1)).mul(top.mul(1.5).add(0.45)).add(vec3(0.040, 0.027, 0.017).mul(edge));
  // The sky lies on them as a soft streak along each part. It is far too even in the picture of the forest that lights everything else.
  const half: N = (positionViewDirection as N).add((cameraViewMatrix as N).mul(vec4(0, 1.3, 0, 0)).xyz).normalize();
  m.emissiveNode = vec3(0.062, 0.070, 0.080).mul((normalView as N).dot(half).max(0).pow(9)).mul(joint.mul(-0.8).add(1)).mul(cells.r.mul(0.7).add(0.55)).mul((deep as N).oneMinus());
  // Each part is a little barrel, with a waist where it meets the next.
  if (whip) m.positionNode = p.mul(vec3(joint.mul(-0.27).add(1.05), joint.mul(-0.27).add(1.05), 1));
  m.normalNode = reliefNormal(cells.r.mul(0.0011).add(broad.g.mul(0.006)).sub(joint.mul(0.014)).mul(0.1));
  m.roughnessNode = float(0.56).add(cells.r.mul(0.14)); m.specularIntensity = 0.6;
  return m;
}

/** The types of three.js leave this out. */
type Seeded = MeshSurfaceSampler & { setRandomGenerator(f: () => number): MeshSurfaceSampler };

/** Tapered hairs all over a part, leaning towards its tip. Each ends in a point. */
function coat(of: THREE.Mesh, { count, long, wide, lean }: { count: number; long: number; wide: number; lean: number }, seed: number, ring: boolean): THREE.BufferGeometry {
  const r = rng(seed), pick = (new MeshSurfaceSampler(of) as Seeded).setRandomGenerator(r).build(), at = new THREE.Vector3(), n = new THREE.Vector3(), way = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), v = new THREE.Vector3();
  const pos: number[] = [], normal: number[] = [], share: number[] = [], index: number[] = [];
  for (let i = 0; i < count; i++) {
    pick.sample(at, n);
    // Bare round the joints.
    if (ring && -at.z > 0.2) { const k = (-at.z - 0.27) / 0.1865, j = k + k * k * 0.00934; const off = j - Math.round(j); if (off > -0.34 && off < 0.2) continue; }
    const L = long * (0.55 + 0.75 * r());
    way.copy(n).add(v.set((r() - 0.5) * 0.5, (r() - 0.5) * 0.5, -lean * (0.7 + 0.6 * r()))).normalize();
    a.crossVectors(way, n).normalize(); b.crossVectors(way, a);
    const base = pos.length / 3;
    for (const [t, w] of [[0, 1], [0.55, 0.7]]) for (let k = 0; k < 3; k++) {
      const c = Math.cos((k * 2 * Math.PI) / 3), s = Math.sin((k * 2 * Math.PI) / 3);
      // It bends towards the shaft again.
      v.copy(at).addScaledVector(n, -0.003 - 0.10 * L * t * t).addScaledVector(way, L * t).addScaledVector(a, c * wide * w).addScaledVector(b, s * wide * w);
      pos.push(v.x, v.y, v.z); normal.push(a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s); share.push(t);
    }
    v.copy(at).addScaledVector(n, -0.003 - 0.28 * L).addScaledVector(way, L); pos.push(v.x, v.y, v.z); normal.push(way.x, way.y, way.z); share.push(1);
    for (let k = 0; k < 3; k++) { const j = (k + 1) % 3; index.push(base + k, base + j, base + 3 + j, base + k, base + 3 + j, base + 3 + k, base + 3 + k, base + 3 + j, base + 6); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('share', new THREE.Float32BufferAttribute(share, 1)); g.setIndex(index);
  return g;
}

/** The antennae of the player, which it has before its eyes all the time: darker than those of the others, jointed, and covered with fine hair. @param root its body as `createAnt` made it @returns all of them */
export function dressFeelers(root: THREE.Object3D): THREE.Object3D[] {
  const all: THREE.Object3D[] = [];
  const shaft = cuticle(false), whip = cuticle(true), hair = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, side: THREE.DoubleSide });
  hair.colorNode = mix(vec3(0.060, 0.030, 0.015), vec3(0.21, 0.145, 0.085), attribute('share', 'float'));
  for (const side of ['L', 'R']) for (const kind of ['scape', 'funiculus'] as const) {
    const joint = root.getObjectByName(`${kind}_${side}`)!, parts: THREE.Mesh[] = [];
    joint.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o as THREE.Mesh); });
    const skin = parts.find((m) => !m.name.includes('hair'))!;
    for (const m of parts) if (m !== skin) m.removeFromParent();
    skin.material = kind === 'scape' ? shaft : whip;
    joint.scale.set(THIN, THIN, 1);
    const down = new THREE.Mesh(coat(skin, COAT[kind], side === 'L' ? 3 : 4, kind === 'funiculus'), hair);
    down.receiveShadow = true; skin.add(down); all.push(skin);
  }
  return all;
}

const pivot = new THREE.Matrix4(), turn = new THREE.Matrix4(), side = new THREE.Vector3();
/** How far the eyes look down before the head goes with them. */
const NOD = 0.12;
/**
 * Puts the player's body where the eyes cannot see it. Where a wall keeps the eyes back it goes back with them, and when they look down it nods with them:
 * the antennae stay in the picture, but the ant never sees the top of its own head.
 */
export function behindEyes(root: THREE.Object3D, { kept, position: p, target, up, forward }: FollowCamera): void {
  root.position.add(kept as THREE.Vector3);
  const down = Math.asin(Math.min(1, Math.max(-1, -dot(sub(target, p), up)))) - NOD;
  if (down <= 0) return;
  side.crossVectors(forward as THREE.Vector3, up as THREE.Vector3).normalize();
  root.updateMatrix();
  root.matrix.premultiply(pivot.makeTranslation(-p.x, -p.y, -p.z)).premultiply(turn.makeRotationAxis(side, -down)).premultiply(pivot.makeTranslation(p.x, p.y, p.z)).decompose(root.position, root.quaternion, root.scale);
}
