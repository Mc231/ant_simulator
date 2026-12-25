#pragma once
#include "Locomotion.h"

namespace ant {

/** Units per second (`src/game/session.ts`). Here running never tires. */
inline constexpr double kWalk = 5, kSprint = 9;

/** The player's body (`src/game/body.ts`): it walks, or runs, to where the view tells it. */
class Body {
public:
  Body(const World& world, const Vec3& position, const Vec3& heading) : walk_(world, position, heading) {}

  /** @param face where the player looks; in first person the body turns there. Without it the ant walks head first. */
  void step(const Vec3& move, bool run, const std::optional<Vec3>& face) { walk_.step(move, run ? kSprint : kWalk, face); }
  void place(const Vec3& position, const Vec3& heading) { walk_.place(position, heading); }
  const Locomotion& walk() const { return walk_; }

private:
  Locomotion walk_;
};

}  // namespace ant
