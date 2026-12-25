#pragma once
#include <vector>

#include "Api.h"
#include "Vec.h"

namespace ant {

/** A room or junction: its middle and its half axes. */
struct Room {
  const char* name;
  Vec3 at, half;
};

/** A curved tunnel as a chain of straight pieces, whose width changes along each. */
struct Tunnel {
  const char *from, *to;
  std::vector<Vec3> points;
  std::vector<double> radius;
  /** A point on its way, and how far no part of it reaches beyond from there. */
  Vec3 middle;
  double around;
};

/** The labyrinth under the mound (`src/sim/nest.ts`), with room D as it is before anybody digs. */
class ANTCORE_API Nest {
public:
  /** @param soilAtEntrance height from which the nest is measured; it stands in `soft.bin` */
  explicit Nest(double soilAtEntrance);

  /** Distance to the wall: negative inside the nest, positive in the soil. */
  double distance(const Vec3& p) const;

  const std::vector<Room>& rooms() const { return rooms_; }
  const std::vector<Tunnel>& tunnels() const { return tunnels_; }
  /** Null for a name that no room has. */
  const Room* room(const char* name) const;

private:
  std::vector<Room> rooms_;
  std::vector<Tunnel> tunnels_;
};

/** Whether an ant is inside; keeps its value between two limits. @param depth of the body below the soil */
ANTCORE_API bool isInside(double depth, bool before);

/** Unit direction in which `f` grows fastest. */
template <class F>
Vec3 gradient(const F& f, const Vec3& p, double e) {
  return norm(Vec3{f(add(p, {e, 0, 0})) - f(add(p, {-e, 0, 0})), f(add(p, {0, e, 0})) - f(add(p, {0, -e, 0})), f(add(p, {0, 0, e})) - f(add(p, {0, 0, -e}))});
}

}  // namespace ant
