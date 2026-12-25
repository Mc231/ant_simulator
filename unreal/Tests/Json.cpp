#include "Json.h"

#include <cstdio>
#include <cstdlib>

namespace test {
namespace {

struct Reader {
  const char* at;

  char next() { while (*at == ' ' || *at == '\n') at++; return *at; }
  void take(char c) { if (next() != c) { std::printf("Not JSON at: %.20s\n", at); std::exit(2); } at++; }
  std::string word() { take('"'); std::string s; while (*at != '"') { if (*at == '\\') at++; s += *at++; } at++; return s; }

  Json value() {
    Json j;
    switch (next()) {
      case '{':
        for (at++; next() != '}'; ) { const std::string name = word(); take(':'); j.fields[name] = value(); if (next() == ',') at++; }
        at++;
        break;
      case '[':
        for (at++; next() != ']'; ) { j.list.push_back(value()); if (next() == ',') at++; }
        at++;
        break;
      case '"': j.text = word(); break;
      case 'n': at += 4; break;
      default: { char* end = nullptr; j.number = std::strtod(at, &end); if (end == at) take('0'); at = end; }
    }
    return j;
  }
};

ant::Vec3 vecOf(const Json& j) { return {j["x"].number, j["y"].number, j["z"].number}; }

}  // namespace

const Json& Json::operator[](const std::string& name) const {
  const auto f = fields.find(name);
  if (f == fields.end()) { std::printf("No field %s\n", name.c_str()); std::exit(2); }
  return f->second;
}

Json Json::read(const std::string& text) { Reader r{text.c_str()}; return r.value(); }

ant::Vec3 vecAt(const Json& row, std::size_t i) { return {row[i].number, row[i + 1].number, row[i + 2].number}; }

ant::Rig rigOf(const Json& file) {
  static const char* const names[] = {"FL", "FR", "ML", "MR", "HL", "HR"};
  ant::Rig rig;
  for (std::size_t l = 0; l < ant::kLegs; l++) {
    const Json& j = file["legs"][names[l]];
    rig.legs[l] = {vecOf(j["hip"]), vecOf(j["coxaDir"]), j["coxa"].number, j["femur"].number, j["tibia"].number, j["tarsus"].number};
    rig.home[l] = vecOf(j["home"]);
  }
  rig.head = vecOf(file["head"]);
  rig.gaster = vecOf(file["gaster"]);
  return rig;
}

}  // namespace test
