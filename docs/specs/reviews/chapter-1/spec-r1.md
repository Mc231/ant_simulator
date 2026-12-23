# Chapter 1, spec review, round 1

Reviewer: codex (gpt-6-astra), 2026-12-23. Verdict: blocked (10 blockers).

| Id | Severity | Finding | Answer |
|---|---|---|---|
| S1 | blocker | Queen out of talking range | fixed: Characters stand on the floor, own heights, Orsa 2.2 (§5); real-key test Q14 |
| S2 | blocker | Birth places run out | fixed: Places are given back after 20 s or a takeover (§3); Q1 |
| S3 | blocker | More than 12 loads possible | fixed: 12 loads exist in all, five places they can be (§4); Q2 |
| S4 | blocker | End of M4 split over two characters | fixed: Old Bark's line is a call-out; only Orsa's talk ends the quest (§5, §7) |
| S5 | blocker | Boss has no body to hit | fixed: Two spheres, eight leg places, pushing out, who bites from where (§7) |
| S6 | blocker | Boss states without priority | fixed: Order column, timers, leap kept inside the circle, damage per kind of ant (§7) |
| S7 | blocker | Retreat never ends the fight | fixed: Ends in the nest or beyond 25 for 5 s; saving resumes (§7); Q14 |
| S8 | blocker | Boss can be beaten by circling | fixed: Belly closed unless held, recovery, 600 health, three scripts (§7, Q10) |
| S9 | blocker | Save cannot rebuild everything | fixed: Field table, what is worked out, what is reset (§9.2) |
| S10 | blocker | No validation rules | fixed: Ranges, defaults, repair order, rejection (§9.2) |
| S11 | should | Copy of a broken save may be lost | fixed: Two copies, original kept until a copy is written (§9.2) |
| S12 | should | Input while pages are open | fixed: §9.1 |
| S13 | should | Order and tracking of quests | fixed: §5 |
| S14 | should | Choice of blades unclear | fixed: One algorithm, same in every game (§5) |
| S15 | should | Digging against other uses of E | fixed: Order of `E`, cancelling, places only from M2 done (§3 to §5) |
| S16 | should | Nettle waiting, down, against the boss | fixed: §6 |
| S17 | should | Figures undefined | fixed: §9.3 |
| S18 | should | Economy not shown | fixed: Budget and script in Q12 |
| S19 | should | Texts, ids, accessibility | fixed: Table and rules in §9.1, Q16 |
| S20 | should | Four whole meshes, benchmark | fixed: Own small mesh for D, limits, benchmark (§4, §12) |
| S21 | nit | 20–30 or 20–40 minutes | fixed: 1200 to 1800 s |
