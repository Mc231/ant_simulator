#pragma once
#include <algorithm>
#include <cmath>

namespace ant {

/** Length of a step: the rules run 30 times a second whatever is drawn. */
inline constexpr double kStep = 1.0 / 30;

/** Turns the times of pictures into whole steps (`src/game/clock.ts`). It asks no clock itself. */
class Clock {
public:
  static constexpr int kMostSteps = 5;

  /** @returns how many steps to run for a picture that took so many seconds. What does not fit into five steps is dropped. */
  int advance(double seconds) {
    rest_ += seconds;
    // Limited before it becomes a whole number, so that no pause is too long for one.
    const double due = std::floor(std::min(rest_ / kStep + 1e-9, 1e6));
    const int run = static_cast<int>(std::min<double>(due, kMostSteps));
    rest_ = due > kMostSteps ? 0 : std::max(0.0, rest_ - run * kStep);
    return run;
  }

  /** How far the picture is between the last two steps, 0 to 1. */
  double alpha() const { return std::min(1.0, rest_ / kStep); }
  /** After a pause no time is made up for. */
  void clear() { rest_ = 0; }

private:
  double rest_ = 0;
};

}  // namespace ant
