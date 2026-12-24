import * as THREE from 'three/webgpu';
import type { Session } from '../game/session';
import { DT } from '../sim/config';
import type { Frame } from '../sim/gait';
import type { Spider as Boss } from '../sim/spider';
import { add, cross, dot, len, lerp, norm, sub, UP, vec, type Vec3 } from '../sim/vec';
import { createHollow, HOLLOW } from './hollow';
import { smoothstep } from './noise';
import { createLandingShadow, createSpider, type SpiderPose } from './spider';
import type { View } from './standing';
import type { ClimbWorld } from './surface';

/** From how far away it and its hollow are drawn. */
const SEEN = 60;
/** Ticks that somebody who is thrown off is seen in the air, and how high. */
const AIR = 10, HIGH = 0.75;
/** How far the fur stands out of the balls that the rules know. */
const FUR = 0.16;
/** Crouch and flight of a leap, in seconds. */
const LEAP = 1.7;
/** What takes so much of its health at one blow makes it flinch. */
const BLOW = 4;
/** In the quest it rises from its sleep while somebody comes nearer, from so far away to so near. It is drawn so; for the rules it sleeps on. */
const STIRS = { from: 27, to: 19 };
/** How soon the eyes of the player get used to its distance, in seconds. */
const KEEN = 0.35;
/** How strongly the picture shakes: when it lands, strikes and drums; how soon that is over, and how far away it is still felt. */
const QUAKE = { land: 0.075, strike: 0.022, drum: 0.013 }, FADES = 0.16, FELT = 9;

/** What the fight asks of those who draw ants: nestmates by their index, or `ELDER`. */
export interface Hands {
  /** The place on a leg of the boss that somebody holds with the jaws now, or null. */
  grip(id: number): Vec3 | null;
  /** 0 to 1 on the way through the air after being thrown off, or null. */
  air(id: number): number | null;
}

export interface Longshadow extends Hands {
  group: THREE.Group;
  /** Old Bark between the last two ticks. */
  elder(alpha: number): Frame;
  /** After every tick of the rules. */
  tick(): void;
  /** Another colony begins. */
  clear(): void;
  /** @param outside whether the picture is taken above ground */
  draw(dt: number, alpha: number, eye: Vec3, outside: boolean): void;
  /** The ground for the camera, which also stays out of the body of the boss. */
  seen: ClimbWorld;
  /** The view, shaken by what it does to the ground. */
  shaken<V extends View>(view: V): V | View;
  /** How far away the player's eyes see sharp because of it; 0 without it. */
  sharp(): number;
  /** Ends the first pictures, in which everything is drawn so that nothing has to be prepared later. */
  warmed(): void;
}

/** Height over the ground on the way through the air. */
export const flightOf = (share: number): number => 4 * HIGH * share * (1 - share);

/** How an ant stands that pulls at a leg: jaws at the grip, leaning back, with a jerk now and then. @param at where the rules have it @param own a number that makes it pull in its own time */
export function pulling(at: Vec3, up: Vec3, grip: Vec3, middle: Vec3, floor: (x: number, z: number) => number, height: number, time: number, own: number): Frame {
  const to = norm(vec(middle.x - at.x, 0, middle.z - at.z)), t = time * 5.3 + own * 2.3, jerk = Math.max(0, Math.sin(t)) ** 3, sway = 0.12 * Math.sin(t * 0.37 + own);
  const side = cross(to, UP), ahead = norm(add(to, side, sway)), back = add(grip, ahead, -0.40 - 0.05 * jerk), y = floor(back.x, back.z) + height;
  // The head goes up and down with the leg, the hind end stays near the ground.
  const rise = Math.max(-0.25, Math.min(0.6, (grip.y - y - 0.02) / 0.42)) + 0.10 + 0.06 * jerk;
  const heading = norm(add(ahead, up, rise)), tilt = norm(add(add(up, ahead, -rise), side, 0.10 * Math.sin(t * 0.9)));
  return { position: vec(back.x, y - 0.012 + 0.02 * jerk + 0.12 * Math.max(0, rise), back.z), up: tilt, heading, speed: 0 };
}

interface Moment { position: Vec3; heading: Vec3; height: number }
const momentOf = (b: Boss): Moment => ({ position: b.position, heading: b.heading, height: b.height });
const walkOf = (run: Session): Frame => { const { position, heading, up, speed } = run.march.elder.who; return { position, heading, up, speed }; };

