#pragma once
#include "AirWorld.h"
#include "Body.h"
#include "Clock.h"
#include "Gait.h"
#include "Plant.h"
#include "View.h"

namespace ant {

/** What the player does in one step, whatever device it comes from. */
struct StepInput {
  /** -1 to 1 each. */
  double right = 0, ahead = 0;
  bool run = false;
  /** To the right and down since the step before, in radians. */
  double turn = 0, tilt = 0;
  bool changeView = false;
};

/** Everything that one picture needs. */
struct DrawState {
  Frame body;
  bool falling = false;
  ViewMode mode = ViewMode::First;
  /** Place of the camera, where it looks (length 1), and what is up in the picture. */
  Vec3 eye, look, up;
  /** Where it looks along the surface, and how far a wall keeps the ant's eyes from their place. */
  Vec3 forward, kept;
  /** Upright angle in degrees. */
  double fov = 0;
  bool inside = false;
  /** 0 in daylight to 1 deep in the nest; the eyes take 1.5 s to get used to it. */
  double dark = 0;
};

/** The state between two steps. The web version's own picture is mixed in the same way. */
ANTCORE_API Frame blend(const Frame& last, const Frame& next, double alpha);

/** The rules of the test scene: soil, nest, the ant and its view. A shell calls `step` 30 times a second (see `Clock`) and `draw` for every picture. */
class ANTCORE_API Scene {
public:
  /** Begins on the mound, 6 from the entrance, looking at it. The ground must outlive the scene. */
  explicit Scene(const Ground& ground);
  Scene(const Scene&) = delete;
  Scene& operator=(const Scene&) = delete;

  void step(const StepInput& input);
  /**
   * @param alpha how far the picture is between the last two steps
   * @param turn, tilt what the mouse has moved since the last step
   */
  DrawState draw(double alpha, double turn, double tilt) const;
  /** Puts the ant somewhere else, looking along its heading. */
  void place(const Vec3& position, const Vec3& heading);

  const Nest& nest() const { return nest_; }
  const AirWorld& world() const { return world_; }
  const Plant& plant() const { return plant_; }
  const Locomotion& body() const { return body_.walk(); }
  const View& view() const { return view_; }
  bool inside() const { return inside_; }

private:
  /** What is mixed for a picture between two steps. */
  struct Moment {
    Frame body;
    Vec3 eye, kept, up;
    double shown = 0, lift = 0, dark = 0;
  };
  Moment now() const;

  Nest nest_;
  AirWorld world_;
  Plant plant_;
  Body body_;
  View view_;
  bool inside_ = false;
  double dark_ = 0;
  Moment last_, next_;
};

}  // namespace ant
