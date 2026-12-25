#pragma once
#include <cstddef>
#include <cstdint>
#include <optional>
#include <vector>

#include "Api.h"

namespace ant {

/** Heights on a square grid with straight lines between its knots, as `tools/unreal-export` writes them (`unreal/Data/README.md`). Beyond the grid the border goes on. */
class ANTCORE_API HeightTable {
public:
  /** Reads `soft.bin` or `exact.bin`. Nothing comes back from bytes that are no such file. */
  static std::optional<HeightTable> read(const std::uint8_t* bytes, std::size_t size);

  double at(double x, double z) const;
  /** Height of the soil at the entrance, from which the nest is measured. */
  double entrance() const { return entrance_; }

private:
  double knot(double column, double row) const;

  std::uint32_t columns_ = 0, rows_ = 0;
  double x0_ = 0, z0_ = 0, spacing_ = 1, entrance_ = 0;
  std::vector<float> heights_;
};

/** The soil with the thatch on it: `soft` carries the body, `exact` the feet. */
struct Ground {
  HeightTable soft, exact;
};

}  // namespace ant
