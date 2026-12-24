import { airWorld } from '../sim/airworld';
import { LAYOUT } from '../sim/config';
import { HomeField } from '../sim/flow';
import { Locomotion, STANCE } from '../sim/locomotion';
import { Nest, type NodeId } from '../sim/nest';
import { add, len, lerp, norm, rotate, sub, vec, type Vec3 } from '../sim/vec';
import { standing } from '../sim/walkway';
import { PlayerBody } from './body';
import { FollowCamera, type ViewMode } from './camera';
import { hills } from './company.fixtures';
import { CHOICES, starOf, wayOf } from './goals';
import { Follower } from './heading';
import { inReach } from './people';
import { repair } from './save';
import { NO_INPUT, Session, SPRINT, WALK, type PlayerInput } from './session';
import { guideLine } from './signs';

const home = new HomeField(LAYOUT.obstacles);
/** The rooms that one goes from and to. */
export const ENDS = ['E', 'S', 'Q', 'N', 'G', 'D'] as const satisfies readonly NodeId[];
export type End = (typeof ENDS)[number];
/** The keys that a player holds; the mouse in pixels a picture. */
export interface Keys { ahead?: number; right?: number; sprint?: boolean; choose?: boolean; mouse?: number }

/** A player with real feet and a real view in the nest, joined as in `render/play.ts`: one tick of the rules, then two pictures. */
export function walker(o: { stage?: number; mode?: ViewMode; quests?: object; calm?: boolean } = {}) {
  const nest = new Nest(hills(0, 0)), world = airWorld(hills, nest), walk = new Locomotion(world, add(nest.floor('G', 0, 0), vec(0, STANCE, 0))), view = new FollowCamera(), follower = new Follower();
  const body = new PlayerBody(walk, world, () => view.direction(0, 1, walk.up));
  const run = new Session({ seed: 1, body, nest, home, soil: hills, from: repair({ nestmates: 0, quests: o.quests ?? { M1: 'done', M2: 'done', M3: 'done', M4: 'done', S1: 'done', S2: 'done' } })! });
  nest.digStage = o.stage ?? 0;
  view.switchTo(o.mode ?? 'first');
  /** Puts the player on the wall beside a place, looking along `looks`. */
  const put = (p: Vec3, looks: Vec3) => {
    const w = standing(nest, p, looks); walk.place(w.position, w.heading); walk.up = w.up; view.forward = w.heading; view.up = w.up;
    follower.step(run, view, { right: 0, ahead: 0 }); run.inside = true;
  };
  const tick = (k: Keys = {}, more: Partial<PlayerInput> = {}) => {
    const { ahead = 0, right = 0 } = k, last = { position: walk.position, up: walk.up };
    if (k.mouse) view.look(k.mouse, 0, 1, false);
    run.energy.value = 100;
    run.tick({ ...NO_INPUT, move: follower.step(run, view, { right, ahead }) ?? view.direction(view.auto ? 0 : right, ahead, walk.up), sprint: !!k.sprint, choose: !!k.choose, ...more });
    follower.keep(run);
    for (const a of [0.5, 1]) {
      const at = lerp(last.position, walk.position, a), up = norm(lerp(last.up, walk.up, a));
      view.drive(1 / 60, view.auto ? right : 0, run.sprints, at, up, world, !!o.calm, view.auto && ahead > 0 ? nest.along(at) : null, follower.lead);
      view.update(1 / 60, at, up, world);
    }
  };
  return { nest, world, walk, view, follower, run, body, put, tick };
}

/** Somebody at a place in a room, or on the wall of the shaft 1.5 below the entrance. @param round which side of it, in radians */
export function placeIn(nest: Nest, room: End, round: number): Vec3 {
  const c = Math.cos(round), s = Math.sin(round);
  if (room !== 'E') { const h = nest.half(room)!, k = room === 'Q' ? 0.75 : 0.5; return add(nest.floor(room, h.x * k * c, h.z * k * s), vec(0, STANCE, 0)); }
  const points = nest.tunnels[0].points, i = points.findIndex((p) => p.y < nest.y0 - 1.5), a = points[i - 1], b = points[i];
  return add(lerp(a, b, (a.y - (nest.y0 - 1.5)) / (a.y - b.y)), vec(0.3 * c, 0, 0.3 * s));
}

