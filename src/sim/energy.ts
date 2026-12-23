import { DT } from './config';

export type Effort = 'idle' | 'walk' | 'sprint';
const DRAIN: Record<Effort, number> = { idle: 0.15, walk: 0.25, sprint: 0.6 };
const REFILL = 10;
export const TIRED = 20;

export class Energy {
  value = 100;
  get tired(): boolean { return this.value <= TIRED; }

  step(effort: Effort, inNest: boolean): void {
    this.value = Math.min(100, Math.max(0, this.value + (inNest ? REFILL : -DRAIN[effort]) * DT));
    // Repeated subtraction leaves crumbs; anything this small counts as empty.
    if (this.value < 1e-9) this.value = 0;
  }
}
