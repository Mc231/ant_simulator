# Sound, spec review, round 3 (last)

Reviewer: fresh subagent, 2026-12-23. Codex stopped at its usage limit before giving any finding. Verdict: blocked (1 blocker). Verified: S3, S9, S12, S14, S15, S16.
The author disputes nothing. The answers below have not been reviewed again; the code review checks them.

| Id | Severity | Finding | Answer |
|---|---|---|---|
| S17 | blocker | Step limit makes walking limp | fixed: One sound per call, 18 per second with remainder (§6); S6 with the real `Gait` |
| S13 | should | Counting nodes with music running | fixed: Per channel (S10) |
| S18 | should | Level of `ended`, `takeover` | fixed: Go past the state gain, 3 s (§5); S3 |
| S19 | should | Which page has the sliders | fixed: Settings (§5) |
| S20 | should | Cmd+M mutes | fixed: Ignored with Cmd, Ctrl, Alt (§5); S10 |
| S21 | nit | Deliveries too quiet | fixed: `deliver` without place; the other meant for the store (§6) |
| S22 | nit | Seeds, paths, names | fixed: §4.1, §6 |
| S23 | nit | Skipped feet | fixed: §6, S7 |
