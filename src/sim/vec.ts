/** Plain 3D vectors, so that movement needs no renderer. */
export interface Vec3 { x: number; y: number; z: number }

export const vec = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const UP = vec(0, 1, 0);
export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => vec(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);
export const sub = (a: Vec3, b: Vec3): Vec3 => add(a, b, -1);
export const scale = (a: Vec3, k: number): Vec3 => vec(a.x * k, a.y * k, a.z * k);
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Vec3, b: Vec3): Vec3 => vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const len = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
export const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, sub(b, a), t);
export const norm = (a: Vec3): Vec3 => scale(a, 1 / (len(a) || 1));

/** Turns `v` about a unit axis. */
export function rotate(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle), s = Math.sin(angle);
  return add(add(scale(v, c), cross(axis, v), s), axis, dot(axis, v) * (1 - c));
}

/** The part of `v` that lies in the plane with unit normal `up`. */
export const flatten = (v: Vec3, up: Vec3): Vec3 => add(v, up, -dot(v, up));

/** Carries `v` along when `from` turns into `to` (unit vectors) by the shortest way. */
export function carry(v: Vec3, from: Vec3, to: Vec3): Vec3 {
  const axis = cross(from, to), s = len(axis);
  return s < 1e-9 ? v : rotate(v, scale(axis, 1 / s), Math.atan2(s, dot(from, to)));
}

/** Angle from `a` to `b` about `up`; positive is counter-clockwise seen from above. */
export const angleTo = (a: Vec3, b: Vec3, up: Vec3): number => Math.atan2(dot(cross(a, b), up), dot(a, b));

/** Moves from `a` towards `b` by at most `d`. */
export function towards(a: Vec3, b: Vec3, d: number): Vec3 {
  const l = len(sub(b, a));
  return l <= d ? b : lerp(a, b, d / l);
}
