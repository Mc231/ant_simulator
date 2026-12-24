import * as THREE from 'three/webgpu';
import { HALF } from '../sim/config';
import { gradient } from '../sim/nest';
import { QUEEN_HEIGHT, queenLooks } from '../sim/queen';
import { add, cross, flatten, len, norm, scale, sub, vec, type Vec3 } from '../sim/vec';
import { createBrood, type BroodItem, type BroodStage } from './brood';
import { createCaretakers, createNurse, createQueen, NURSE_HEIGHT, type CaretakerWalk, type Pose } from './characters';
import { queenLight } from './nest-people';
import { shelter } from './shelter';
import { createStage } from './stage';
import { createClimbWorld } from './surface';
import { createWorld } from './world';

/**
 * Look test for those who live in the nest, in its real rooms and light: /?scene=nest-life
 *   of=queen|nurse|brood|egg|larva|cocoon|care   what the camera looks at
 *   of=far   the queen seen by an ant that comes down the tunnel, from=0,0,distance
 *   from=x,y,z  to=x,y,z  fov=  camera and aim relative to it: x to its right, y up, z in front of it; the eye stays 0.3 above the floor
 *   brood=4|10|40   number of items;  t=   stands still at this second;  lay   the queen lays all the time;  change   stages follow quickly
 */
