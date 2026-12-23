# Design review, round 1: mvp-forager

| Field | Value |
|---|---|
| Feature / spec | `docs/specs/mvp-forager.md` |
| Phase | design |
| Round | 1 of max 3 |
| Reviewer | codex (gpt-6-astra) |
| Date | 2026-12-23 |
| Artifacts reviewed | `design/` @ da1a1e4 |
| Verdict | blocked (10 blockers) |

## Findings (condensed)

| Id | Severity | Problem |
|---|---|---|
| D1 | blocker | Ant looks assembled: beaded thorax, dark gaps between antenna segments, bulbous leg joints, paddle mandibles, button eyes |
| D2 | blocker | Pebbled cuticle, uniform bright hairs, flattened litter, crosshatch in the blur |
| D3 | blocker | No views of nest, berry, seeds, beetle on the branch, colony, dusk, scent vision |
| D4 | blocker | No designs for biting, cancelled, carrying, dropped piece, empty source, delivery and refill |
| D5 | blocker | Only one of four hints shown |
| D6 | blocker | "Take food" shown together with the scent hint, when E does nothing |
| D7 | blocker | Settings controls not focusable or labelled; focus ring faked |
| D8 | blocker | Menus clip at 200% zoom and on short windows |
| D9 | blocker | Low-energy text 4.19:1 and bar 2.30:1 in the worst case |
| D10 | blocker | Pulse and reduced-motion treatment not described |
| D11 | should | No evidence of gait |
| D12 | should | Sliders show no values |
| D13 | should | Restart does not say that the run is lost |
| D14 | should | Frame times are provisional; hitch unexplained |

## Responses

| Id | Response | Detail |
|---|---|---|
| D1 | fixed | `tools/blender/ant.py`: continuous thorax, slimmer coxae, rounded knees, near-touching antenna segments, broader toothed mandibles; faceted eyes in `src/render/ant.ts`. See `look-face`, `look-side` |
| D2 | fixed | Cuticle relief cut to about a third, darker and less even hairs, 9,000 real soil crumbs, filtered lens blur without crosshatch |
| D3 | fixed | `look-nest`, `look-berry`, `look-seeds`, `look-beetle`, `look-dusk`, `look-scent`; title now shows the nest, low-energy and lost screens show dusk |
| D4 | fixed | Screens `biting`, `piece`, `source-empty`, `delivered`, `hint3-scent`, `playing`; state table in the design README |
| D5 | fixed | Screens `hint1` to `hint4`; order, transitions and storage in the README |
| D6 | fixed | Carrying screens show the piece and no take prompt |
| D7 | fixed | Native labelled controls, `:focus-visible`; `screen-settings-focus-*` |
| D8 | fixed | Scrolling, responsive panel; `*-zoom200` |
| D9 | fixed | Darker panels and track, lighter warning colour; figures in the README |
| D10 | fixed | Motion table in the README; `low` and `low-reduced-motion` |
| D11 | deferred | Gait is judged on a moving demo at the end of the locomotion slice, before other rendering work; stills do not approve motion |
| D12 | fixed | Values shown beside the sliders |
| D13 | fixed | "This run will be lost" under Restart |
| D14 | deferred | Figures labelled provisional; hitch tracked for the first rendering slice, benchmark A15 decides |
