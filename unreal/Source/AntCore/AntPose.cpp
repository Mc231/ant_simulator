#include "AntPose.h"

#include <algorithm>

namespace ant {
namespace {

/** How far the eyes look down before the head goes with them. */
constexpr double kNod = 0.12;

/** A part that begins at `a` and points to `b`. */
Placement aim(const Vec3& a, const Vec3& b) {
  const Vec3 z = norm(sub(a, b)), x = norm(cross(kUp, z));
  return {a, x, cross(z, x), z};
}

/** Turned about its own y, and then about x. */
Placement nod(const Vec3& at, double aboutX, double aboutY) {
  const Placement p;
  const auto turn = [&](const Vec3& v) { return rotate(rotate(v, p.y, aboutY), p.x, aboutX); };
  return {at, turn(p.x), turn(p.y), turn(p.z)};
}

Pose::LegPose bend(const LegRig& r, const Vec3& foot) {
  const Vec3 c1 = add(r.hip, r.coxaDir, r.coxa), over = sub(foot, c1), out = norm({over.x, 0, over.z});
  const Vec3 ankle = add(add(foot, out, -r.tarsus * 0.9), kUp, r.tarsus * 0.42), way = sub(ankle, c1), d = norm(way);
  // The knee lies above the line from hip to ankle, as far as the two lengths allow.
  const double reach = std::min(len(way), (r.femur + r.tibia) * 0.998), c = clamp((r.femur * r.femur + reach * reach - r.tibia * r.tibia) / (2 * r.femur * reach), -1, 1);
  const Vec3 pole = norm(flatten(kUp, d)), knee = add(add(c1, d, r.femur * c), pole, r.femur * std::sqrt(1 - c * c));
  return {aim(r.hip, c1), aim(c1, knee), aim(knee, ankle), aim(ankle, foot)};
}

}  // namespace

Vec3 outOf(const Placement& p, const Vec3& v) { return add(add(add(p.at, p.x, v.x), p.y, v.y), p.z, v.z); }
Vec3 into(const Placement& p, const Vec3& v) { const Vec3 d = sub(v, p.at); return {dot(d, p.x), dot(d, p.y), dot(d, p.z)}; }
Placement within(const Placement& parent, const Placement& child) {
  const Placement turned{{}, parent.x, parent.y, parent.z};
  return {outOf(parent, child.at), outOf(turned, child.x), outOf(turned, child.y), outOf(turned, child.z)};
}

Pose poseOf(const Rig& rig, double t, const Frame& f, const PerLeg<Vec3>& feet) {
  // A slight bob and roll with the steps keeps the body from gliding.
  const double run = std::min(1.0, f.speed / 5);
  const Vec3 x = norm(cross(f.up, scale(f.heading, -1)));
  Pose p;
  p.root = {add(f.position, f.up, std::sin(t * 1.1) * 0.0035 * (1 - run)), x, f.up, cross(x, f.up)};
  for (int l = 0; l < kLegs; l++) p.legs[l] = bend(rig.legs[l], into(p.root, feet[l]));
  p.head = nod(rig.head, -0.10 + std::sin(t * 0.8) * 0.05, std::sin(t * 0.5) * 0.10);
  p.gaster = nod(rig.gaster, 0.05 + std::sin(t * 1.3) * 0.015, std::sin(t * 9) * 0.02 * run);
  for (int k = 0; k < 2; k++) {
    const int s = k == 0 ? -1 : 1;
    const Sweep w = sweep(t, s);
    const Vec3 base{s * 0.027, 0.033, -0.122}, elbow = add(base, norm({s * (1.02 + w.across * 0.16), 0.72 + w.lift * 0.16, -0.95}), 0.162);
    const Vec3 tip = add(elbow, {s * (0.25 + w.across * 0.35), -0.55 + w.lift * 0.35, -1.75}, 0.1);
    p.scape[k] = aim(base, elbow);
    p.funiculus[k] = aim(elbow, tip);
  }
  return p;
}

Placement behindEyes(const Placement& root, const Eyes& e) {
  Placement r = root;
  r.at = add(root.at, e.kept);
  const double down = std::asin(clamp(-dot(e.look, e.up), -1, 1)) - kNod;
  if (down <= 0) return r;
  const Vec3 side = norm(cross(e.forward, e.up));
  const auto turn = [&](const Vec3& v) { return rotate(v, side, -down); };
  return {add(e.position, turn(sub(r.at, e.position))), turn(r.x), turn(r.y), turn(r.z)};
}

}  // namespace ant
