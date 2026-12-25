import { LEGS, sweep, type Frame, type Leg } from '../../src/sim/gait';
import { add, cross, dot, len, norm, rotate, scale, sub, UP, vec, type Vec3 } from '../../src/sim/vec';
import type { Rig } from './rig';

/** A place and the directions of the own axes there: right, up and back. */
export interface Placement { at: Vec3; x: Vec3; y: Vec3; z: Vec3 }
/** What the eyes of the ant do to its body, as `FollowCamera` holds it. */
export interface Eyes { position: Vec3; target: Vec3; up: Vec3; forward: Vec3; kept: Vec3 }
export interface Pose {
  root: Placement; head: Placement;
  /** Joints in the world: where the coxa ends, knee and ankle of every leg. */
  legs: Record<Leg, { hip: Vec3; knee: Vec3; ankle: Vec3; foot: Vec3 }>;
  /** Joints of the antennae in the world, left and right: base, elbow, tip. */
  antennae: [Vec3, Vec3, Vec3][];
}

const inside = (p: Placement, v: Vec3): Vec3 => add(add(add(p.at, p.x, v.x), p.y, v.y), p.z, v.z);
const local = (p: Placement, v: Vec3): Vec3 => { const d = sub(v, p.at); return vec(dot(d, p.x), dot(d, p.y), dot(d, p.z)); };
const within = (p: Placement, q: Placement): Placement => { const o = { ...p, at: vec(0, 0, 0) }; return { at: inside(p, q.at), x: inside(o, q.x), y: inside(o, q.y), z: inside(o, q.z) }; };
/** Turned about x, and before that about y. */
const nod = (at: Vec3, x: number, y: number): Placement => { const X = vec(1, 0, 0), t = (v: Vec3) => rotate(rotate(v, UP, y), X, x); return { at, x: t(X), y: t(UP), z: t(vec(0, 0, 1)) }; };

/**
 * Legs, head and antennae of the player: a copy of `drive` in `render/ant.ts` and `behindEyes` in `render/feelers.ts`, which are closed in the drawing code.
 * `page.ts` holds it against the originals. @param eyes in first person
 */
export function poseOf(rig: Rig, t: number, f: Frame, feet: Record<Leg, Vec3>, eyes?: Eyes): Pose {
  const run = Math.min(1, f.speed / 5), x = norm(cross(f.up, scale(f.heading, -1))), z = cross(x, f.up);
  let root: Placement = { at: add(f.position, f.up, Math.sin(t * 1.1) * 0.0035 * (1 - run)), x, y: f.up, z };
  const bent = Object.fromEntries(LEGS.map((l) => {
    const r = rig.legs[l], foot = local(root, feet[l]), c1 = add(r.hip, r.coxaDir, r.coxa), out = norm({ ...sub(foot, c1), y: 0 });
    const ankle = add(add(foot, out, -r.tarsus * 0.9), UP, r.tarsus * 0.42), way = sub(ankle, c1), D = Math.min(len(way), (r.femur + r.tibia) * 0.998), d = norm(way);
    const c = Math.min(1, Math.max(-1, (r.femur ** 2 + D * D - r.tibia ** 2) / (2 * r.femur * D))), pole = norm(add(UP, d, -d.y));
    return [l, { hip: c1, knee: add(add(c1, d, r.femur * c), pole, r.femur * Math.sqrt(1 - c * c)), ankle, foot }];
  })) as Pose['legs'];
  if (eyes) root = behindEyes(root, eyes);
  const head = within(root, nod(rig.head, -0.10 + Math.sin(t * 0.8) * 0.05, Math.sin(t * 0.5) * 0.10));
  const antennae = ([-1, 1] as const).map((s): [Vec3, Vec3, Vec3] => {
    const { across, lift } = sweep(t, s), a = vec(s * 0.027, 0.033, -0.122), el = add(a, norm(vec(s * (1.02 + across * 0.16), 0.72 + lift * 0.16, -0.95)), 0.162);
    return [inside(head, a), inside(head, el), inside(head, add(el, vec(s * (0.25 + across * 0.35), -0.55 + lift * 0.35, -1.75), 0.1))];
  });
  const legs = Object.fromEntries(LEGS.map((l) => [l, { hip: inside(root, bent[l].hip), knee: inside(root, bent[l].knee), ankle: inside(root, bent[l].ankle), foot: inside(root, bent[l].foot) }])) as Pose['legs'];
  return { root, head, legs, antennae };
}

const NOD = 0.12;
function behindEyes(root: Placement, { kept, position: p, target, up, forward }: Eyes): Placement {
  const at = add(root.at, kept), down = Math.asin(Math.min(1, Math.max(-1, -dot(sub(target, p), up)))) - NOD;
  if (down <= 0) return { ...root, at };
  const side = norm(cross(forward, up)), turn = (v: Vec3) => rotate(v, side, -down);
  return { at: add(p, turn(sub(at, p))), x: turn(root.x), y: turn(root.y), z: turn(root.z) };
}
