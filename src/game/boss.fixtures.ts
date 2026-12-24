import { expect } from 'vitest';
import { DT } from '../sim/config';
import { Rng } from '../sim/rng';
import type { Spider, SpiderState } from '../sim/spider';
import { add, cross, len, norm, scale, sub, UP, vec, type Vec3 } from '../sim/vec';
import { company } from './company.fixtures';
import type { PlayerInput, Session } from './session';

const flat = (v: Vec3) => vec(v.x, 0, v.z), secs = (s: number) => Math.round(s / DT);

/** How somebody fights. */
export interface Style {
  /** Seconds by which everything is seen late. */
  lag: number;
  /** Share of the pauses in which `R` is remembered. */
  calls: number;
  /** Goes out of the way of its front and of the leap. */
  dodges: boolean;
  /** Share of the raised legs that are noticed at all. */
  notices?: number;
  /** Sprays acid whenever there is some. */
  acid?: boolean;
  /** How far from it one keeps between the holds; 3.4 is out of reach of its legs. */
  keeps?: number;
  /** Aims the acid at its face when it lifts its legs. */
  blinds?: boolean;
  /** Stays at its body and bites on, also while that does next to nothing, and does not go round behind it. */
  pecks?: boolean;
}
export const STYLES = {
  together: { lag: 0.2, calls: 1, dodges: true, acid: true },
  average: { lag: 0.5, calls: 0.6, dodges: true, notices: 0.7, keeps: 2.5, acid: true },
  blinding: { lag: 0.2, calls: 1, dodges: true, blinds: true },
  novice: { lag: 0.7, calls: 0, dodges: true, notices: 0.5, pecks: true },
  careless: { lag: 0.2, calls: 0, dodges: false },
} satisfies Record<string, Style>;

interface Seen { state: SpiderState; time: number; position: Vec3; heading: Vec3; belly: Vec3; landing: Vec3 | null; rests: boolean }
const look = (b: Spider): Seen => ({ state: b.state, time: b.time, position: b.position, heading: b.heading, belly: b.belly, landing: b.landing, rests: b.rests });

/** Decides in every tick what a player of that style does in the fight, from what it saw a moment ago. */
export function fighter(run: Session, style: Style, seed: number): (face: (d: Vec3) => void) => Partial<PlayerInput> {
  const rng = new Rng(seed * 7919), seen: Seen[] = [], late = secs(style.lag);
  let was: SpiderState = 'sleeping', minds = true, calls = false, acid = false;
  return (face) => {
    seen.push(look(run.boss));
    const b = seen[Math.max(0, seen.length - 1 - late)], p = run.body.position, i: Partial<PlayerInput> = {};
    if (b.state !== was) {
      if (b.state === 'lifting' || b.state === 'leaping') minds = rng.next() < (style.notices ?? 1);
      if (b.state === 'shaking') calls = rng.next() < style.calls;
      was = b.state;
    }
    const go = (to: Vec3, near = 0.12, sprint = false) => { const d = flat(sub(to, p)); if (len(d) > near) Object.assign(i, { move: norm(d), sprint }); };
    acid = !acid;
    if (calls && b.state === 'stalking' && b.rests) { i.alarm = true; calls = false; }
    if (!style.dodges) { face(flat(sub(b.position, p))); go(add(b.position, b.heading, 2.4)); return i; }
    if (b.state === 'held') {
      const out = flat(sub(p, b.belly)), l = len(out) || 1;
      face(flat(sub(b.belly, p))); i.bite = true;
      go(add(b.belly, out, 0.85 / l), 0.12, l > 2);
      if (style.acid && l < 2) { i.acid = acid; i.aim = norm(sub(add(b.belly, UP, 0.6), p)); }
      return i;
    }
    if (b.state === 'leaping' && b.landing && minds) {
      const off = flat(sub(p, b.landing)), l = len(off);
      if (l < 2.9) { const away = l > 0.3 ? norm(off) : norm(cross(b.heading, UP)); face(away); go(add(p, away, 2), 0, true); return i; }
    }
    // Round behind it, out of reach of the legs.
    const from = flat(sub(p, b.position)), side = from.x * -b.heading.z + from.z * b.heading.x >= 0 ? 1 : -1, right = vec(-b.heading.z * side, 0, b.heading.x * side), ahead = from.x * b.heading.x + from.z * b.heading.z;
    const threat = b.state === 'lifting' && minds && ahead > 0, near = style.keeps ?? 3.4;
    face(flat(sub(b.position, p)));
    if (style.blinds && b.state === 'lifting') { i.acid = acid; i.aim = norm(sub(add(add(b.position, b.heading, 0.6), UP, 0.5), p)); }
    if (style.pecks && !threat) { i.bite = true; go(b.belly, 0.95); return i; }
    if (threat) go(add(p, len(from) > 2.2 ? norm(from) : right, 2), 0, true);
    else go(ahead > 0.5 ? add(b.position, right, near) : add(b.position, norm(add(scale(b.heading, -1), right, 0.3)), near), 0.4, ahead > 0 && len(from) < near + 1);
    return i;
  };
}

