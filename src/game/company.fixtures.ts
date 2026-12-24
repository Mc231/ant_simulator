import { LAYOUT } from '../sim/config';
import { airWorld } from '../sim/airworld';
import { HomeField } from '../sim/flow';
import { Locomotion, STANCE } from '../sim/locomotion';
import { Nest, type NodeId } from '../sim/nest';
import type { Stem } from '../sim/stems';
import { add, dot, flatten, len, norm, scale, sub, vec, type Vec3 } from '../sim/vec';
import { PlayerBody } from './body';
import { repair } from './save';
import { NO_INPUT, Session, type PlayerInput } from './session';

const home = new HomeField(LAYOUT.obstacles);
/** Low hills, with the mound in their middle. */
export const hills = (x: number, z: number): number => 0.4 * Math.sin(x * 0.13) * Math.cos(z * 0.11) + 0.12 * Math.sin(x * 0.7 + z * 0.5) + 0.25 * Math.min(1, Math.max(0, (4 - Math.hypot(x, z)) / 0.8)) * Math.min(1, Math.max(0, (Math.hypot(x, z) - 0.8) / 0.3));

/** A session with a player who walks with real feet through the nest and over hills, and Nettle as `save` has her. */
export function company(save: object = {}, blades: readonly Stem[] = [], seed = 1) {
  const nest = new Nest(hills(0, 0)), world = { ...airWorld(hills, nest), stems: () => blades }, walk = new Locomotion(world, vec(0, hills(0, -6) + STANCE, -6)), body = new PlayerBody(walk, world, () => face);
  let face: Vec3 | undefined;
  const clear = (a: Vec3, b: Vec3) => { const d = sub(b, a), l = len(d); return l < 0.15 || !world.ray(a, scale(d, 1 / l), l - 0.12); };
  const run = new Session({ seed, body, nest, home, soil: hills, blades, clear, from: repair({ nestmates: 12, quests: { M1: 'done', M2: 'done', S1: 'done' }, store: { fruit: 40, meat: 9 }, ...save })! }), her = run.nettle;
  /** Everything that must hold in every tick, and what is measured. */
  const seen = { gap: 0, near: 9, leaps: 0, shown: 0, off: 0, jump: 0, moved: 0, starts: 0 };
  let was = her.who.position, speed = 0;
  const tick = (i: Partial<PlayerInput> = {}) => {
    run.energy.value = 100; run.tick({ ...NO_INPUT, ...i });
    const p = her.who.position, d = len(sub(p, walk.position)), step = len(sub(p, was)); was = p;
    if (her.leapt) { seen.leaps++; const v = sub(p, run.body.position); if (dot(norm(v), walk.heading) > 0.35 && clear(walk.position, p)) seen.shown++; } else seen.jump = Math.max(seen.jump, step);
    if (her.who.speed > 0.05 && speed <= 0.05) seen.starts++;
    speed = her.who.speed; seen.gap = Math.max(seen.gap, d); seen.near = Math.min(seen.near, d); seen.moved += step;
    const deep = Math.min(hills(p.x, p.z) - p.y, nest.distance(p)); seen.off = Math.max(seen.off, Math.abs(deep + STANCE));
  };
  const reset = () => Object.assign(seen, { gap: 0, near: 9, leaps: 0, shown: 0, off: 0, jump: 0, moved: 0, starts: 0 });
  /** Walks by sight along points, as a player does. @returns seconds, or null if it did not arrive */
  const along = (points: readonly Vec3[], sprint = false, near = 0.8, most = 60): number | null => {
    let i = 0;
    for (let t = 0; t < most * 30; t++) {
      const p = walk.position;
      // At a run its middle dips into the rim of the entrance now and then, and from inside the soil every line looks free.
      if (!world.depth(p)) for (let k = i + 1; k < Math.min(points.length, i + 6); k++) if (clear(p, points[k])) i = k;
      if (len(sub(points[points.length - 1], p)) < near) return t / 30;
      const f = flatten(sub(points[i], p), walk.up); if (len(f) > 0.12) face = norm(f);
      tick({ move: face ?? walk.heading, sprint });
    }
    return null;
  };
  const to = (goal: NodeId, sprint = false) => { const end = nest.at(goal); return along([...nest.path(walk.position, goal), end], sprint, goal === 'Q' ? 3 : goal.startsWith('J') ? 1.05 : 1.9); };
  const over = (x: number, z: number, sprint = false) => along([vec(x, hills(x, z) + STANCE, z)], sprint, 0.3);
  const rest = (seconds: number, i: Partial<PlayerInput> = {}) => { for (let t = 0; t < seconds * 30; t++) tick(i); };
  const look = (d: Vec3) => { face = norm(d); };
  /** Puts the player somewhere above ground, and Nettle beside it if she goes with it. */
  const go = (x: number, z: number) => { const at = (dx: number) => vec(x + dx, hills(x + dx, z) + STANCE, z); body.place(at(0)); if (her.errand === 'with') her.put('with', at(-1.2), vec(1, 0, 0)); was = her.who.position; };
  return { run, her, walk, body, nest, world, seen, reset, tick, along, to, over, rest, look, go, add, STANCE };
}
