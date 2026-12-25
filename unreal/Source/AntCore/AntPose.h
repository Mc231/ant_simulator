#pragma once
#include "Api.h"
#include "Gait.h"

namespace ant {

/** One leg of the model, in units of the game: x right, y up, -z ahead. `rig.json` holds the numbers. */
struct LegRig {
  /** Where it begins, and which way the coxa goes from there. */
  Vec3 hip, coxaDir;
  double coxa = 0, femur = 0, tibia = 0, tarsus = 0;
};
struct Rig {
  PerLeg<LegRig> legs;
  /** Resting places of the feet for the gait: x right, y up, z ahead. */
  PerLeg<Vec3> home;
  /** Places of head and gaster in the body. */
  Vec3 head, gaster;
};

/** A place, and the directions of the own axes there: right, up and back. */
struct Placement {
  Vec3 at, x{1, 0, 0}, y{0, 1, 0}, z{0, 0, 1};
};
/** A place in `p`, seen from outside; and the other way round. */
ANTCORE_API Vec3 outOf(const Placement& p, const Vec3& v);
ANTCORE_API Vec3 into(const Placement& p, const Vec3& v);
/** What stands in `parent`, seen from outside. */
ANTCORE_API Placement within(const Placement& parent, const Placement& child);

/** The eyes of the ant in first person. */
struct Eyes {
  Vec3 position, look, up, forward, kept;
};

/** Where every moving part of the model is. The parts have their beginning at their own origin and run along their -z. */
struct Pose {
  /** The body, in the world. */
  Placement root;
  /** In the body. */
  struct LegPose { Placement coxa, femur, tibia, tarsus; };
  PerLeg<LegPose> legs;
  Placement head, gaster;
  /** In the head, left and right. */
  std::array<Placement, 2> scape, funiculus;
};

/** Legs, head and antennae of the player (`drive` in `src/render/ant.ts`). @param time seconds of play */
ANTCORE_API Pose poseOf(const Rig& rig, double time, const Frame& frame, const PerLeg<Vec3>& feet);

/**
 * Puts the body where the eyes cannot see it (`behindEyes` in `src/render/feelers.ts`). Where a wall keeps the eyes back it goes back with them, and when they look
 * down it nods with them: the antennae stay in the picture, but the ant never sees the top of its own head.
 */
ANTCORE_API Placement behindEyes(const Placement& root, const Eyes& eyes);

}  // namespace ant
