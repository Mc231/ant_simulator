# Look review 2: pictures of the screens (U10, U11) and of the world (Q16)

Reviewer: fresh independent subagent, 2026-12-24, commit 7c18f26, from still pictures only; nothing was run. Pictures: `e2e/chapter-visual.spec.ts-snapshots`, `e2e/screens-look.spec.ts-snapshots`, `docs/pictures/f-08-*.jpg`. Positions are pixels x,y in the picture named.

**No blockers, 8 should, 8 nits. U10 approved. Q16 approved** with "should" findings. **U11 approved in part:** both menus and the fight; talk, chapter page and the end have to be taken anew, because they show a nest and antennae that no longer exist (M1).

| Id | Severity | Where | Fault | Suggested fix | Answer |
|---|---|---|---|---|---|
| M1 | should | `f-08-screens.jpg` (talk, chapter, end), `f-08-pages.jpg`, `f-08-menu-play.jpg`, `f-08-talk-fight-map.jpg` | All four are older than the new soil and the dark antennae of 7c18f26: black cracked soil and orange antennae. `f-08-talk-fight-map.jpg` is older still: separate large alert over the legs, "Esc : menu", "Start screen", "Chapter 2 is not made yet", 0 food. screens.md §10 names it as the picture of the finished state | Take them anew; at least `f-08-screens.jpg`, which U11 asks for. Mark the others as earlier, or remove them | fixed, last of all: all four sheets and `f-08-world.jpg` (left 7c18f26, right now) taken anew from the real game. `f-08-pages.jpg` shows ten pages at both sizes; the pages without a world (loading, faults) are left to the references of U10 |
| M2 | should | `orsa` 450–830,200–340; `tilly` 200–525,340–435 and 920–1228,315–445; `room-after` 420–740,390–680 | Nothing in the nest has a visible shadow where it touches the ground. Queen, Tilly, egg, cocoon and clods look laid over the picture. The egg at 487,404 also hangs free, with a gap to Tilly's jaws at 475,372 | A soft dark patch under bodies, brood and clods, or ambient occlusion that reaches them; egg up to the jaws | fixed: `render/shelter.ts` darkens the soil under queen, workers, brood and clods, and ambient occlusion dims the lamps in the nest too. Tilly carries the egg in her jaws for most of her round. Looked at |
| M3 | should | `room-after` 0–1280,180–420; `tilly` 0–1280,170–330; `orsa` 0–450,230–330 | The new soil is drawn out into long level streaks where the floor bends up into the wall; it reads as wood fibre or matting more than as earth | Check the projection there (blend of the axes, scale by angle); more crumbs, fewer fibres | changed: the cause is not the projection but the low angle, at which any flat pattern shrinks to level lines. There the pattern fades, and real crumbs (`grit`) take over. Weak still: close by the soil keeps some fibre from its scan. Looked at |
| M4 | should | `room-before` | The view stands so near the wall that the lower half is blurred and no edge of a room is seen. Without words nobody would know an unfinished room, or where to dig; beside `room-after` it reads as "nearer", not as "smaller" | Look up a little, so that wall, ceiling and the loose soil to dig are in the picture; the same for `room-after` | changed: both seen from the mouth of the tunnel into the room. Before: a small hollow with a heap of clods at the wall where one digs (new, in the game too); after: a wide floor. Weak still: without words it says "loose soil", not "dig here"; that is told by the prompt. Looked at |
| M5 | should | `nettle` 470–1280,450–720, stone 0–470,465–720 | Ground and the stone on her leg are smeared into soft strands, like wet fur. This is the foreground of the scene, and beside the sharp ground behind her it looks like a fault of the texture | Find the stretching on the steep parts of the ground; finer texture for the stone when seen this near | fixed: `closeGrain` adds fine grain to ground and stone within 1.9 cm, 1500 loose clods lie round her, and the picture is sharp from 0.15 cm on instead of 0.4. Looked at |
| M6 | should | `nettle` 125–340,300–720 and 800–1015,360–720; `bark` 125–345,290–720 and 790–1010,350–720 | Above ground the player's antennae are flat brown strips: no light side, no segments, hardly a hair. They are the largest things in the picture and look cut out of card. In the nest they are round | Some light from the sky and a soft highlight along them; segments that can be seen at the joint and in the last part | fixed: light of the sky, soft highlight, segments (`render/feelers.ts`); hair at the edges is sharp with the nearer limit of M5. Looked at |
| M7 | should | `tilly` | The picture is to show Tilly with the brood, but the heaps of eggs are out of view, the larva is cut off at 1108–1280,635–720, and only one cocoon is whole. The first version had them all | Turn or step back, so that eggs, larva and cocoon are whole beside her | fixed: other viewpoint; Tilly, eggs, larva and cocoon are whole. They are smaller in the picture for it. Looked at |
| M8 | should | `longshadow-held` 430–815,250–415 | "Held" is still not told by the picture: the spider looks as if it stood at rest. Two or three ants of about 60 px are near its feet, the rest stand at the right edge behind a needle (1105–1220,350–720) | More ants at the legs, legs pulled out straight or low; this moment is when the player has to bite. Another place for the view, without the needle | fixed: held, its body sinks and the held legs are drawn out straight and low to the ants that hold them (`grips`, picture only, no rule changed). New viewpoint without the needle; one ant from behind fills the front left. Looked at |
| M9 | nit | `orsa` 455–500,95–215 | Pale bands on the gaster with a line across them look like tape round a parcel | Drop the line across; bands less even and less pale | fixed: no line across, bands uneven and less pale. Looked at |
| M10 | nit | `tilly` 940–1200,400–445; `room-before` 270–322,95–190; `room-after` 0–50,500–590 | Lower edge of the cocoon and dark sides of near clods are black with steps, like a saw | Softer change to the dark side, as for the soil | changed: the dark side is lifted more softly, and the shadow under the brood hides the edge. No steps seen in the crops at 1280×720. Looked at |
| M11 | nit | `bark` 765–805,495–515 and 675–695,445–458; `nettle` 725–740,382–392 and 795–835,420–440 | Eyes and jaws are flat grey-blue patches without gloss; the eye looks painted on | Dark, glossy eye; jaws in the colour of the head, darker at the teeth | fixed: dark eyes with gloss; jaws in the colour of the head, darker at the teeth, for all ants, and Old Bark's of his own. Looked at |
| M12 | nit | `bark` | His scar, one of his three marks, is seen in no reference any more; he is known by the short antenna (820–860,450–500) and the dust | A second view from behind, or the scar drawn on to the side | fixed: the scar is drawn on to the side and is seen in `bark` and in the talk of `f-08-screens.jpg`. Looked at |
| M13 | nit | `bark` 642–692,50–152 | The amber drop stands before yellow light of the same colour and is told only by its shape | A thin dark edge, or a slightly deeper colour | changed: deeper colour and a thin dark edge. Before yellow light the edge is thin, and the shape still tells most. Looked at |
| M14 | nit | map in `read-out-720`, `talk-boss-720`, 1065–1122,113–145; at 1440 2178–2277,210–268 | "Old Bark" stands under a tick and nearer to it (17 px) than to his star (about 43 px); only the colour says whose name it is | For the star's name, too, prefer a place nearer to the star than to any tick | changed: the star's name looks for a place nearer to the star than to any tick; in 120 of 4000 arrangements none is found (460 before), and a search four times as fine still leaves 92. Unit test in `minimap.test.ts` |
| M15 | nit | `read-out-720` 38–234,560–575, also 1440 | Nettle's bar is 57% full at "34", the player's 25% at "25": the bars have different ends (60 and 100) and nothing says so | "34 / 60", or no number for her | fixed: "34 / 60" |
| M16 | nit | `tilly` 720–1240,110–170 | Hair-thin straight orange lines on the wall look like scratches on the picture | Thicker and bent, as roots are, or leave them out | fixed: thin bent roots instead of the needles. Looked at |

