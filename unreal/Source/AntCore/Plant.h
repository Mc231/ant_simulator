#pragma once
#include "AirWorld.h"
#include "Gait.h"

namespace ant {

/** Where a foot stands that wants to be somewhere (`plant` in `src/render/surface.ts`, without stones and wood). What it is given must outlive it. */
class ANTCORE_API Plant {
public:
  /** @param exact the ground of the feet, thatch included */
  Plant(const AirWorld& world, const HeightTable& exact, const Nest& nest) : world_(world), exact_(exact), nest_(nest) {}

  Vec3 operator()(const Vec3& want, const Frame& frame) const;

private:
  /** From the soft surface, which carries the body, onto the exact one. */
  Vec3 onto(const Hit& hit) const;

  const AirWorld& world_;
  const HeightTable& exact_;
  const Nest& nest_;
};

}  // namespace ant
