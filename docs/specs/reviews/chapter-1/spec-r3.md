# Chapter 1, spec review, round 3 (last)

Reviewer: codex (gpt-6-astra), 2026-12-23. Verdict: blocked (3 blockers). Verified: S22, S23, S24, S26.
The author disputes nothing. The answers below have not been reviewed again; the code review checks them against the code.

| Id | Severity | Finding | Answer |
|---|---|---|---|
| S8 | should | Recovery timer, first sprays | fixed: From the start of the fight; 540 in Q10 (§7) |
| S9 | should | Tick killed before the quest comes back | fixed: `s1TickDead` is kept (§9.2) |
| S10 | blocker | Repair rules contradict | fixed: Order of precedence; wrong type rejected (§9.2) |
| S25 | should | `lost` ants work again before they are home | fixed: State `homing` (§7) |
| S27 | should | Continue with blocked storage | fixed: Also for a game in memory (§9.1) |
| S28 | should | Damage to Nettle | fixed: Only what she does counts as a nestmate's (§6) |
| S29 | blocker | Frozen figures in a second key | fixed: `end` in `ant.save`; `ant.chapter` is a copy (§9.2, §9.3) |
| S30 | blocker | Store above 5000 | fixed: Counts and visible pile, no limit (§9.2) |
| S31 | should | No save at the start of a fight | fixed: Added (§9.2) |
