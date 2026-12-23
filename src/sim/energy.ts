import { DT } from './config';

export type Effort = 'idle' | 'walk' | 'sprint';
const DRAIN: Record<Effort, number> = { idle: 0.15, walk: 0.25, sprint: 0.6 };
export const MEAL = 50, HUNGRY = 75;
export const TIRED = 20;

export class Energy {
  value = 100;
  get tired(): boolean { return this.value <= TIRED; }

  eat(): void { this.value = Math.min(100, this.value + MEAL); }

  step(effort: Effort): void {
    this.value = Math.max(0, this.value - DRAIN[effort] * DT);
    // Repeated subtraction leaves crumbs; anything this small counts as empty.
    if (this.value < 1e-9) this.value = 0;
  }
}
