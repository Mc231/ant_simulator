#pragma once
// A test program without any library: each test is a function that calls `expect`.
#include <cstdio>
#include <string>

#include "Ground.h"
#include "Json.h"

namespace test {

/** What the export wrote, read once for all tests. */
struct Data {
  ant::Ground ground;
  Json rig, walks;
};

/** Counts and prints what is not true. */
void expect(bool holds, const std::string& what);
/** A measured number and its limit, both printed. */
void atMost(double value, double limit, const std::string& what);
void atLeast(double value, double limit, const std::string& what);

void points(const Data& data);
void walks(const Data& data);
void edge(const Data& data);
void wild(const Data& data);
void gait(const Data& data);
void steps(const Data& data);
void parts(const Data& data);

}  // namespace test
