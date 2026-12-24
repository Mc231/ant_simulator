# Look review 3: pictures of the screens (U10, U11) and of the world (Q16)

Reviewer: fresh independent subagent, 2026-12-24, commit e2be050, from still pictures only; nothing was run. Pictures: `e2e/chapter-visual.spec.ts-snapshots`, `read-out` and `talk-boss` in `e2e/screens-look.spec.ts-snapshots`, `docs/pictures/f-08-*.jpg`. Positions are pixels x,y in the picture named; in the sheets, pixels of the whole sheet.

**No blockers, 4 should, 9 nits. U10, U11 and Q16 approved**, with the findings below. Of M1 to M16, ten are solved and six partly (M3, M4, M5, M8, M13, M14); none is wholly unsolved.

| Id | Severity | Where | Fault | Suggested fix | Answer |
|---|---|---|---|---|---|
| P1 | should | `orsa` 0–450,230–400; `tilly` 400–1000,330–480; `room-after` 100–900,540–720; `f-08-talk-fight-map.jpg` nest, right edge of both tiles | Rest of M3: between the crumbs the soil is still drawn out into level strands, and near the eye it looks like straw or wood fibre. The crumbs lie on it, the ground itself does not read as earth | Another soil scan without fibres, or its colour much weaker near the eye with grain in its place | deferred: B-22 in the roadmap |
| P2 | should | `nettle` 0–470,465–720; also the dark mass 880–1280,570–720 | Rest of M5: the clods and the ground round her are good, but the stone on her leg has soft flowing highlights and looks like water or wet foil, not stone. It is the thing that holds her | Less gloss and weaker large bumps on this stone when near; hard, fine grain and a few broken edges | deferred: B-22 in the roadmap |
| P3 | should | `f-08-talk-fight-map.jpg` held, 1294–2414,876–1192 (1280×720) and 1280–2445,3061–3431 (2560×1440); the same in `f-08-pages.jpg`, bottom right | Rest of M8: from the front, where the player stands to bite, the held legs are still high arches and hardly an ant is seen on them. Without the green words it looks as if it stood. Only the side view of `longshadow-held` tells it | From the front too: front legs lower and stretched, ants visible at their ends | deferred: B-22 in the roadmap |
| P4 | should | `f-08-talk-fight-map.jpg` 177,1346; 1620,1309; 204,2093; 1635,3569; also `f-08-menu-play.jpg`, bottom row | A broad strand of the web is sharp beside the player's left antenna, but on the antenna it is a pale blurred spot: the antenna looks transparent there. Seen in all these fight pictures, both sizes. The strand itself is a flat grey band, unlike the fine threads round it | No strands so near the eye, or thin them out by distance; check how depth of field treats transparent things | deferred: B-22 in the roadmap |
| P5 | nit | `read-out-720` 1065–1127,131–149; `read-out-1440` 2178–2277,243–268; `talk-boss` the same | Rest of M14: the name "Old Bark" moved about 3 px down. Its edge is now nearer to the star, but its middle still stands right under the tick (about 21 px, star about 44) | Measure from the middle of the name, or put it below the star | deferred: B-22 in the roadmap |
| P6 | nit | `f-08-talk-fight-map.jpg` 1146,980 and 2430,980; 2436,153 | On the map in play the name "Nest" half covers the mark of the seeds; in the talk at 1280×720 the star of Old Bark is hidden under the player's arrow and his name | Names keep clear of food marks too; the star drawn over the nest and beside the arrow | deferred: B-22 in the roadmap |
| P7 | nit | `room-before` 390–790,90–300 | Rest of M4: hollow and loose heap are seen now, and it differs clearly from `room-after`. But the heap is dim and has the colour of the wall; that one digs there is told by the prompt only | A little more light on the heap, fresher colour of the soil | deferred: B-22 in the roadmap |
| P8 | nit | `orsa` 190–370,365–418 and 985–1015,415–490; `tilly` 180–370,385–440 | In the nest the shaded side of the player's antennae is pure black, with a hard, stepped edge like a saw | Lift the dark side as was done for the clods | deferred: B-22 in the roadmap |
| P9 | nit | `orsa` 450–830,205–340; `tilly` 695–830,290–405 | Shadows are there under the bodies, but the feet of the queen still end on the ground without any, and under cocoon and larva they are faint | Small dark spots at the feet; brood a little deeper in the soil | deferred: B-22 in the roadmap |
| P10 | nit | `bark` 642–692,50–152 | Rest of M13: the dark edge is hardly seen even enlarged; before the yellow light only the shape tells. Below, the round part shows corners | Stronger edge; more points in the outline | deferred: B-22 in the roadmap |
| P11 | nit | `nettle` 720–742,382–392 | Her eye is dark now, but a pale broken glint covers about half of it, so at normal size it still looks light blue | Smaller, single glint | deferred: B-22 in the roadmap |
| P12 | nit | `longshadow-held` 60–185,462–495; 30–200,520–630; 0–95,612–620 | A flat black patch that reads as a hole; stones with a stepped outline; a thread that ends in the air at 95,615. The head of the spider is not in view | Light on the patch; finer outline; end the threads on something | deferred: B-22 in the roadmap |
| P13 | nit | `f-08-talk-fight-map.jpg` 1915–2083,1848–2052; `orsa` 640–685,642–682 | A large pale lump with a smooth, furry surface, unlike the stones round it; it also stands behind the chapter page and the end. Near pebbles show straight edges of few triangles | Surface and colour of the other stones; more points for pebbles that can be near | deferred: B-22 in the roadmap |

