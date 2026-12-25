#pragma once
#include <map>
#include <string>
#include <vector>

#include "AntPose.h"

namespace test {

/** Just enough to read the files that `tools/unreal-export` writes. */
struct Json {
  double number = 0;
  std::string text;
  std::vector<Json> list;
  std::map<std::string, Json> fields;

  const Json& operator[](const std::string& name) const;
  const Json& operator[](std::size_t i) const { return list.at(i); }
  std::size_t size() const { return list.size(); }

  static Json read(const std::string& text);
};

/** Three numbers of a row, from the i-th on. */
ant::Vec3 vecAt(const Json& row, std::size_t i);
ant::Rig rigOf(const Json& file);

}  // namespace test
