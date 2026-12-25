# Spec review, round 3: unreal-scene

| Field | Value |
|---|---|
| Feature / spec | `docs/specs/unreal-scene.md` |
| Phase | spec |
| Round | 3 of max 3 |
| Reviewer | subagent (general-purpose), the same as in rounds 1 and 2 |
| Date | 2026-12-25 |
| Artifacts reviewed | the spec after round 2, not committed |
| Verdict | pass |

## Findings

| Id | Severity | Location | Problem | Why it matters | Suggested fix |
|---|---|---|---|---|---|
| U1 | should | §8 X4 against §3 `exact.bin`, `ground.bin` | The drawn ground has no thatch height, the feet stand on a surface that has it (up to 0.25 between 0.8 and 4 from the entrance) | X4 fails round the entrance although all is right; P4 stands in that zone | Measure against drawn ground plus `mound` there; take P4 at 5 to 6 from the entrance |

Also noted: an almost empty room at 16.2 ms leaves nearly no room under 16.6 ms, so slice 3 will probably need the remedies. The pauses of the first start have to be reported too. The full thatch has about a million triangles and must be thinned out on the phone.

## Responses (implementer)

| Id | Response | Detail |
|---|---|---|
| U1 | fixed | X4 and P4 (§6) changed as suggested |

## Verification of the previous round

T1 to T12: verified.