export interface Fought { won: boolean; died: boolean; /** Seconds from the start of the fight. */ s: number; /** Of the twelve. */ alive: number; health: number; least: number; bark: number; moves: Spider['moves']; hits: number; /** Seconds in which the boss was not held. */ idle: number; ants: number; nettle: number }

/** A colony that is ready for the boss, with somebody at the entrance. */
export function ready(seed: number, o: { nettle?: boolean; nestmates?: number } = {}) {
  const c = company({ nestmates: o.nestmates ?? 19, quests: { M1: 'done', M2: 'done', M3: 'done', M4: 'active', S1: o.nettle ? 'done' : 'active', S2: 'done' }, seed }, [], seed), { run } = c;
  const bark = run.dialogue.people.find((p) => p.who === 'bark')!;
  /** Gives the word to march. */
  const word = () => { c.go(bark.at.x + 0.7, bark.at.z + 0.9); c.look(flat(sub(bark.at, c.walk.position))); c.tick(); for (let i = 0; i < 8 && run.march.state === 'none'; i++) { c.tick({ bite: true }); c.tick(); } };
  /** Walks to a place beside the hollow, on a way of its own for every seed. */
  const come = () => { if (run.march.state === 'none') c.go(bark.at.x - 2, bark.at.z + 2); const a = Math.PI * (1.45 + ((seed * 0.37) % 0.6)), { hollow } = run.boss, at = { x: hollow.x - 13 * Math.sin(a), z: hollow.z + 13 * Math.cos(a) }; c.over(at.x, at.z); c.rest(2.5); const p = c.walk.position; c.look(flat(sub(run.boss.position, p))); for (let i = 0; i < 900 && run.battle !== 'on'; i++) c.tick({ move: norm(flat(sub(run.boss.position, run.body.position))) }); if (run.battle !== 'on') throw new Error('did not get to the boss'); };
  return { ...c, bark, word, come };
}

/** One fight to its end. */
export function battle(seed: number, style: Style, o: { nettle?: boolean; alone?: boolean; nestmates?: number } = {}): Fought {
  const c = ready(seed, o), { run } = c;
  if (!o.alone) c.word();
  const twelve = run.march.marchers.map((m) => m.ant);
  c.come();
  return finish(c, fighter(run, style, seed), twelve);
}

export function finish(c: Pick<ReturnType<typeof ready>, 'run' | 'tick' | 'look'>, act: ReturnType<typeof fighter>, twelve: { health: number }[]): Fought {
  const { run } = c, from = run.ticks; let idle = 0, hits = 0, least = 100, health = run.health.value, bark = 60;
  while (run.battle === 'on' && run.ticks - from < secs(600)) {
    c.tick(act(c.look));
    if (run.boss.state !== 'held') idle++;
    if (run.health.value < health - 1) hits++;
    health = run.health.value; least = Math.min(least, health); bark = Math.min(bark, run.march.elder.health);
  }
  return { won: run.boss.dead, died: run.health.dead, s: (run.ticks - from) * DT, alive: twelve.filter((a) => a.health > 0).length, health, least, bark, moves: { ...run.boss.moves }, hits, idle: idle * DT, ants: run.ants, nettle: run.nettle.health };
}
/** One line for each fight, to be read by whoever balances it. */
export const told = (f: Fought): string => `${f.won ? 'won ' : f.died ? 'DIED' : 'lost'} ${f.s.toFixed(0)} s, alive ${f.alive}, health ${f.least.toFixed(0)} least, hits ${f.hits}, Bark ${f.bark.toFixed(0)}, Nettle ${f.nettle.toFixed(0)}, held ${f.moves.held}, struck ${f.moves.struck}, leapt ${f.moves.leapt}, not held ${f.idle.toFixed(0)} s`;

/** Q10: nobody wins alone, however long it takes, not even always behind it and never hurt. */
export function expectNoWinAlone(seed: number): void {
  const c = ready(seed), { run } = c; c.come(); let least = 600, bites = 0, sprays = 0;
  for (let i = 0; i < 18000; i++) {
    const { boss } = run, p = c.walk.position, to = sub(boss.belly, p), goal = sub(add(boss.belly, scale(boss.heading, -0.95)), p), l = Math.hypot(goal.x, goal.z);
    c.look(norm(vec(to.x, 0, to.z)));
    run.health.value = 100;
    c.tick({ bite: true, acid: i % 2 === 0, aim: norm(vec(to.x, to.y + 0.5, to.z)), move: l > 0.15 ? norm(vec(goal.x, 0, goal.z)) : vec(0, 0, 0), sprint: l > 1 });
    if (run.events.includes('boss-pressed')) bites++; if (run.events.includes('spray')) sprays++;
    least = Math.min(least, boss.health);
  }
  console.log(`[boss] alone, seed ${seed}: least health ${least.toFixed(0)}, bites ${bites}, sprays ${sprays}`);
  expect(run.battle).toBe('on'); expect(bites).toBeGreaterThan(300); expect(sprays).toBeGreaterThan(40); expect(least).toBeGreaterThanOrEqual(540);
}
