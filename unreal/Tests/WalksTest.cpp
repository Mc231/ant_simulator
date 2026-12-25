#include <algorithm>
#include <cmath>

#include "Check.h"
#include "Scene.h"

using namespace ant;

namespace {

double degrees(const Vec3& a, const Vec3& b) { return std::atan2(len(cross(a, b)), dot(a, b)) * 180 / kPi; }

/** Nearest wall or soil round a place, looked for in many directions; 0 inside the ground. */
double toWall(const AirWorld& world, const Vec3& p, double most) {
  if (world.depth(p) > 0) return 0;
  double least = most;
  constexpr int kWays = 60;
  for (int i = 0; i < kWays; i++) {
    const double y = 1 - (2 * i + 1.0) / kWays, r = std::sqrt(1 - y * y), a = i * 2.399963229728653;
    if (const auto hit = world.ray(p, {r * std::cos(a), y, r * std::sin(a)}, least)) least = hit->distance;
  }
  return least;
}

/** Whether the web version itself kept the body's centre out of the ground from one step to the next, by the limits of `Locomotion::clear`. */
bool sound(const AirWorld& world, const Vec3& from, const Vec3& to) {
  for (const double k : {0.25, 0.5, 0.75}) if (world.room(lerp(from, to, k)) < 0.015) return false;
  return world.room(to) / std::max(1.0, len(world.slope(to))) >= 0.028;
}

}  // namespace

/**
 * X2: the recorded walks, step by step; X8: on them the eye stays out of every wall.
 * The web version sinks into the soil at sharp bends (B-24). From the first such step on, AntCore goes another way, and the same keys lead somewhere else:
 * the comparison ends there, and only the limits for soil and eye go on.
 */
void test::walks(const Data& data) {
  for (const Json& walk : data.walks["walks"].list) {
    const std::string name = walk["name"].text + ": ";
    Scene scene(data.ground);
    double early = 0, turned = 0, late = 0, soil = 0, eye = 1, between = 1;
    bool same = true, compared = true;
    std::size_t k = 0, equal = 0;
    Vec3 before = scene.body().position();
    for (const Json& row : walk["steps"].list) {
      scene.step({row[0].number, row[1].number, row[2].number > 0, row[3].number, row[4].number, row[5].number > 0});
      const Locomotion& b = scene.body();
      const Vec3 recorded = vecAt(row, 6);
      const double off = len(sub(b.position(), recorded));
      compared = compared && sound(scene.world(), before, recorded);
      before = recorded;
      if (compared) {
        equal++;
        late = std::max(late, off);
        same = same && scene.inside() == (row[20].number > 0) && b.falling() == (row[19].number > 0) && std::abs(b.speed() - row[18].number) < 1e-5;
      }
      if (k++ < 300) {
        early = std::max(early, off);
        turned = std::max({turned, degrees(b.up(), vecAt(row, 9)), degrees(b.heading(), vecAt(row, 12)), degrees(b.going(), vecAt(row, 15))});
      }
      soil = std::max(soil, scene.world().depth(b.position()));
      if (scene.view().mode() == ViewMode::First) {
        eye = std::min(eye, toWall(scene.world(), scene.view().position(), 0.2));
        for (const double a : {0.2, 0.4, 0.6, 0.8}) between = std::min(between, toWall(scene.world(), scene.draw(a, 0, 0).eye, 0.2));
      }
    }
    std::printf("  %s%zu of %zu steps compared, the rest is where the web version sank into a wall\n", name.c_str(), equal, k);
    expect(equal == k || equal > 320, name + "more than the first 10 s are compared");
    atMost(early, 0.02, name + "body off the recorded one within 10 s");
    atMost(turned, 1, name + "degrees off within 10 s");
    atMost(late, 0.1, name + "body off at any time that is compared");
    atMost(soil, 0.02, name + "body in soil");
    expect(same, name + "speed, falling and inside as recorded");
    atLeast(eye, 0.05, name + "eye from the nearest wall, in a step");
    atLeast(between, 0.05, name + "eye from the nearest wall, between steps");
  }
}
