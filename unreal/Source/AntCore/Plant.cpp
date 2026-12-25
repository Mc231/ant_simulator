#include "Plant.h"

namespace ant {
namespace {

constexpr double kSole = 0.004;
/** How far below its resting height a foot can reach. */
constexpr double kDrop = 0.2;
/** How far below it a leg feels for a face under the body when there is nothing below the foot. */
constexpr double kFeel[] = {0.1, 0.2, 0.3};

}  // namespace

Vec3 Plant::onto(const Hit& hit) const {
  const Vec3 p = hit.point;
  if (std::hypot(p.x, p.z) < 18 && nest_.distance(p) < 0.15) return add(p, hit.normal, kSole);
  const double y = exact_.at(p.x, p.z);
  if (hit.normal.y > 0.4 && std::abs(y - p.y) < 0.3) return {p.x, y + kSole, p.z};
  return add(p, hit.normal, kSole);
}

Vec3 Plant::operator()(const Vec3& want, const Frame& f) const {
  // First whatever lies between the body and the foot, such as a wall; then the surface below the foot.
  const Vec3 from = add(f.position, f.up, 0.12), reach = sub(want, from);
  if (const auto side = world_.ray(from, norm(reach), len(reach) * 1.05)) return onto(*side);
  if (const auto below = world_.ray(add(want, f.up, 0.4), scale(f.up, -1), 0.4 + kDrop)) return onto(*below);
  // Beyond the web version, where the foot now hangs in the air: over an edge the leg bends down and feels back for the face under the body.
  const Vec3 back = flatten(sub(f.position, want), f.up);
  for (const double lower : kFeel) if (const auto face = world_.ray(add(want, f.up, -lower), norm(back), len(back))) return onto(*face);
  return want;
}

}  // namespace ant
