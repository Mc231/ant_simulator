import * as THREE from 'three/webgpu';
import { attribute, float, mix, normalWorld, positionLocal, smoothstep, vec3 } from 'three/tsl';
import { PERSON_HEIGHT } from '../game/people';
import { Gait, LEGS, type Frame, type Leg, type Plant } from '../sim/gait';
import { add, cross, len, lerp, norm, scale, sub, vec, type Vec3 } from '../sim/vec';
import { createAnt } from './ant';
import { attention, floorBy, isEye, isHair, meshes, moved, triangles } from './characters';
import { micro } from './micro';
import { flightOf } from './longshadow';
import { simplified } from './scenery';
import { reliefNormal, type N } from './tsl-util';

/** The worker's model (tools/blender/ant.py) made old here: other materials, one antenna broken off, slower. */
const TRIANGLES = 24000, BRISTLES = /^(mesosoma|gaster|skull|petiole)_hair/, STUMP = 0.36, SLOW = 0.5;
/** Scars on the back, in the parts' own millimetres: from, to (across, along) and half the width. */
const SCARS = { gaster: [[0.80, 0.55, -0.30, 1.75, 0.13]], mesosoma: [[0.34, -0.75, -0.16, 0.10, 0.05]] } as const;

/** Colour of a shell from the model's colours and a broad pattern, of its scars, how much dust lies on it, and how rough it is. */
export interface Skin { hide(col: N, broad: N): N; healed: N; dust: number; rough: number }
const OLD: Skin = { hide: (col) => col.rgb.mul(0.55).add(vec3(0.030, 0.024, 0.019)), healed: vec3(0.27, 0.175, 0.115), dust: 1, rough: 0.46 };

/** Worn cuticle with scars, grey with dust wherever dust can lie. Without a skin of its own: almost black. */
export function worn(scars: readonly (readonly number[])[] = [], skin: Skin = OLD): THREE.NodeMaterial {
  const p: N = positionLocal, col: N = attribute('color', 'vec4'), fine: N = micro(p, 46), broad: N = micro(p, 9), wide: N = micro(p, 3), m = new THREE.MeshPhysicalNodeMaterial();
  let cut: N = float(0), rim: N = float(0);
  for (const [x0, z0, x1, z1, half] of scars) {
    const dx = x1 - x0, dz = z1 - z0, k: N = p.x.sub(x0).mul(dx).add(p.z.sub(z0).mul(dz)).div(dx * dx + dz * dz).clamp(0, 1), wobble: N = (micro(p, 5) as N).g.sub(0.5).mul(0.13);
    const away: N = p.x.sub(k.mul(dx).add(x0)).add(wobble).length().max(p.z.sub(k.mul(dz).add(z0)).abs()).div(k.mul(Math.PI).sin().mul(0.7).add(0.3).mul(half)), top: N = smoothstep(-0.15, 0.1, p.y);
    cut = cut.max((smoothstep(0.45, 1.0, away) as N).oneMinus().mul(top)); rim = rim.max((smoothstep(1.0, 2.1, away) as N).oneMinus().mul(top));
  }
  // Healed skin is too smooth for dust to stay on it: under dust nobody saw his scar.
  const lies: N = smoothstep(0.38, 0.72, wide.g.mul(0.5).add(broad.g.mul(0.35)).add(fine.r.mul(0.2))), dust: N = (smoothstep(0.05, 0.85, (normalWorld as N).y) as N).mul(lies.mul(0.60).add(0.13)).mul(cut.max(rim.mul(0.9)).oneMinus()).mul(skin.dust);
  const hide: N = skin.hide(col, broad).mul(broad.g.sub(0.5).mul(0.6).add(1)).mul(fine.r.mul(0.22).add(0.84));
  // Healed skin is paler and smoother than the shell round it.
  const healed: N = mix(skin.healed, vec3(0.030, 0.014, 0.010), cut);
  m.colorNode = mix(mix(hide, healed, rim.mul(0.85)), vec3(0.215, 0.195, 0.165), dust);
  m.normalNode = reliefNormal(fine.r.mul(0.0008).add(broad.g.mul(0.0070)).add(dust.mul(0.006)).add(rim.mul(0.016)).sub(cut.mul(0.034)).mul(0.1));
  m.roughnessNode = mix(broad.g.sub(0.5).mul(0.2).add(skin.rough).add(fine.r.mul(0.1)), float(0.9), dust);
  m.specularIntensity = 0.8;
  return m;
}

