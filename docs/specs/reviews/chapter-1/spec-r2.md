# Chapter 1, spec review, round 2

Reviewer: codex (gpt-6-astra), 2026-12-23. Verdict: blocked (3 blockers). Verified: S1 to S7, S11 to S21.

| Id | Severity | Finding | Answer |
|---|---|---|---|
| S8 | should | Solo damage exceeds recovery | fixed: Recovery 5 per second against at most 3.2; test up to 600 s (§7, Q10) |
| S9 | blocker | Step of S1 not saved | fixed: `s1Step`, `s1TickDead`, Nettle's place after loading (§9.2) |
| S10 | blocker | Repair turns finished quests back | fixed: Only `active` quests become `ready`; repairing twice changes nothing; no rewards by loading (§9.2) |
| S22 | blocker | Colony of one ant rejected | fixed: Valid (§9.2); Q11 |
| S23 | should | Four marchers without a place | fixed: Wait and replace (§7); Q9 |
| S24 | should | Leap without a target | fixed: Needs one; lands anyway once crouched (§7) |
| S25 | should | Second march, cleaning up | fixed: One march, `lost` after every end (§7) |
| S26 | should | Reserved loads get lost | fixed: Back into the wall (§4) |
| S27 | should | Where pages lead, what Continue does | fixed: §9.1; Q14 |
