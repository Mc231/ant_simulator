# Design review, round 2: mvp-forager

| Field | Value |
|---|---|
| Feature / spec | `docs/specs/mvp-forager.md` |
| Phase | design |
| Round | 2 of max 3 |
| Reviewer | codex (gpt-6-astra) |
| Date | 2026-12-23 |
| Artifacts reviewed | `design/` @ 0417cbd |
| Verdict | blocked (5 blockers) |

## Verification of the previous round

D3 to D10, D12 and D13 verified. D11 and D14: deferral accepted. D1 and D2 not fixed.

## Findings (condensed) and responses

| Id | Severity | Problem | Response | Detail |
|---|---|---|---|---|
| D1 | blocker | Antennae still beaded, eyes like buttons, constructed joints | fixed | Segment ends now 84–96% of full width; eyes flatter and set into the head; darker cuticle. See `look-face`, `look-hero` |
| D2 | blocker | Straight conspicuous hairs; litter reads as a sheet | fixed | Fewer, thinner, curved hairs; curled leaf scraps and crumbs overlap the soil |
| D15 | blocker | Nest needles like dowels; faceted berry flesh and triangular crown; striped seeds; smeared branch | fixed | Tapered bent needles in varied age and width; smooth flesh and curled sepals; softer seed ribs with a pale tip; added bark relief |
| D16 | blocker | Ant out of focus in scent and berry views; scent used a 40° lens | fixed | Focus follows the ant's own depth; scent uses the same camera as play (compare `look-game` and `look-scent`) |
| D17 | blocker | Settings targets under 44 px | fixed | 44 px minimum for choices, sliders and buttons |
| D18 | should | Empty berry still looks edible | fixed | Flat, dark scrap of skin (`look-empty`) |
| D19 | should | No bite pose | fixed | `look-biting`: ant at the berry with its head lowered |
| D20 | should | Lost sprint not explained | fixed | "Too tired to run. Return to the nest" |
| D21 | nit | Wrong focus screenshot | fixed | `screen-settings-focus-choice` shows Quality |
