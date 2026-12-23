import { DT } from './config';
import type { Nest, NodeId } from './nest';
import type { Store } from './store';
import { norm, scale, sub, vec, type Vec3 } from './vec';

export const STAGES = ['egg', 'larva', 'cocoon'] as const;
export type Stage = (typeof STAGES)[number];

/** One of the young of the colony. */
export interface Young {
  readonly id: number;
  stage: Stage;
  /** Ticks spent in the stage. */
  time: number;
  /** 0 to 1 within the stage; a ripe cocoon waits at 1 for a free place among the ants. */
  progress: number;
  /** Which brood place it lies in; it stays there until it hatches. */
  readonly place: number;
  /** The point of the floor it rests on. */
  readonly at: Vec3;
}
/** What happened in a tick; `stage` is the new one. */
export interface BroodEvent { kind: 'laid' | 'hatched' | 'born'; id: number; stage: Stage; at: Vec3 }

const secs = (s: number) => Math.round(s / DT);
const LASTS: Record<Stage, number> = { egg: secs(60), larva: secs(120), cocoon: secs(60) };
/** Age at the beginning of each stage, and at which a cocoon is ripe. */
const BEFORE: Record<Stage, number> = { egg: 0, larva: LASTS.egg, cocoon: LASTS.egg + LASTS.larva }, RIPE = BEFORE.cocoon + LASTS.cocoon;
/** Seconds from the egg to the ant. */
export const GROWS = RIPE * DT;
const RHYTHM = secs(15), FREE = secs(30), FEW = 5;
/** Ants, the player's included, and brood together. */
export const MOST = 60;

/** Room D when it is fully dug (§4): its brood must lie well in it, whatever its size is now. */
const DUG = vec(3, 1.6, 2.8);
/** Places from the middle of the room: away from the tunnel, and across. */
const NURSERY = [[1.3, -0.3], [1.35, 0.35], [1.95, -0.38], [1.9, 0.3]] as const;
const SECOND = [[1.1, -0.65], [1.05, 0], [1.15, 0.65], [1.7, -0.6], [1.75, 0.05], [1.7, 0.7]] as const;

function placesIn(nest: Nest, room: NodeId, table: readonly (readonly [number, number])[], half?: Vec3): Vec3[] {
  const mouth = sub(nest.mouths(room, half)[0][0], nest.at(room)), far = scale(norm(vec(mouth.x, 0, mouth.z)), -1);
  return table.map(([ahead, aside]) => nest.floor(room, far.x * ahead - far.z * aside, far.z * ahead + far.x * aside, half));
}

/** The queen's laying and the young until they hatch. */
export class Brood {
  /** Oldest first. */
  readonly young: Young[] = [];
  /** What happened in the last tick. */
  events: BroodEvent[] = [];
  /** The second nursery is ready: 6 more places. */
  second = false;
  /** All places, those of the second nursery last. */
  readonly places: readonly Vec3[];
  private nextId = 0;
  /** Ticks since the queen last laid for food, and since the safety net has been needed. */
  private rested = 0;
  private needed = 0;

  /** @param laying whether the queen lays for food. The safety net works without it. */
  constructor(nest: Nest, private readonly store: Store, public laying = true) {
    this.places = [...placesIn(nest, 'N', NURSERY), ...placesIn(nest, 'D', SECOND, DUG)];
  }

  /** @param ants living ants, the player's included @param birth makes a new ant; false if no place is free */
  step(ants: number, birth: () => boolean): void {
    this.events = [];
    for (const y of [...this.young]) {
      y.time++;
      y.progress = Math.min(1, y.time / LASTS[y.stage]);
      if (y.time < LASTS[y.stage]) continue;
      const next = STAGES[STAGES.indexOf(y.stage) + 1];
      if (next) { y.stage = next; y.time = y.progress = 0; this.tell('hatched', y); }
      else if (birth()) { ants++; this.leave(y); }
    }
    if (this.laying) this.rested++;
    if (this.rested >= RHYTHM && this.room(ants) && this.store.payEgg()) { this.lay(); this.rested = 0; }
    this.needed = this.starves(ants) ? this.needed + 1 : 0;
    if (this.needed >= FREE) { this.lay(); this.needed = 0; }
  }

  /** Lays free eggs at once. @returns how many had room */
  layFree(count: number, ants: number): number {
    let laid = 0;
    while (laid < count && this.room(ants)) { this.lay(); laid++; }
    return laid;
  }

  /** The oldest hatches at once, for the player to go on as. @returns false without brood */
  hatchOldest(): boolean {
    const y = this.young[0];
    if (y) this.leave(y);
    return !!y;
  }

  /** Whether only a free egg can save the colony. */
  private starves(ants: number): boolean { return ants < FEW && !this.young.length && !this.store.affords; }
  /** How many young there are places for now. */
  get size(): number { return this.second ? this.places.length : NURSERY.length; }
  private get free(): number { const n = this.size; return this.places.findIndex((_, i) => i < n && !this.young.some((y) => y.place === i)); }
  private room(ants: number): boolean { return this.free >= 0 && ants + this.young.length < MOST; }
  private lay(): void {
    const place = this.free, y: Young = { id: this.nextId++, stage: 'egg', time: 0, progress: 0, place, at: this.places[place] };
    this.young.push(y);
    this.tell('laid', y);
  }
  private leave(y: Young): void { this.young.splice(this.young.indexOf(y), 1); this.tell('born', y); }
  private tell(kind: BroodEvent['kind'], y: Young): void { this.events.push({ kind, id: y.id, stage: y.stage, at: y.at }); }

  /** Age of the young in whole seconds, oldest first. One that waits in its cocoon does not get older. */
  get ages(): number[] { return this.young.map((y) => Math.floor(Math.min(y.time + BEFORE[y.stage], RIPE) * DT + 1e-9)).sort((a, b) => b - a); }
  /** Seconds the queen has rested since she last laid for food; while the safety net is needed, those that it has waited. @param ants as for `step` */
  timer(ants: number): number { return (this.starves(ants) ? this.needed : Math.min(this.rested, RHYTHM)) * DT; }

  /** Goes on from what `ages` and `timer` gave. @param ants living ants, the player's included */
  restore(ages: readonly number[], timer: number, ants: number): void {
    this.young.length = 0;
    ages.slice(0, this.size).forEach((s, place) => {
      const age = Math.min(secs(s), RIPE), stage: Stage = age < BEFORE.larva ? 'egg' : age < BEFORE.cocoon ? 'larva' : 'cocoon', time = age - BEFORE[stage];
      this.young.push({ id: this.nextId++, stage, time, progress: time / LASTS[stage], place, at: this.places[place] });
    });
    const net = this.starves(ants);
    this.needed = net ? Math.min(secs(timer), FREE - 1) : 0;
    this.rested = net ? RHYTHM : Math.min(secs(timer), RHYTHM);
  }

  /** Numbers that decide what happens next, for the fingerprint of the session. */
  get state(): number[] { return [this.rested, this.needed, +this.laying, +this.second, ...this.young.flatMap((y) => [y.id, STAGES.indexOf(y.stage), y.time, y.place])]; }
}
