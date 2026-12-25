#include "Locomotion.h"

#include <algorithm>

#include "Clock.h"

namespace ant {
namespace {

constexpr double kTurn = 2 * kPi * kStep, kRamp = kStep / 0.15;
const double kSmooth = 1 - std::exp(-kStep / 0.1);
constexpr double kGravity = 981, kTerminal = 200;
constexpr int kFallSteps = 60;
/** Surfaces tilted more than this against the ant's own up count as walls, the rest as bumps to walk over. */
constexpr double kWall = 0.7;
/** A drop deeper than this is an edge to climb round, if there is one, and not a step down. */
constexpr double kStepDown = 0.35;
constexpr double kFootprint = 0.28;
/** Most by which the body rises or sinks in one step to keep its height. */
constexpr double kSettle = 0.12;
/** Room the body's centre keeps at least at the end of a stride, and on the way there. On careful ways, such as the recorded walks, the web version keeps as much, and there every step is the same as its. */
constexpr double kNear = 0.07, kCorner = 0.05;
/** Nearer to a surface than this nobody falls. */
constexpr double kReach = 0.5;
/** Length of the small steps, and way in which the body turns with the ground on them. */
constexpr double kPiece = 0.05, kBend = 0.3;
/** So far below the soil a place belongs to the nest, which reaches out beyond the edge. */
constexpr double kBelow = 1;

double upTo(double v, double most) { return clamp(v, -most, most); }

}  // namespace

Locomotion::Locomotion(const World& world, const Vec3& position, const Vec3& heading) : world_(world) { place(position, heading); }

void Locomotion::place(const Vec3& position, const Vec3& heading) {
  position_ = position;
  heading_ = going_ = heading;
  up_ = kUp;
  speed_ = 0;
  falling_ = false;
  safe_ = {position, kUp, heading};
}

void Locomotion::step(const Vec3& move, double maxSpeed, const std::optional<Vec3>& face) {
  const Vec3 want = flatten(move, up_), look = face ? flatten(*face, up_) : want;
  const bool moving = len(want) > 1e-6;
  if (moving) top_ = maxSpeed;
  if (len(look) > 1e-6) heading_ = rotate(heading_, up_, upTo(angleTo(heading_, look, up_), face ? kTurn * 3 : kTurn));
  if (!face) going_ = heading_;
  else if (moving) going_ = norm(want);
  ramp(moving ? maxSpeed : 0);
  if (falling_) drop();
  else walk(speed_ * kStep);
}

void Locomotion::ramp(double goal) {
  const double change = top_ * kRamp;
  speed_ = goal > speed_ ? std::min(goal, speed_ + change) : std::max(goal, speed_ - change);
}

bool Locomotion::beyond(const Vec3& p) const { return std::hypot(p.x, p.z) > kEdge && p.y > world_.terrain(p.x, p.z) - kBelow; }

Vec3 Locomotion::withinEdge(const Vec3& p) const {
  if (!beyond(p)) return p;
  // A hair less, so that rounding never lets anybody out.
  const double k = kEdge * (1 - 1e-12) / std::hypot(p.x, p.z);
  return {p.x * k, p.y, p.z * k};
}

/**
 * One step along the surface.
 * Beyond the web version: its stride is straight along the ant's own up, which follows the ground 0.1 s late. In the bends of the nest a running ant is
 * as much as 60 degrees behind, its stride ends deep in the soil, and the body rises too little to come out again. Such a step is taken in small ones.
 */
void Locomotion::walk(double d) {
  const Vec3 position = position_, up = up_, heading = heading_, going = going_;
  stride(d);
  if (falling_ ? std::abs(world_.room(position)) > kReach : clear(position, position_)) return;
  falling_ = false;
  position_ = position;
  up_ = up;
  heading_ = heading;
  going_ = going;
  follow(d);
}

bool Locomotion::clear(const Vec3& from, const Vec3& to) const {
  for (const double k : {0.25, 0.5, 0.75}) if (world_.room(lerp(from, to, k)) < kCorner) return false;
  const double room = world_.room(to);
  return room > 3 * kStance || room >= kNear * std::max(1.0, len(world_.slope(to)));
}

/** The place at the height of the body over the nearest surface. */
Vec3 Locomotion::settled(Vec3 p) const {
  for (int i = 0; i < 3; i++) {
    const Vec3 out = world_.slope(p);
    p = add(p, norm(out), clamp(kStance - world_.room(p) / std::max(1.0, len(out)), -kSettle, kSettle));
  }
  return p;
}

/** Keeps to the surface in small steps, and turns with it by the way it goes, not by time. */
void Locomotion::follow(double d) {
  const int n = std::max(1, static_cast<int>(std::ceil(d / kPiece)));
  const Vec3 from = position_;
  for (int i = 0; i < n; i++) {
    const Vec3 p = withinEdge(towards(from, settled(withinEdge(add(position_, going_, d / n))), d + kSettle));
    // The body is drawn on the straight way from step to step: not through a corner.
    if (i > 0 && !clear(from, p)) break;
    position_ = p;
    tilt(norm(world_.slope(p)), std::max(kSmooth / n, 1 - std::exp(-d / n / kBend)));
  }
  safe_ = {position_, up_, heading_};
}

/** The stride of the web version. */
void Locomotion::stride(double d) {
  const Vec3 p = position_, up = up_, h = going_, down = scale(up, -1);
  const auto wall = d > 0 ? world_.ray(p, h, 0.5) : std::nullopt;
  if (wall && dot(wall->normal, up) < kWall && !beyond(wall->point)) { moveOnto(*wall, d); return; }

  // At the edge only the part of the way along it is left.
  const Vec3 ahead = withinEdge(add(p, h, d));
  const auto floor = world_.ray(ahead, down, 1);
  const bool deep = !floor || floor->distance > kStance + kStepDown;
  const auto edge = deep ? world_.ray(add(add(p, h, 0.5), up, -0.5), scale(h, -1), 1) : std::nullopt;
  if (edge) { moveOnto(*edge, d); return; }
  if (!floor) {
    falling_ = true;
    fall_ = 0;
    fallSteps_ = 0;
    return;
  }

  // Average over the footprint, so that the body follows the slope and not single crumbs.
  Vec3 normal = floor->normal;
  double depth = floor->distance;
  int n = 1;
  const Vec3 side = rotate(h, up, kPi / 2);
  for (const Vec3& to : {h, scale(h, -1), side, scale(side, -1)}) {
    const auto f = world_.ray(add(ahead, to, kFootprint), down, 1);
    if (!f || dot(f->normal, floor->normal) < 0.3 || std::abs(f->distance - floor->distance) > kStepDown) continue;
    normal = add(normal, f->normal);
    depth += f->distance;
    n++;
  }
  // Never sink into a bump right under the body.
  const double height = std::min(depth / n, floor->distance + 0.06) - kStance;
  attach(add(ahead, up, -upTo(height, kSettle)), norm(normal));
}

/** Moves onto a surface that meets the present one at an angle. */
void Locomotion::moveOnto(const Hit& hit, double d) { attach(towards(position_, add(hit.point, hit.normal, kStance), std::max(d, 0.04)), hit.normal); }

void Locomotion::attach(const Vec3& position, const Vec3& normal) {
  position_ = withinEdge(position);
  tilt(normal, kSmooth);
  safe_ = {position_, up_, heading_};
}

/** Turns the ant's own up towards a normal and takes the heading along. */
void Locomotion::tilt(const Vec3& normal, double share) {
  // Exactly opposite directions have no shortest way: go round over the head.
  const Vec3 target = dot(up_, normal) < -0.999 ? lerp(normal, heading_, 0.1) : normal, up = norm(lerp(up_, target, share));
  heading_ = norm(flatten(carry(heading_, up_, up), up));
  going_ = norm(flatten(carry(going_, up_, up), up));
  up_ = up;
}

void Locomotion::drop() {
  fall_ = std::min(kTerminal, fall_ + kGravity * kStep);
  fallSteps_++;
  const double d = fall_ * kStep;
  const Vec3 down = scale(kUp, -1);
  if (const auto hit = world_.ray(position_, down, d + kStance)) {
    falling_ = false;
    attach(add(hit->point, hit->normal, kStance), hit->normal);
    return;
  }
  position_ = add(position_, down, d);
  tilt(kUp, kSmooth);
  if (fallSteps_ < kFallSteps && world_.depth(position_) <= 0.3) return;
  // Nothing below: back to the last hold.
  position_ = safe_.position;
  up_ = safe_.up;
  heading_ = going_ = safe_.heading;
  falling_ = false;
  speed_ = 0;
}

}  // namespace ant
