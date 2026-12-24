# Code review 3: the boss fight, Nettle, sound

Reviewer: Codex (gpt-6-astra), 2026-12-24, commit a6e8823, reading only, with short trial runs in memory. No blockers.

| Id | Severity | Where | Fault | Suggested fix | Answer |
|---|---|---|---|---|---|
| R3-1 | should | `game/session.ts` tick, `judge` | A player who starves in a fight: `judge()` runs before the harm of starving, so the fight goes on for one more tick, in which the boss can even die. §7.1 wants the end in the same tick. Reproduced: energy 0, health 0.01, boss held at 0.4 health by eight | Judge the fight after all harm to the player and before another turn of the boss; test | open |
| R3-2 | should | `sim/march.ts` ready, `sim/nestmates.ts` march | Ants on their way home (`homing`) count for a new march and are called again, against §7. The test in `boss.test.ts` calls `march(0, …)` and cannot see it | Leave them out of the count and the choice; test with a real second talk | open |
| R3-3 | should | `sim/tick.ts` Ticks | Only the first places of the ticks keep 20 away from Nettle's place; one that comes back later may sit 1 away from it | Leave those blades out for good; test after her guard is gone | open |
| R3-4 | should | `game/session.ts` reward, advance | The figures of the chapter are frozen before births and deaths of the same tick are counted. Reproduced: `born` in the tick of the last line, `end.births` one too few | Take the figures at the end of the tick; test | open |
| R3-5 | should | `render/hearing.ts` | `Snapshot.battle` is never filled, so the danger music can end in a fight | Fill it; make the field required | filled in `render/hearing.ts` with F-07; the field is still optional |
| R3-6 | nit | `game/session.ts` talk | Talking has no place, so whoever calls out from afar sounds close and in the middle | Give the place of the speaker | open |
| R3-7 | should | `game/companion.test.ts` | "Through every room" passes even if nobody arrives: what the helpers give back is not looked at | Assert arrival on every way | open |

Checked and found right: saving before, not in, and after a fight; old saves with M3 done open M4; S1 and M4 across saving and loading; death, takeover and dying out in a fight; M3 turned in while Nettle is down; chance of the game apart from that of the sound; one sound system for all colonies of a visit, without further listeners.