## Answers to look review 2
| Id | Seen now |
|---|---|
| M1 | Solved: all four sheets show the new soil and antennae, one plate in the fight, the new words, 61 food |
| M2 | Solved: dark ground under queen, Tilly, brood and clods; the egg is in her jaws. Left: P9 |
| M3 | Partly: many real crumbs, long streaks weaker; fibre remains (P1) |
| M4 | Partly: hollow, heap and wide floor can be told apart; "dig here" is not told (P7) |
| M5 | Partly: ground and clods sharp and good; the stone still smeared (P2) |
| M6 | Solved: light side, segments, hair. The lower half of the long part stays a smooth, blurred tube |
| M7 | Solved: Tilly, two heaps of eggs, larva and cocoon whole |
| M8 | Partly: solved in `longshadow-held` (legs stretched to ants left and right, body down), not from the front (P3) |
| M9 | Solved: no line across, two thinner bands |
| M10 | Solved for cocoon and clods; the same fault now on the antennae (P8) |
| M11 | Solved: dark eyes with gloss, jaws in the colour of the head. Left: P11 |
| M12 | Solved: scar in `bark` 525–550,365–410, partly behind a leg, and clearly in the talk |
| M13 | Partly: P10 |
| M14 | Partly: P5 |
| M15 | Solved: "34 / 60" at both sizes |
| M16 | Solved in `tilly`: only a few short, thin, bent roots |

## Approval, picture by picture
| Set | Picture | Approved |
|---|---|---|
| U10, 1280×720 and 2560×1440 | `read-out` | yes, with P5 |
| U10, both sizes | `talk-boss` | yes, with P5 |
| U11, `f-08-screens.jpg` | main menu without colony; main menu with colony | yes |
| U11 | talk | yes |
| U11 | fight | yes, with P3 |
| U11 | chapter page; the end | yes, with P13 |
| Q16 | `orsa` | yes, with P1, P8, P9, P13 |
| Q16 | `tilly` | yes, with P1, P8, P9 |
| Q16 | `bark` | yes, with P10 |
| Q16 | `nettle` | yes, with P2, P11 |
| Q16 | `room-before` | yes, with P7 |
| Q16 | `room-after` | yes, with P1 |
| Q16 | `longshadow-lifting` | yes |
| Q16 | `longshadow-held` | yes, with P12 |

The other pictures of U10 were approved in review 2, have not changed since, and were not looked at again.

Approved means that everything needed is recognised and read, and nothing looks broken at once. It does not mean "ultrarealistic": soil (P1) and the near stone (P2) are farthest from that.

**Not to be judged from stills:** shimmer or crawling of soil, crumbs and threads; whether crumbs or shadows appear suddenly while walking; the change into and out of "held", and whether ants and legs stay together in it; feet while walking; movement of antennae and queen; the living menu; pulse and fading of words; speed. The world references exist only at 1280×720; at 2560×1440 the world was seen only in the sheets, reduced to half or less.
