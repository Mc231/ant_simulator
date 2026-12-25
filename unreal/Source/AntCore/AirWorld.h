#pragma once
#include "Api.h"
#include "Ground.h"
#include "Nest.h"
#include "World.h"

namespace ant {

/**
 * Soil with a nest in it, as one surface: everything above the soil or inside the nest is air (`src/sim/airworld.ts`).
 * The mound, the entrance and the tunnels therefore join without a seam. Soil and nest must outlive it.
 */
class ANTCORE_API AirWorld final : public World {
public:
  AirWorld(const HeightTable& soil, const Nest& nest) : soil_(soil), nest_(nest) {}

  std::optional<Hit> ray(const Vec3& origin, const Vec3& direction, double most) const override;
  double terrain(double x, double z) const override { return soil_.at(x, z); }
  double room(const Vec3& p) const override;

private:
  Vec3 normal(const Vec3& p) const;

  const HeightTable& soil_;
  const Nest& nest_;
};

}  // namespace ant
