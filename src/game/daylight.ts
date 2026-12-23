import { RUN_SECONDS } from '../sim/config';

/** Sun height in degrees and colour temperature in kelvin; both fall evenly until dusk. */
export function daylight(seconds: number): { elevation: number; kelvin: number; progress: number } {
  const progress = Math.min(1, Math.max(0, seconds / RUN_SECONDS));
  return { progress, elevation: 35 - 32 * progress, kelvin: 5200 - 2600 * progress };
}
