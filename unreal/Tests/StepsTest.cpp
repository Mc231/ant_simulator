#include <algorithm>
#include <cmath>
#include <vector>

#include "Check.h"
#include "Clock.h"
#include "Walker.h"

using namespace ant;

namespace {

/** The body, the view and the light after a step: everything that the rules keep. */
struct State {
  Vec3 position, up, heading, going, eye, viewUp, forward, kept;
  double speed, pitch, shown, lift, dark;
  bool falling, inside;
  bool operator==(const State&) const = default;
};
State stateOf(const Scene& s) {
  const Locomotion& b = s.body();
  const View& v = s.view();
  return {b.position(), b.up(), b.heading(), b.going(), v.position(), v.up(), v.forward(), v.kept(), b.speed(), v.pitch(), v.shown(), v.lift(), s.draw(1, 0, 0).dark, b.falling(), s.inside()};
}

StepInput inputOf(const test::Json& row) { return {row[0].number, row[1].number, row[2].number > 0, row[3].number, row[4].number, row[5].number > 0}; }

}  // namespace

/** X5: what is drawn changes nothing in the rules; long pauses; the drawn turn. */
void test::steps(const Data& data) {
  const Rig rig = rigOf(data.rig);
  for (const std::size_t w : {std::size_t{0}, std::size_t{1}}) {
    const Json& rows = data.walks["walks"][w]["steps"];
    std::vector<State> first;
    for (const int rate : {30, 60, 144}) {
      Scene scene(data.ground);
      Walker walker(scene, rig);
      Clock clock;
      std::size_t done = 0, wrong = 0;
      double jump = 0;
      Vec3 eye = scene.draw(1, 0, 0).eye;
      ViewMode mode = ViewMode::First;
      while (done < 700) {
        for (int n = clock.advance(1.0 / rate); n > 0; n--, done++) {
          scene.step(inputOf(rows[done]));
          if (rate == 30) first.push_back(stateOf(scene));
          else if (!(stateOf(scene) == first[done])) wrong++;
        }
        // Whatever the mouse has done since does not touch the state.
        const DrawState d = scene.draw(clock.alpha(), 0.3 * clock.alpha(), -0.1);
        walker.update(1.0 / rate, d);
        if (d.mode == ViewMode::First && mode == ViewMode::First) jump = std::max(jump, len(sub(d.eye, eye)) * rate);
        eye = d.eye;
        mode = d.mode;
      }
      expect(wrong == 0, "the state of every step is exactly the same at " + std::to_string(rate) + " pictures a second");
      std::printf("  walk %zu at %d pictures a second: %zu steps, %zu differ; the eye moves at most %.1f a second\n", w, rate, done, wrong, jump);
    }
  }

  Clock clock;
  expect(clock.advance(1) == 5 && clock.alpha() == 0, "a pause of 1 s makes 5 steps and drops the rest");
  expect(clock.advance(0.02) == 0 && std::abs(clock.alpha() - 0.6) < 1e-9 && clock.advance(0.02) == 1, "time between two steps is kept");
  expect(clock.advance(1e30) == 5, "no pause is too long");
  clock.clear();
  expect(clock.alpha() == 0, "a cleared clock starts anew");

  // An even mouse, standing and walking: the drawn turn goes on in every picture, by what the mouse did.
  for (const bool walks : {false, true}) for (const int rate : {30, 60, 144}) {
    Scene scene(data.ground);
    Clock time;
    double unused = 0, back = 0, off = 0;
    const double each = 1.5 / rate;
    Vec3 before = scene.draw(1, 0, 0).look;
    for (int n = 0; n < rate * 3; n++) {
      unused += each;
      for (int k = time.advance(1.0 / rate); k > 0; k--) {
        scene.step({.ahead = walks ? 1.0 : 0.0, .turn = unused, .tilt = 0});
        unused = 0;
      }
      const DrawState d = scene.draw(time.alpha(), unused, 0);
      const double turned = -angleTo(flatten(before, d.up), flatten(d.look, d.up), d.up);
      back = std::max(back, -turned);
      off = std::max(off, std::abs(turned - each) / each);
      before = d.look;
    }
    const std::string name = std::string(walks ? "walking" : "standing") + " at " + std::to_string(rate) + ": ";
    atMost(back, 0, name + "drawn turn against the mouse");
    atMost(off, 0.25, name + "share by which a picture's turn is off the mouse");
  }
}
