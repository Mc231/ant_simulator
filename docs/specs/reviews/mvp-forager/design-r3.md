# Design review, round 3: mvp-forager

| Field | Value |
|---|---|
| Feature / spec | `docs/specs/mvp-forager.md` |
| Phase | design |
| Round | 3 of max 3 |
| Reviewer | codex (gpt-6-astra) |
| Date | 2026-12-23 |
| Artifacts reviewed | `design/` @ a5bde25 |
| Verdict | blocked (4 blockers); realism goes to the owner |

## Verification of the previous round

D2, D17, D18, D19, D20, D21 verified. D1, D15, D16 not fixed.

## Findings (condensed) and responses

| Id | Severity | Problem | Response | Detail |
|---|---|---|---|---|
| D1 | blocker | Ant still looks assembled up close: antenna collars, leg attachments, smooth lobes | **owner decides** | Implementer: convincing at the play camera, visibly modelled in extreme close-up |
| D15 | blocker | Berry flesh like plastic, thick smooth nest needles, regular seed stripes, stretched branch texture | **owner decides** | Implementer: agreed in part; can be improved in the world slice without changing the design |
| D16 | blocker | Ant softer in scent view | fixed after the round | Glow no longer spills over objects in front of the trail (`look-scent`); not re-reviewed |
| D22 | blocker | Player still holds the piece after delivery | fixed after the round | `look-delivered`; not re-reviewed |
| D23 | should | Ant intersects the branch | fixed after the round | `look-beetle`; not re-reviewed |
| D24 | should | Dropped piece looks carried | fixed after the round | `look-piece`; not re-reviewed |

Reviewer's overall judgement: lighting, blur and ground are convincing, but the frames do not yet meet the macro-photography
goal because prominent objects still look procedurally built.
