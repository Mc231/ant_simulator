# Spec review, round 1: finding the way in the nest

| Field | Value |
|---|---|
| Feature / spec | `docs/specs/nest-way.md` |
| Phase | spec |
| Round | 1 of max 3 |
| Reviewer | subagent (general-purpose), with its own headless simulation of the steering |
| Date | 2026-12-25 |
| Artifacts reviewed | spec @ ffa083d |
| Verdict | blocked (3 blockers) |

Its simulation, 50 ways per setting, `W` alone, spec's numbers (2.4 rad/s, gain 4): walking 12 of 50 over 1.5 times the time (worst 6.3 times), sprinting 34 of 50 over it and 8 that never arrive. At 4 rad/s, gain 6: walking all good, sprinting 16 over and 7 never. Its own reading of §2.2, not the final code.

## Findings and responses

| Id | Severity | Problem | Response | Detail |
|---|---|---|---|---|
| S1 | blocker | A camera that turns at 2.4 rad/s has too wide a circle for tunnels; the ant overshoots and circles, worst when sprinting | fixed | §2.2: the ant's walking direction follows the line, the view only follows it. Proven headless first (slice 1) |
| S2 | blocker | "Every pair with W alone" contradicts "leave it alone when the line is behind"; usual after a talk with Orsa | fixed | §2.2: in rooms it always turns, in tunnels only within 120°. W3 names start directions, also facing Orsa |
| S3 | blocker | A goal that changes under a held `W` turns the player round; "arrival" undefined | fixed | §2.2 (new press of `W` needed), §2.3 (arrival per goal) |
| S4 | should | Only vertical mouse movement resets `sinceMouse` | fixed | §2.2, W2 |
| S5 | should | Does the 1.5 s hold after A/D too? | fixed | Yes, §2.2, W2 |
| S6 | should | Nobody owns the choice | fixed | §3: `Session` |
| S7 | should | The caption is made in `render/minimap.ts`; strings missing | fixed | §2.4, §3 |
| S8 | should | Cost of a line that is always on is only assumed; the gate would not show it | fixed | §3, W7 |
| S9 | should | One strength for grey and light: no fade possible | fixed | §3 |
| S10 | should | Reduced motion missing | fixed | §2.6 |
| S11 | should | The nearest clod or meat changes by walking, and with it goal and choice | fixed | §2.3 |
| S12 | should | Presses of `B` without effect | fixed | §2.3 |
| S13 | should | A chosen queen or nursery ends inside Orsa or under Tilly | fixed | §2.3 |
| S14 | should | States not defined | fixed | §2.7 |
| S15 | should | Ending up on ceilings is named as a fault but has no remedy | fixed | §1 target, §2.2, W3 |
| S16 | should | The line is shorter than most ways, unsuitable as a measure | fixed | §1 uses the length of `wayOf` |
| S17 | should | Hints are stored per browser, not per colony | fixed | §2.5 |
| S18 | should | Two texts become wrong | fixed | §2.5 |
| S19 | nit | Choice missing in the renewal key | fixed | §3 |
| S20 | nit | Work the line out once and share it | fixed | §3 |
| S21 | nit | Mouse and keys belong in `camera.test.ts` | fixed | §4 |
