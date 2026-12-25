#pragma once
#include <array>
#include <functional>

#include "Api.h"
#include "Vec.h"

namespace ant {

enum Leg { FL, FR, ML, MR, HL, HR };
inline constexpr int kLegs = 6;
template <class T>
using PerLeg = std::array<T, kLegs>;
/** Front and hind leg of one side move with the middle leg of the other. */
inline constexpr PerLeg<int> kTripod{0, 1, 1, 0, 0, 1};

/** The body for one picture. */
struct Frame {
  Vec3 position, up, heading;
  /** Direction of travel. */
  Vec3 going;
  double speed = 0;
};

/** Finds the surface for a foot that wants to stand somewhere. */
using PlantFoot = std::function<Vec3(const Vec3& want, const Frame& frame)>;

/** How far the body travels while one tripod is in the air. */
ANTCORE_API double stride(double speed);
/** Full step cycles per second. */
ANTCORE_API double stepRate(double speed);

/** Decides where the six feet are (`src/sim/gait.ts`), once per picture. Standing feet stay exactly where they were put down. */
class ANTCORE_API Gait {
public:
  /** @param home resting places of the feet relative to the body: x right, y up, z ahead */
  Gait(const PerLeg<Vec3>& home, const Frame& frame, PlantFoot plant);

  void update(double dt, const Frame& frame, bool falling);

  const PerLeg<Vec3>& feet() const { return feet_; }
  const PerLeg<bool>& lifted() const { return lifted_; }

private:
  Vec3 rest(int leg, const Frame& f, double ahead = 0) const;
  Vec3 target(int leg, const Frame& f) const;
  double off(int leg, const Frame& f) const;
  void relieve(double dt, const Frame& f);
  void take(int group);
  void land(int group, const Frame& f);

  PerLeg<Vec3> home_;
  PlantFoot plant_;
  PerLeg<Vec3> feet_{}, from_{};
  PerLeg<bool> lifted_{};
  /** Progress of an extra step, 0 when there is none. */
  PerLeg<double> hop_{};
  Vec3 lastHeading_;
  /** 0 to 0.5: tripod 0 in the air; 0.5 to 1: tripod 1. */
  double phase_ = 0;
  bool resting_ = true;
  /** The first half-step after standing is twice as quick, so that the standing feet do not trail a whole stride. */
  bool starting_ = false;
};

/** Sideways and vertical swing of an antenna, each about -1 to 1. */
struct Sweep { double across, lift; };
/** Two unrelated rhythms, so it never stops. @param side -1 left, 1 right */
ANTCORE_API Sweep sweep(double time, int side);

}  // namespace ant
