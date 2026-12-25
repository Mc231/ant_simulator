#pragma once
#include "AntPose.h"
#include "Scene.h"

namespace ant {

/** The walking ant as it is drawn: once per picture, since 30 steps would give a running foot two places in the air. Nothing in the rules depends on it. The scene must outlive it. */
class ANTCORE_API Walker {
public:
  Walker(const Scene& scene, const Rig& rig);

  /** @param dt seconds since the picture before, 0 while the game is on hold */
  const Pose& update(double dt, const DrawState& now);

  const Gait& gait() const { return gait_; }

private:
  Rig rig_;
  Gait gait_;
  double time_ = 0;
  Pose pose_;
};

}  // namespace ant
