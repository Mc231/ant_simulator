import { Engine } from '../audio/engine';
import type { FollowCamera } from '../game/camera';
import { Cues, type Snapshot, type Where } from '../game/cues';
import { Music } from '../game/music';
import type { Session } from '../game/session';
import type { Touch } from '../sim/gait';
import type { Vec3 } from '../sim/vec';
import type { Shell } from '../ui/shell';

export interface HearingOptions {
  /** The present session. */
  run(): Session;
  /** What the music is made from. Without it another one in every visit, so that no two sound the same. */
  tune?: number;
  shell: Shell; view: FollowCamera;
  /** The player's own up. */
  up(): Vec3;
  soil(x: number, z: number): number;
  /** How strongly scent is shown. */
  scent(): number;
  /** Feet that came down in the present frame. */
  touched: readonly Touch[];
}
export interface Hearing {
  readonly engine: Engine;
  /** After every step of the simulation. */
  step(): void;
  /** Once per drawn frame, also behind a page. @param dt seconds of play in it */
  frame(dt: number): void;
  /** Another session has begun. */
  begin(): void;
}

/** Joins the rules of what is heard (`game/cues.ts`) to the sound system. */
export function createHearing(o: HearingOptions): Hearing {
  const engine = new Engine(new Music(o.tune ?? crypto.getRandomValues(new Uint32Array(1))[0])), where: Where = { page: true, hidden: false, dying: false, ended: false, session: false };
  let cues = new Cues(o.run().seed), stopped = true;
  // One object for the whole visit, filled anew in every step.
  const heard = {} as { -readonly [K in keyof Snapshot]: Snapshot[K] };
  heard.soil = o.soil;

  engine.onChange = () => { o.shell.soundless = engine.state === 'failed'; };

  const step = () => {
    const run = o.run(), p = run.body.position;
    heard.position = p; heard.health = run.health.value; heard.inside = run.inside; heard.depth = o.soil(p.x, p.z) - p.y;
    heard.dying = run.dying > 0; heard.ended = run.ended; heard.right = o.view.direction(1, 0, o.up()); heard.ants = run.ants; heard.scent = o.scent();
    heard.nestmates = run.colony.ants; heard.nettle = run.nettle; heard.enemies = run.enemy.all; heard.heard = run.heard; heard.battle = run.battle === 'on';
    for (const c of cues.step(heard)) engine.play(c);
    engine.end(cues.over);
  };
  const scene = () => {
    const run = o.run(), { shell } = o, stops = !shell.playing || where.hidden;
    where.page = !shell.playing; where.session = shell.state === 'play' || shell.state === 'paused'; where.dying = run.dying > 0; where.ended = run.ended;
    // A page or a hidden tab ends what sounds; nothing of it comes back afterwards.
    if (stops && !stopped) engine.hush();
    stopped = stops;
    engine.follow(cues.scene(where), shell.prefs);
  };
  const frame = (dt: number) => {
    scene();
    const c = dt > 0 ? cues.feet(o.touched, dt) : null;
    if (c) engine.play(c);
  };
  document.addEventListener('visibilitychange', () => { where.hidden = document.visibilityState === 'hidden'; scene(); });
  return { engine, step, frame, begin: () => { cues = new Cues(o.run().seed); engine.hush(); } };
}