"Looked at" means by the subagent that made the change, 2026-12-24, not by an independent reviewer. New references: all eight of `chapter-visual`, `read-out` and `talk-boss` at both sizes; `tilly`, `room-before`, `room-after` and `longshadow-held` have new viewpoints.

## Answers to look review 1
| Id | Seen now |
|---|---|
| L1 | Solved: a real stone with broken edges, no triangles. Its near part is smeared (M5) |
| L2 | Solved: no black and white specks in any of the four nest views. New: streaks (M3), stepped edges on clods (M10) |
| L3 | Solved: red body, broad head, jaws, scars, stone and caught leg (465,512) are seen |
| L4 | Solved as written: one viewpoint, no head of the player. What the picture tells is still little (M4) |
| L5 | Solved at both sizes: name in its style, 25 "low" in coral, 62 "hungry", bars by value |
| L6 | Solved in the picture: 12 of 24 dots. That it never fills early cannot be seen in a still |
| L7 | Solved: ticks whole and over everything, no name on Longshadow. Left: M14 |
| L8 | Partly: seam, patchy gloss, seated stump, no grey leg. Fine hair is hardly seen at this distance; bands M9 |
| L9 | Solved: front side, silk and dark end, the pale line is gone. Brood lost from view (M7), other lines M16 |
| L10 | Partly: he stands out from the ground now and is seen from the front side. The edge of the scar cannot be judged, since it is not in view (M12) |
| L11 | Partly: all raised legs whole in `longshadow-lifting`. Antenna and two needles still cross the lower right; "held" M8 |
| L12 | Partly: dark and hairy in the nest, no longer the brightest thing. Above ground flat (M6); segments hardly seen |
| L13 | Solved in `f-08-screens.jpg` and `f-08-menu-play.jpg`: one plate, legs mostly free. `f-08-talk-fight-map.jpg` still shows the old state (M1) |
| L14 | Solved in all menu pictures: two or three walkers. "At every moment" cannot be judged |
| L15 | Was solved, out of date again (M1) |
| L16 | Solved in `read-out`; the old words are still in `f-08-talk-fight-map.jpg` (M1) |
| L17 | Solved in `chapter`; as L16 |
| L18 | Solved in `ended` and `chapter`. `f-08-pages.jpg` still has "0 food brought in" |
| L19 | Solved: the caps end on one line at both sizes |
| L20 | Solved: said in the test and in screens.md §10 |
| L21 | Solved: the sixth picture is the end |

