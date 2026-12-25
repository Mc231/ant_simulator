# Roadmap

The one list of everything we build, plan or might build. Order = priority. How to use it: see the end.

## Now (one thing at a time)

| Id | What | State | Spec |
|---|---|---|---|
| F-15 | **Test scene in Unreal Engine 5.9**: nest entrance, one tunnel, one walking ant in first person, made by code and scripts as far as possible; compared with the web version on the Mac and on a phone. Then the owner decides about moving the game | Unreal 5.9.0 is installed and works by script (C++, levels, pictures, Mac package). Spec reviewed (3 rounds, passed); slice 1 of 7 is being built: export and rules in C++ | [unreal-scene](specs/unreal-scene.md) |

## Next

Everything here and below that concerns the web version rests since 2026-12-25 (owner: "stop with old web app").

| Id | What | You get | Spec |
|---|---|---|---|
| B-22 | Polish left by [look review 3](specs/reviews/screens/look-r3.md) (P1 to P13, no blockers) | rests; the unfinished start is on the branch `wip/b-22-polish`; first: soil that still reads as fibre close up (P1), the wet-looking stone on Nettle's leg (P2), Longshadow held as seen from the front (P3), web that shines through the player's antenna (P4) | [look-r3](specs/reviews/screens/look-r3.md) |
| – | The small things and faults below, from the top; what the owner finds while testing goes first | A calmer chapter 1 | – |
| B-23 | Left by the picture review of F-14: the line breaks into pieces at the edge of a shaft, jumps sideways when walking starts, is greenish on bright soil and jagged on small stones; the key hint lies over the near trail; with `F` the line is amber like the store; "Guards" on the map but "Guard room" in the caption | A trail that looks right everywhere | [nest-way](specs/nest-way.md) |

## For the owner to test (no hurry; work goes on)

| What | How |
|---|---|
| Automatic camera | `T` switches it, `A` `D` steer |
| Darkness in the nest, how hard ticks are | Play a while, say what is too much |
| Smoothness | Set the screen to 60 Hz first (System Settings, Displays); it was at 30 Hz, which limits every program |
| F-02 Queen Orsa, nurse Tilly, eggs and young | Go down into the nest, follow the map to Queen and Nursery. Bring meat from the beetle: she lays, after 4 minutes a new ant is born. [Pictures](pictures/f-02-nest-lives.jpg) |
| F-03 Saving and main menu | Start the game, play, press Esc, close the page, open it again and press Continue. By hand only: click to look with the mouse, then Esc and Continue. [Pictures](pictures/f-03-menu.jpg) |
| B-06 Meat thrown down | Climb the branch to the beetle, hold E, press Q, several times. Go home laying a trail (Space): your helpers fetch the pieces. [Pictures](pictures/b-06-growth.jpg) |
| F-04 First quests | New colony, follow the star down to Orsa, do "A Hungry Queen"; then Old Bark on the mound and his three tall blades. Hold F over a trail. Is it always clear where to go? [Pictures](pictures/f-04-quests.jpg) |
| F-05 Digging | After "A Hungry Queen" talk to Tilly. Dig with E, press R for helpers, drop the soil outside. In the nest the line now always shows, without F: does it always lead the right way? [Pictures](pictures/f-05-digging.jpg) |
| F-06 Nettle | After "A Hungry Queen" talk to Old Bark, find Nettle at the big stone, bring her home. She then follows and fights; `G` tells her to wait or come. Then "Meat for the Young" (20 ants): is it too long? [Pictures](pictures/f-06-nettle.jpg) |
| F-10 Sound and music | Play with sound on, or listen: [forest](sounds/f-10-forest.m4a), [nest](sounds/f-10-nest.m4a), [fight](sounds/f-10-fight.m4a); music [outside](sounds/f-10-music-calm.m4a), [in the nest](sounds/f-10-music-home.m4a), [danger and back](sounds/f-10-music-change.m4a). Nobody has listened yet. Does any sound annoy you? Are the steps too loud after some minutes? `M` mutes, sliders in Settings |
| F-07 Longshadow and the end of the chapter | After "Meat for the Young" talk to Old Bark twice: he tells of the spider, then calls twelve ants. Lead them to the hollow (star). Bite while they hold it, keep out of its front, `R` calls them back. Then go down to Orsa. Too easy? Frightening enough, or too much? How do its sounds feel? [First sight](pictures/b-14-first-sight.jpg), [fight](pictures/f-07-fight.jpg), [body](pictures/f-07-longshadow.jpg) |
| F-08 New pages | Look at the main menu, Settings, Keys and pause (`Esc`), with keyboard and mouse. Does it look like part of this forest? By hand only: let a colony die out, press `Esc`, change the tab, reload: Continue must still be there. [Pictures](pictures/f-08-pages.jpg) |
| F-08 Living menu and read-out | Watch the ants behind the main menu for a minute. Then a new colony: do you always know what to do next? Health, energy and acid show only when they matter: do you miss them, or does the energy bar come too often? [Pictures](pictures/f-08-menu-play.jpg) |
| F-08 Talk, fight and map | Talk to everybody, read the map above ground and in the nest, fight Longshadow. Is it always clear what to do, and can you read the names on the map? [Pictures](pictures/f-08-talk-fight-map.jpg) |
| F-08 Nest and characters | Walk through the nest: does the soil look like earth, and does it stay calm while you walk? Look at Orsa, Tilly, Old Bark, Nettle under her stone, Longshadow, and your own antennae. [Before and after](pictures/f-08-world.jpg) |
| F-14 Finding the way in the nest | Go down into the nest and hold `W`: the ant follows the line by itself, `A` `D` steer. `B` changes the goal (exit, store, queen, nursery), `F` makes the line brighter. Can you find the queen, the store and the way out without thinking about it? [Pictures](pictures/f-14-nest-way.jpg) |
| Vision | Read [vision](vision.md), correct what is wrong |

