# Code review 2: nest, digging, walking in the nest

Reviewer: Codex (gpt-6-astra), 2026-12-24, commit 25e037d, reading only. No blockers.

| Id | Severity | Where | Fault | Suggested fix | Answer |
|---|---|---|---|---|---|
| N1 | should | `sim/brood.ts` restore, `game/save.ts` repair | A save with 59 nestmates and a ripe cocoon leads to 61 ants: the limit of 60 forgets the player | Budget with the player counted, also for saves with 60 nestmates | fixed: `repair` in `game/save.ts` budgets with the player: at most 59 nestmates, and brood up to 59 with them. A save with 60 nestmates, which only this fault could make, loads with 59. `Brood.restore` gets its data from there and is unchanged. Spec §9.2 changed. Tests with 58, 59 and 60 nestmates in `save.test.ts` |
| N2 | should | `game/signs.ts` guideLine, `game/goals.ts` | In room D the line on F aims at the middle of the room, which no ant on a wall can reach, and wanders until its steps are used up | End at a place on the wall where one can dig | fixed: the star "Dig here" stands on the floor of D as it is dug now (`starOf` in `game/goals.ts`), and the line runs up to 0.3 before a place on the floor (`guideLine` in `game/signs.ts`). The star "Store" of M1 and M3 had the same fault and stands on the floor too. Tests at every stage in `signs.test.ts` |
| N3 | should | `sim/airworld.test.ts` | The test "walks through D in every stage" also passes if the ant never leaves G | Assert arrival at every point | fixed: the test asserts arrival at every point. No fault in walking: the one point not reached hung in the air of the finished room, being a point of the tunnel's axis inside it. The test now takes tunnel points outside the rooms, and places on the floors |
| N4 | nit | `render/nest-people.ts` | Tilt of the brood in D is worked out at the stage of loading and not renewed | Work it out for the finished room | fixed: `createNestPeople` in `render/nest-people.ts` works the tilt out in a nest whose room D is finished |
| N5 | nit | `render/loose.ts`, `render/crumbs.ts` | In a pause during a fall unchanged data is sent to the graphics card in every picture | Skip when time stands still | fixed: `loose.ts` compares time and `alpha` of what falls, `crumbs.ts` sends nothing while `dt` is 0 and no new burst came |

Checked and found right: no load lost or doubled (player, helpers, death, takeover, alarm); stages; second colony in the same page; collisions at every stage; places and caretakers in D only after M2; soil is no food; determinism and layers; graphics resources across colonies.
