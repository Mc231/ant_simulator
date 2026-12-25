#include "Walker.h"

namespace ant {

Walker::Walker(const Scene& scene, const Rig& rig) : rig_(rig), gait_(rig.home, scene.draw(1, 0, 0).body, std::cref(scene.plant())) {}

const Pose& Walker::update(double dt, const DrawState& now) {
  time_ += dt;
  gait_.update(dt, now.body, now.falling);
  pose_ = poseOf(rig_, time_, now.body, gait_.feet());
  if (now.mode == ViewMode::First) pose_.root = behindEyes(pose_.root, {now.eye, now.look, now.up, now.forward, now.kept});
  return pose_;
}

}  // namespace ant
