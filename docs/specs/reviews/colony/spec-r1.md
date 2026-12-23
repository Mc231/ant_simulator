# Spec review, round 1: colony

| Field | Value |
|---|---|
| Feature / spec | `docs/specs/colony.md` |
| Phase | spec |
| Round | 1 of max 3 |
| Reviewer | codex (gpt-6-astra) |
| Date | 2026-12-23 |
| Verdict | blocked (17 blockers) |

## Findings and responses

| Id | Severity | Response | Detail |
|---|---|---|---|
| S1 | blocker | fixed | Health, starvation, takeover moved into step 1; tests carry their step (§2, §10) |
| S2 | blocker | fixed | Datum `y0`, control points, radii, spacing; shaft term removed, entrance cut (§4.1, §8); C1 |
| S3 | blocker | fixed | One distance function for soil and nest, new lost-ant rule (§4.2); C2 |
| S4 | should | fixed | 0.7 in, 0.5 out, 0.6 when placed (§4.2) |
| S5 | blocker | fixed | Kinds in the simulation, typed store, order of eating and showing (§3, §4.3) |
| S6 | blocker | fixed | Eight caretakers are scenery and never counted (§4.5) |
| S7 | blocker | fixed | Target rule, second check, tick counts, interruption (§5.2) |
| S8 | blocker | fixed | One spray per press, spacing, timer; "turns away" removed, acid flips (§5.3, §5.5) |
| S9 | blocker | fixed | State `helping` with target, reach, end, repeat, above ground only (§5.4) |
| S10 | blocker | fixed | Armour by angle in the tick's own frame (§5.5) |
| S11 | blocker | fixed | Transition table completed with priorities; one attached tick (§5.5) |
| S12 | blocker | fixed | Blade catalogue with ids, shuffle, retry (§5.5) |
| S13 | blocker | fixed | Dying and takeover defined (§7) |
| S14 | blocker | fixed | Hint `tick` stored; state message separate (§5.6) |
| S15 | blocker | fixed | No version change; optional fields (§9) |
| S16 | blocker | fixed | `deathsFirst600S`; frame rate from the benchmark; `maxAnts` dropped; writing wired (§1, §9) |
| S17 | blocker | fixed | C13, C15, C16 and C3 extended |
| S18 | blocker | fixed | E2E set-up in step 1; replaced criteria listed (§2) |
| S19 | should | fixed | No healing at energy 0 (§5.1) |
| S20 | should | fixed | Lengths, ties, colour and pattern table (§4.4) |
| S21 | should | fixed | Histogram and 40-piece limit (§3, §9) |
