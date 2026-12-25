#include "Ground.h"

#include <cmath>
#include <cstring>
#include <utility>

#include "Vec.h"

namespace ant {
namespace {

constexpr char kLetters[4] = {'A', 'N', 'T', 'H'};
constexpr std::uint32_t kVersion = 1, kMostKnots = 1u << 14;
constexpr std::size_t kHeader = 48;

/** The numbers lie lowest byte first, as in the memory of every machine this runs on. */
template <class T>
T numberAt(const std::uint8_t* bytes) { T v; std::memcpy(&v, bytes, sizeof v); return v; }

}  // namespace

std::optional<HeightTable> HeightTable::read(const std::uint8_t* bytes, std::size_t size) {
  if (size < kHeader || std::memcmp(bytes, kLetters, sizeof kLetters) != 0 || numberAt<std::uint32_t>(bytes + 4) != kVersion) return std::nullopt;
  HeightTable t;
  t.columns_ = numberAt<std::uint32_t>(bytes + 8);
  t.rows_ = numberAt<std::uint32_t>(bytes + 12);
  t.x0_ = numberAt<double>(bytes + 16);
  t.z0_ = numberAt<double>(bytes + 24);
  t.spacing_ = numberAt<double>(bytes + 32);
  t.entrance_ = numberAt<double>(bytes + 40);
  if (t.columns_ < 2 || t.rows_ < 2 || t.columns_ > kMostKnots || t.rows_ > kMostKnots || !(t.spacing_ > 0)) return std::nullopt;
  const std::size_t knots = std::size_t{t.columns_} * t.rows_;
  if (size != kHeader + knots * sizeof(float)) return std::nullopt;
  t.heights_.resize(knots);
  std::memcpy(t.heights_.data(), bytes + kHeader, knots * sizeof(float));
  return t;
}

double HeightTable::knot(double column, double row) const {
  const auto i = static_cast<std::size_t>(clamp(column, 0, columns_ - 1.0)), j = static_cast<std::size_t>(clamp(row, 0, rows_ - 1.0));
  return heights_[j * columns_ + i];
}

double HeightTable::at(double x, double z) const {
  const double u = (x - x0_) / spacing_, v = (z - z0_) / spacing_, i = std::floor(u), j = std::floor(v), f = u - i, g = v - j;
  return (knot(i, j) * (1 - f) + knot(i + 1, j) * f) * (1 - g) + (knot(i, j + 1) * (1 - f) + knot(i + 1, j + 1) * f) * g;
}

}  // namespace ant
