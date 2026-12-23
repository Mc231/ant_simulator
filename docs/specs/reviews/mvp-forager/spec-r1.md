# Spec review, round 1: mvp-forager

| Field | Value |
|---|---|
| Feature / spec | `docs/specs/mvp-forager.md` |
| Phase | spec |
| Round | 1 of max 3 |
| Reviewer | codex (gpt-6-astra) |
| Date | 2026-12-23 |
| Artifacts reviewed | first draft of the spec (no git repository yet) |
| Verdict | blocked (6 blockers) |

## Findings (condensed) and responses

| Id | Severity | Location | Problem and why it matters | Response | Detail |
|---|---|---|---|---|---|
| S1 | blocker | §4.5, §5, A4, A6 | Scent deposit, diffusion, edges, home gradient and raised-surface mapping undefined; recruitment depends on them | fixed | §5 has equations, constants and order; the home field is now a static flow field; A6 fixes the route and speed |
| S2 | blocker | §5 | Recruitment entry, trail steering at bends and some transitions missing | fixed | §5 state table with sensors, guards, `lost` and `resting` states, recruitment cell choice |
| S3 | blocker | §4.1, A7 | "Below" ambiguous upside down; no rule for moving onto walls and overhangs | fixed | §4.1 three ordered probes, detach and recovery rules; A7 fixtures |
| S4 | blocker | §2, §9 | No backlog policy; the run clock is not defined | fixed | §2 clock and tick order; A1 stalled-frame test |
| S5 | blocker | §10 | Several behaviours untested; no complete win scenario although a win needs 4+ units from F3 | fixed | §2 states the F3 requirement; A11 and A14 extended; A19–A22 added |
| S6 | blocker | §1, §8, A15 | Frame-rate formulas and benchmark undefined | fixed | §8 definitions and benchmark; A23 added |
| S7 | should | §1, §8 | First run not identifiable; field meanings and nulls missing | fixed | §8 field table, `ant.firstRun`, `firstPlayerDeliveryS` |
| S8 | should | §4.1 | Backward, diagonal, sprint and stopping rules | fixed | §4.1: always head first, normalised, linear ramp |
| S9 | should | §4.3, §2 | Refill and drain combination, order, simultaneous losses | fixed | §4.3 and §2 |
| S10 | should | §4.4 | Loose-piece radius and choice; delivery trigger | fixed | §4.4: 1.5 units, nearest then oldest; occupancy based |
| S11 | should | §6 | Pointer-lock failure, held keys and bite on pause | fixed | §6 pointer-lock rule; A11 |
| S12 | should | §6, §8 | Failed writes, validation, abandoned runs | fixed | §6 and §8; A8 |
| S13 | should | §6 | Hint completion and missing defaults | fixed | §6 hint table and defaults |
