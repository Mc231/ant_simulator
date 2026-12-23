import { DT } from '../sim/config';

const MAX_TICKS = 5;

/** Turns frame times into whole simulation ticks. Time that does not fit into five ticks is dropped. */
export class FixedClock {
  private rest = 0;

  /** @returns how many ticks to run for a frame that took `seconds` */
  advance(seconds: number): number {
    this.rest += seconds;
    const due = Math.floor(this.rest / DT + 1e-9), run = Math.min(due, MAX_TICKS);
    this.rest = due > MAX_TICKS ? 0 : Math.max(0, this.rest - run * DT);
    return run;
  }

  /** How far the picture is between the last two ticks, 0 to 1. */
  get alpha(): number { return Math.min(1, this.rest / DT); }

  clear(): void { this.rest = 0; }
}