/** The boss of chapter 1 in the forest: its body between two ticks, its hollow, the shadow of its leap, and who holds its legs. */
export async function createLongshadow(ground: ClimbWorld, soil: (x: number, z: number) => number, game: () => Session): Promise<Longshadow> {
  const [spider, hollow] = await Promise.all([createSpider(ground.plant, soil), createHollow(soil)]), shadow = createLandingShadow(soil), group = new THREE.Group();
  group.add(spider.root, hollow.group, shadow.mesh);
  const flies = new Map<number, number>(), middle = vec(HOLLOW.x, soil(HOLLOW.x, HOLLOW.z), HOLLOW.z);
  let from = momentOf(game().boss), to = from, barkFrom = walkOf(game()), barkTo = barkFrom, health = game().boss.health, warming = true, part = 1, quake = 0, clock = 0, stirs = 0, keen = 0, away = 0;

  const felt = (run: Session) => 1 / (1 + (Math.hypot(run.body.position.x - run.boss.position.x, run.body.position.z - run.boss.position.z) / FELT) ** 4);
  const tick = () => {
    const run = game(), { boss } = run;
    from = to; to = momentOf(boss);
    const walk = walkOf(run);
    barkFrom = len(sub(walk.position, barkTo.position)) > 1.5 ? walk : barkTo; barkTo = walk;
    for (const [id, t] of flies) if (t >= AIR) flies.delete(id); else flies.set(id, t + 1);
    for (const id of boss.thrown) flies.set(id, 0);
    if (boss.open && health - boss.health > BLOW) spider.hit(run.body.position);
    health = boss.health;
    const shakes = run.events.includes('boss-lands') ? QUAKE.land : run.events.includes('boss-strikes') ? QUAKE.strike : run.events.includes('breath') ? QUAKE.drum : 0;
    if (shakes && !run.inside) quake = Math.max(quake, shakes * felt(run));
  };
  const clear = () => { const run = game(); from = to = momentOf(run.boss); barkFrom = barkTo = walkOf(run); health = run.boss.health; flies.clear(); quake = keen = 0; };

  const pose: SpiderPose = { state: 'sleeping', time: 0, position: middle, height: 0, heading: vec(1, 0, 0), speed: 0, health: 0, blind: false };
  const draw: Longshadow['draw'] = (dt, alpha, eye, outside) => {
    const { boss } = game(), at = lerp(from.position, to.position, alpha), near = (p: Vec3) => Math.hypot(p.x - eye.x, p.z - eye.z) < SEEN;
    const run = game(), { position: p } = run.body, dx = p.x - at.x, dz = p.z - at.z;
    away = Math.hypot(dx, dz);
    const comes = run.quests.state.M4 === 'active' && outside && !run.dying && !boss.dead ? 1 - smoothstep(STIRS.to, STIRS.from, away) : 0;
    stirs = boss.state === 'sleeping' ? comes : 0;
    keen += (Math.max(comes, run.battle === 'on' ? 1 : 0) - keen) * (1 - Math.exp(-dt / KEEN));
    part = alpha; clock += dt; quake *= Math.exp(-dt / FADES);
    hollow.group.visible = warming || (outside && near(middle));
    spider.root.visible = warming || (outside && !boss.gone && near(at));
    if (spider.root.visible) {
      // `time` counts ticks; between two of them it goes on evenly.
      const { state, speed, blind } = boss;
      Object.assign(pose, { state, time: Math.max(0, boss.seconds - (1 - alpha) * DT), position: at, height: from.height + (to.height - from.height) * alpha, heading: norm(lerp(from.heading, to.heading, alpha)), speed, health: boss.health, blind, stirs, grips: boss.legs.map((l) => l.holds), beside: Math.atan2(boss.heading.x * dz - boss.heading.z * dx, boss.heading.x * dx + boss.heading.z * dz) });
      spider.draw(dt, pose);
    }
    if (warming) shadow.draw(1, middle, 0); else shadow.draw(dt, outside ? boss.landing : null, Math.min(1, boss.seconds / LEAP));
  };
  // Its fur stands out farther than the balls of the rules.
  const seen: ClimbWorld = Object.assign(Object.create(ground) as ClimbWorld, { ray: (o: Vec3, d: Vec3, most: number) => {
    const hit = ground.ray(o, d, most), { boss } = game();
    let near = hit?.distance ?? most, found = hit;
    if (!boss.gone && (boss.height > 0 || Math.hypot(o.x - boss.position.x, o.z - boss.position.z) < 12)) for (const { at, radius } of boss.parts) {
      const to = sub(at, o), along = dot(to, d), r = radius + FUR, off = dot(to, to) - along * along;
      if (along <= 0 || off >= r * r) continue;
      const far = Math.max(0, along - Math.sqrt(r * r - off));
      if (far < near) { near = far; found = { point: add(o, d, far), normal: norm(sub(add(o, d, far), at)), distance: far }; }
    }
    return found;
  } });
  const shaken: Longshadow['shaken'] = (view) => {
    if (quake < 0.001) return view;
    const { position, target, up, fov } = view, by = add(add(vec(0, 0, 0), up, quake * Math.sin(clock * 71)), norm(cross(sub(target, position), up)), quake * 0.6 * Math.sin(clock * 53 + 1));
    return { position: add(position, by), target: add(target, by, 0.4), up, fov };
  };
  const grip: Longshadow['grip'] = (id) => {
    const { boss } = game();
    if (!boss.open || boss.height > 0) return null;
    const leg = boss.legs.findIndex((l) => l.holds && l.holder === id);
    return leg < 0 ? null : spider.grip(leg);
  };
  return {
    group, seen, tick, clear, draw, shaken, grip,
    air: (id) => { const t = flies.get(id); return t === undefined ? null : Math.min(1, (t + part) / AIR); },
    elder: (alpha) => ({ position: lerp(barkFrom.position, barkTo.position, alpha), up: norm(lerp(barkFrom.up, barkTo.up, alpha)), heading: norm(lerp(barkFrom.heading, barkTo.heading, alpha)), speed: barkTo.speed }),
    sharp: () => keen * away,
    warmed: () => { warming = false; },
  };
}
