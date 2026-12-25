import { add, dot, flatten, len, norm, sub, type Vec3 } from '../sim/vec';
import { CHOICES, starOf, wayOf, type Choice } from './goals';
import { inReach } from './people';
import type { Session } from './session';
import { goalKey, Trail } from './signs';

/** A talk, digging, biting or a tick on its back leaves the ant no time for the way (nest-way §2.7). */
const busy = ({ dialogue, mandibles: { prompt }, combat, enemy }: Session): boolean => dialogue.box !== null || prompt === 'digging' || prompt === 'biting' || combat.biting || enemy.attached !== null;

/** Where the player wants to be led in the nest (nest-way §2.3): to the star, or to a goal chosen by key. */
export class Destination {
  /** Null while the star counts. */
  choice: Choice | null = null;
  /** The place of the star after the last step, by which `starOf` knows a piece of soil or meat again. */
  piece: Vec3 | null = null;
  private before: string | null = null;

  /** The key was pressed: the next goal that leads anywhere else, and after the last the star again. Without effect above ground and while the ant is busy. */
  next(run: Session): void {
    const { nest, body: { position: p } } = run, was = this.choice;
    if (!nest || !run.inside || busy(run)) return;
    this.choice = null;
    const star = wayOf(run, starOf(run)).goal, from = was ? CHOICES.indexOf(was) + 1 : 0;
    this.choice = CHOICES.slice(from).find((n) => n !== star && !nest.inRoom(n, p)) ?? null;
  }

  /** At the end of a tick: whether the choice still holds. */
  step(run: Session): void {
    const { quests, mandibles } = run, now = `${mandibles.carrying} ${quests.tracked} ${quests.tracked && quests.state[quests.tracked]}`;
    if (this.choice && ((this.before !== null && now !== this.before) || run.dying || !run.inside || this.arrived(run, this.choice))) this.choice = null;
    this.before = now;
    this.piece = starOf(run)?.at ?? null;
  }

  private arrived(run: Session, goal: Choice): boolean {
    if (goal === 'E') return false;
    if (goal === 'S') return run.atStore;
    const who = goal === 'Q' ? 'orsa' : 'tilly';
    return inReach(run.dialogue.people.find((q) => q.who === who)!, run.body.position);
  }
}

/** The ant walks towards the point of the line so far ahead, and by itself no nearer to its end than this. */
const AHEAD = 1, ENDS = 1;
/** The player walks away from the line when it is farther than this from where they look. */
const BEHIND = Math.cos((120 * Math.PI) / 180);
/** The view has come round to the walking direction when it is so near to it. */
const ROUND = Math.cos(Math.PI / 9);
/** So many pieces of the line are looked at for the one beside the ant: a later one may pass near behind a wall. */
const BESIDE = 4;

/** The place on the line nearest to a point: in which piece, how far through it (0 to 1), and how far away. @param most so many pieces are looked at */
function beside(line: readonly Vec3[], p: Vec3, most: number): { at: number; share: number; near: number } {
  let near = Infinity, at = 0, share = 0;
  for (let i = 0; i < Math.min(most, line.length - 1); i++) {
    const s = sub(line[i + 1], line[i]), k = Math.min(1, Math.max(0, dot(sub(p, line[i]), s) / (dot(s, s) || 1))), d = len(sub(p, add(line[i], s, k)));
    if (d < near) { near = d; at = i; share = k; }
  }
  return { at, share, near };
}

/** From a place beside the line: the point of it `reach` ahead, and how much of it is left. */
export function along(line: readonly Vec3[], p: Vec3, reach: number): { to: Vec3; left: number } {
  const { at, share } = beside(line, p, BESIDE);
  let to = line[line.length - 1], left = 0, open = true;
  for (let i = at; i < line.length - 1; i++) {
    const s = sub(line[i + 1], line[i]), l = len(s), begin = i === at ? share : 0, rest = l * (1 - begin);
    if (open && left + rest >= reach) { to = add(line[i], s, begin + (reach - left) / l); open = false; }
    left += rest;
  }
  return { to, left };
}

/** Lines farther apart than this have nothing to do with each other. */
const APART = 1.2;
/** How far along the old line the new one begins, so that a pattern on it stays where it was: in pieces of the line, less than 0 if it begins before the old one, and 0 for quite another line. */
export function shift(old: readonly Vec3[], next: readonly Vec3[]): number {
  const on = (line: readonly Vec3[], p?: Vec3) => { const b = p && beside(line, p, line.length); return b && b.near < APART ? b.at + b.share : 0; };
  return on(old, next[0]) || -on(next, old[0]);
}

/** What following needs to know of the view: `FollowCamera` has it. */
export interface Looking { auto: boolean; untouched: boolean; forward: Vec3 }

/**
 * Following (nest-way §2.2): while the player only walks ahead, the ant keeps to the line by itself. The walking direction
 * follows the line and the view turns after it, because an ant that walks where a slowly turning view looks circles in tunnels.
 */
export class Follower {
  /** Where the ant walks by itself now, along its surface; null while the player leads. */
  lead: Vec3 | null = null;
  readonly trail = new Trail();
  /** The goal for which the key was pressed; empty once it has changed, until the key is let go, also if the first goal comes back. */
  private goal: string | null = null;

  /** Once before every tick. @param wish the keys, as `PlayerInput` gets them @returns the walking direction, or null */
  step(run: Session, view: Looking, wish: { right: number; ahead: number }): Vec3 | null {
    this.lead = this.find(run, view, wish);
    return this.lead;
  }

  /** Once after every tick, and for another colony: the line can also be seen while the player leads. In a fall, in death and above ground it keeps its last shape. */
  keep(run: Session): void { if (run.nest && run.inside && !run.dying && !run.body.falling) this.trail.update(run); }

  private find(run: Session, view: Looking, wish: { right: number; ahead: number }): Vec3 | null {
    const { body, nest } = run, { position: p, up = { x: 0, y: 1, z: 0 } } = body;
    if (!nest || !run.inside || wish.ahead <= 0) { this.goal = null; return null; }
    const key = goalKey(run);
    // Whoever sets off does so from where they stand, and not from where the line was last worked out.
    if (this.goal === null) this.trail.forget();
    this.goal ??= key;
    if (key !== this.goal) this.goal = '';
    if (!this.goal || wish.right || !view.auto || !view.untouched || run.dying || body.falling || busy(run)) return null;
    const line = this.trail.update(run, key);
    if (line.length < 2) return null;
    const { to, left } = along(line, p, AHEAD), looks = norm(flatten(view.forward, up));
    if (left <= ENDS) {
      // Straight on, until the view has come round: an ant that is let go before would turn back to where it still looks.
      const on = this.lead && norm(flatten(this.lead, up));
      return on && dot(on, looks) < ROUND ? on : null;
    }
    const on = flatten(sub(to, p), up);
    // Straight above or below there is no direction to it: on as before.
    if (len(on) < 0.1) return this.lead;
    const dir = norm(on);
    // In a tunnel, whoever looks the other way walks away; but not the ant whose view is still turning after it.
    if (!this.lead && nest.along(p) && dot(dir, looks) < BEHIND) return null;
    return dir;
  }
}
