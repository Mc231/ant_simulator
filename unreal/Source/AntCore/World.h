#pragma once
#include <algorithm>
#include <optional>

#include "Vec.h"

namespace ant {

struct Hit {
  Vec3 point, normal;
  double distance = 0;
};

/** Everything an ant can walk on. */
class World {
public:
  virtual ~World() = default;
  /** The first surface on the way. @param direction of length 1 */
  virtual std::optional<Hit> ray(const Vec3& origin, const Vec3& direction, double most) const = 0;
  /** Height of the soil. */
  virtual double terrain(double x, double z) const = 0;
  /** Room to the next surface: positive in the air, negative in the ground. Over soil it is the height above it, which is more than the way to a slope. */
  virtual double room(const Vec3& p) const = 0;
  /** How deep a point is in the ground; 0 in the air. */
  double depth(const Vec3& p) const { return std::max(0.0, -room(p)); }
  /** The way out of the ground at a place: how the room grows there, per unit. Longer than 1 where a slope is nearer than its height below. */
  Vec3 slope(const Vec3& p) const {
    constexpr double kNear = 0.05;
    const auto along = [&](const Vec3& e) { return (room(add(p, e, kNear)) - room(add(p, e, -kNear))) / (2 * kNear); };
    return {along({1, 0, 0}), along({0, 1, 0}), along({0, 0, 1})};
  }
};

}  // namespace ant
