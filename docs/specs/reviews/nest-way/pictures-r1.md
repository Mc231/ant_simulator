# Picture review (W8), round 1: finding the way in the nest

| Field | Value |
|---|---|
| Feature / spec | `docs/specs/nest-way.md` |
| Phase | e2e, pictures |
| Round | 1 of max 3 |
| Reviewer | subagent (general-purpose) |
| Date | 2026-12-25 |
| Artifacts reviewed | 17 pictures at 1920×1080 of `e2017f8`: junction, guard room, queen's room, nursery, with and without `F`; walking and standing with reduced motion |
| Verdict | pass |

## Findings and responses

| Id | Severity | Problem | Response |
|---|---|---|---|
| P1 | should | "... to your queen" also with the exit as goal, and beside Orsa | fixed: `GUIDE_TRAIL`, and no text beside her |
| P2 | should | Between stones before a mouth the trail almost disappears | fixed: band 0.13 to 0.22 |
| P3 | should | At the edge of a shaft the trail breaks into pieces | deferred: B-23 |
| P4 | should | The key hint lies over the near trail | deferred: B-23; it goes once walking has been learned |
| P5 | should | At the junction little is readable behind the near arrowhead | better with the stronger band; stones still cover part of it, B-23 |
| P6 | nit | The line moves sideways when walking starts | deferred: B-23 |
| P7 | nit | The nearest arrowhead washes the soil out | fixed: weaker from 1.5 before the eye |
| P8, P9 | nit | Greenish on bright soil; jagged on small stones | deferred: B-23 |
| P10, P11 | nit | With `F` the line is amber like the store; "Guards" and "Guard room" | deferred: B-23 |

Standing still with reduced motion, the waves stand still. Still pictures cannot show shimmer; the owner has played it without naming any.
The new pictures after the fixes were looked at by the implementer only: `docs/pictures/f-14-nest-way.jpg`.
