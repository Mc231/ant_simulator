import * as THREE from 'three/webgpu';
import { attribute, float, Fn, mix, positionGeometry, positionLocal, smoothstep, uniform, vec3 } from 'three/tsl';
import { PERSON_HEIGHT } from '../game/people';
import { Gait, LEGS, type Frame, type Leg, type Plant } from '../sim/gait';
import { QUEEN_HEIGHT } from '../sim/queen';
import { add, len, lerp, norm, sub, vec, type Vec3 } from '../sim/vec';
import { createAnt, type AntModel } from './ant';
import { broodShapes } from './brood';
import { Crowd } from './crowd';
import type { Surface } from './ground';
import { micro } from './micro';
import { rng } from './noise';
import { simplified } from './scenery';
import { carried } from './sets';
import { shelter } from './shelter';
import { reliefNormal, type N } from './tsl-util';

// The root of every character is its body centre, at the height the rules give it; it looks along its own -Z, +Y is up.
// `plant` finds the floor for a foot (`ClimbWorld.plant`). Without it the character stands on a plane below its root.

const FLAT: Surface = { height: () => 0, normal: () => new THREE.Vector3(0, 1, 0) };
/** Height of the nurse's body centre above the floor, as in the rules (chapter-1 §5). */
export const NURSE_HEIGHT = PERSON_HEIGHT;
const QUEEN: AntModel = { file: '/queen.glb', scale: 0.22, stance: 2.27 };
const TILLY = 0.84;
/** Strips of skin on the queen's gaster: middle and half width, along the body from its joint. The same as in queen.py. */
const SKINS = [[1.02, 0.050], [1.86, 0.082], [2.70, 0.076], [3.40, 0.052], [3.90, 0.030]] as const;
const GASTER = 4.46;
/** Seconds that she takes to lay an egg. */
const LAYING = 2.2;

