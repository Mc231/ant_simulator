# Sound, spec review, round 2

Reviewer: codex (gpt-6-astra), 2026-12-23. Verdict: blocked (3 blockers). Verified: S1, S2, S4 to S8, S10, S11.

| Id | Severity | Finding | Answer |
|---|---|---|---|
| S3 | blocker | Voices full with fewer than 20 unprotected | fixed: Table for every case (§4.2); S8 |
| S9 | should | No colony yet, new colony | fixed: State row, one engine, `cues` per session (§5); S10 |
| S12 | blocker | Tests reject right behaviour | fixed: Steps against given touches; `die`, `takeover` have sounds of their own; S6, S9 |
| S13 | should | Benchmark | fixed: Places, keys, order of runs, counting after rest; S10 |
| S14 | blocker | Pages while the simulation stands | fixed: `cues.scene` per frame and change (§6); S6 |
| S15 | should | `feet` without time and ground | fixed: `dt`, `ground` (§6); S6 |
| S16 | should | Music after danger | fixed: Plan runs on underneath (§4.3); S5 |
