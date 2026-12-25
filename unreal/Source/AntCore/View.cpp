#include "View.h"

#include <algorithm>

namespace ant {
namespace {

constexpr double kDistance = 3.5, kMargin = 0.2, kLow = -0.1, kLowFirst = -1.2, kHigh = 1.35;
/** With less room than this behind the ant, the camera looks for a steeper view. */
constexpr double kEnough = 1.6;
/** Eyes a little in front of and above the head, so that the antennae stay in view and the body does not. */
constexpr double kEyeUp = 0.13, kEyeAhead = 0.2, kEyeMargin = 0.07, kClimbPitch = 0.42;

double neutral(ViewMode mode) { return mode == ViewMode::First ? 0.08 : 0.36; }
double share(double dt, double seconds) { return 1 - std::exp(-dt / seconds); }

}  // namespace

void View::begin(const Vec3& heading, const Vec3& antUp) {
  mode_ = ViewMode::First;
  pitch_ = neutral(mode_);
  shown_ = kDistance;
  lift_ = 0;
  forward_ = heading;
  up_ = antUp;
}

void View::look(double turn, double tilt) {
  forward_ = norm(rotate(forward_, up_, -turn));
  pitch_ = clamp(pitch_ + tilt, mode_ == ViewMode::First ? kLowFirst : kLow, kHigh);
}

void View::switchMode() {
  mode_ = mode_ == ViewMode::First ? ViewMode::Third : ViewMode::First;
  pitch_ = neutral(mode_);
}

Vec3 View::direction(double right, double ahead, const Vec3& antUp) const {
  if (right == 0 && ahead == 0) return {};
  const Vec3 f = norm(flatten(carry(forward_, up_, antUp), antUp));
  return norm(add(scale(f, ahead), cross(f, antUp), right));
}

Vec3 View::through(const Vec3& forward, const Vec3& up, double pitch) {
  // Climbing upwards, the eyes turn to the surface ahead instead of the empty sky.
  const double p = std::min(kHigh, pitch + kClimbPitch * std::max(0.0, forward.y));
  return add(scale(forward, std::cos(p)), up, -std::sin(p));
}

Vec3 View::behind(const Vec3& forward, const Vec3& up, double pitch, double lift) {
  const double p = std::min(kHigh, pitch + lift);
  return add(scale(forward, -std::cos(p)), up, std::sin(p));
}

void View::update(double dt, const Vec3& at, const Vec3& antUp, const World& world) {
  const Vec3 up = norm(lerp(up_, antUp, share(dt, mode_ == ViewMode::First ? 0.09 : 0.22)));
  forward_ = norm(flatten(carry(forward_, up_, up), up));
  up_ = up;
  kept_ = {};
  if (mode_ == ViewMode::First) { eyes(at, world); return; }
  double best = 0, most = space(at, 0, world);
  for (double l = 0.25; most < kEnough && l < kHigh - kLow; l += 0.25) {
    const double r = space(at, l, world);
    if (r > most) { best = l; most = r; }
  }
  lift_ += (best - lift_) * share(dt, best > lift_ ? 0.03 : 0.4);
  const double free = space(at, lift_, world);
  // Come closer at once, move away gently.
  shown_ = free < shown_ ? free : shown_ + (free - shown_) * share(dt, 0.25);
  position_ = add(middle(at, up_), behind(forward_, up_, pitch_, lift_), shown_);
}

void View::eyes(const Vec3& at, const World& world) {
  const Vec3 reach = add(scale(up_, kEyeUp), forward_, kEyeAhead);
  const double l = len(reach);
  const Vec3 way = scale(reach, 1 / l);
  const auto wall = world.ray(at, way, l + kEyeMargin);
  // Beyond the web version: there only a wall straight ahead of the eyes counts, and in the bends of the nest one beside them came as near as 0.02.
  position_ = clearOf(world, add(at, way, wall ? std::max(0.0, wall->distance - kEyeMargin) : l));
  kept_ = sub(position_, add(at, reach));
}

Vec3 View::clearOf(const World& world, Vec3 p) {
  // In a corner it takes a few tries.
  constexpr double kNear = 0.05;
  constexpr int kTries = 6;
  for (int i = 0; i < kTries; i++) {
    const double room = world.room(p);
    if (room > 2 * kEyeMargin) break;
    // The slope of the room tells which way is out, and how much nearer a slope is than its height below.
    const auto along = [&](const Vec3& e) { return (world.room(add(p, e, kNear)) - world.room(add(p, e, -kNear))) / (2 * kNear); };
    const Vec3 out{along({1, 0, 0}), along({0, 1, 0}), along({0, 0, 1})};
    const double steep = std::max(1.0, len(out)), missing = kEyeMargin - room / steep;
    if (missing <= 1e-4) break;
    p = add(p, norm(out), missing);
  }
  return p;
}

/** How far a camera can stand behind the ant when it looks so much steeper. */
double View::space(const Vec3& at, double lift, const World& world) const {
  const auto hit = world.ray(middle(at, up_), behind(forward_, up_, pitch_, lift), kDistance + kMargin);
  return hit ? std::max(0.35, hit->distance - kMargin) : kDistance;
}

}  // namespace ant
