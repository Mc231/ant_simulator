# Spec review, round 2: mvp-forager

| Field | Value |
|---|---|
| Feature / spec | `docs/specs/mvp-forager.md` |
| Phase | spec |
| Round | 2 of max 3 |
| Reviewer | codex (gpt-6-astra) |
| Date | 2026-12-23 |
| Artifacts reviewed | spec after round 1 (committed as c1fabb0) |
| Verdict | blocked (1 blocker) |

## Verification of the previous round

S1–S4, S6, S8–S13 verified. S5 and S7 not fixed.

## Findings (condensed) and responses

| Id | Severity | Location | Problem and why it matters | Response | Detail |
|---|---|---|---|---|---|
| S5 | blocker | §4.2, §3, §10 | No criterion for step rate, antenna motion and tracking, or the sun's progression | fixed | Measurable rules in §3 and §4.2; A9 extended, A24 added |
| S7 | should | §8 | Closing the first run makes the second look like the first | fixed | `ant.firstRun` is written when the first run starts |
| S14 | should | §5 | The 0.001 cutoff stops all diffusion into empty cells | fixed | Cutoff is now 1e-6; trail lifetimes simulated (about 60 s diagonal, 85 s straight); A4 and A6 extended, including F2 |
| S15 | should | §5 | Random-walk step ambiguous | fixed | Per-tick standard deviation 40° × √(1/30) |
| S16 | should | §5 | Trail entry neighbourhood, threshold, fallback and sensor sampling undefined | fixed | 8 neighbours at ≥ 0.05, ties, fallback; bilinear sensors; A5 fixture |
| S17 | should | §8 | Fractional "slowest 1%" | fixed | Rounded up; A23 case at 301 samples |
