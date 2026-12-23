import type { Hit, World } from './locomotion';
import { gradient, type Nest } from './nest';
import { add, dot, norm, vec, type Vec3 } from './vec';

export type Soil = (x: number, z: number) => number;
const SLOPE = 0.22, SHORTEST = 0.03, LONGEST = 0.25;
/** The nest cannot be nearer than this to a place outside the square around it. */
const SPAN = 18;

export interface AirWorld extends World { depth(p: Vec3): number }

/**
 * Soil with a nest in it, as one surface: everything above the soil or inside the nest is air.
 * The mound, the entrance and the tunnels therefore join without a seam.
 */
export function airWorld(soil: Soil, nest?: Nest): AirWorld {
  /** Room to the next surface: positive in the air, negative in the ground. */
  const room = (p: Vec3): number => {
    const above = p.y - soil(p.x, p.z);
    if (!nest || above > 1 || Math.abs(p.x) > SPAN || Math.abs(p.z) > SPAN) return above;
    return Math.max(above, -nest.distance(p));
  };
  const normal = (p: Vec3): Vec3 => {
    if (nest && Math.abs(p.x) <= SPAN && Math.abs(p.z) <= SPAN && nest.distance(p) < 0.35) return gradient(room, p, 0.1);
    return norm(vec(soil(p.x - SLOPE, p.z) - soil(p.x + SLOPE, p.z), 2 * SLOPE, soil(p.x, p.z - SLOPE) - soil(p.x, p.z + SLOPE)));
  };
  const ray = (o: Vec3, d: Vec3, max: number): Hit | null => {
    const at = (t: number) => room(add(o, d, t)), hit = (t: number): Hit => { const p = add(o, d, t); return { point: p, normal: normal(p), distance: t }; };
    let free = at(0);
    // Starting a little way inside the ground: only a look further into it finds the surface.
    if (free < 0) { const h = hit(0); return free > -0.6 && dot(d, h.normal) < -0.5 ? h : null; }
    for (let a = 0; a < max;) {
      const b = Math.min(max, a + Math.min(LONGEST, Math.max(SHORTEST, free * 0.6)));
      free = at(b);
      if (free < 0) {
        let lo = a, hi = b;
        for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (at(m) < 0) hi = m; else lo = m; }
        return hit(hi);
      }
      a = b;
    }
    return null;
  };
  return { ray, terrain: soil, depth: (p) => Math.max(0, -room(p)) };
}