export const meshes = (o: THREE.Object3D): THREE.Mesh[] => { const all: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) all.push(c as THREE.Mesh); }); return all; };
export const triangles = (m: THREE.Mesh) => (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
/** The model's own word for a part's material: cuticle, eye or hair. */
export const isHair = (m: THREE.Mesh) => /hair|down/.test(m.name);
export const isEye = (m: THREE.Mesh) => /^(Sphere|eye|ocellus)/.test(m.name) || /^(eye|ocellus)/.test(m.parent?.name ?? '');
/** The thick parts of a body, which take the light from the soil under it. */
export const thick = (all: readonly THREE.Mesh[]): THREE.Mesh[] => all.filter((m) => !isHair(m) && !isEye(m) && /^(gaster|mesosoma|skull)$/.test(m.name));
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Floor under a point, seen from a body with this place and up. */
export const floorBy = (root: THREE.Object3D, height: number, plant?: Plant) => {
  const up = new THREE.Vector3(), ahead = new THREE.Vector3(), at = new THREE.Vector3();
  return (local: Vec3): Vec3 => {
    at.set(local.x, -height, local.z).applyMatrix4(root.matrixWorld);
    if (!plant) return vec(at.x, at.y, at.z);
    up.setFromMatrixColumn(root.matrixWorld, 1).normalize(); ahead.setFromMatrixColumn(root.matrixWorld, 2).normalize().negate();
    const p = new THREE.Vector3().setFromMatrixPosition(root.matrixWorld);
    return plant(vec(at.x, at.y, at.z), { position: vec(p.x, p.y, p.z), up: vec(up.x, up.y, up.z), heading: vec(ahead.x, ahead.y, ahead.z), speed: 0 }).at;
  };
};

/** Tells whether a root has been put somewhere else since the last call. */
export const moved = (root: THREE.Object3D) => {
  const last = new THREE.Matrix4().makeScale(0, 0, 0);
  return (): boolean => { if (last.equals(root.matrixWorld)) return false; last.copy(root.matrixWorld); return true; };
};

/** Turns somebody slowly to a place in the world, as far as the neck allows, and back again. @returns the angle to the left of straight ahead */
export const attention = (root: THREE.Object3D, most: number) => {
  const to = new THREE.Vector3();
  let yaw = 0;
  return (dt: number, place?: Vec3): number => {
    let want = 0;
    if (place) { root.worldToLocal(to.copy(place as THREE.Vector3)); want = Math.max(-most, Math.min(most, Math.atan2(-to.x, -to.z))); }
    return (yaw += (want - yaw) * (1 - Math.exp(-dt / 0.45)));
  };
};

// --- Orsa, the queen ---------------------------------------------------------------------------------------------------

/** How bare a place on the gaster is: 0 on a plate, 1 on the skin between plates. The same places as `bare` in queen.py, which lowers them. */
function bare(g: N): N {
  const h: N = g.y.sub(0.05), a: N = g.x.atan(h), top: N = a.cos(), side: N = a.sin().abs().pow(3), s: N = g.z.add(top.mul(0.07)).sub(a.mul(5).sub(g.z.mul(3)).sin().mul(0.012)).sub(a.mul(11).sin().mul(0.008)).add((micro(g, 9) as N).g.sub(0.5).mul(0.03));
  let k: N = float(0);
  for (const [at, half] of SKINS) k = k.max(side.mul(1.05).add(0.45).mul(half).sub(s.sub(at).abs()).div(0.030).clamp(0, 1));
  // The seam along each side, which queen.py also lowers, keeps the colour of the plates: pale, it looked like tape round a parcel.
  return k.mul((micro(g, 5) as N).b.sub(0.5).mul(1.5).add(0.72).clamp(0.15, 1));
}

/** The seams of her thorax, where its plates meet: 1 in the groove. The same places as `thorax_shape` in queen.py. @param wide size of a pixel */
function seams(p: N, wide: N): N {
  const h: N = p.y.sub(0.05), top: N = h.div(h.mul(h).add(p.x.mul(p.x)).sqrt().max(0.01)), side: N = p.x.abs().div(h.mul(h).add(p.x.mul(p.x)).sqrt().max(0.01)), s: N = p.z.negate().add((micro(p, 11) as N).g.sub(0.5).mul(0.05));
  const line = (away: N, half: number, where: N): N => smoothstep(wide.mul(0.8).add(half * 0.7), wide.mul(0.2).add(half * 0.1), away.abs()).mul(where).mul(smoothstep(half * 3, half, wide));
  return line(s.sub(1.20).sub(top.mul(0.20)), 0.030, float(1))
    .max(line(s.add(0.50).add(top.max(0).oneMinus().mul(0.10)), 0.028, smoothstep(0.30, 0.55, top)))
    .max(line(s.add(0.98), 0.030, smoothstep(0.35, 0.6, top)))
    .max(line(s.sub(0.02).add(top.mul(0.35)), 0.024, smoothstep(0.78, 0.9, side)))
    .max(line(s.add(0.86).sub(top.mul(0.25)), 0.024, smoothstep(0.7, 0.85, side)))
    .max(line(p.x.abs().sub(0.46), 0.016, smoothstep(0.55, 0.7, top).mul(smoothstep(-0.42, -0.3, s)).mul(smoothstep(1.05, 0.8, s))).mul(0.6));
}

/** Near-black, polished cuticle; the pale skin between the plates is softer, wrinkled and wet. */
function shell(part: 'gaster' | 'thorax' | 'rest', breath: N, wave: N, push: N): { cuticle: THREE.NodeMaterial; hair: THREE.NodeMaterial } {
  // The shape before it breathes, so that the pattern does not slide over it.
  const p: N = positionGeometry, col: N = attribute('color', 'vec4'), fine: N = micro(p, 74), broad: N = micro(p, 7), cuticle = new THREE.MeshSSSNodeMaterial();
  const gaster = part === 'gaster', wide: N = (p as N).fwidth().length(), seam: N = part === 'thorax' ? seams(p, wide) : float(0);
  const skin: N = gaster ? bare(p) : float(0), cells: N = fine.r;
  // Skin lies in the shade of the plate before it and is palest in the middle.
  cuticle.colorNode = mix(col.rgb.mul(1.6), mix(vec3(0.045, 0.024, 0.013), vec3(0.122, 0.078, 0.046), (skin as N).smoothstep(0.35, 1)), (skin as N).smoothstep(0, 0.3)).mul(broad.g.sub(0.5).mul(0.5).add(1)).mul(cells.mul(0.24).add(0.84)).mul(gaster ? mix(float(1), (micro(p.mul(vec3(1, 1, 3)), 12) as N).g.mul(0.5).add(0.72), skin) : float(1)).mul(seam.mul(-0.75).add(1));
  const plates: N = cells.mul(0.0010).add(broad.g.mul(0.0060)).sub(seam.mul(0.014)), folds: N = !gaster ? plates : (micro(p.mul(vec3(0.5, 0.5, 3.2)), 13) as N).g.mul(0.012).add(cells.mul(0.0006)).sub(0.014);
  cuticle.normalNode = reliefNormal((mix(plates, folds, skin) as N).mul(QUEEN.scale));
  cuticle.roughnessNode = mix(broad.g.sub(0.5).mul(0.55).add(0.50).add(cells.mul(0.16)).add((micro(p, 31) as N).g.sub(0.5).mul(0.30)).add(seam.mul(0.3)).clamp(0.26, 0.9), float(0.36), skin);
  cuticle.specularIntensity = 1;
  cuticle.thicknessColorNode = vec3(0.40, 0.22, 0.10).mul(skin);
  cuticle.thicknessAmbientNode = float(0.2);
  const hair = new THREE.MeshPhysicalNodeMaterial({ color: new THREE.Color(0.34, 0.22, 0.11), roughness: 0.5 });
  if (gaster) {
    // Breathing pulls the plates apart: they stay as they are and only the skin between them is stretched.
    const swell: N = (Fn as N)(() => {
      const q: N = (positionLocal as N).toVar(), s: N = q.z.toVar(), apart: N = float(0).toVar();
      for (const [at, half] of SKINS) apart.addAssign(smoothstep(at - half, at + half, s));
      const round: N = s.div(GASTER).clamp(0, 1).mul(Math.PI).sin(), bulge: N = s.sub(wave).div(0.75).pow(2).negate().exp().mul(push);
      const wide: N = breath.mul(0.020).add(bulge.mul(0.13)).mul(round).add(1);
      return vec3(q.x.mul(wide), q.y.mul(wide), q.z.add(apart.mul(breath.mul(0.030).add(push.mul(0.075)))));
    })();
    cuticle.positionNode = swell; hair.positionNode = swell;
  }
  return { cuticle, hair };
}

export interface Queen {
  root: THREE.Group;
  /** @param looks a place in the world to turn her head to */
  draw(dt: number, time: number, looks?: Vec3): void;
  /** One egg is pressed out: she leans forward, lifts her gaster, and a wave runs down it. */
  lay(): void;
}

/** @param plant finds the floor for her feet and under her gaster */
export async function createQueen(plant?: Plant): Promise<Queen> {
  const ant = await createAnt(FLAT, undefined, QUEEN), root = new THREE.Group(), breath = uniform(0), wave = uniform(0), push = uniform(0);
  root.add(ant.root);
  const body = shell('rest', breath, wave, push), chest = shell('thorax', breath, wave, push), hind = shell('gaster', breath, wave, push);
  for (const m of meshes(ant.root)) {
    if (isEye(m)) continue;
    const set = /^gaster/.test(m.name) ? hind : /^mesosoma/.test(m.name) ? chest : body;
    m.material = isHair(m) ? set.hair : set.cuticle;
    if (isHair(m)) m.castShadow = false;
  }
  const gaster = ant.root.getObjectByName('gaster')!, head = ant.root.getObjectByName('head')!, floor = floorBy(root, QUEEN_HEIGHT, plant), isNew = moved(root), rand = rng(31);
  const feet = {} as Record<Leg, Vec3>, frame: Frame = { position: vec(0, 0, 0), up: vec(0, 1, 0), heading: vec(0, 0, -1), speed: 0 }, spot = new THREE.Vector3(), upright = new THREE.Vector3();
  // One leg after another is put down a little further on.
  const wide = thick(meshes(ant.root)), step = { leg: 'ML' as Leg, from: vec(0, 0, 0), to: vec(0, 0, 0), t: 1, wait: 4 };
  const rest = (l: Leg, spread = 0): Vec3 => floor({ x: ant.home[l].x + (rand() - 0.5) * spread, y: 0, z: -ant.home[l].z + (rand() - 0.5) * spread });
  const turn = attention(root, 0.6);
  let pitch = 0, pulse = 1;

  /** The angle at which the heavy gaster just lies on the floor. */
  const settle = (): number => {
    let least = 0.16;
    for (const [z, below] of [[0.8, 0.98], [1.5, 1.24], [2.3, 1.36], [3.1, 1.26], [3.75, 1.0], [4.2, 0.68], [4.4, 0.42]]) {
      const at = gaster.position.z + z, ground = root.worldToLocal(spot.copy(floor({ x: 0, y: 0, z: at * QUEEN.scale }) as THREE.Vector3)).y / QUEEN.scale;
      least = Math.min(least, (gaster.position.y - below - 0.05 - ground) / z);
    }
    return Math.max(-0.45, least);
  };

  const draw = (dt: number, time: number, looks?: Vec3) => {
    root.updateWorldMatrix(true, false);
    const yaw = turn(dt, looks);
    if (isNew()) { for (const l of LEGS) feet[l] = rest(l); step.t = 1; pitch = settle(); }
    if (step.t < 1) {
      step.t = Math.min(1, step.t + dt / 0.55);
      const k = ease(step.t);
      feet[step.leg] = add(lerp(step.from, step.to, k), upright.setFromMatrixColumn(root.matrixWorld, 1).normalize(), Math.sin(Math.PI * k) * 0.09);
    } else if ((step.wait -= dt) < 0) {
      step.wait = 5 + rand() * 9; step.leg = LEGS[Math.floor(rand() * 6)]; step.from = feet[step.leg]; step.to = rest(step.leg, 0.16); step.t = 0;
    }
    pulse = Math.min(1, pulse + dt / LAYING);
    const press = Math.sin(Math.PI * pulse) ** 0.8, air = 0.5 + 0.5 * Math.sin(time * 1.15 + 0.4 * Math.sin(time * 0.31));
    breath.value = air; wave.value = GASTER * (0.05 + 0.95 * ease(pulse));
    // The feet stay where they are while the body goes forward and up on them.
    const lean = pulse < 1 ? press : 0;
    push.value = lean;
    frame.position = vec(0, 0.035 * lean, -0.075 * lean);
    ant.drive({ time: time * 0.36, frame, feet });
    // Undo the idle swing that a light worker has, and lie down.
    gaster.quaternion.identity();
    gaster.rotateX(pitch - 0.006 * air - 0.17 * lean);
    head.rotateX(-0.16 + 0.05 * Math.sin(time * 0.33) - 0.22 * lean);
    head.rotateY(0.10 * Math.sin(time * 0.21 + 1) * (looks ? 0.3 : 1) + yaw);
    wide.forEach(shelter.part);
  };
  return { root, draw, lay: () => { pulse = 0; } };
}

// --- Tilly, the nurse ----------------------------------------------------------------------------------------------------

/** The skin of a young ant, not yet hardened: amber, and light shines through its edges. */
function young(): { cuticle: THREE.NodeMaterial; hair: THREE.NodeMaterial } {
  const p: N = positionLocal, col: N = attribute('color', 'vec4'), fine: N = micro(p, 46), broad: N = micro(p, 9), m = new THREE.MeshSSSNodeMaterial();
  // The worker's red becomes pale amber, its black a warm brown.
  const light: N = smoothstep(0.004, 0.15, col.r), tone: N = mix(vec3(0.135, 0.068, 0.030), vec3(0.40, 0.245, 0.120), light);
  m.colorNode = tone.mul(broad.g.sub(0.5).mul(0.9).add(1)).mul((micro(p, 4) as N).g.mul(0.6).add(0.68)).mul(fine.r.mul(0.42).add(0.74));
  m.normalNode = reliefNormal(fine.r.mul(0.0013).add(broad.g.mul(0.0060)).mul(0.1 * TILLY));
  m.roughnessNode = broad.g.sub(0.5).mul(0.2).add(0.38).add(fine.r.mul(0.08));
  m.thicknessColorNode = vec3(0.50, 0.23, 0.07);
  m.thicknessAmbientNode = float(0.12);
  m.thicknessDistortionNode = float(0.35);
  return { cuticle: m, hair: new THREE.MeshPhysicalNodeMaterial({ color: new THREE.Color(0.62, 0.45, 0.24), roughness: 0.5 }) };
}

export interface Nurse {
  root: THREE.Group;
  /** @param facing a place in the world that she turns to and feels at with her antennae; without it, the egg in front of her */
  draw(dt: number, time: number, facing?: Vec3): void;
}

/** Seconds of her round: she feels the egg, takes it up, carries it for most of the time, and lays it down again. She begins with it in her jaws. */
const ROUND = 15, FROM = 4, TAKE = 2.4, HELD = 3.6, LAY = 12.2, DONE = 13.4;
/** Triangles for the hard parts, and the hairs that are kept: the long ones of the body, not the down and not those of the legs. */
const NURSE_TRIANGLES = 26000, BRISTLES = /^(mesosoma|gaster|skull|petiole|mandible)_hair/;

export async function createNurse(plant?: Plant): Promise<Nurse> {
  const ant = await createAnt(FLAT), root = new THREE.Group(), body = new THREE.Group(), skin = young(), all = meshes(ant.root), hard = all.filter((m) => !isHair(m)), sum = hard.reduce((n, m) => n + triangles(m), 0);
  for (const m of all) {
    if (isHair(m)) { if (!BRISTLES.test(m.name)) { m.removeFromParent(); continue; } m.material = skin.hair; m.castShadow = false; continue; }
    const want = Math.max(260, Math.round((triangles(m) / sum) * NURSE_TRIANGLES));
    if (triangles(m) > want) m.geometry = simplified(m.geometry, want);
    if (!isEye(m)) m.material = skin.cuticle;
  }
  root.add(body); body.add(ant.root); body.scale.setScalar(TILLY); body.position.y = NURSE_HEIGHT * (TILLY - 1);
  const { egg: shape, material } = await broodShapes(), egg = new THREE.Mesh(shape, material.egg);
  egg.castShadow = egg.receiveShadow = true;
  root.add(egg);

  const floor = floorBy(root, NURSE_HEIGHT, plant), isNew = moved(root), head = ant.root.getObjectByName('head')!, feet = {} as Record<Leg, Vec3>, frame: Frame = { position: vec(0, 0, 0), up: vec(0, 1, 0), heading: vec(0, 0, -1), speed: 0 };
  const lying = new THREE.Vector3(), jaws = new THREE.Vector3(), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.5, 0)), across = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, Math.PI / 2, 0)), feel = new THREE.Vector3(), held = new THREE.Quaternion();
  const looks = attention(root, 1.3), wide = [...thick(meshes(ant.root)), egg];
  const draw = (dt: number, time: number, facing?: Vec3) => {
    root.updateWorldMatrix(true, false);
    // The body turns a little on its feet, the head does the rest.
    const yaw = looks(dt, facing), body = Math.max(-0.45, Math.min(0.45, yaw * 0.5));
    frame.heading = vec(-Math.sin(body), 0, -Math.cos(body));
    if (isNew()) {
      for (const l of LEGS) feet[l] = floor({ x: ant.home[l].x * TILLY, y: 0, z: -ant.home[l].z * TILLY });
      root.worldToLocal(lying.copy(floor({ x: 0.015, y: 0, z: -0.375 }) as THREE.Vector3));
    }
    const t = (time + FROM) % ROUND, up = t < TAKE ? 0 : t < HELD ? ease((t - TAKE - 0.5) / (HELD - TAKE - 0.5)) : t < LAY ? 1 : t < DONE ? 1 - ease((t - LAY) / (DONE - LAY - 0.4)) : 0;
    // She bends down to take the egg and to lay it down; between that she nods over it.
    const bow = Math.max(ease((t - TAKE + 0.5) / 0.6) * (1 - up) * (t < HELD ? 1 : 0), t > LAY ? (1 - up) * ease((DONE + 0.7 - t) / 0.7) : 0), nod = (1 - up) * (0.5 + 0.5 * Math.sin(time * 5.2)) * (0.5 + 0.5 * Math.sin(time * 0.9));
    frame.position = vec(Math.sin(time * 1.9) * 0.004, Math.sin(time * 2.7) * 0.0035 - 0.016 * bow, -0.018 * bow - 0.008 * nod);
    const target = facing ?? (up > 0.4 ? undefined : root.localToWorld(feel.copy(lying).setY(lying.y + 0.05)));
    ant.drive({ time: time * 1.9, frame, feet, feel: target });
    head.rotateX(-0.30 * bow - 0.16 * nod - 0.14 * (1 - up) + 0.16 * up);
    head.rotateY(yaw - body);
    head.updateMatrixWorld(true);
    root.worldToLocal(head.localToWorld(jaws.set(0, -0.12, -2.30)));
    egg.position.copy(lying).lerp(jaws, up);
    egg.quaternion.copy(turn).slerp(held.copy(across), up);
    // The tips of the jaws hold the egg by its middle, on the floor it lies on its side.
    egg.position.y -= 0.036 * up;
    wide.forEach(shelter.part);
  };
  return { root, draw };
}

