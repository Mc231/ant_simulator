#pragma once
#include "Api.h"
#include "World.h"

namespace ant {

/** Height of the body centre above the surface. */
inline constexpr double kStance = 0.155;
/** Above ground nobody gets farther than this from the entrance. */
inline constexpr double kEdge = 14;

/** An ant's body walking over any surface at any slope (`src/sim/locomotion.ts`, without blades of grass and solid bodies). The world must outlive it. */
class ANTCORE_API Locomotion {
public:
  Locomotion(const World& world, const Vec3& position, const Vec3& heading);

  /**
   * One step.
   * @param move wanted direction in the world; only its part along the surface counts
   * @param face where to look while walking; without it the ant walks head first
   */
  void step(const Vec3& move, double maxSpeed, const std::optional<Vec3>& face = std::nullopt);
  /** Puts the ant somewhere else. */
  void place(const Vec3& position, const Vec3& heading);

  const Vec3& position() const { return position_; }
  const Vec3& up() const { return up_; }
  const Vec3& heading() const { return heading_; }
  /** Direction of travel; the same as the heading unless the ant is told which way to face. */
  const Vec3& going() const { return going_; }
  double speed() const { return speed_; }
  bool falling() const { return falling_; }

private:
  void ramp(double goal);
  void walk(double d);
  void stride(double d);
  void follow(double d);
  /** Whether the straight way between two places, and its end, keep away from the ground. */
  bool clear(const Vec3& from, const Vec3& to) const;
  Vec3 settled(Vec3 p) const;
  void drop();
  void moveOnto(const Hit& hit, double d);
  void attach(const Vec3& position, const Vec3& normal);
  void tilt(const Vec3& normal, double share);
  /** Whether a place is above ground and beyond the edge. */
  bool beyond(const Vec3& p) const;
  /** The nearest place within the edge, at the same height. */
  Vec3 withinEdge(const Vec3& p) const;

  const World& world_;
  Vec3 position_, heading_, going_, up_ = kUp;
  double speed_ = 0, top_ = 1, fall_ = 0;
  int fallSteps_ = 0;
  bool falling_ = false;
  struct Hold { Vec3 position, up, heading; } safe_;
};

}  // namespace ant
