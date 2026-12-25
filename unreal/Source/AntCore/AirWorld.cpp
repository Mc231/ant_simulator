#include "AirWorld.h"

#include <algorithm>

namespace ant {
namespace {

constexpr double kSlope = 0.22, kShortest = 0.03, kLongest = 0.25;
/** The nest cannot be nearer than this to a place outside the square around it. */
constexpr double kNestSpan = 18;

bool beyondNest(const Vec3& p) { return std::abs(p.x) > kNestSpan || std::abs(p.z) > kNestSpan; }

}  // namespace

double AirWorld::room(const Vec3& p) const {
  const double above = p.y - soil_.at(p.x, p.z);
  if (above > 1 || beyondNest(p)) return above;
  return std::max(above, -nest_.distance(p));
}

Vec3 AirWorld::normal(const Vec3& p) const {
  if (!beyondNest(p) && nest_.distance(p) < 0.35) return gradient([this](const Vec3& q) { return room(q); }, p, 0.1);
  return norm({soil_.at(p.x - kSlope, p.z) - soil_.at(p.x + kSlope, p.z), 2 * kSlope, soil_.at(p.x, p.z - kSlope) - soil_.at(p.x, p.z + kSlope)});
}

std::optional<Hit> AirWorld::ray(const Vec3& origin, const Vec3& direction, double most) const {
  const auto at = [&](double t) { return room(add(origin, direction, t)); };
  const auto hit = [&](double t) { const Vec3 p = add(origin, direction, t); return Hit{p, normal(p), t}; };
  double free = at(0);
  // Starting a little way inside the ground: only a look further into it finds the surface.
  if (free < 0) {
    const Hit h = hit(0);
    if (free > -0.6 && dot(direction, h.normal) < -0.5) return h;
    return std::nullopt;
  }
  for (double a = 0; a < most;) {
    const double b = std::min(most, a + std::min(kLongest, std::max(kShortest, free * 0.6)));
    free = at(b);
    if (free < 0) {
      double low = a, high = b;
      for (int i = 0; i < 9; i++) { const double m = (low + high) / 2; (at(m) < 0 ? high : low) = m; }
      return hit(high);
    }
    a = b;
  }
  return std::nullopt;
}

}  // namespace ant
