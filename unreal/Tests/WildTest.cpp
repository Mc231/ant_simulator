#include <algorithm>
#include <cmath>
#include <random>
#include <vector>

#include "Check.h"
#include "Scene.h"

using namespace ant;

namespace {

constexpr const char* kPlaces[] = {"J1", "J2", "J3", "G", "S", "N", "Q", "D", "E-J1", "rim", "edge"};
constexpr int kSteps = 160, kWindow = 20;

struct Start { Vec3 position, heading; };

/** What is measured over many runs. */
struct Found {
  double room = 9, between = 9, eye = 9, eyeSpeed = 0, jump = -9, way = 0, asked = 0;
  int steps = 0, low = 0, falls = 0, stuck = 0, shaking = 0;
};

class Player {
public:
  double chance() { return random_() / 4294967296.0; }

  Start start(const Scene& scene, const std::string& place) {
    const double a = 2 * kPi * chance(), b = 2 * kPi * chance();
    const Vec3 out{std::cos(a), 0, std::sin(a)}, any{std::cos(b), 0, std::sin(b)};
    const auto stand = [&](const Vec3& p) { return Vec3{p.x, scene.world().terrain(p.x, p.z) + kStance, p.z}; };
    const std::vector<Vec3>& way = scene.nest().tunnels()[0].points;
    if (place == "E-J1") return {way[8 + static_cast<std::size_t>(chance() * 7)], any};
    if (place == "rim") return {stand(add(way[3], out, 1.5)), scale(out, -1)};
    if (place == "edge") return {stand(scale(out, 13.9)), any};
    return {scene.nest().room(place.c_str())->at, any};
  }

  /** Turns gently or sharply, stands now and then. */
  StepInput wish(int i, bool run, bool third) {
    if (i % 25 == 0) {
      turn_ = (chance() - 0.5) * (chance() < 0.3 ? 0.4 : 0.15);
      ahead_ = i == 0 || chance() < 0.9 ? 1 : 0;
    }
    return {.ahead = ahead_, .run = run, .turn = turn_, .changeView = third && i == 0};
  }

private:
  std::mt19937 random_{1};
  double turn_ = 0, ahead_ = 1;
};

void play(Scene& scene, Player& player, const Start& from, bool run, bool third, Found& f) {
  const AirWorld& world = scene.world();
  scene.place(from.position, from.heading);
  std::vector<Vec3> places;
  std::vector<bool> back;
  Vec3 last;
  bool landed = false;
  int walked = 0;
  for (int i = 0; i < kSteps; i++) {
    const StepInput wish = player.wish(i, run, third);
    const Vec3 p = scene.body().position();
    const bool fell = scene.body().falling();
    scene.step(wish);
    const Vec3 q = scene.body().position(), move = sub(q, p);
    const bool falls = scene.body().falling();
    // It begins in the middle of a room and falls to its floor first.
    landed = landed || (!fell && !falls);
    if (!landed) continue;
    f.steps++;
    if (falls && !fell) f.falls++;
    const double room = world.room(q) / std::max(1.0, len(world.slope(q))), way = scene.body().speed() * kStep;
    f.room = std::min(f.room, room);
    if (room < 0.05) f.low++;
    for (const double k : {0.25, 0.5, 0.75}) f.between = std::min(f.between, world.room(lerp(p, q, k)));
    if (!falls && !fell) f.jump = std::max(f.jump, len(move) - 1.5 * way);
    f.way += len(move);
    f.asked += way;

    if (!third) {
      Vec3 eye = scene.draw(0, 0, 0).eye;
      constexpr int kPictures = 5;
      for (int k = 1; k <= kPictures; k++) {
        const Vec3 next = scene.draw(static_cast<double>(k) / kPictures, 0, 0).eye;
        f.eye = std::min(f.eye, world.room(next));
        f.eyeSpeed = std::max(f.eyeSpeed, len(sub(next, eye)) * kPictures / kStep);
        eye = next;
      }
    }

    // Stuck: all the time ahead, and yet never away from one spot. To and fro: again and again back against the step before.
    walked = wish.ahead > 0 ? walked + 1 : 0;
    places.push_back(q);
    back.push_back(dot(move, last) < -0.5 * len(move) * len(last) && len(move) > 0.03);
    last = move;
    if (walked < kWindow || places.size() < kWindow) continue;
    const Vec3 spot = places[places.size() - kWindow];
    double far = 0;
    for (std::size_t k = places.size() - kWindow; k < places.size(); k++) far = std::max(far, len(sub(places[k], spot)));
    if (far < 0.3) f.stuck++;
    if (std::count(back.end() - kWindow, back.end(), true) >= 3) f.shaking++;
  }
}

}  // namespace

/** Running and walking wildly in every part of the nest, over the rim and along the edge: the body and the eye stay out of the soil, and the ant gets on. */
void test::wild(const Data& data) {
  Scene scene(data.ground), other(data.ground);
  Player player;
  for (const bool run : {false, true}) {
    Found all;
    for (const char* place : kPlaces) {
      Found f;
      for (int n = 0; n < 8; n++) play(scene, player, player.start(scene, place), run, n % 2 == 1, f);
      std::printf("  %s %-5s nearest %.3f, between steps %.3f, below 0.05: %d of %d; way %.0f%%, stuck %d, to and fro %d, eye %.3f at most %.1f a second\n",
                  run ? "run " : "walk", place, f.room, f.between, f.low, f.steps, 100 * f.way / f.asked, f.stuck, f.shaking, f.eye, f.eyeSpeed);
      atLeast(f.way / f.asked, 0.6, std::string("share of the way that is left in ") + place);
      all.room = std::min(all.room, f.room);
      all.between = std::min(all.between, f.between);
      all.eye = std::min(all.eye, f.eye);
      all.eyeSpeed = std::max(all.eyeSpeed, f.eyeSpeed);
      all.jump = std::max(all.jump, f.jump);
      all.low += f.low;
      all.steps += f.steps;
      all.falls += f.falls;
      if (std::string(place) != "edge") all.stuck += f.stuck;
      all.shaking += f.shaking;
    }
    const std::string name = run ? "running: " : "walking: ";
    atLeast(all.room, 0.028, name + "room of the body's centre in a step");
    atLeast(all.between, 0.01, name + "and between steps");
    atMost(static_cast<double>(all.low) / all.steps, 0.05, name + "share of steps with less room than 0.05");
    atMost(all.jump, 0.1201, name + "way of a step beyond 1.5 times its speed");
    atLeast(all.eye, 0.05, name + "eye from the walls");
    atMost(all.eyeSpeed, 25, name + "fastest eye");
    expect(all.falls == 0, name + "never falls once it stands");
    expect(all.stuck == 0, name + "never stuck");
    expect(all.shaking == 0, name + "never to and fro");
  }

  // X5 here as well: whatever is drawn, the same input gives the same way.
  Player one, two;
  bool same = true;
  for (const char* place : kPlaces) {
    const Start from = one.start(scene, place);
    two.start(other, place);
    scene.place(from.position, from.heading);
    other.place(from.position, from.heading);
    for (int i = 0; i < 100; i++) {
      scene.step(one.wish(i, true, false));
      other.step(two.wish(i, true, false));
      other.draw(0.37, 0.2, 0.1);
      same = same && scene.body().position() == other.body().position() && scene.body().up() == other.body().up() && scene.view().position() == other.view().position();
    }
  }
  expect(same, "the same input gives exactly the same way, drawn or not");
}
