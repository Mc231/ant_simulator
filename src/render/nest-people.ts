import * as THREE from 'three/webgpu';
import type { Speaker } from '../game/lines';
import type { Session } from '../game/session';
import { DUG, gradient, Nest } from '../sim/nest';
import { Diggers } from '../sim/diggers';
import { headOf } from '../sim/combat';
import { DIG_CREW } from '../sim/nestmates';
import { QUEEN_HEIGHT, queenLooks } from '../sim/queen';
import { add, flatten, len, norm, scale, sub, UP, vec, type Vec3 } from '../sim/vec';
import { createBrood, type BroodItem } from './brood';
import { createCaretakers, createNurse, createQueen, NURSE_HEIGHT, type CaretakerWalk, type Pose } from './characters';
import { createCrumbs } from './crumbs';
import type { ClimbWorld } from './surface';

export interface NestPeople {
  group: THREE.Group;
  /** Once per step of the rules: remembers where the caretakers were, and shows the queen laying. */
  tick(): void;
  /** Draws whoever can be seen from the eye. @param shown whether the nest is drawn at all @param still no crumbs fly */
  draw(dt: number, alpha: number, time: number, eye: Vec3, shown: boolean, still: boolean): void;
  /** Ends the first pictures, in which everybody is drawn wherever they are, so that nothing has to be prepared later. */
  warmed(): void;
}

/** What is hidden is looked at again after so many pictures. */
const LOOK = 2;
/** Someone whose middle is this far behind a wall may still show a leg. */
const EDGE = 0.5;
/** Nobody in the nest can be seen from further away: the longest line of sight in it. */
const REACH = 23;
/** Depth of the eye at which the light begins to move to the queen's room, and at which it is there. */
const FADE = [9, 15];

const along = (d: Vec3, ahead: number, up: number, aside = 0): Vec3 => vec(d.x * ahead + d.z * aside, up, d.z * ahead - d.x * aside);

/** The faint light of the queen's room: it comes from above and behind her, so that her outline shows. */
export function queenLight(nest: Nest): { at: THREE.Vector3; share(eye: Vec3): number } {
  const p = add(nest.at('Q'), along(queenLooks(nest), -1.6, 0.9));
  return {
    at: new THREE.Vector3(p.x, p.y, p.z),
    /** 0 where the light of the entrance shines, 1 where this one does, by how deep the eye is. */
    share: (eye) => Math.min(1, Math.max(0, (nest.y0 - eye.y - FADE[0]) / (FADE[1] - FADE[0]))),
  };
}

