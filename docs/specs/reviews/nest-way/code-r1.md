# Code review, round 1: finding the way in the nest

| Field | Value |
|---|---|
| Feature / spec | `docs/specs/nest-way.md` |
| Phase | code |
| Round | 1 of max 3 |
| Reviewer | subagent (general-purpose); Codex lost its connection |
| Date | 2026-12-25 |
| Artifacts reviewed | diff `f0df947...77df50f`, read only, without a browser |
| Verdict | blocked (1 blocker) |

## Findings

| Id | Severity | Location | Problem | Why it matters | Suggested fix |
|---|---|---|---|---|---|
| C1 | blocker | `src/game/heading.ts`, `Follower.find` | Only the present goal is compared with the one at the press. When the first goal comes back under a held `W`, following starts again; §2.2 wants a new press | Reproduced: on arrival at a chosen store the star counts again and the ant turns round by itself; the same after the whole round of `B` | Remember the change until `W` is let go |
| C2 | nit | `src/render/guide.ts`, `lay` | The waves move on by whole points when the line is worked out anew | Arrowheads jump by 0.05 to 0.15, also with reduced motion (§2.6) | Use the true way along the old line |
| C3 | should | `docs/roadmap.md` | F-14 still "Spec in review", no line for the owner to test, F-05 still says to hold `F` | A new session would think nothing is built | Bring it up to date |

## Responses (implementer)

| Id | Response | Detail |
|---|---|---|
| C1 | fixed | `Follower.goal` is emptied at a change and stays so until `W` is let go or the ant is outside; seen also while the player steers or falls. Three new tests, two of which failed before |
| C2 | fixed in the main | `shift` in `heading.ts`, with tests. Walking with `W`, the middle jump falls from 0.066 to 0.018 of a wave (simulated). Some remain where the new line takes another course; to be looked at in W8 |
| C3 | fixed | F-14 row, line for the owner, F-05 row |
