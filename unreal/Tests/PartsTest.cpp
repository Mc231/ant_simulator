#include <algorithm>
#include <cmath>
#include <cstring>
#include <limits>
#include <vector>

#include "Check.h"
#include "Walker.h"

using namespace ant;

namespace {

/** Solid boxes, hit from outside only, as in `src/sim/fixtures.ts`. */
struct Box { Vec3 min, max; };
class Boxes final : public World {
public:
  explicit Boxes(std::vector<Box> boxes) : boxes_(std::move(boxes)) {}
  double terrain(double, double) const override { return 0; }
  double room(const Vec3& p) const override {
    double least = 1e9;
    for (const Box& b : boxes_) {
      const Vec3 q{std::max(b.min.x - p.x, p.x - b.max.x), std::max(b.min.y - p.y, p.y - b.max.y), std::max(b.min.z - p.z, p.z - b.max.z)};
      least = std::min(least, len({std::max(q.x, 0.0), std::max(q.y, 0.0), std::max(q.z, 0.0)}) + std::min(std::max({q.x, q.y, q.z}), 0.0));
    }
    return least;
  }
  std::optional<Hit> ray(const Vec3& o, const Vec3& d, double most) const override {
    std::optional<Hit> best;
    for (const Box& b : boxes_) {
      double near = -std::numeric_limits<double>::infinity(), far = -near;
      Vec3 normal;
      for (double Vec3::* k : {&Vec3::x, &Vec3::y, &Vec3::z}) {
        if (std::abs(d.*k) < 1e-12) { if (o.*k < b.min.*k || o.*k > b.max.*k) near = std::numeric_limits<double>::infinity(); continue; }
        const double a = (b.min.*k - o.*k) / d.*k, c = (b.max.*k - o.*k) / d.*k;
        if (std::min(a, c) > near) { near = std::min(a, c); normal = {}; normal.*k = d.*k > 0 ? -1 : 1; }
        far = std::min(far, std::max(a, c));
      }
      if (near < 0 || near > far || near > (best ? best->distance : most)) continue;
      best = Hit{add(o, d, near), normal, near};
    }
    return best;
  }

private:
  std::vector<Box> boxes_;
};

const Box kFloor{{-200, -10, -200}, {200, 0, 200}};
const Vec3 kX{1, 0, 0}, kStill{};
bool near(double a, double b, double by = 0.01) { return std::abs(a - b) <= by; }

void vectors() {
  using test::expect;
  expect(near(rotate(kX, kUp, kPi / 2).z, -1), "a turn about up is counter-clockwise");
  expect(carry(kX, kUp, kUp) == kX && near(carry({0, 1, 0}, kUp, kX).x, 1), "a direction is carried along with up");
  expect(towards({}, kX, 2) == kX && near(towards({}, kX, 0.25).x, 0.25), "towards a place, but not beyond it");
  expect(norm({}) == Vec3{} && near(len(norm({3, 4, 0})), 1), "nothing has no direction");
  expect(near(angleTo(kX, {0, 0, -1}, kUp), kPi / 2), "angles are counter-clockwise");
}

void files(const test::Data& data) {
  using test::expect;
  // Two by two knots: 0 and 1 above, 2 and 3 below.
  std::vector<std::uint8_t> b(48 + 16);
  const auto put = [&](std::size_t at, auto v) { std::memcpy(b.data() + at, &v, sizeof v); };
  std::memcpy(b.data(), "ANTH", 4);
  put(4, std::uint32_t{1}); put(8, std::uint32_t{2}); put(12, std::uint32_t{2});
  put(16, -1.0); put(24, -1.0); put(32, 2.0); put(40, 0.5);
  for (std::size_t i = 0; i < 4; i++) put(48 + i * 4, static_cast<float>(i));
  const auto read = [&](std::size_t size) { return HeightTable::read(b.data(), size); };
  const auto t = read(b.size());
  expect(t && t->entrance() == 0.5 && near(t->at(0, 0), 1.5) && near(t->at(1, -1), 1) && near(t->at(9, 9), 3) && near(t->at(-9, -9), 0), "a table is read; beyond it the border goes on");
  expect(!read(20) && !read(b.size() - 1), "a file that is cut off is refused");
  const auto refused = [&](std::size_t at, auto v) { const auto kept = b; put(at, v); const bool r = !read(b.size()); b = kept; return r; };
  expect(refused(0, 'X') && refused(4, std::uint32_t{2}) && refused(8, std::uint32_t{1}) && refused(12, std::uint32_t{1}) && refused(8, ~std::uint32_t{0}) && refused(12, ~std::uint32_t{0}) && refused(32, 0.0), "a file of another kind is refused");
  expect(data.ground.soft.entrance() == data.ground.exact.entrance(), "both tables know the same entrance");
}

void world(const test::Data& data) {
  using test::expect;
  const Nest nest(data.ground.soft.entrance());
  const AirWorld air(data.ground.soft, nest);
  const Vec3 down{0, -1, 0}, s = nest.room("S")->at;
  expect(nest.rooms().size() == 8 && nest.tunnels().size() == 9 && nest.room("E") == nullptr, "eight rooms, nine tunnels; the opening is no room");
  const auto west = air.ray(s, {-1, 0, 0}, 9);
  expect(west && west->normal.x > 0.95 && !air.ray(s, {-1, 0, 0}, 2), "walls are found from the middle of a room");
  const double soil = data.ground.soft.at(19, 3);
  expect(near(air.ray({19, 5, 3}, down, 20)->point.y, soil), "soil is found from above");
  expect(near(air.depth({19, soil - 2, 3}), 2) && air.depth(s) == 0 && near(air.room({19, soil + 0.5, 3}), 0.5), "how deep a place is in the ground");
  const Vec3 in{19, soil - 0.1, 3};
  expect(air.ray(in, down, 1)->distance == 0 && !air.ray(in, kUp, 1) && !air.ray(add(in, down), down, 1), "from just inside the ground only a look into it finds the surface");
  expect(isInside(0.7, false) && isInside(0.6, true) && !isInside(0.6, false) && !isInside(0.5, true), "inside keeps its value between two limits");
  // Nothing to stand on: the foot stays where it is wanted. Beside the body, on the soil.
  const Plant plant(air, data.ground.exact, nest);
  Frame f{{0, 6, -6}, kUp, kX, kX, 0};
  const Vec3 want{0, 5.8, -6};
  expect(plant(want, f) == want, "a foot over nothing hangs");
  f.position = {15, data.ground.soft.at(15, 12) + kStance, 12};
  const Vec3 foot = plant({15, f.position.y - kStance, 12.2}, f);
  expect(near(foot.z, 12.2, 0.05) && near(foot.y, data.ground.exact.at(foot.x, foot.z) + 0.004, 1e-6), "beyond the nest a foot stands on the exact ground");
  // Where the two grounds are far apart, as at a step of the scans, the foot stays on the soft one.
  std::vector<std::uint8_t> bytes(48 + 16);
  const auto put = [&](std::size_t at, auto v) { std::memcpy(bytes.data() + at, &v, sizeof v); };
  std::memcpy(bytes.data(), "ANTH", 4);
  put(4, std::uint32_t{1}); put(8, std::uint32_t{2}); put(12, std::uint32_t{2}); put(32, 1.0);
  for (std::size_t i = 0; i < 4; i++) put(48 + i * 4, 50.0f);
  const auto high = HeightTable::read(bytes.data(), bytes.size());
  const Vec3 low = Plant(air, *high, nest)({15, f.position.y - kStance, 12.2}, f);
  expect(near(low.y, data.ground.soft.at(low.x, low.z) + 0.004, 0.002), "a foot stays on the soft ground where the exact one is out of reach");
}

void walking() {
  using test::expect;
  const auto run = [](Locomotion& l, int n, const Vec3& move, double speed = kWalk) { for (int i = 0; i < n; i++) l.step(move, speed); };
  const Boxes flat({kFloor});
  Locomotion a(flat, {0, kStance, 0}, kX);
  run(a, 5, kX);
  expect(near(a.speed(), 5, 1e-9), "walks at full speed after 0.15 s");
  run(a, 5, kStill);
  expect(a.speed() == 0 && near(a.position().y, kStance, 1e-9), "and stands again after as long");
  run(a, 7, {-1, 0, 0.001});
  expect(near(std::acos(a.heading().x) * 180 / kPi, 84, 1), "turns 360 degrees a second");
  for (int i = 0; i < 30; i++) a.step({0, 0, 1}, kWalk, kX);
  expect(near(a.heading().x, 1) && near(a.going().z, 1), "goes sideways while it faces the view");

  const Boxes walls({kFloor, {{3, 0, -20}, {9, 6, 20}}});
  Locomotion c(walls, {0, kStance, 0}, kX);
  bool climbed = false, fell = false;
  for (int i = 0; i < 75; i++) { c.step(c.heading(), kWalk); climbed = climbed || c.up().x < -0.99; fell = fell || c.falling(); }
  expect(climbed && !fell && c.up().y > 0.99 && c.position().y > 6, "goes up a wall and over its top edge");

  const Boxes slab({{{-3, 10, -20}, {3, 11, 20}}});
  Locomotion d(slab, {0, 11 + kStance, 0}, kX);
  bool under = false;
  for (int i = 0; i < 200; i++) { d.step(d.heading(), kWalk); under = under || d.up().y < -0.95; fell = fell || d.falling(); }
  expect(under && !fell, "goes round a slab and hangs under it");

  Locomotion e(flat, {0, 8, 0}, kX);
  run(e, 1, kStill);
  const bool falls = e.falling();
  run(e, 10, kStill);
  expect(falls && !e.falling() && near(e.position().y, kStance), "falls onto what is below");
  const Boxes nothing({{{0, -900, 0}, {1, -899, 1}}});
  Locomotion g(nothing, {5, 6, 0}, kX);
  run(g, 30, kStill);
  const bool still = g.falling();
  run(g, 31, kStill);
  expect(still && !g.falling() && near(g.position().y, 6), "comes back to its last hold after 2 s in the air");
  // A surface seen from outside only: somebody inside it falls through, and is brought back.
  Locomotion h(flat, {0, -3, 0}, kX);
  run(h, 2, kStill);
  expect(!h.falling() && near(h.position().y, -3), "comes back when it falls through the ground");

  // The edge ends where a steep wall stands beyond it, or a cliff.
  const Boxes rim({kFloor, {{14.1, 0, -20}, {20, 6, 20}}});
  Locomotion k(rim, {13, kStance, 0}, kX);
  run(k, 60, kX);
  expect(near(k.position().x, kEdge, 1e-6) && k.up().y > 0.99, "a wall beyond the edge is not climbed");
}

void seeing() {
  using test::expect;
  const Vec3 at{0, kStance, 0};
  const auto settle = [&](View& v, const World& w, const Vec3& up = kUp) { for (int i = 0; i < 240; i++) v.update(1.0 / 60, at, up, w); };
  const Boxes flat({kFloor}), empty({});
  View v;
  v.begin({0, 0, -1}, kUp);
  settle(v, flat);
  expect(near(v.position().y, 0.285) && near(v.position().z, -0.2) && v.fov() == 68, "sees through the eyes of the ant, just above its head");
  v.look(kPi / 2, -9);
  expect(near(v.direction(0, 1, kUp).x, 1) && near(v.direction(1, 0, kUp).z, 1) && v.direction(0, 0, kUp) == Vec3{} && v.pitch() == -1.2, "turns to the right; keys mean directions of the view");
  v.look(0, 9);
  expect(v.pitch() == 1.35, "looks down no farther than nearly straight");
  v.switchMode();
  expect(v.mode() == ViewMode::Third && v.fov() == 35 && near(v.pitch(), 0.36), "changes to the view from behind");
  settle(v, flat);
  expect(near(len(sub(v.position(), View::middle(at, kUp))), 3.5), "stands 3.5 behind the ant");
  v.look(0, -9);
  expect(v.pitch() == -0.1, "from behind it does not go below the ground");
  v.begin({0, 0, -1}, kUp);
  v.switchMode();
  settle(v, Boxes({kFloor, {{-5, 0, 0.8}, {5, 1.2, 3}}}));
  expect(v.position().y > 1.2 && v.shown() > 1.6, "rises over a wall right behind the ant");
  settle(v, Boxes({kFloor, {{-5, 0, 0.8}, {5, 9, 3}}, {{-5, 1, -5}, {5, 9, 3}}}));
  expect(v.shown() < 1.2, "comes close when it is boxed in");
  v.switchMode();
  settle(v, Boxes({kFloor, {{-5, 0, -3}, {5, 5, -0.18}}}));
  expect(v.position().z > -0.12 && v.kept().z > 0.05, "a wall in front keeps the eyes back");
  settle(v, Boxes({kFloor, {{0.02, 0, -3}, {5, 5, 3}}}));
  expect(v.position().x < -0.049, "and so does one beside them");
  expect(near(View::clearOf(Boxes({kFloor}), {0, -0.02, 0}).y, 0.07), "an eye in the ground comes out");
  v.begin({0, 1, 0}, {0, 0, 1});
  settle(v, empty, {0, 0, 1});
  expect(near(-dot(View::through(v.forward(), v.up(), v.pitch()), v.up()), std::sin(0.5)), "climbing upwards, the eyes turn to the surface");
}

void legs(const test::Data& data) {
  using test::expect;
  expect(kTripod[FL] == kTripod[MR] && kTripod[FL] == kTripod[HL] && kTripod[FR] == kTripod[ML] && kTripod[FR] == kTripod[HR] && kTripod[FL] != kTripod[FR], "three legs in each tripod");
  expect(stepRate(0) == 0 && stepRate(9) > stepRate(5) && stepRate(0.5) == 1.5, "steps faster when it runs");
  const Rig rig = test::rigOf(data.rig);
  const PlantFoot flat = [](const Vec3& p, const Frame&) { return Vec3{p.x, 0, p.z}; };
  const auto frame = [](double z, double y = kStance, double speed = 0) { return Frame{{0, y, z}, kUp, {0, 0, -1}, {0, 0, -1}, speed}; };
  Gait g(rig.home, frame(0), flat);
  g.update(1.0 / 60, frame(0, 5), true);
  expect(g.lifted()[FL] && near(g.feet()[FL].y, 5 + rig.home[FL].y), "in a fall the legs hang");
  g.update(1.0 / 60, frame(-30), false);
  expect(!g.lifted()[FL] && g.feet()[FL].y == 0, "put somewhere else it stands at once");
  g.update(0, frame(-30), false);
  // Moved by a little: feet too far from their place step after it, one group after the other, and then rest.
  bool stepped = false;
  for (int i = 0; i < 120; i++) { g.update(1.0 / 60, frame(-30.2), false); stepped = stepped || g.lifted()[FL]; }
  expect(stepped && near(g.feet()[FL].z, -30.2 - rig.home[FL].z) && !g.lifted()[FL], "steps after a push and rests again");
  // A sudden pull stretches standing feet: they take a quick step of their own while the others are still in the air.
  Frame pulled = frame(-30.2, kStance, 5);
  g.update(1.0 / 60, pulled, false);
  pulled.position.x = 0.4;
  int most = 0;
  for (int i = 0; i < 4; i++) { g.update(1.0 / 60, pulled, false); most = std::max(most, static_cast<int>(std::count(g.lifted().begin(), g.lifted().end(), true))); }
  expect(most > 3, "feet that a pull has stretched take an extra step");
  double moved = 0;
  for (double t = 0; t < 10; t += 0.1) moved = std::max(moved, std::abs(sweep(t, 1).across) + std::abs(sweep(t, -1).lift));
  expect(moved > 1 && moved <= 2, "the antennae swing");
}

void scene(const test::Data& data) {
  using test::expect;
  Scene s(data.ground);
  Walker walker(s, test::rigOf(data.rig));
  const DrawState d = s.draw(1, 0, 0);
  expect(near(d.body.position.x, 0) && near(d.body.position.z, -6) && d.look.z > 0.9 && d.fov == 68 && !d.inside && d.dark == 0, "begins 6 from the entrance, looking at it");
  const Pose first = walker.update(1.0 / 60, d);
  // Seen along the look (+z) with y up, left is +x.
  expect(outOf(first.root, first.legs[FL].tarsus.at).x > 0 && outOf(first.root, first.legs[FR].tarsus.at).x < 0 && outOf(within(first.root, first.head), first.scape[0].at).x > 0, "left is left");
  s.step({.changeView = true});
  const DrawState behind = s.draw(0, 0, 0), after = s.draw(1, 0, 0);
  expect(behind.mode == ViewMode::Third && behind.fov == 35 && near(len(sub(behind.eye, behind.body.position)), 3.5, 0.1) && near(len(sub(after.eye, after.body.position)), 3.5, 0.1), "the camera is behind the ant at once");
  expect(near(len(sub(add(after.eye, after.look, s.view().shown()), View::middle(after.body.position, after.up))), 0, 1e-9), "and looks at it");
  expect(walker.update(1.0 / 60, after).root.at.z < -5.9 && !walker.gait().lifted()[FL], "from behind the body is where the rules have it");
  s.step({.ahead = 1});
  expect(s.body().heading().z > 0.9, "from behind it walks head first");

  // Down in J1 it is dark after 1.5 s.
  s.place(add(s.nest().room("J1")->at, {0, -0.9, 0}), kX);
  expect(s.inside(), "put into the nest it is inside");
  for (int i = 0; i < 22; i++) s.step({});
  const double half = s.draw(1, 0, 0).dark;
  for (int i = 0; i < 24; i++) s.step({});
  expect(near(half, 0.489, 0.01) && near(s.draw(1, 0, 0).dark, 1, 1e-9), "the eyes take 1.5 s to get used to the dark");
}

}  // namespace

/** The parts alone, after the tests of the web version. */
void test::parts(const Data& data) {
  vectors();
  files(data);
  world(data);
  walking();
  seeing();
  legs(data);
  scene(data);
}