## Approval, picture by picture
| Set | Picture | Approved |
|---|---|---|
| U10, 1280×720 and 2560×1440 | `loading`, `menu`, `question`, `settings`, `settings-slider`, `keys`, `pause`, `fault`, `chapter`, `ended` | yes, all, both sizes: every text whole, aligned, free of overlaps |
| U10, both sizes | `read-out` | yes, with M14, M15 |
| U10, both sizes | `talk-boss` | yes, with M14 |
| U11, `f-08-screens.jpg` | main menu without colony; main menu with colony | yes |
| U11 | fight | yes |
| U11 | talk; chapter page; the end | layout and words yes; the picture no, to be taken anew (M1) |
| Q16 | `orsa` | yes, with M2, M3, M9 |
| Q16 | `tilly` | yes, with M2, M3, M7, M10, M16 |
| Q16 | `bark` | yes, with M6, M11 to M13 |
| Q16 | `nettle` | yes, with M5, M6, M11 |
| Q16 | `room-before` | yes, with M4, M10 |
| Q16 | `room-after` | yes, with M2 to M4, M10 |
| Q16 | `longshadow-lifting` | yes |
| Q16 | `longshadow-held` | yes, with M8 |

If a view is changed for one of these findings, its new picture needs a new look.

**Not to be judged from stills:** shimmer or crawling of the soil, contact of the feet while walking, movement of antennae and of the queen, the living menu, growth of the loading trail, pulse and fading of words, how Nettle is found when a player walks up to her, speed. The world references exist only at 1280×720; at 2560×1440 the world was seen only in older, reduced sheets.