## Later (wanted, no approved spec yet)

| Id | What | Note |
|---|---|---|
| F-09 | Racing as a separate mode | Draft on hold: [racing](specs/racing.md) |
| F-11 | Phones, tablets and Mac (owner, 2026-12-25: Android, iOS, tablets, macOS): touch controls, lighter picture, smaller files, packed as apps | Being discussed with the owner; [architecture](architecture.md), "Porting" |
| F-12 | Close the gaps between rules and graphics | [architecture](architecture.md), "Known gaps". Before F-11 |
| F-13 | Chapter 2 | Decide after playing chapter 1 |

## Ideas (parking list: nothing here is promised)

| Id | Idea | From |
|---|---|---|
| I-01 | Rival ant colony, their queen as a boss | chat, 2026-12-23 |
| I-02 | Ground beetle as a boss | chat, 2026-12-23 |
| I-03 | A beetle who trades | chat, 2026-12-23 |
| I-04 | A rival challenges you to a race as a side quest; winning unlocks the track | chat, 2026-12-23 |
| I-05 | Race with ants you raised yourself | chat, 2026-12-23 |
| I-06 | More kinds of rooms to dig | chat, 2026-12-23 |
| I-07 | Main menu with the living forest or nest behind it; Continue, New colony, Settings, later Racing and sound volume | owner, 2026-12-23. Simple form in F-03, full look in F-08 |

## Small things and faults

| Id | What | Weight |
|---|---|---|
| B-01 | Loading takes 4 to 5 seconds | medium |
| B-02 | Files are 185 MB; goal 120 MB | medium, needed for F-11 |
| B-04 | View rolls a lot when walking over stones with the automatic camera | small |
| B-07 | One frame in twenty takes 16 to 17 ms in the queen's room and the nursery (goal 16.6); it was so before the characters came in, cause unknown | small |
| B-15 | In the view from behind (`V`) the spider can stand between camera and ant during its leap and hide much of the picture | small |
| B-16 | To check by hand: can one get lost at the ceiling of the queen's room? A test script hung there for up to 27 s, probably because of its own steering | small |
| B-20 | On 2026-12-24 at 11:23 the display service of the Mac (WindowServer) hung for 40 s during `npm run e2e`, and macOS ended the login session. Two test windows of Chrome used the most processor time then; that they caused it is likely, not proven. The owner allowed test windows again on 2026-12-24, **one at a time**: `--workers=1`, never two browsers or two agents with a browser at once, and stop at the first sign that the display hangs | **first** |
| B-21 | The note "The saved colony could not be read. A copy was kept" breaks badly over two lines | small |
| B-24 | Running with sharp turns in the nest pushes the body into the soil: more than 0.02 in 25% of the steps of a wild run in J1 to J3, at worst 0.70; hardly ever when walking. Found by the tests of F-15 | web: rests. Unreal: fixed in `AntCore` on 2026-12-25 |
| B-25 | Turning very fast on the spot, or running with turns, all six feet leave the ground for a picture or two, because stretched feet take an extra step together | small; web: rests. Unreal: look at it in the pictures of the walking ant (slice 5) |
| B-18 | Somebody with news has an amber mark in the world, but not on the map as chapter-1 §5 says | small |
| B-12 | In a pause the eggs and young in sight are still sent to the graphics card in every picture (`render/brood.ts`) | small |