/** The queen, the nurse, the young and the caretakers, as the present session has them. The places of the young are the same in every session. */
export async function createNestPeople(nest: Nest, ground: ClimbWorld, game: () => Session): Promise<NestPeople> {
  const { plant } = ground, { brood: young, caretakers } = game();
  const [queen, nurse, brood, care] = await Promise.all([createQueen(plant), createNurse(plant), createBrood(young.places.length), createCaretakers(caretakers.all.length + DIG_CREW, plant)]);
  const group = new THREE.Group(), N = nest.at('N'), crumbs = createCrumbs(nest), diggers = new Diggers(nest), D = nest.at('D');
  group.add(queen.root, nurse.root, brood.group, care.group, crumbs.group);
  // No sunlight comes down here, so none of them needs a shadow; the caretakers go up to the entrance.
  for (const o of [queen.root, nurse.root, brood.group]) o.traverse((c) => { c.castShadow = false; });

  /** Puts somebody on the floor of a room, looking along `ahead`. */
  const stand = (o: THREE.Object3D, room: 'Q' | 'N', height: number, ahead: Vec3) => {
    const p = nest.floor(room, 0, 0);
    o.position.set(p.x, p.y + height, p.z);
    o.rotation.y = Math.atan2(-ahead.x, -ahead.z);
    o.updateMatrixWorld(true);
  };
  // The nurse looks at the young.
  const toDoor = queenLooks(nest), beds = young.places.filter((p) => nest.inRoom('N', add(p, UP, 0.1))), toBeds = norm(flatten(sub(scale(beds.reduce((a, b) => add(a, b)), 1 / beds.length), N), UP));
  stand(queen.root, 'Q', QUEEN_HEIGHT, toDoor);
  stand(nurse.root, 'N', NURSE_HEIGHT, toBeds);

  // The young lie on the slope of the floor; those in room D on that of the finished room, however far it is dug now.
  const finished = new Nest(nest.y0); finished.digStage = DUG.length - 1;
  const slopes = young.places.map((p) => norm(add(scale(gradient((q) => finished.distance(q), p, 0.2), -1), UP, 0.6)));
  const items = (): BroodItem[] => game().brood.young.map((y) => ({ id: y.id, stage: y.stage, progress: y.progress, at: y.at, up: slopes[y.place] }));

  /** Whether nothing but air, or only the edge of a wall, lies between the eye and a point. */
  const clear = (eye: Vec3, p: Vec3): boolean => {
    const way = sub(p, eye), l = len(way);
    if (l > REACH) return false;
    for (let t = 0; t < l;) {
      const q = add(eye, way, t / l), wall = nest.distance(q);
      if (wall > EDGE && q.y < ground.terrain(q.x, q.z)) return false;
      t += Math.max(0.2, -wall * 0.8);
    }
    return true;
  };
  const points = (o: THREE.Object3D, list: Vec3[]) => list.map((p) => add(vec(o.position.x, o.position.y, o.position.z), p));
  const ofQueen = points(queen.root, [along(toDoor, 1.2, 0), along(toDoor, 0, 0.4), along(toDoor, -1.5, 0.2), along(toDoor, 0, 0, 0.9), along(toDoor, 0, 0, -0.9)]), ofNurse = points(nurse.root, [along(toBeds, 0.4, 0), along(toBeds, -0.3, 0.1)]);

  const pose = (i: number): Pose => { const { position, heading, up } = game().caretakers.all[i]; return { position, heading, up }; };
  const walks: CaretakerWalk[] = caretakers.all.map((c, i) => ({ from: pose(i), to: pose(i), speed: c.speed }));
  // Behind the caretakers in the list stand the four who dig.
  const digs: (CaretakerWalk & { there: boolean })[] = Array.from({ length: DIG_CREW }, () => ({ from: pose(0), to: pose(0), speed: 0, there: false })), distance = (q: Vec3) => nest.distance(q);
  let beat = 0;
  /** Crumbs from the wall in front of an ant. */
  const crumble = (p: Vec3, ahead: Vec3, count: number, dust: number) => { const wall = scale(gradient(distance, p, 0.05), -1), at = add(p, ahead, 0.12); crumbs.burst(add(at, wall, 0.05 + distance(at)), wall, count, dust); };
  const dig = () => {
    const run = game(), { colony: { ants }, body, events, mandibles } = run;
    beat++;
    digs.forEach((w, place) => {
      const a = ants.find((b) => b.state === 'digging' && b.place === place), was = w.there;
      w.there = !!a;
      if (!a) return;
      const now = diggers.at(place, a.time), fresh = !was || len(sub(now.position, w.to.position)) > 0.6;
      w.from = fresh ? now : w.to; w.to = now; w.speed = now.speed; w.digs = now.digs; w.loaded = now.loaded;
      if (now.digs && (beat + place * 5) % 20 === 0) crumble(headOf(now.position, now.heading), now.heading, 3, 0);
    });
    const ahead = body.heading ?? UP, head = headOf(body.position, ahead);
    if (mandibles.prompt === 'digging' && beat % 7 === 0) crumble(head, ahead, 3, beat % 21 ? 0 : 1);
    if (events.includes('dig')) crumble(head, ahead, 34, 5);
    if (events.includes('grown') && len(sub(body.position, D)) < 9) for (let i = 0; i < 14; i++) {
      // All round the room, more from its roof.
      const h = nest.half('D')!, a = i * 2.4, y = 0.9 - i * 0.09, r = Math.sqrt(1 - y * y), p = add(D, vec(h.x * r * Math.cos(a), h.y * y, h.z * r * Math.sin(a)), 0.9), wall = scale(gradient(distance, p, 0.05), -1);
      crumbs.burst(add(p, wall, distance(p)), wall, 11, 2);
    }
  };
  const tick = () => {
    dig();
    walks.forEach((w, i) => { w.from = w.to; w.to = pose(i); w.speed = game().caretakers.all[i].speed; });
    if (queen.root.visible && game().events.includes('laid')) queen.lay();
  };

  // For the first pictures: one of each kind of young, deep in the soil.
  const samples = (['egg', 'larva', 'cocoon'] as const).map((stage, i): BroodItem => ({ id: -1 - i, stage, progress: 1, at: young.places[i] }));
  let warming = true, frames = 0, idle = 0, seen = Array.from({ length: caretakers.all.length + DIG_CREW }, () => true);
  const draw = (dt: number, alpha: number, time: number, eye: Vec3, shown: boolean, still: boolean) => {
    group.visible = shown || warming;
    // Changes that nobody saw are over when somebody comes.
    idle += dt;
    if (!group.visible) return;
    if (!warming && frames++ % LOOK === 0) {
      queen.root.visible = ofQueen.some((p) => clear(eye, p));
      nurse.root.visible = ofNurse.some((p) => clear(eye, p));
      brood.group.visible = game().brood.young.some((y) => clear(eye, add(y.at, UP, 0.15))) || (brood.group.visible && clear(eye, N));
      seen = [...walks.map((w) => clear(eye, w.to.position)), ...digs.map((w) => w.there && clear(eye, w.to.position))];
    }
    const { dialogue, body: { position } } = game(), listens = (who: Speaker) => (dialogue.box?.person.who === who ? position : undefined);
    if (queen.root.visible) queen.draw(dt, time, listens('orsa'));
    if (nurse.root.visible) nurse.draw(dt, time, listens('tilly'));
    if (brood.group.visible) { brood.draw(idle, time, warming ? samples : items()); idle = 0; }
    care.draw(dt, alpha, eye, time, warming ? [...walks, ...walks.slice(0, DIG_CREW).map((w) => ({ ...w, loaded: true }))] : [...walks, ...digs], seen);
    crumbs.group.visible = !still || warming;
    if (!warming) crumbs.draw(dt, eye);
  };
  return { group, tick, draw, warmed: () => { warming = false; } };
}
