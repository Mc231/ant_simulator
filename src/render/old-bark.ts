import * as THREE from 'three/webgpu';
import { attribute, float, mix, normalWorld, positionLocal, smoothstep, vec3 } from 'three/tsl';
import { PERSON_HEIGHT } from '../game/people';
import { LEGS, type Frame, type Leg, type Plant } from '../sim/gait';
import { vec, type Vec3 } from '../sim/vec';
import { createAnt } from './ant';
import { attention, floorBy, isEye, isHair, meshes, moved, triangles } from './characters';
import { micro } from './micro';
import { simplified } from './scenery';
import { reliefNormal, type N } from './tsl-util';

/** The worker's model (tools/blender/ant.py) made old here: other materials, one antenna broken off, slower. */
const TRIANGLES = 24000, BRISTLES = /^(mesosoma|gaster|skull|petiole)_hair/, STUMP = 0.36, SLOW = 0.5;
/** Scars on the back, in the parts' own millimetres: from, to (across, along) and half the width. */
const SCARS = { gaster: [[-0.62, 0.55, 0.42, 2.05, 0.085]], mesosoma: [[0.34, -0.75, -0.16, 0.10, 0.05]] } as const;

/** Colour of a shell from the model's colours and a broad pattern, of its scars, how much dust lies on it, and how rough it is. */
export interface Skin { hide(col: N, broad: N): N; healed: N; dust: number; rough: number }
const OLD: Skin = { hide: (col) => col.rgb.mul(0.42).add(vec3(0.006, 0.005, 0.004)), healed: vec3(0.115, 0.070, 0.045), dust: 1, rough: 0.46 };

/** Worn cuticle with scars, grey with dust wherever dust can lie. Without a skin of its own: almost black. */
export function worn(scars: readonly (readonly number[])[] = [], skin: Skin = OLD): THREE.NodeMaterial {
  const p: N = positionLocal, col: N = attribute('color', 'vec4'), fine: N = micro(p, 46), broad: N = micro(p, 9), wide: N = micro(p, 3), m = new THREE.MeshPhysicalNodeMaterial();
  let cut: N = float(0), rim: N = float(0);
  for (const [x0, z0, x1, z1, half] of scars) {
    const dx = x1 - x0, dz = z1 - z0, k: N = p.x.sub(x0).mul(dx).add(p.z.sub(z0).mul(dz)).div(dx * dx + dz * dz).clamp(0, 1), wobble: N = broad.b.sub(0.5).mul(0.16);
    const away: N = p.x.sub(k.mul(dx).add(x0)).add(wobble).length().max(p.z.sub(k.mul(dz).add(z0)).abs()).div(k.mul(Math.PI).sin().mul(0.7).add(0.3).mul(half)), top: N = smoothstep(0.1, 0.3, p.y);
    cut = cut.max((smoothstep(0.45, 1.0, away) as N).oneMinus().mul(top)); rim = rim.max((smoothstep(1.0, 2.1, away) as N).oneMinus().mul(top));
  }
  const lies: N = smoothstep(0.38, 0.72, wide.g.mul(0.5).add(broad.g.mul(0.35)).add(fine.r.mul(0.2))), dust: N = (smoothstep(0.05, 0.85, (normalWorld as N).y) as N).mul(lies.mul(0.62).add(0.16)).mul(cut.oneMinus()).mul(skin.dust);
  const hide: N = skin.hide(col, broad).mul(broad.g.sub(0.5).mul(0.6).add(1)).mul(fine.r.mul(0.22).add(0.84));
  // Healed skin is paler and smoother than the shell round it.
  const healed: N = mix(skin.healed, vec3(0.030, 0.014, 0.010), cut);
  m.colorNode = mix(mix(hide, healed, rim.mul(0.85)), vec3(0.215, 0.195, 0.165), dust);
  m.normalNode = reliefNormal(fine.r.mul(0.0008).add(broad.g.mul(0.0070)).add(dust.mul(0.006)).add(rim.mul(0.030)).sub(cut.mul(0.075)).mul(0.1));
  m.roughnessNode = mix(broad.g.sub(0.5).mul(0.2).add(skin.rough).add(fine.r.mul(0.1)), float(0.9), dust);
  m.specularIntensity = 0.8;
  return m;
}

export interface OldBark {
  root: THREE.Group;
  /** @param looks a place in the world that he turns to; without it he looks about */
  draw(dt: number, time: number, looks?: Vec3): void;
}

/** Old Bark, the scout: grey with dust, one antenna short, a scar on the back. @param plant finds the ground for his feet */
export async function createOldBark(plant?: Plant): Promise<OldBark> {
  const ant = await createAnt({ height: () => 0, normal: () => new THREE.Vector3(0, 1, 0) }), root = new THREE.Group(), all = meshes(ant.root), sum = all.filter((m) => !isHair(m)).reduce((n, m) => n + triangles(m), 0);
  const plain = worn(), own: Record<string, THREE.Material> = { gaster: worn(SCARS.gaster), mesosoma: worn(SCARS.mesosoma) }, hair = new THREE.MeshPhysicalNodeMaterial({ color: new THREE.Color(0.30, 0.27, 0.23), roughness: 0.7 });
  for (const m of all) {
    if (isHair(m)) { if (!BRISTLES.test(m.name)) { m.removeFromParent(); continue; } m.material = hair; m.castShadow = false; continue; }
    const want = Math.max(240, Math.round((triangles(m) / sum) * TRIANGLES));
    if (triangles(m) > want) m.geometry = simplified(m.geometry, want);
    if (!isEye(m)) m.material = own[m.name] ?? own[m.parent?.name ?? ''] ?? plain;
  }
  root.add(ant.root);
  ant.root.getObjectByName('funiculus_R')!.scale.z = STUMP;

  const floor = floorBy(root, PERSON_HEIGHT, plant), isNew = moved(root), turn = attention(root, 1.4), head = ant.root.getObjectByName('head')!, feet = {} as Record<Leg, Vec3>, frame: Frame = { position: vec(0, 0, 0), up: vec(0, 1, 0), heading: vec(0, 0, -1), speed: 0 };
  const draw = (dt: number, time: number, looks?: Vec3) => {
    root.updateWorldMatrix(true, false);
    if (isNew()) for (const l of LEGS) feet[l] = floor({ x: ant.home[l].x, y: 0, z: -ant.home[l].z });
    const yaw = turn(dt, looks), body = Math.max(-0.5, Math.min(0.5, yaw * 0.5)), t = time * SLOW;
    frame.heading = vec(-Math.sin(body), 0, -Math.cos(body));
    // He carries himself low, and breathes slowly.
    frame.position = vec(0, -0.012 + Math.sin(t * 1.3) * 0.0025, 0);
    ant.drive({ time: t, frame, feet, feel: looks });
    head.rotateX(-0.05 + 0.04 * Math.sin(t * 0.7));
    head.rotateY(yaw - body + (looks ? 0 : 0.45 * Math.sin(t * 0.37) * Math.sin(t * 0.11 + 1)));
  };
  return { root, draw };
}
