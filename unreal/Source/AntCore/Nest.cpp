#include "Nest.h"

#include <algorithm>
#include <cstring>
#include <limits>

namespace ant {
namespace {

struct NodeDef { const char* name; Vec3 at, half; };
/** Rooms and junctions; heights are relative to the soil at the entrance. E is the opening and no room. */
constexpr NodeDef kNodes[] = {
  {"E", {0, 1.5, 0}, {}},
  {"J1", {1, -5, 1}, {1.2, 1.2, 1.2}},
  {"G", {5, -6, -2}, {2.4, 1.3, 2}},
  {"J2", {-4, -9, 3}, {1.2, 1.2, 1.2}},
  {"S", {-10, -11, -2}, {4, 1.8, 3.2}},
  {"J3", {3, -13, 6}, {1.2, 1.2, 1.2}},
  {"N", {10, -14, 9}, {3.6, 1.6, 3}},
  {"Q", {-2, -20, 11}, {4, 2.2, 3.6}},
  {"D", {12, -10, -9}, {1.4, 1.4, 1.4}},
};
enum NodeIndex { E, J1, G, J2, S, J3, N, Q, D };
/** Ends and the bow of the curve between them. */
struct TunnelDef { NodeIndex from, to; Vec3 bow; };
constexpr TunnelDef kTunnels[] = {
  {E, J1, {0.6, 0, -0.4}}, {J1, G, {0, -0.5, -0.8}}, {J1, J2, {-0.5, 0.8, 1.5}}, {J2, S, {0, -0.8, 1.5}}, {J2, J3, {0, -1, 2}},
  {J3, N, {0, -0.8, -1.5}}, {J3, Q, {2, 0, 1}}, {G, D, {1.5, 0, 0}}, {S, Q, {-3, -1, 1}},
};
constexpr double kWide = 0.8, kNarrow = 0.65, kRelief = 0.05;
constexpr int kPieces = 16;
/** Depth of the body below the soil at which an ant counts as inside, and as outside again. */
constexpr double kGoIn = 0.7, kGoOut = 0.5;

/** Low lumps in the walls. */
double relief(const Vec3& p) {
  return kRelief * 0.5 * (std::sin(p.x * 3.1 + p.y * 1.7) * std::sin(p.z * 2.9 - p.y * 2.3) + std::sin(p.x * 6.3 - p.z * 4.1 + 1) * std::sin(p.y * 5.7 + p.z * 2.2));
}

/** Distance to the smooth wall of a room, negative inside. @param q from its middle @param h half axes */
double toWall(const Vec3& q, const Vec3& h) {
  const double a = len({q.x / h.x, q.y / h.y, q.z / h.z}), g = len({q.x / (h.x * h.x), q.y / (h.y * h.y), q.z / (h.z * h.z)});
  return g < 1e-6 ? -std::min({h.x, h.y, h.z}) : a * (a - 1) / g;
}

}  // namespace

Nest::Nest(double soilAtEntrance) {
  const Vec3 base{0, soilAtEntrance, 0};
  for (const NodeDef& n : kNodes) if (n.half.x > 0) rooms_.push_back({n.name, add(n.at, base), n.half});
  for (const TunnelDef& def : kTunnels) {
    const Vec3 a = add(kNodes[def.from].at, base), b = add(kNodes[def.to].at, base), m = add(lerp(a, b, 0.5), def.bow);
    Tunnel t{kNodes[def.from].name, kNodes[def.to].name, {}, {}, {}, 0};
    for (int i = 0; i <= kPieces; i++) {
      const double k = static_cast<double>(i) / kPieces, w = 2 * k - 1;
      t.points.push_back(lerp(lerp(a, m, k), lerp(m, b, k), k));
      t.radius.push_back(kNarrow + (kWide - kNarrow) * w * w);
    }
    t.middle = t.points[kPieces / 2];
    for (const Vec3& p : t.points) t.around = std::max(t.around, len(sub(p, t.middle)));
    t.around += kWide;
    tunnels_.push_back(t);
  }
}

double Nest::distance(const Vec3& p) const {
  double d = std::numeric_limits<double>::infinity();
  for (const Room& r : rooms_) d = std::min(d, toWall(sub(p, r.at), r.half));
  for (const Tunnel& t : tunnels_) {
    if (len(sub(p, t.middle)) - t.around > d) continue;
    for (std::size_t i = 0; i + 1 < t.points.size(); i++) {
      const Vec3 a = t.points[i], s = sub(t.points[i + 1], a);
      const double k = clamp(dot(sub(p, a), s) / dot(s, s), 0, 1);
      d = std::min(d, len(sub(p, add(a, s, k))) - (t.radius[i] + (t.radius[i + 1] - t.radius[i]) * k));
    }
  }
  return d + (std::abs(d) < 1 ? relief(p) : 0);
}

const Room* Nest::room(const char* name) const {
  for (const Room& r : rooms_) if (std::strcmp(r.name, name) == 0) return &r;
  return nullptr;
}

bool isInside(double depth, bool before) { return depth >= kGoIn || (before && depth > kGoOut); }

}  // namespace ant
