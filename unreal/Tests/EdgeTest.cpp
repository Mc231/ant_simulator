#include <algorithm>
#include <cmath>

#include "Check.h"
#include "Scene.h"

using namespace ant;

namespace {

double away(const Vec3& p) { return std::hypot(p.x, p.z); }
Vec3 onCircle(double angle) { return {std::cos(angle), 0, std::sin(angle)}; }

}  // namespace

/** X2b: above ground never beyond 14, along the edge instead of stuck at it; below ground there is none. */
void test::edge(const Data& data) {
  Scene scene(data.ground);
  const AirWorld& world = scene.world();
  const auto stand = [&](const Vec3& p) { return Vec3{p.x, world.terrain(p.x, p.z) + kStance, p.z}; };
  double far = 0, soil = 0, lost = 0, reached = kEdge, slowest = 1, fastest = 0, off = 0;
  const auto look = [&] {
    const Vec3 p = scene.body().position();
    far = std::max(far, away(p));
    soil = std::max(soil, world.depth(p));
    lost = std::max(lost, std::abs(world.room(p) - kStance));
  };

  constexpr int kWays = 48;
  for (int w = 0; w < kWays; w++) {
    const double a = 2 * kPi * w / kWays;
    const bool run = w % 2 == 1;
    // Straight out: it comes to the edge and no farther.
    scene.place(stand(scale(onCircle(a), 11)), onCircle(a));
    for (int i = 0; i < 90; i++) { scene.step({.ahead = 1, .run = run}); look(); }
    reached = std::min(reached, away(scene.body().position()));
    // At 45 degrees to the edge: 71% of the speed is left along it.
    const double b = a + kPi / 4;
    scene.place(stand(scale(onCircle(a), 13.8)), onCircle(b));
    double before = 0, way = 0;
    for (int i = 0; i < 30; i++) {
      // The view goes round with the edge, so that the angle to it stays the same.
      const Vec3 p = scene.body().position();
      const double now = std::atan2(p.z, p.x), turned = i ? std::remainder(now - before, 2 * kPi) : 0;
      before = now;
      scene.step({.ahead = 1, .run = run, .turn = turned});
      look();
      if (i > 10) { way += len(sub(scene.body().position(), p)); }
    }
    const double part = way / 19 / kStep / (run ? kSprint : kWalk);
    slowest = std::min(slowest, part);
    fastest = std::max(fastest, part);
    off = std::max(off, kEdge - away(scene.body().position()));
  }

  // A minute of wild running with a bias to the outside.
  scene.place(stand({12, 0, 0}), {1, 0, 0});
  for (int i = 0; i < 1800; i++) {
    const double wave = std::sin(i * 0.05) + std::sin(i * 0.013);
    scene.step({.right = wave > 1 ? 1.0 : 0.0, .ahead = 1, .run = i % 90 > 30, .turn = 0.05 * wave});
    if (!scene.inside()) look();
  }
  std::printf("  farthest from the entrance: %.12f\n", far);
  expect(far <= kEdge, "never farther than 14 from the entrance");
  atLeast(reached, 13.99, "whoever walks out comes to");
  atMost(soil, 0.02, "body in soil at the edge");
  atMost(lost, 0.12, "height over the soil at the edge, off its usual one");
  atLeast(slowest, 0.6, "share of the speed that is left along the edge at 45 degrees");
  atMost(fastest, 0.85, "and at most");
  atMost(off, 0.05, "it stays at the edge while it slides");

  // Down the entrance from every side without a hold, and below ground beyond the circle.
  const Tunnel& way = scene.nest().tunnels()[0];
  int slowestWay = 0;
  for (int w = 0; w < 24; w++) {
    const Vec3 out = onCircle(2 * kPi * w / 24);
    // The tunnel is slanted: on the height of the ground its middle is not at the entrance itself.
    scene.place(stand(add(way.points[3], out, 2.5)), scale(out, -1));
    int n = 0;
    while (!scene.inside() && n < 200) { scene.step({.ahead = 1}); n++; }
    slowestWay = std::max(slowestWay, n);
  }
  atMost(slowestWay, 25, "steps from 2.5 beside the opening until it is inside, from any side");
  const Room& room = *scene.nest().room("N");
  const Vec3 out = norm({room.at.x, 0, room.at.z});
  scene.place(room.at, out);
  double deepest = 0;
  for (int i = 0; i < 40; i++) { scene.step({.ahead = 1}); deepest = std::max(deepest, away(scene.body().position())); }
  atLeast(deepest, 15, "in room N it comes farther than the edge");
}
