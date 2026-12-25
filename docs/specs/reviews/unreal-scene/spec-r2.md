# Spec review, round 2: unreal-scene

| Field | Value |
|---|---|
| Feature / spec | `docs/specs/unreal-scene.md` |
| Phase | spec |
| Round | 2 of max 3 |
| Reviewer | subagent (general-purpose), the same as in round 1 |
| Date | 2026-12-25 |
| Artifacts reviewed | the spec after round 1, not committed |
| Verdict | blocked (1 blocker) |

## Findings

| Id | Severity | Location | Problem | Why it matters | Suggested fix |
|---|---|---|---|---|---|
| T1 | blocker | §3 `exact.bin`, X1 | **"At most 0.01 off between the knots" does not hold at a spacing of 0.04.** I rebuilt the relief from the two height pictures (1024 px, web formula, soil and litter mixed as in `terrain.ts`), within 14 of the entrance. About 2% of places are off by more than 0.01, the worst by about 0.09. That is some 200 of X1's 10,000 points. At 0.02 it is still about 0.13% (13 points), worst 0.05. The litter picture has steps between neighbouring pixels. My picture resizing is not Chrome's, so the figures are approximate, but far from the limit. | X1 cannot pass as written, however well the code is translated. | Make the table itself the exact ground: `AntCore` against the same bilinear formula on the table, within 0.001. Report the difference from the web's height separately, e.g. 99th percentile at most 0.02 with no limit on the maximum. A spacing of 0.04 is then fine. |
| T2 | should | X2, §5 export | **"The recording runs the web version's own code in Node, over the exported tables" is not possible for all of it.** (a) The edge at 14 does not exist in the web code (`Locomotion` has a square at 99.5), so a walk "along the edge" cannot be recorded from it. (b) `plant` and the soft surface are closed inside `createClimbWorld`, which works out its own knots from a height function and needs a BVH of solids; it does not accept `soft.bin`. (c) Leg and antenna poses sit inside `createAnt`, which loads the model by `fetch`. | Whoever builds it must either change the web version or rewrite these parts for the recording, and then X2 and X3 compare a translation with another translation. | Say which parts are original (`Nest`, `airWorld`, `Locomotion`, `Gait`, `FollowCamera`) and which are a small copy in `tools/unreal-export/`, checked once against `__ant.ground.plant` and the real poses in Chrome. Test the edge separately: never beyond 14, slides, no recording. |
| T3 | should | §5 "Steps" | **30 steps are too few for the gait's picture.** I ran `gait.ts` on flat ground. At 5 units/s a foot has 2.2 samples in the air per swing, at 9 units/s 1.5. The highest lift jumps between 0.07 and 0.18 from step to step when running; at 144 pictures it is a steady 0.13. Straight lines between samples also make a carrying foot slide. | P4, the film and "legs step in the tripod gait" are judged by eye, and the Unreal ant would walk worse than the web one, for a reason that has nothing to do with Unreal. | Nothing in the rules depends on the feet. Run `Gait` and `AntPose` per picture as the web does, outside the exact comparison of X5. Or run the gait in fixed sub-steps (e.g. 120 per second), which stays exactly repeatable. |
| T4 | should | §5 "Steps" | **The view jumps back at every step.** The picture shows a turn between the last two steps, plus the mouse turn not yet used. When a step uses that turn, "not yet used" falls to zero while the blend starts again at the *previous* step, so the turn just shown disappears and comes back over the next 33 ms. | Jerky looking round, 30 times a second, in the main thing the owner will try by hand. | Take turn and tilt from the *newest* step plus the unused input, without blending. Blend only the place and the up direction. Add a test: with a steady mouse the drawn turn never goes backwards. |
| T5 | should | §3 "Fine relief", X3 | The walls are pushed *outwards* by up to 0.05 while the feet stand on the unpushed surface. The feet then hang up to 0.05 above the soil seen, a third of the body's height (`STANCE` 0.155). X3 measures against the surface of the rules and does not notice. Finely divided E–J1 and J1 also meet coarse neighbours (0.13) at the cuts, where only corners that both share stay closed. | "Stand on the soil" fails in the picture; cracks may show or leak light at the mouths in J1. | At most 0.02, or centred on the surface of the rules. Fade the push to zero at the cuts and keep the coarse edge there. Check the gap between feet and the *drawn* wall in the scene. |
| T6 | should | §3 table | Two things to be drawn have no source. (a) The thatch: up to 4,600 pieces made in `render/sets.ts` with its own seed. It is in the body's height but in no exported file or list of parts. (b) The mix of soil and litter (`leafiness`), which the ground's material needs; `ground.bin` does not mention it. | Without thatch the ant floats up to 0.25 above the mound and the rim of the hole lies open. Without the mix the soil in P1 looks different. | Add `thatch.bin` (matrices and the strand's shape) and one more value per corner of `ground.bin`. |
| T7 | should | §3 "beyond 15" | The web's things do not keep that distance. The stone at (9, −15) with r 2.6 begins at 14.9. The slabs of bark at (14, 8) and (−17, 6) reach up to about 4 and 6 from their middles, so possibly to 12. From behind, the camera stands up to 3.5 behind the ant, i.e. at 17.5, and no longer knows stones as obstacles. | The ant may walk through bark, and the camera may look out of a stone. | Move or drop these three (note it for P1), or keep everything solid beyond 18.5. |
| T8 | should | §3 `ground.bin` | Rings round the origin that stay there are coarse away from the middle: spacing 0.08 from 4.5 on, 0.16 from 9 to 14. In the web the finest ring moves with the ant. Drawn ground and `exact.bin` then differ by more than 0.03 at about 8% of places between 9 and 14, at worst about 0.16. | Feet sink or hang visibly on the outer part of the walk. | Spacing 0.04 for the whole circle of 14.5 on the Mac (about 0.8 million triangles, well within the limit), coarser rings only beyond. |
| T9 | nit | §7 iPhone | 2622×1206 is the size of the iPhone 17 Pro; the Pro Max has 2868×1320 (from memory, not looked up). Unreal's profile for it draws at a scale factor of 2, which would give about 1912×880. | A share of an unknown size says little. | "Native size; scale factor set to 3; the real size is reported." |
| T10 | nit | §3 | "Out to 160": the web's six rings end at 143. "About 4 MB" is low: `exact.bin` alone is 2.6 MB, the walls about 2.8 MB before the finer division. `soft.bin` needs its first knot written down, since the web's knots start at −102 and do not fall on ±20. | Small surprises. | Correct the numbers; store origin, spacing and size in each file. |
| T11 | nit | §3 axes, X4 | The formula is right: it changes handedness once, and right stays right. Not said: which way round the triangles must run afterwards, and that normals take the same turn without the factor 100. Python and C++ would also each hold the formula. | Walls seen from the wrong side are invisible. | State the order of corners. Let X4 check that the wall faces inwards. Make the export write Unreal's values, or let Python call the C++ function. |
| T12 | nit | §1, §9 | "Three pairs of pictures", but §6 has four. X7, X9, X10 and X11 are not assigned to slices. "Exceptions are listed in §9" points to a slice, not a list. | Tidiness. | "Four pairs"; name the tests per slice. |

**Checked, no fault found:**
- Table ranges: feet and rays reach at most about 15 and the camera from behind 17.7, so ±16 and ±20 suffice. The nest lies within ±15.5, and below ground `exact` is not needed near its walls.
- Sun of 35° and 5200 K matches `game/daylight.ts` at second 0.
- The ant without hair has 120,500 triangles, so 500,000 on the phone is possible with reduced ground and walls.
- The order of the slices is sound, and slice 5 rightly does not wait for slice 4.

**Not checked:** anything in a running Unreal, and iOS behaviour. No new engine claims were looked up in this round.

## Responses (implementer)

| Id | Response | Detail |
|---|---|---|
| T1 | fixed | §3, X1: the table is the ground; difference from the web version reported, 99th percentile at most 0.02 |
| T2 | fixed | X2, X2b, X3: which parts are original, which are copies and how those are checked; the edge has its own test |
| T3 | fixed | §5: `Gait` and `AntPose` once per picture; X3 at three rates |
| T4 | fixed | §5 "Drawing"; X5 tests that the turn never goes back |
| T5 | fixed | §3 "Fine relief": at most 0.02 either way, nothing at the cuts; X4 measures feet against what is drawn |
| T6 | fixed | §3: `thatch.bin`, `leafiness` in `ground.bin` |
| T7 | fixed | §3: nothing high within 18.5; the three things are left out on both sides |
| T8 | fixed | §3: 0.04 within 14.5, 0.08 on the phone |
| T9 | fixed | §7 |
| T10 | fixed | §3 |
| T11 | fixed | §3; X4 |
| T12 | fixed | §1, §9 |

## Verification of the previous round

| Id | Result | Note |
|---|---|---|
| S1 | verified | Both surfaces, `AirWorld`, `Plant`, `Body` and the speeds are named; solids, stems and capsules are left out. The precision given for `exact.bin` is a new fault: T1 |
| S2 | verified | View and gait run per step, input is defined per step, X5 compares exact state. Side effects: T3, T4 |
| S3 | verified | Build type, percentile, no vsync, 120 Hz and output size are stated. The phone's size is wrong: T9 |
| S4 | verified | |
| S5 | verified | Pieces, a check in slice 3, and hardware ray tracing as the way out |
| S6 | verified | |
| S7 | verified | Data is committed, prerequisites are checked by `make.sh` |
| S8 | verified | Hole and rim are defined, X4 checks the opening. Thatch: T6 |
| S9 | verified | Edge at 14, ground out to the rim. Things near the edge: T7 |
| S10 | verified | |
| S11 | verified | Same metric; the difference in content is stated openly |
| S12 | verified | |
| S13 | verified | |
| S14 | verified | |
| S15 | verified | Relief and triangle limits are given. Side effect on the feet: T5 |
| S16 | verified | |
| S17 | verified | The iPhone moves to slice 4. The trials of import and packaging are left aside, as you asked |
| S18 | verified | |
| S19 | verified | |
| S20 | verified | |
| S21 | verified | |
| S22 | verified | |
| S23 | verified | |
| S24 | verified | The place of the bundle id is still unsaid; harmless |
