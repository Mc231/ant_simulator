#include "Scene.h"

#include <algorithm>

namespace ant {
namespace {

constexpr double kStartX = 0, kStartZ = -6;
constexpr Vec3 kStartLook{0, 0, 1};
/** So deep it is as dark as it gets, and so long the eyes need for all of it. */
constexpr double kDarkest = 3, kEyesAdapt = 1.5;

Vec3 turned(const Vec3& a, const Vec3& b, double t) { return norm(lerp(a, b, t)); }

}  // namespace

Frame blend(const Frame& a, const Frame& b, double t) { return {lerp(a.position, b.position, t), turned(a.up, b.up, t), turned(a.heading, b.heading, t), b.going, b.speed}; }

Scene::Scene(const Ground& ground)
    : nest_(ground.soft.entrance()),
      world_(ground.soft, nest_),
      plant_(world_, ground.exact, nest_),
      body_(world_, {kStartX, ground.soft.at(kStartX, kStartZ) + kStance, kStartZ}, kStartLook) {
  place(body().position(), kStartLook);
}

void Scene::place(const Vec3& position, const Vec3& heading) {
  body_.place(position, heading);
  view_.begin(heading, body().up());
  view_.update(0, position, body().up(), world_);
  inside_ = isInside(world_.terrain(position.x, position.z) - position.y, false);
  dark_ = 0;
  last_ = next_ = now();
}

Scene::Moment Scene::now() const {
  const Locomotion& w = body();
  return {{w.position(), w.up(), w.heading(), w.going(), w.speed()}, view_.position(), view_.kept(), view_.up(), view_.shown(), view_.lift(), dark_};
}

void Scene::step(const StepInput& i) {
  last_ = next_;
  // First the look, since the keys mean directions of the view; then the body; then the camera follows it.
  if (i.changeView) view_.switchMode();
  view_.look(i.turn, i.tilt);
  const Vec3 move = view_.direction(i.right, i.ahead, body().up());
  body_.step(move, i.run, view_.mode() == ViewMode::First ? std::optional(view_.direction(0, 1, body().up())) : std::nullopt);
  const Vec3 p = body().position();
  view_.update(kStep, p, body().up(), world_);

  const double depth = world_.terrain(p.x, p.z) - p.y;
  inside_ = isInside(depth, inside_);
  const double goal = inside_ ? std::min(1.0, depth / kDarkest) : 0;
  dark_ += clamp(goal - dark_, -kStep / kEyesAdapt, kStep / kEyesAdapt);

  next_ = now();
  if (i.changeView) {
    // Another place of the camera is no way to go: it is there at once.
    const Frame before = last_.body;
    last_ = next_;
    last_.body = before;
  }
}

DrawState Scene::draw(double alpha, double turn, double tilt) const {
  View newest = view_;
  newest.look(turn, tilt);
  DrawState d;
  d.body = blend(last_.body, next_.body, alpha);
  d.falling = body().falling();
  d.mode = newest.mode();
  d.fov = newest.fov();
  d.up = turned(last_.up, next_.up, alpha);
  d.forward = norm(flatten(carry(newest.forward(), newest.up(), d.up), d.up));
  d.inside = inside_;
  d.dark = last_.dark + (next_.dark - last_.dark) * alpha;
  if (d.mode == ViewMode::First) {
    // The straight way between two places may cut a corner of the wall. The body goes with the eye.
    const Vec3 between = lerp(last_.eye, next_.eye, alpha);
    d.eye = View::clearOf(world_, between);
    d.kept = add(lerp(last_.kept, next_.kept, alpha), sub(d.eye, between));
    d.look = View::through(d.forward, d.up, newest.pitch());
    return d;
  }
  const Vec3 back = View::behind(d.forward, d.up, newest.pitch(), last_.lift + (next_.lift - last_.lift) * alpha);
  d.eye = add(View::middle(d.body.position, d.up), back, last_.shown + (next_.shown - last_.shown) * alpha);
  d.look = scale(back, -1);
  return d;
}

}  // namespace ant
