# Spec review, round 2: colony

| Field | Value |
|---|---|
| Round | 2 of max 3 |
| Reviewer | codex (gpt-6-astra) |
| Date | 2026-12-23 |
| Verdict | blocked (2 blockers) |

Verified: all of round 1 except S9, S11, S18. The reviewer also computed the smallest distances between rooms (1.69) and to the soil (3.71).

| Id | Severity | Response | Detail |
|---|---|---|---|
| S9 | should | fixed | Helpers are released before a new call; never more than 6 (§5.4) |
| S11 | should | fixed | State `climbing`; way out of the forbidden circle (§5.5) |
| S18 | blocker | fixed | A10 replaced; A11, A13, A14, A18 deferred with the menus (§2) |
| S22 | blocker | fixed | Only the part below the soil is meshed; rim tested in C1, both sides in C15 (§8) |
| S23 | should | fixed | Food bite can be cancelled, bite at an enemy cannot (§6) |
| S24 | should | fixed | Death is certain at 0 (§7); C8 |
| S25 | should | fixed | One unit per press, only at 75 energy or less (§3) |
| S26 | should | fixed | Three scripted scenes with seed, place and durations (§10) |