/** What he does away from his place: holds a leg of the boss (his whole stance then), flies through the air, sits hurt; and what he looks at. */
export interface Deeds { pulls: Frame | null; air: number | null; sits: boolean; looks?: Vec3 }

export interface OldBark {
  root: THREE.Group;
  /** On the march, in the fight and on his way home; `frame` is a place in the world. */
  walk(dt: number, time: number, frame: Frame, d: Deeds): void;
  /** @param looks a place in the world that he turns to; without it he looks about */
  draw(dt: number, time: number, looks?: Vec3): void;
}

/** Old Bark, the scout: grey with dust, one antenna short, a scar on the back. @param plant finds the ground for his feet */
export async function createOldBark(plant?: Plant): Promise<OldBark> {
  const ant = await createAnt({ height: () => 0, normal: () => new THREE.Vector3(0, 1, 0) }), root = new THREE.Group(), all = meshes(ant.root), sum = all.filter((m) => !isHair(m)).reduce((n, m) => n + triangles(m), 0);
  const plain = worn(), own: Record<string, THREE.Material> = { gaster: worn(SCARS.gaster), mesosoma: worn(SCARS.mesosoma), mandible: worn([], { ...OLD, hide: (col) => col.rgb.mul(0.6).add(vec3(0.022, 0.011, 0.006)), dust: 0.12, rough: 0.34 }) }, hair = new THREE.MeshPhysicalNodeMaterial({ color: new THREE.Color(0.30, 0.27, 0.23), roughness: 0.7 });
  for (const m of all) {
    if (isHair(m)) { if (!BRISTLES.test(m.name)) { m.removeFromParent(); continue; } m.material = hair; m.castShadow = false; continue; }
    const want = Math.max(240, Math.round((triangles(m) / sum) * TRIANGLES));
    if (triangles(m) > want) m.geometry = simplified(m.geometry, want);
    if (!isEye(m)) m.material = own[Object.keys(own).find((k) => m.name.startsWith(k) || m.parent?.name.startsWith(k)) ?? ''] ?? plain;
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

  // Away from his place: the same body, moved by its steps.
  let gait: Gait | null = null, last = 0, sunk = 0, holds = 0;
  const walk: OldBark['walk'] = (dt, time, on, { pulls, air, sits, looks }) => {
    root.position.set(0, 0, 0); root.quaternion.identity();
    const stand: Plant = plant ?? ((at) => ({ at, ground: 'soil' }));
    if (!gait || time - last > 0.5) { gait = new Gait(ant.home, on, stand); sunk = holds = 0; }
    last = time;
    sunk += ((sits ? 1 : 0) - sunk) * (1 - Math.exp(-dt / 0.35)); holds += ((pulls ? 1 : 0) - holds) * (1 - Math.exp(-dt / 0.09));
    let f = on;
    if (pulls) f = { position: lerp(on.position, pulls.position, holds), up: norm(lerp(on.up, pulls.up, holds)), heading: norm(lerp(on.heading, pulls.heading, holds)), speed: on.speed };
    const side = cross(f.heading, f.up);
    if (air !== null) {
      const turn = 2 * Math.PI * air, up = norm(add(scale(on.up, Math.cos(turn)), on.heading, Math.sin(turn)));
      f = { position: add(on.position, on.up, flightOf(air)), up, heading: norm(add(scale(on.heading, Math.cos(turn)), on.up, -Math.sin(turn))), speed: 0 };
      gait.update(dt, on, true);
      ant.drive({ time: time * SLOW, frame: f, feet: Object.fromEntries(LEGS.map((l) => { const h = ant.home[l]; return [l, add(add(add(f.position, side, h.x * 0.9), f.up, h.y * 0.5), f.heading, h.z)]; })) as Record<Leg, Vec3> });
      return;
    }
    gait.update(dt, f);
    // Hurt, he lies low on one side with his head down, and breathes hard.
    const heave = Math.sin(time * 5.5), body: Frame = { ...f, position: add(f.position, f.up, -0.012 - (0.062 - 0.006 * heave) * sunk), up: norm(add(f.up, side, 0.24 * sunk)) };
    ant.drive({ time: time * (0.6 + 0.4 * holds), frame: { ...body, heading: norm(add(f.heading, body.up, -(f.heading.x * body.up.x + f.heading.y * body.up.y + f.heading.z * body.up.z))) }, feet: gait.feet, feel: looks && len(sub(looks, f.position)) < 5 ? looks : undefined, bite: !!pulls });
    head.rotateX(-0.05 - 0.22 * sunk);
  };
  return { root, draw, walk };
}
