#include "Gait.h"

#include <algorithm>
#include <utility>

namespace ant {
namespace {

constexpr double kLift = 0.13, kSettleRate = 3, kRestep = 0.12, kLost = 1.2;
/** A standing foot stretched further than this takes an extra quick step of its own. */
constexpr double kStrain = 0.12, kHopSeconds = 0.07;

double ease(double t) { return t * t * (3 - 2 * t); }
int halfOf(double phase) { return static_cast<int>(std::floor(phase * 2)); }

}  // namespace

double stride(double speed) { return 0.26 + 0.02 * speed; }
double stepRate(double speed) { return speed > 0.05 ? std::max(1.5, speed / (2 * stride(speed))) : 0; }

Gait::Gait(const PerLeg<Vec3>& home, const Frame& frame, PlantFoot plant) : home_(home), plant_(std::move(plant)), lastHeading_(frame.heading) {
  for (int l = 0; l < kLegs; l++) feet_[l] = from_[l] = plant_(rest(l, frame), frame);
}

Vec3 Gait::rest(int leg, const Frame& f, double ahead) const {
  const Vec3 h = home_[leg];
  return add(add(add(add(f.position, cross(f.heading, f.up), h.x), f.up, h.y), f.heading, h.z), f.going, ahead);
}

/** Where a foot in the air will come down: half a stride ahead of its resting place. */
Vec3 Gait::target(int leg, const Frame& f) const { return plant_(rest(leg, f, f.speed > 0.05 ? stride(f.speed) / 2 : 0), f); }

/** How far a foot is from its resting place, along the surface. */
double Gait::off(int leg, const Frame& f) const { return len(flatten(sub(feet_[leg], rest(leg, f)), f.up)); }

void Gait::update(double dt, const Frame& f, bool falling) {
  const bool lost = std::any_of(feet_.begin(), feet_.end(), [&](const Vec3& foot) { return len(sub(foot, f.position)) > kLost; });
  if (falling || lost) {
    // In the air, or put somewhere else: the legs hang where they would stand.
    for (int l = 0; l < kLegs; l++) {
      feet_[l] = from_[l] = falling ? rest(l, f) : plant_(rest(l, f), f);
      lifted_[l] = falling;
      hop_[l] = 0;
    }
    lastHeading_ = f.heading;
    phase_ = 0;
    resting_ = true;
    return;
  }
  // Turning on the spot moves the feet too, about half a unit from the centre.
  const double spin = dt > 0 ? len(sub(f.heading, lastHeading_)) / dt * 0.3 : 0, effort = std::max(f.speed, spin);
  lastHeading_ = f.heading;
  relieve(dt, f);
  double rate = stepRate(effort);
  if (rate == 0) {
    if (resting_) {
      int far = 0;
      while (far < kLegs && off(far, f) <= kRestep) far++;
      if (far == kLegs) return;
      phase_ = kTripod[far] / 2.0;
    }
    rate = kSettleRate;
  }
  const int begin = halfOf(phase_);
  if (resting_) {
    take(begin);
    resting_ = false;
    starting_ = true;
  }
  phase_ += rate * dt * (starting_ ? 2 : 1);
  const int now = halfOf(phase_);
  if (now != begin) {
    land(begin, f);
    starting_ = false;
    phase_ = std::fmod(phase_, 1);
    if (stepRate(effort) == 0) {
      phase_ = (now % 2) / 2.0;
      resting_ = true;
      return;
    }
    take(now % 2);
  }
  const double t = std::fmod(phase_ * 2, 1);
  const int group = halfOf(phase_);
  for (int l = 0; l < kLegs; l++) if (kTripod[l] == group) feet_[l] = add(lerp(from_[l], target(l, f), ease(t)), f.up, kLift * std::sin(kPi * t));
}

/** Extra steps for standing feet that sharp turns and corners have pulled out of place. */
void Gait::relieve(double dt, const Frame& f) {
  for (int l = 0; l < kLegs; l++) {
    if (hop_[l] == 0) {
      if (lifted_[l] || off(l, f) <= stride(f.speed) / 2 + kStrain) continue;
      from_[l] = feet_[l];
      lifted_[l] = true;
    }
    hop_[l] = std::min(1.0, hop_[l] + dt / kHopSeconds);
    const double t = hop_[l];
    const Vec3 to = target(l, f);
    if (t < 1) {
      feet_[l] = add(lerp(from_[l], to, ease(t)), f.up, kLift * 0.7 * std::sin(kPi * t));
    } else {
      hop_[l] = 0;
      feet_[l] = to;
      lifted_[l] = false;
    }
  }
}

void Gait::take(int group) {
  for (int l = 0; l < kLegs; l++) if (kTripod[l] == group) {
    from_[l] = feet_[l];
    lifted_[l] = true;
    hop_[l] = 0;
  }
}

void Gait::land(int group, const Frame& f) {
  for (int l = 0; l < kLegs; l++) if (kTripod[l] == group) {
    feet_[l] = target(l, f);
    lifted_[l] = false;
  }
}

Sweep sweep(double time, int side) {
  const double w = time * 2.6 + side * 0.9;
  return {0.65 * std::sin(w * 1.3) + 0.35 * std::sin(w * 3.1), 0.6 * std::sin(w * 1.7) + 0.4 * std::cos(w * 2.9)};
}

}  // namespace ant
