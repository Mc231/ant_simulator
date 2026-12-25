#pragma once
#include "Api.h"
#include "World.h"

namespace ant {

enum class ViewMode { First, Third };
/** A pixel of the mouse in radians, as in the web version at its normal setting. */
inline constexpr double kRadiansPerPixel = 0.0025;

/** Follows the ant in the ant's own frame, so that "ahead" also makes sense on a wall or upside down (`src/game/camera.ts`, without the automatic part). */
class ANTCORE_API View {
public:
  /** Looks along the heading of an ant, in first person. */
  void begin(const Vec3& heading, const Vec3& antUp);
  /** @param turn to the right, @param tilt down, both in radians */
  void look(double turn, double tilt);
  void switchMode();
  /** Keys as a direction on the ant's surface; length 0 or 1. */
  Vec3 direction(double right, double ahead, const Vec3& antUp) const;
  void update(double dt, const Vec3& at, const Vec3& antUp, const World& world);

  ViewMode mode() const { return mode_; }
  /** Upright angle in degrees. */
  double fov() const { return mode_ == ViewMode::First ? 68 : 35; }
  /** Positive looks down. */
  double pitch() const { return pitch_; }
  const Vec3& up() const { return up_; }
  /** Where it looks, flattened onto the surface. */
  const Vec3& forward() const { return forward_; }
  /** Place of the eye. */
  const Vec3& position() const { return position_; }
  /** How far a wall keeps the ant's eyes from their place on its head. */
  const Vec3& kept() const { return kept_; }
  /** From behind: how far away it is now, and how much steeper it looks because a wall is behind the ant. */
  double shown() const { return shown_; }
  double lift() const { return lift_; }

  /** Direction of a look through the ant's eyes. */
  static Vec3 through(const Vec3& forward, const Vec3& up, double pitch);
  /** Direction from the ant to a camera behind it. */
  static Vec3 behind(const Vec3& forward, const Vec3& up, double pitch, double lift);
  /** The place on the ant that a camera behind it looks at. */
  static Vec3 middle(const Vec3& at, const Vec3& up) { return add(at, up, 0.12); }

  /** Moves the place of an eye away from every wall that is too near, also out of one. */
  static Vec3 clearOf(const World& world, Vec3 p);

private:
  void eyes(const Vec3& at, const World& world);
  double space(const Vec3& at, double lift, const World& world) const;

  ViewMode mode_ = ViewMode::First;
  double pitch_ = 0, shown_ = 0, lift_ = 0;
  Vec3 up_ = kUp, forward_{0, 0, -1}, position_, kept_;
};

}  // namespace ant
