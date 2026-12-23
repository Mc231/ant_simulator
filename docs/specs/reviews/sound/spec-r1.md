# Sound, spec review, round 1

Reviewer: codex (gpt-6-astra), 2026-12-23. Verdict: blocked (4 blockers).

| Id | Severity | Finding | Answer |
|---|---|---|---|
| S1 | blocker | Steps against the frame order of the legs | fixed: `Gait.touched`, `Plant` with ground, `cues.feet` per frame (§6); S7 |
| S2 | blocker | Music needs a clock of its own | fixed: Sound time given in as a number, asking ahead, gaps (§6); S5 |
| S3 | blocker | Voice limit contradicts itself | fixed: What counts, kept places, who gives way (§4.2); S8 |
| S4 | blocker | Music at 0 silences all | fixed: Gains per channel (§5); S9 |
| S5 | should | Events have no place | fixed: `session.heard`, quest signals (§6) |
| S6 | should | Near ticks and ants undefined | fixed: §4.2; S2 |
| S7 | should | Danger 5 or 10 s | fixed: Causes and one end time (§4.3); S4 |
| S8 | should | Dying, pages, end overlap | fixed: State table, lowest counts (§5); S3 |
| S9 | should | Life of the sound system | fixed: State table (§5); S10 |
| S10 | should | Checking of settings | fixed: Checked like `volume` today (§5); S8 |
| S11 | should | `M`, ids, live region | fixed: §5; S10 |
| S12 | should | Tests reject right behaviour | fixed: S5, S9, S10 rewritten |
| S13 | should | Benchmark not repeatable | fixed: §1, S10 |
