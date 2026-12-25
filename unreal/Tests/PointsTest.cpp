#include <algorithm>
#include <cmath>

#include "Check.h"
#include "Nest.h"

/** X1: distances and heights as the web version reads them from the same tables. */
void test::points(const Data& data) {
  const ant::Nest nest(data.ground.soft.entrance());
  double inNest = 0, soft = 0, exact = 0;
  const Json& all = data.walks["points"];
  for (const Json& row : all.list) {
    const ant::Vec3 p = vecAt(row, 0);
    inNest = std::max(inNest, std::abs(nest.distance(p) - row[3].number));
    soft = std::max(soft, std::abs(data.ground.soft.at(p.x, p.z) - row[4].number));
    exact = std::max(exact, std::abs(data.ground.exact.at(p.x, p.z) - row[5].number));
  }
  expect(all.size() == 10000, "10,000 points are there");
  atMost(inNest, 0.001, "distance to the nest, largest difference");
  atMost(soft, 0.001, "soft ground, largest difference");
  atMost(exact, 0.001, "exact ground, largest difference");
}
