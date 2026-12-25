#include <algorithm>
#include <cmath>

#include "Check.h"
#include "Scene.h"

using namespace ant;

namespace {

/** A step of a recorded walk, as the body was after it. */
Frame bodyAt(const test::Json& row) { return {test::vecAt(row, 6), test::vecAt(row, 9), test::vecAt(row, 12), test::vecAt(row, 15), row[18].number}; }

}  // namespace

/** X3: feet, knees and ankles on the recorded tour at three rates of pictures. */
void test::gait(const Data& data) {
  const Rig rig = rigOf(data.rig);
  const Scene scene(data.ground);
  const Json& steps = data.walks["walks"][0]["steps"];
  for (const Json& kept : data.walks["gait"].list) {
    const int rate = static_cast<int>(kept["rate"].number);
    const std::string name = std::to_string(rate) + " pictures a second: ";
    Gait gait(rig.home, blend(bodyAt(steps[0]), bodyAt(steps[0]), 0), std::cref(scene.plant()));
    double foot = 0, knee = 0, ankle = 0, slide = 0, high = 0, gap = 0, most = 0;
    bool lifted = true;
    int turns = 0, last = -1, wrongTurns = 0, bends = 0;
    std::size_t row = 0;
    for (int n = 1; n < 20 * rate; n++) {
      const double step = n * 30.0 / rate;
      const auto k = static_cast<std::size_t>(std::floor(step + 1e-9));
      const Frame f = blend(bodyAt(steps[k]), bodyAt(steps[k + 1]), std::max(0.0, step - static_cast<double>(k)));
      const PerLeg<Vec3> before = gait.feet();
      const PerLeg<bool> was = gait.lifted();
      gait.update(1.0 / rate, f, steps[k + 1][19].number > 0);

      int up[2] = {0, 0};
      for (std::size_t l = 0; l < kLegs; l++) {
        const Vec3 at = gait.feet()[l];
        if (gait.lifted()[l]) { up[kTripod[l]]++; continue; }
        if (!was[l]) slide = std::max(slide, len(sub(at, before[l])));
        // A foot stands on the exact ground, on the wall of the nest, or at the rim between them on the soft one.
        const double off = std::min({std::abs(at.y - data.ground.exact.at(at.x, at.z)), std::abs(scene.nest().distance(at)), std::abs(scene.world().room(at))});
        high = std::max(high, off);
      }
      // A whole tripod in the air means that the other one carries, and the two take turns.
      for (const int g : {0, 1}) if (up[g] == 3 && up[1 - g] == 0 && g != last) { turns++; last = g; }
      if (up[0] == 3 && up[1] == 3) (std::hypot(f.position.x, f.position.z) > 2 ? wrongTurns : bends)++;
      most = std::max(most, static_cast<double>(up[0] + up[1]));

      if (row >= kept["rows"].size() || static_cast<int>(kept["rows"][row][0].number) != n) continue;
      const Json& r = kept["rows"][row++];
      const Pose pose = poseOf(rig, static_cast<double>(n) / rate, f, gait.feet());
      for (std::size_t l = 0; l < kLegs; l++) {
        lifted = lifted && ((static_cast<int>(r[1].number) >> l & 1) == 1) == gait.lifted()[l];
        foot = std::max(foot, len(sub(gait.feet()[l], vecAt(r, 2 + l * 3))));
        knee = std::max(knee, len(sub(outOf(pose.root, pose.legs[l].tibia.at), vecAt(r, 20 + l * 3))));
        const Pose::LegPose& leg = pose.legs[l];
        gap = std::max(gap, len(sub(leg.tarsus.at, leg.femur.at)) - rig.legs[l].femur - rig.legs[l].tibia);
        ankle = std::max(ankle, len(sub(outOf(pose.root, pose.legs[l].tarsus.at), vecAt(r, 38 + l * 3))));
      }
    }
    expect(row == kept["rows"].size() && row > 200, name + "every recorded picture was looked at");
    expect(lifted, name + "the same feet in the air as recorded");
    expect(wrongTurns == 0 && turns > 60, name + "the tripods take turns, and on the open ground they are never both in the air");
    // Where a sharp bend stretches feet take an extra step of their own, as in the web version.
    expect(bends <= 20 * rate / 200, name + "both tripods in the air only for a moment, at the entrance or in the nest");
    std::printf("  %s%d changes of the tripod, at most %.0f feet in the air, all six in %d pictures at the entrance or in the nest\n", name.c_str(), turns, most, bends);
    atMost(foot, 0.01, name + "feet off the recorded ones");
    atMost(knee, 0.01, name + "knees");
    atMost(ankle, 0.01, name + "ankles");
    atMost(slide, 1e-9, name + "way of a foot while it carries");
    atMost(high, 0.03, name + "standing foot off the surface");
    atMost(gap, 0.05, name + "gap at the ankle of a leg that is too short");
  }

  // Where single feet stand, and the whole body with head, antennae and eyes.
  double plant = 0, root = 0, axes = 0, joints = 0;
  for (const Json& r : data.walks["plants"].list) {
    Frame f;
    f.position = vecAt(r, 0);
    f.up = vecAt(r, 3);
    plant = std::max(plant, len(sub(scene.plant()(vecAt(r, 6), f), vecAt(r, 9))));
  }
  for (const Json& r : data.walks["poses"].list) {
    const Frame f{vecAt(r, 2), vecAt(r, 5), vecAt(r, 8), vecAt(r, 8), r[1].number};
    PerLeg<Vec3> feet;
    for (std::size_t l = 0; l < kLegs; l++) feet[l] = vecAt(r, 11 + l * 3);
    Pose p = poseOf(rig, r[0].number, f, feet);
    if (r[29].number > 0) p.root = behindEyes(p.root, {vecAt(r, 30), sub(vecAt(r, 33), vecAt(r, 30)), vecAt(r, 36), vecAt(r, 39), vecAt(r, 42)});
    const Placement head = within(p.root, p.head);
    root = std::max({root, len(sub(p.root.at, vecAt(r, 45))), len(sub(head.at, vecAt(r, 54)))});
    axes = std::max({axes, len(sub(p.root.y, vecAt(r, 48))), len(sub(p.root.z, vecAt(r, 51))), len(sub(head.y, vecAt(r, 57))), len(sub(head.z, vecAt(r, 60)))});
    for (std::size_t s = 0; s < 2; s++) {
      const Vec3 tip = vecAt(r, 69 + s * 9), elbow = outOf(head, p.funiculus[s].at);
      const Placement whip = within(head, p.funiculus[s]);
      joints = std::max({joints, len(sub(outOf(head, p.scape[s].at), vecAt(r, 63 + s * 9))), len(sub(elbow, vecAt(r, 66 + s * 9))), len(sub(add(elbow, whip.z, -len(sub(tip, elbow))), tip))});
    }
    for (std::size_t l = 0; l < kLegs; l++) joints = std::max(joints, len(sub(outOf(p.root, p.legs[l].tibia.at), vecAt(r, 81 + l * 3))));
  }
  atMost(plant, 0.001, "single feet put down, off the recorded ones");
  atMost(root, 0.001, "places of body and head");
  atMost(axes, 0.001, "directions of body and head");
  atMost(joints, 0.001, "joints of antennae and legs");
}
