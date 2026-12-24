# Look review 1: pictures of the screens (U10, U11) and of the world (Q16)

Reviewer: fresh independent subagent, 2026-12-24, commit 91ce696, from still pictures. Pictures: `e2e/screens-look.spec.ts-snapshots`, `e2e/chapter-visual.spec.ts-snapshots`, `docs/pictures/f-08-*.jpg`.

**U10 not approved** (`loading`, `read-out`, `talk-boss`; the other nine pages can stand). **U11 approved** with "should" findings. **Q16 not approved** (`nettle`, `orsa`, `tilly`, `room-before`).

| Id | Severity | Where | Fault | Suggested fix | Answer |
|---|---|---|---|---|---|
| L1 | blocker | `nettle`; `render/nettle.ts` `chipOf` | The stone on her leg is a smooth grey block with flat triangles: the geometry has no index, so every triangle has its own normal | Merge the vertices; real stone, broken edges | fixed in part: the corners are merged before the normals are worked out, and cut off towards the middle so that none folds over (`chip` in `render/shapes.ts`). Worked out in Node: 1692 corners, no place with two normals (before 1232), no face turned inwards (before 119). Material unchanged: the scanned stone in the repository has its texture laid out for its own shape. Picture not yet seen |
| L2 | blocker | `orsa`, `tilly`, `room-after`; `render/nest.ts` `earth` | Nest soil breaks up into hard black and pale specks like an over-sharpened texture | Fade fine relief with distance and size of a pixel, less strength, no pure black; retake all nest views | open; seen by the main session too |
| L3 | blocker | `nettle` | She cannot be recognised: from behind, hidden by the stone | View from her head side; check that a player who arrives can read the scene | open |
| L4 | blocker | `room-before` | Shows the player's own head and a wall; cannot be compared with `room-after` (see B-19) | One viewpoint for both, from the mouth of the tunnel | open |
| L5 | blocker | `read-out`; `full()` in `e2e/screens-look.spec.ts` | The test shows a read-out that the game never shows: name without its style, "70 hungry", full bars at 70 | Fill it through the real functions; one low value | fixed: `full()` calls the game's own `tick`, `read` and `draw`; health 25 "low" in coral, energy 62 "hungry", name in its style, bars by value. Checked in Node without layout; picture not yet seen |
| L6 | blocker | `loading`; `main.ts` | All 24 dots are lit while a file is missing: `loaded / total` while `total` still grows | Known total, or below 1 until the end; picture at a fixed share | fixed: the share is counted by a fixed list (`ui/files.ts`); all files there give 23 dots, the last comes with the end. Unit tests. Picture at a share of 0.5, not yet seen |
| L7 | should (ticks: needed for U10) | map in `read-out`, `talk-boss` | Ticks lie under names or are cut at the rim; "Seeds" seems to name the spider | Ticks over the grounds of names; names keep off Longshadow | fixed: ticks over everything and whole inside the circle, Longshadow over the names, no name touches it or stands nearer to it than to its own mark. Unit tests; picture not yet seen |
| L8 | should | `orsa` | The queen looks like varnished plastic; wing stump like a stray lump; one leg grey | Seams, fine hair, roughness; seat the stump; check the leg | open |
| L9 | should | `tilly` | Seen from behind; the cocoon looks like a pebble; a thin pale line at 925,386 | View from the front side; silk and a dark end; find the line | open |
| L10 | should | `bark` | Nearly black on dark; the edge of the scar has steps | View from the front side, a little light, smooth edge | open |
| L11 | should | `longshadow-*` | An antenna and a needle cross the picture; a raised leg is cut; "held" hard to read | Step back or turn; another place | open |
| L12 | should | all nest views | The player's antennae look like smooth fingers and are the brightest thing | Darker, segments, denser fine hair, less lamp | open |
| L13 | should | fight | Boss bar and alert cover the raised legs | Smaller alert, or beside the bar | open |
| L14 | should | menu with a colony | Only one ant to be seen at that moment | Always two or three walkers in view | open |
| L15 | should | `f-08-pages.jpg`, `f-08-menu-play.jpg` | Show an earlier state | Retake, or mark as earlier | open |
| L16 | nit | hint | "[Esc] : menu and keys" | "[Esc] menu and keys" | fixed; picture not yet seen |
| L17 | nit | chapter page | "Start screen", "Chapter 2 is not made yet" | "Save and go to the menu", "Chapter 2 is still to come" | fixed, as suggested; picture not yet seen |
| L18 | nit | `ended`, `chapter` | Figures of 0 | Realistic figures | fixed: 24 ants, 19 born, 7 died, 61 food, 4 ticks, 27 minutes; pictures not yet seen |
| L19 | nit | `keys` | "Right mouse" sticks out 2 px | Align | fixed: the column is 4 px wider; picture not yet seen |
| L20 | nit | `talk-boss` | Talk box during the fight, which the game closes | Say so in the test | fixed: said in the test and in screens.md §10 |
| L21 | nit | `f-08-screens.jpg` | Empty sixth cell | The page "died out" | open |

Not to be judged from stills: shimmer of the soil, walking and contact of the feet, the living menu, how the dots of the loading trail grow.
