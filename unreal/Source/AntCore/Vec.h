#pragma once
#include <cmath>

/** The rules of the ant in plain C++, translated from the web version (docs/specs/unreal-scene.md §5). Units of the game: 1 cm, y up, seconds, radians. */
namespace ant {

struct Vec3 {
  double x = 0, y = 0, z = 0;
  bool operator==(const Vec3&) const = default;
};

inline constexpr double kPi = 3.14159265358979323846;
inline constexpr Vec3 kUp{0, 1, 0};

/** `a` and `k` times `b`. */
constexpr Vec3 add(const Vec3& a, const Vec3& b, double k = 1) { return {a.x + b.x * k, a.y + b.y * k, a.z + b.z * k}; }
constexpr Vec3 sub(const Vec3& a, const Vec3& b) { return add(a, b, -1); }
constexpr Vec3 scale(const Vec3& a, double k) { return {a.x * k, a.y * k, a.z * k}; }
constexpr double dot(const Vec3& a, const Vec3& b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
constexpr Vec3 cross(const Vec3& a, const Vec3& b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
constexpr Vec3 lerp(const Vec3& a, const Vec3& b, double t) { return add(a, sub(b, a), t); }
constexpr double clamp(double v, double low, double high) { return v < low ? low : v > high ? high : v; }
inline double len(const Vec3& a) { return std::sqrt(dot(a, a)); }
/** Length 1; nothing stays nothing. */
inline Vec3 norm(const Vec3& a) { const double l = len(a); return scale(a, 1 / (l > 0 ? l : 1)); }

/** Turns `v` about a unit axis. */
inline Vec3 rotate(const Vec3& v, const Vec3& axis, double angle) {
  const double c = std::cos(angle), s = std::sin(angle);
  return add(add(scale(v, c), cross(axis, v), s), axis, dot(axis, v) * (1 - c));
}

/** The part of `v` that lies in the plane with unit normal `up`. */
constexpr Vec3 flatten(const Vec3& v, const Vec3& up) { return add(v, up, -dot(v, up)); }

/** Carries `v` along when `from` turns into `to` (unit vectors) by the shortest way. */
inline Vec3 carry(const Vec3& v, const Vec3& from, const Vec3& to) {
  const Vec3 axis = cross(from, to);
  const double s = len(axis);
  return s < 1e-9 ? v : rotate(v, scale(axis, 1 / s), std::atan2(s, dot(from, to)));
}

/** Angle from `a` to `b` about `up`; positive is counter-clockwise seen from above. */
inline double angleTo(const Vec3& a, const Vec3& b, const Vec3& up) { return std::atan2(dot(cross(a, b), up), dot(a, b)); }

/** Moves from `a` towards `b` by at most `d`. */
inline Vec3 towards(const Vec3& a, const Vec3& b, double d) {
  const double l = len(sub(b, a));
  return l <= d ? b : lerp(a, b, d / l);
}

}  // namespace ant