## Done

| What | When |
|---|---|
| Forest, walking on everything, first person | 2026-12-23 |
| Bringing food home, scent trails, helper ants | 2026-12-23 |
| Climbing grass | 2026-12-23 |
| Nest to walk in, health, death and going on as a sister | 2026-12-23 |
| Mini map | 2026-12-23 |
| Ticks, biting, acid, calling for help | 2026-12-23 |
| Automatic camera | 2026-12-23 |
| F-01 Forest runs faster: a frame costs 11.5 instead of 17 ms, running gives 141 instead of 93 pictures a second (without the limit of the screen) | 2026-12-23 |
| F-02 The nest lives: queen, nurse, brood, caretakers; the colony grows | 2026-12-24 |
| F-03 Saving, simple main menu, settings; the queen has a solid body; browser tests with real keys | 2026-12-24 |
| B-06 Growth: brood takes 4 minutes, helpers fetch dropped food; with 10 places 2.5 instead of 1.0 births a minute | 2026-12-24 |
| F-04 Talking, quests "A Hungry Queen" and "The High View", Old Bark; B-08 trails glow with F | 2026-12-24 |
| F-05 Digging, quest "Room to Grow", second nursery; B-03 signs and guiding line in the nest | 2026-12-24 |
| B-10 Six faults of the first code review, 9 loads instead of 12, nobody walks through Old Bark (B-09), messages wait for each other | 2026-12-24 |
| B-05 Independent review of the nest and the fighting | 2026-12-24 |
| F-06 Quests "Nettle Is Missing" and "Meat for the Young"; Nettle as companion | 2026-12-24 |
| B-11 Five faults of the second code review: never more than 60 ants, star and line end where one can dig or store | 2026-12-24 |
| F-10 Sound and music, all made by code; volume, music, mute (`M`) | 2026-12-24 |
| F-07 Longshadow: march, fight, sounds, the page "Chapter 1 complete" | 2026-12-24 |
| B-13 Seven findings of the third code review; B-14 Longshadow is seen from afar and rises when one comes near; the whole quest played in one go | 2026-12-24 |
| B-17 The test of a window that really loses the focus takes the focus away reliably | 2026-12-24 |
| F-08 Designed screens, living main menu, read-out, talk, fight and map; look of the nest and the characters; four code reviews, three looks at the pictures; B-19 own head no longer seen | 2026-12-24 |
| F-14 Finding the way in the nest: a trail that always shows, `W` follows it, `B` chooses the goal, place and distance under the map | 2026-12-25 |
| **Chapter 1, "The Hungry Queen"**: all is built and tested by machine, the owner's play-test is still to come | 2026-12-24 |

## How to use it

Just say it in the chat; Claude keeps the file.

| You say | What happens |
|---|---|
| "idea: ants can swim" | It goes to **Ideas**. Current work is not interrupted |
| "bug: the ant got stuck on a stone" | It goes to **Small things and faults** |
| "what's next?" or "status" | Short answer from this file |
| "move sound before saving" | The order changes |
| "plan F-10" | A specification is written and independently reviewed |
| "start F-02" | A subagent builds it, once its spec has been reviewed |
| "drop I-03" | It is taken off the list |

An idea takes this way: **Ideas → Later → spec, independently reviewed → Next → Now → Done.** For ideas where nobody knows yet whether they are fun, a rough version to play comes before the spec.