export async function startNestLife(params: URLSearchParams): Promise<void> {
  const scene = new THREE.Scene(), world = await createWorld(), { nest } = world, stage = await createStage(params, scene, Number(params.get('fov') ?? 45));
  world.group.visible = false;
  scene.add(world.below);
  const ground = createClimbWorld(world.terrain, [], HALF + 2, undefined, undefined, nest), plant = ground.plant;
  const floorAt = (x: number, y: number, z: number): Vec3 => ground.ray(vec(x, y, z), vec(0, -1, 0), 8)?.point ?? vec(x, y, z);
  /** Turns a root so that it stands at a place and looks along `ahead`. */
  const put = (o: THREE.Object3D, p: Vec3, height: number, ahead: Vec3) => {
    o.position.set(p.x, p.y + height, p.z);
    o.rotation.y = Math.atan2(-ahead.x, -ahead.z);
    o.updateMatrixWorld(true);
  };

  const Q = nest.at('Q'), N = nest.at('N'), queen = await createQueen(plant), nurse = await createNurse(plant);
  put(queen.root, floorAt(Q.x, Q.y, Q.z), QUEEN_HEIGHT, queenLooks(nest));
  put(nurse.root, floorAt(N.x, N.y, N.z), NURSE_HEIGHT, vec(-0.6, 0, 0.8));

  // Places for the brood round the nurse, as the rules lay them out later; the numbers decide stage and size.
  const count = Number(params.get('brood') ?? 10), brood = await createBrood(Math.max(count, 3) + 3), STAGES: BroodStage[] = ['egg', 'larva', 'cocoon'];
  const upAt = (p: Vec3) => { const g = scale(gradient((q) => nest.distance(q), p, 0.2), -1); return norm(add(g, vec(0, 0.6, 0))); };
  const items = Array.from({ length: count }, (_, i): BroodItem => {
    const a = i * 2.39996 + 0.6, r = 0.75 + 0.36 * Math.sqrt(i), p = floorAt(N.x + r * Math.cos(a) * 1.15, N.y, N.z + r * Math.sin(a));
    return { id: i + 1, stage: STAGES[i % 3], progress: ((i * 0.37) % 1) * 0.7 + 0.3, at: p, up: upAt(p) };
  });

  // Four caretakers in the tunnel from the last junction to the nursery: on the floor, the walls and the ceiling.
  const way = nest.tunnels.find((t) => t.from === 'J3' && t.to === 'N')!, care = await createCaretakers(6, plant), SPEED = 3;
  const along = (s: number, turn: number): Pose => {
    const u = Math.min(0.999, Math.max(0, s / way.length)) * (way.points.length - 1), i = Math.floor(u), a = way.points[i], b = way.points[i + 1], middle = add(a, sub(b, a), u - i), ahead = norm(sub(b, a));
    const side = norm(cross(ahead, vec(0, 1, 0))), over = cross(side, ahead), out = norm(add(scale(over, -Math.cos(turn)), side, Math.sin(turn))), hit = ground.ray(middle, out, 2);
    const surface = hit?.point ?? middle, up = norm(add(hit?.normal ?? scale(out, -1), out, -1)), position = add(surface, up, 0.155);
    return { position, up, heading: norm(flatten(ahead, up)) };
  };
  const still = params.has('t'), TURNS = [0, 1.45, Math.PI, 4.4, 0.35, 2.6];
  const walk = (now: number): CaretakerWalk[] => TURNS.map((turn, i) => {
    const s = i < 4 ? way.length * (0.40 + 0.055 * i) + ((still ? now * SPEED * 0.1 : now * SPEED) % (way.length * (still ? 0.1 : 0.5))) : way.length * 0.2 * (i - 3), speed = i < 4 ? SPEED * (still ? 0.1 : 1) : 0;
    return { from: along(s, turn), to: along(s + speed / 30, turn), speed };
  });

  scene.add(queen.root, nurse.root, brood.group, care.group);
  stage.lit(world.below, queen.root, nurse.root, brood.group, care.group);
  const chamber = queenLight(nest);
  stage.chamber(chamber.at);

  // What the camera can look at: a middle, and the way it faces.
  const pose = (o: THREE.Object3D): [Vec3, Vec3] => [vec(o.position.x, o.position.y, o.position.z), vec(-Math.sin(o.rotation.y), 0, -Math.cos(o.rotation.y))];
  const subject = (of: string): [Vec3, Vec3] => {
    const one = items.find((i) => i.stage === of);
    if (one) return [one.at, norm(flatten(sub(N, one.at), vec(0, 1, 0)))];
    if (of === 'nurse' || of === 'brood') return pose(nurse.root);
    if (of === 'care') { const u = Math.round(way.points.length * 0.42); return [way.points[u], norm(flatten(sub(way.points[u + 1], way.points[u]), vec(0, 1, 0)))]; }
    return pose(queen.root);
  };
  const three = (s: string | null, or: number[]) => (s ? s.split(',').map(Number) : or), eye = new THREE.Vector3(), aim = new THREE.Vector3(), head = new THREE.Vector3(), ahead = new THREE.Vector3();
  const see = (of: string, from: number[], to: number[], fov = 45) => {
    const [o, f] = subject(of), r = cross(f, vec(0, 1, 0)), at = ([x, y, z]: number[]) => add(add(add(o, r, x), vec(0, 1, 0), y), f, z);
    // In the tunnel z follows its bends, so that the eye stays between the walls.
    const bent = ([x, y, z]: number[]) => { const u = Math.min(0.999, Math.max(0, 0.42 + z / way.length)) * (way.points.length - 1), i = Math.floor(u); return add(add(add(way.points[i], sub(way.points[i + 1], way.points[i]), u - i), r, x), vec(0, 1, 0), y); };
    if (of === 'far') {
      // The place in the two tunnels to her room that is nearest to this distance and from which she can be seen.
      const spots = nest.tunnels.filter((t) => t.to === 'Q').flatMap((t) => t.points.map((p) => ({ ...floorAt(p.x, p.y, p.z) }))).map((p) => vec(p.x, p.y + 0.3, p.z));
      const clear = spots.filter((p) => { const d = sub(o, p), l = len(d); return !ground.ray(p, scale(d, 1 / l), l - 0.6); }), p = clear.sort((a, b) => Math.abs(len(sub(a, o)) - from[2]) - Math.abs(len(sub(b, o)) - from[2]))[0];
      eye.set(p.x, p.y, p.z); aim.copy(at(to) as THREE.Vector3);
    } else if (of === 'care') { eye.copy(bent(from) as THREE.Vector3); aim.copy(bent(to) as THREE.Vector3); } else {
      const e = at(from);
      eye.set(e.x, Math.max(e.y, floorAt(e.x, o.y + 0.9, e.z).y + 0.3), e.z); aim.copy(at(to) as THREE.Vector3);
    }
    stage.camera.position.copy(eye); stage.camera.up.set(0, 1, 0); stage.camera.lookAt(aim); stage.camera.fov = fov; stage.camera.updateProjectionMatrix();
  };
  see(params.get('of') ?? 'queen', three(params.get('from'), [1.6, 0.1, 3]), three(params.get('to'), [0, 0, 0]), Number(params.get('fov') ?? 45));

  const timer = new THREE.Timer(), warmed = stage.warm();
  let now = 0, frames = 0, last = -9;
  const hold = { t: still ? Number(params.get('t')) : NaN };
  stage.loop(() => {
    timer.update();
    // Standing still means: run up to the second asked for, and stay there.
    const dt = Number.isNaN(hold.t) ? Math.min(0.1, timer.getDelta()) : Math.min(1 / 30, Math.max(0, hold.t - now));
    now += dt;
    if (params.has('lay') && now - last > 4) { last = now; queen.lay(); }
    if (params.has('change')) items.forEach((i, k) => { const p = now / 5 + k / 3; i.stage = STAGES[Math.floor(p) % 3]; i.progress = p % 1; });
    shelter.begin(vec(eye.x, eye.y, eye.z), 1);
    queen.draw(dt, now); nurse.draw(dt, now); brood.draw(dt, now, items);
    care.draw(dt, 0, vec(eye.x, eye.y, eye.z), now, walk(now));
    // The light round the player's head, as the game places it.
    stage.underground(1, head.copy(eye).addScaledVector(stage.camera.up, 0.32).addScaledVector(stage.camera.getWorldDirection(ahead), -0.25), head, chamber.share(vec(eye.x, eye.y, eye.z)));
    shelter.end();
    stage.render(aim, true);
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__life = { see, items, queen, nurse, brood, stage, hold, now: () => now };
    document.documentElement.dataset.frames = String(++frames);
    if (frames === 4) warmed();
  });
}
