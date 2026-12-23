import { add, cross, dot, len, lerp, norm, scale, sub, type Vec3 } from './vec';

/** A blade of grass as a bent, tapering ribbon that an ant can hold on to. */
export interface Stem {
  points: readonly Vec3[];
  /** Direction of the blade, of its width and of its flat face at every point. */
  along: readonly Vec3[]; wide: readonly Vec3[]; flat: readonly Vec3[];
  /** Half the width and half the thickness at every point. */
  half: readonly number[]; thick: readonly number[];
  /** Distance of every point from the root, along the blade. */
  at: readonly number[];
  length: number;
}

/** @param wide direction of the blade's width */
export function makeStem(points: readonly Vec3[], wide: Vec3, half: readonly number[], thick: readonly number[]): Stem {
  const last = points.length - 1, at = [0];
  for (let i = 1; i <= last; i++) at.push(at[i - 1] + len(sub(points[i], points[i - 1])));
  const along = points.map((_, i) => norm(sub(points[Math.min(last, i + 1)], points[Math.max(0, i - 1)])));
  const flat = along.map((t) => norm(cross(t, wide)));
  return { points, along, flat, wide: along.map((t, i) => norm(cross(flat[i], t))), half, thick, at, length: at[last] };
}

export interface Spot { centre: Vec3; along: Vec3; wide: Vec3; flat: Vec3; half: number; thick: number }

/** The blade at distance `s` from its root. */
export function spotAt(m: Stem, s: number): Spot {
  let i = 0;
  while (i < m.at.length - 2 && m.at[i + 1] < s) i++;
  const t = Math.min(1, Math.max(0, (s - m.at[i]) / (m.at[i + 1] - m.at[i]))), n = i + 1, mix = (a: number, b: number) => a + (b - a) * t;
  return {
    centre: lerp(m.points[i], m.points[n], t), along: norm(lerp(m.along[i], m.along[n], t)), wide: norm(lerp(m.wide[i], m.wide[n], t)), flat: norm(lerp(m.flat[i], m.flat[n], t)),
    half: mix(m.half[i], m.half[n]), thick: mix(m.thick[i], m.thick[n]),
  };
}

/** Outward direction at an angle round the blade; 0 and half a turn are its flat faces. */
export const outward = (p: Spot, angle: number): Vec3 => add(scale(p.flat, Math.cos(angle)), p.wide, Math.sin(angle));
/** How far the blade reaches in that direction. */
export const reachOf = (p: Spot, angle: number): number => Math.hypot(p.thick * Math.cos(angle), p.half * Math.sin(angle));

/** Closest place on the blade's centre line. */
export function closest(m: Stem, p: Vec3): { s: number; distance: number } {
  let best = { s: 0, distance: Infinity };
  for (let i = 0; i < m.points.length - 1; i++) {
    const a = m.points[i], d = sub(m.points[i + 1], a), t = Math.min(1, Math.max(0, dot(sub(p, a), d) / dot(d, d))), distance = len(sub(p, add(a, d, t)));
    if (distance < best.distance) best = { s: m.at[i] + t * (m.at[i + 1] - m.at[i]), distance };
  }
  return best;
}

/** How far from its body an ant can grab a blade. */
export const GRAB = 0.75;

/** The blade in front of the ant that is easiest to grab. */
export function grabbable(stems: readonly Stem[], p: Vec3, heading: Vec3): Stem | null {
  let best: Stem | null = null, least = GRAB;
  for (const m of stems) {
    if (Math.abs(m.points[0].x - p.x) + Math.abs(m.points[0].z - p.z) > 4) continue;
    const { s, distance } = closest(m, p);
    if (distance < least && dot(sub(spotAt(m, s).centre, p), heading) > 0) { best = m; least = distance; }
  }
  return best;
}