// --- Caretakers ----------------------------------------------------------------------------------------------------------

/** A body on any surface: centre, where the head points, and away from the surface. */
export interface Pose { position: Vec3; heading: Vec3; up: Vec3 }
/** Where an ant was one step of the rules ago and where it is now, and how fast it walks (units per second). */
export interface CaretakerWalk { from: Pose; to: Pose; speed: number; /** Bites at the wall; has soil in its mandibles. */ digs?: boolean; loaded?: boolean }

export interface Caretakers {
  group: THREE.Group;
  /** @param walkers always in the same order; entries beyond `count` are left out @param seen which of them can be seen; without it, all */
  draw(dt: number, alpha: number, eye: Vec3, time: number, walkers: readonly CaretakerWalk[], seen?: readonly boolean[]): void;
}

/** Triangles per ant when near and when far; and how far away they are drawn at all. A tunnel bends long before that. */
const DETAIL = [42000, 7000], NEAR = 5, FAR = 25;
/** Where an ant holds something, seen from its head. */
const GRIP = new THREE.Matrix4().compose(new THREE.Vector3(0, -0.32, -2.55), new THREE.Quaternion(), new THREE.Vector3(10, 10, 10));

/** Workers of the nest, drawn like the nestmates above ground but on floors, walls and ceilings alike. */
export async function createCaretakers(count: number, plant: Plant): Promise<Caretakers> {
  const puppet = await createAnt(FLAT), group = new THREE.Group(), used = meshes(puppet.root).filter((m) => !isHair(m)), sum = used.reduce((n, m) => n + triangles(m), 0);
  const crowd = new Crowd(used.map((m) => ({
    material: m.material as THREE.NodeMaterial,
    shapes: DETAIL.map((budget, level) => { const want = Math.max(level ? 60 : 200, Math.round((triangles(m) / sum) * budget)); return triangles(m) > want ? simplified(m.geometry, want) : m.geometry; }),
  })), count);
  const clod = carried('soil'), loads = new THREE.InstancedMesh(simplified(clod.geometry, 500), clod.material, count), head = puppet.root.getObjectByName('head')!, held = new THREE.Matrix4();
  loads.frustumCulled = false; loads.count = 0;
  group.add(...crowd.meshes, loads);
  const gaits: Gait[] = [], wide = thick(used);
  const draw = (dt: number, alpha: number, eye: Vec3, time: number, walkers: readonly CaretakerWalk[], seen?: readonly boolean[]) => {
    crowd.begin();
    loads.count = 0;
    walkers.slice(0, count).forEach(({ from, to, speed, digs, loaded }, i) => {
      if (seen && !seen[i]) return;
      const position = lerp(from.position, to.position, alpha), far = len(sub(position, eye));
      if (far > FAR) return;
      const frame: Frame = { position, up: norm(lerp(from.up, to.up, alpha)), heading: norm(lerp(from.heading, to.heading, alpha)), speed };
      const gait = gaits[i] ??= new Gait(puppet.home, frame, plant);
      gait.update(dt, frame);
      puppet.drive({ time: time + i * 1.7, frame, feet: gait.feet, bite: digs });
      puppet.root.updateMatrixWorld(true);
      wide.forEach(shelter.part);
      if (loaded) loads.setMatrixAt(loads.count++, held.multiplyMatrices(head.matrixWorld, GRIP));
      crowd.show(i, far < NEAR ? 0 : 1, (l) => used[l].matrixWorld);
    });
    crowd.end();
    if (loads.count) loads.instanceMatrix.needsUpdate = true;
  };
  return { group, draw };
}
