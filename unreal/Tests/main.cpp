// Tests of AntCore (docs/specs/unreal-scene.md §8). Built and run by unreal/tools/test-core.sh, with the folder unreal/Data as its argument.
#include <fstream>
#include <iterator>

#include "Check.h"

namespace test {
namespace { int faults = 0, looked = 0; }

void expect(bool holds, const std::string& what) {
  looked++;
  if (holds) return;
  if (++faults <= 40) std::printf("  WRONG: %s\n", what.c_str());
}
void atMost(double value, double limit, const std::string& what) {
  std::printf("  %-78s %10.2e  at most  %.3g\n", what.c_str(), value, limit);
  expect(value <= limit, what);
}
void atLeast(double value, double limit, const std::string& what) {
  std::printf("  %-78s %10.4g  at least %.4g\n", what.c_str(), value, limit);
  expect(value >= limit, what);
}
}  // namespace test

namespace {

std::string fileAt(const std::string& path) {
  std::ifstream in(path, std::ios::binary);
  return {std::istreambuf_iterator<char>(in), {}};
}
std::optional<ant::HeightTable> tableAt(const std::string& path) {
  const std::string bytes = fileAt(path);
  return ant::HeightTable::read(reinterpret_cast<const std::uint8_t*>(bytes.data()), bytes.size());
}

}  // namespace

int main(int count, char** given) {
  const std::string folder = count > 1 ? given[1] : ".";
  const auto soft = tableAt(folder + "/soft.bin"), exact = tableAt(folder + "/exact.bin");
  if (!soft || !exact) { std::printf("No soft.bin and exact.bin in %s\n", folder.c_str()); return 2; }
  const test::Data data{{*soft, *exact}, test::Json::read(fileAt(folder + "/rig.json")), test::Json::read(fileAt(folder + "/walks.json"))};

  const std::pair<const char*, void (*)(const test::Data&)> all[] = {
    {"X1 points", test::points}, {"X2 walks, X8 eye", test::walks}, {"X2b edge", test::edge}, {"wild runs", test::wild}, {"X3 legs", test::gait}, {"X5 steps", test::steps}, {"parts", test::parts},
  };
  for (const auto& [name, run] : all) { std::printf("%s\n", name); run(data); }
  std::printf("%d looked at, %d wrong\n", test::looked, test::faults);
  return test::faults ? 1 : 0;
}