/** How the player stands at first: turned from the line by an angle, or before Orsa and looking at her. */
export interface Start { round: number; turn?: number; orsa?: boolean }
export interface Report { name: string; arrived: boolean; seconds: number; /** Times the length of `wayOf` at that speed. */ factor: number; /** Share of the time upside down. */ over: number; /** Longest time in one place. */ hangs: number }

/** One way with nothing but the key ahead. */
export function goAlone(from: End, to: End, start: Start, sprint: boolean, o: Parameters<typeof walker>[0] = {}): Report {
  const piece = to === 'G' || to === 'D', w = walker({ ...o, ...(piece ? { quests: { M1: 'done', M2: 'done', M3: 'active' } } : {}) }), { nest, run, walk } = w, orsa = run.dialogue.people.find((p) => p.who === 'orsa')!;
  if (piece) run.food.drop(add(nest.floor(to, 0, 0), vec(0, 0.05, 0)), 'meat', true);
  const at = start.orsa ? add(nest.floor('Q', 2.0 * Math.cos(start.round), 2.0 * Math.sin(start.round)), vec(0, STANCE, 0)) : placeIn(nest, from, start.round);
  w.put(at, vec(1, 0, 0.01));
  for (let i = 0; i <= CHOICES.length && !piece && wayOf(run, starOf(run)).goal !== to; i++) w.tick({ choose: true });
  const goal = wayOf(run, starOf(run)), name = `${from}${to} stage ${nest.digStage} round ${start.round.toFixed(1)} ${start.orsa ? 'orsa' : ((start.turn ?? 0) * 57.3).toFixed(0)} ${sprint ? 'sprint' : 'walk'}`;
  if (goal.goal !== to) throw new Error(`${name}: led to ${goal.goal}`);
  // Where the line goes, once it is clear of the place where the player stands.
  const line = guideLine(run), first = sub(line[Math.min(2, line.length - 1)], walk.position);
  w.put(walk.position, start.orsa ? sub(orsa.at, walk.position) : rotate(norm(first), walk.up, start.turn ?? 0));
  const usual = goal.distance / (sprint ? SPRINT : WALK), most = Math.max(20, usual * 4), who = run.dialogue.people.find((p) => p.who === (to === 'Q' ? 'orsa' : 'tilly'))!;
  const there = () => (to === 'E' ? !run.inside : piece ? run.prompt === 'pickup' : to === 'S' ? run.atStore : inReach(who, walk.position));
  let t = 0, over = 0, hangs = 0, since = 0, mark = walk.position;
  for (; t < most * 30 && !there(); t++) {
    w.tick({ ahead: 1, sprint });
    if (walk.up.y < -0.3) over++;
    if (len(sub(walk.position, mark)) > 0.5) { mark = walk.position; since = 0; } else hangs = Math.max(hangs, ++since);
  }
  return { name, arrived: there(), seconds: t / 30, factor: t / 30 / usual, over: over / Math.max(1, t), hangs: hangs / 30 };
}

/** W3 for one speed: all ordered pairs of rooms at a stage of room D, from every kind of start. */
export function allWays(kind: keyof typeof STARTS, sprint: boolean, stage: number): Report[] {
  return ENDS.flatMap((from) => ENDS.flatMap((to) => (from === to || (from === 'E' && kind === 'away') || (kind === 'orsa' && from !== 'Q') ? [] : STARTS[kind].map((s) => goAlone(from, to, s, sprint, { stage })))));
}
/** On the floor or in the shaft within 60° of the line; facing away from it; before Orsa, looking at her, after a talk. */
export const STARTS: Record<'along' | 'away' | 'orsa', Start[]> = {
  along: [{ round: 2.5, turn: 1 }, { round: 4.4, turn: -1 }], away: [{ round: 0.4, turn: Math.PI }], orsa: [0.6, 2, 3.6, 5.2].map((round) => ({ round, orsa: true })),
};
/** The targets of nest-way §1 and W3. */
export function judge(all: readonly Report[]): { ways: number; lost: string[]; factor: number; over: number; most: number; hangs: number } {
  const time = all.reduce((n, r) => n + r.seconds, 0), worst = (f: (r: Report) => number) => Math.max(...all.map(f));
  return { ways: all.length, lost: all.filter((r) => !r.arrived).map((r) => r.name), factor: worst((r) => r.factor), over: all.reduce((n, r) => n + r.over * r.seconds, 0) / time, most: worst((r) => r.over * r.seconds), hangs: worst((r) => r.hangs) };
}
