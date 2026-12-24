# Code review 1: fighting, food, saving, quests

Reviewer: Codex (gpt-6-astra), 2026-12-24, commit d405570, reading only. No blockers. Not in scope: `nest.ts`, drawing.

| Id | Severity | Where | Fault | Suggested fix | Answer |
|---|---|---|---|---|---|
| R1 | should | `game/save.ts` snapshot, repair | With 40 loose pieces, what ants carry is added as loose food and pushes out the oldest: saving loses food | Keep carried food apart from the limit of 40 | fixed: `carried` and `load` in the save, apart from `loose`; whoever carried goes on carrying (`Colony.carryOn`, `Session.restore`). Never lies loose, so the 40 do not matter. §3.1, §9.2; test in `save.test.ts` |
| R2 | should | `game/session.ts` restore, `sim/brood.ts` | Loading a poor colony of fewer than 5 ants before M1 is done sets the rhythm to ripe; the queen then lays for food although M1 is active | Paid eggs need `laying` | fixed in `sim/brood.ts`: paid eggs need `laying`, and the rhythm stands at 0 until it is on, so that the first egg after M1 also waits its 15 s. Test in `save.test.ts` |
| R3 | should | `game/session.ts` tick | A player killed by a tick in this step still bites, takes or drops food in it | No actions at health 0 | fixed: `Session.acts`; at 0 health hands, call and scent rest from the blow on. `session.test.ts` |
| R4 | should | `sim/tick.ts` | A second tick can attack a helper that the first has just killed, and a dead helper can finish pulling off a tick | Only helpers with health count | fixed in `sim/tick.ts`: both look at `health`, not only at the state. `tick.test.ts` |
| R5 | should | `game/session.ts`, `sim/tick.ts` | A kill by a helper is counted one step late; a save in between loses it | Count deaths after the helpers' attacks | fixed: `Ticks.count()`, called after the nestmates' turn, instead of counting in `Ticks.step`. `session.test.ts` |
| R6 | should | `game/session.ts` | Acid key held at death and let go while dying: the first press of the next ant does nothing | Reset the key at takeover | fixed, but not by a reset at takeover, which would spray at once with the key still held: the key is watched in every tick, also while dying. `session.test.ts` |

Checked and found right: bite timing, armour, acid; alarm; carcasses; reserved loose pieces; takeover and brood fallback; dialogue and M1 rewards; quests not made yet; broken saves; resting places and trails; layers and determinism.
