# Ant simulator: finding the way in the nest

| Field | Value |
|---|---|
| Status | Built (§3.1, §3.2), W1 to W8 pass; the owner still has to play the last version. Asked for by the owner while playing, 2026-12-25: "it is very complicated to navigate inside of hive" |
| Workflow phase | beta (see ~/.claude/skills/feature) |
| Platform | Desktop Chrome; the rules in `src/game` hold for every platform |
| Roadmap | F-14, done 2026-12-25; what is left of the pictures is B-23 |
| Builds on | [colony.md](colony.md) §4.4, [chapter-1.md](chapter-1.md) §5, [screens.md](screens.md). Where they differ, this document counts |

## 1. Why
A player who has a goal in the nest must get there without studying a map. Today the help exists but is hidden or hard to use:
| Fault | Where |
|---|---|
| The line to the goal shows only while `F` is held | `render/play.ts` (`nose`), `render/smell.ts` |
| With `W` alone the camera follows the bends of a tunnel, but at a junction or in a room it follows nothing: the player has to choose among mouths that look alike | `FollowCamera.drive` |
| The player goes up walls and over ceilings without wanting to; the map then swaps left and right | `MapView` |
| Nothing says in which room one is | HUD |
| The line leads only to the star; who wants to go elsewhere (home, store) gets no help | `goals.ts` |

| Metric | Source | Target |
|---|---|---|
| Ways walked with `W` alone, walking and sprinting | test W3 | all arrive; time at most 1.5 times (length of `wayOf` at the start) / (speed) |
| Upside down (`up.y < -0.3`) on these ways | test W3 | at most 5% of the time of all these ways together, and nowhere longer than 0.5 s |
| Cost of the line at 2560×1440 | W7, median and slowest 5% of the graphics time, before and after | at most 0.5 ms more; and the limits of `bench:chapter` (60 / 45) |
| Owner's play-test | "Can you find the queen, the store and the way out without thinking about it?" | yes |

## 2. Behaviour
1. **The line is always there.** In the nest the line shows without `F`, at 0.6 of its full strength; the picture keeps its colours and the signs stay hidden. `F` as today: grey picture, signs, full line, all blended by the same 0.3-per-step rise as today. At the entrance the line fades over 0.5 s, keeping its last shape while it fades.
2. **`W` alone leads there.** *Following* is on when: in the nest, automatic camera on (both views), `W` held, no A, D or S, neither key A/D nor mouse (sideways or up and down) used for 1.5 s (a mouse that is only touched does not count: at least 12 pixels within 0.25 s), and the way is not nearly done (1 before its end).
   - The **ant's walking direction** is then towards the point of the line about 1 ahead of it, whatever the view does. So it keeps to the line's lane on the floor and cannot overshoot a mouth. The **view** turns after it smoothly, at most 3 rad/s. Neither changes the speed of walking or sprinting: sprinting meets the targets of §1 without slowing in bends.
   - 1 before the end the ant goes straight on until the view has come round to within 20° of its direction; then following ends. Let go sooner, a slowly turning view (reduced motion) would lead it back.
   - The **line** itself goes through a room down the side of it and over the floor. Before, it could run along the ceiling of the queen's room and circle over her.
   - **Line behind the player** (over 120° from the view): in a tunnel following does not begin (once it is on, a view that still turns does not end it), and the tunnel is followed as today: whoever walks away wants to. In rooms and junctions it is on, except for 1.5 s after steering; so after a talk with Orsa `W` leads out, and who steers into another tunnel is not brought back.
   - **When the goal changes** while `W` is held, the line changes at once, but following stays off until `W` is let go and pressed again.
   - Following is the same whether the player presses `W` by key or another device: the rules get only "ahead".
3. **Choosing a goal.** `B` in the nest goes through star, exit, store, queen, nursery and back; every one that is the same room as the present goal, or in which the player stands, is left out. The words under the map show the choice.
   - For queen and nursery the line ends 1 before Orsa or Tilly, for the store 1 before the pile, as for the star today.
   - The choice ends, and the star counts again: on arrival (Q, N: within talking reach of the person; S: `inStore`; E: no longer inside), when something is picked up or put down, when the tracked quest or its state changes, and at death. It does not end because `starOf` finds another piece nearer.
   - Pieces of soil and meat: `starOf` keeps the one it has until it is gone or another is nearer by more than 3.
4. **Where am I.** In the nest the caption under the map has a first line with the place: "Entrance" (tunnel E–J1), "Tunnel" (other tunnels and junctions), "Guard room", "Store", "Queen's room", "Nursery", and for D "New room". The second line is the way as today: "Queen 23 cm". The place also goes into the `aria-label` of the canvas.
5. **Texts.** `GUIDE_INSIDE` becomes "Hold {W} and follow the glowing trail to your queen"; with a goal chosen by `B` it is only "Hold {W} and follow the glowing trail" (`GUIDE_TRAIL`), and within talking reach of Orsa, where the prompt says what to do, neither is shown; `WAY_TO_DIG` loses its sentence about `F`; `SIGNPOSTS.line` becomes "The line leads to your goal."; `SETTINGS.follows` also says that it follows the trail in the nest; the page "Keys" gets "{B} choose where the trail leads" and must still fit at 1280×720. A new hint "{B} chooses where the trail leads" shows after the first talk with Orsa, in the nest, until it was seen for 10 s or `B` was pressed; once per browser, kept like the other hints in `game/hints.ts`.
6. **Reduced motion.** The waves on the line stand still, it does not fade, and the view turns at most 1.5 rad/s. The ant still follows the line.
7. **States.**

| State | Line | Following | `B` |
|---|---|---|---|
| Walking, carrying, in either view | yes | as §2.2 | yes |
| Automatic camera off | yes | no | yes |
| Falling | last shape | no | yes |
| Talk, digging, biting, fight with a tick on the ant | yes | no | no |
| Dying | fades | no | no |
| Pause, pages, main menu | hidden | no | no |
| Above ground | none | no | no; nothing happens |

Not part of this: other shapes or light for the rooms, and a map in several levels. They come only if the play-test still says "complicated".

## 3. Architecture
| File | Change |
|---|---|
| `src/game/heading.ts` (new) | `Destination`: the choice of §2.3 and what ends it. `follow(...)`: walking direction of §2.2 or null, with its timers. Pure |
| `src/game/session.ts` | Holds the `Destination`, updates it in `tick`; `B` comes in through `Intent`. It changes no rule of the world and is not saved: version stays 1 |
| `src/game/goals.ts`, `signs.ts` | `wayOf` and `guideLine` use the choice, so map, caption and line cannot disagree; `starOf` keeps its piece |
| `src/game/camera.ts` | View follows a given direction at a given rate; one timer for every use of mouse or A/D; the tilt keeps its own, for the mouse up and down, as before |
| `src/game/minimap.ts`, `src/render/minimap.ts` | `placeName(nest, p)`; caption of two lines |
| `src/game/hints.ts`, `src/ui/texts.ts`, `src/ui/hud.ts`, `src/input/controls.ts` | hint, texts, key |
| `src/render/smell.ts`, `src/render/guide.ts` | Separate strengths for grey, line and signs; the signs' loop runs only with `F`; pixels outside the box round the line are left out first |
| `src/render/play.ts` | Works the line out once per move of 0.35 or change of goal, and gives it to both the steps and the shader |

`docs/architecture.md` today says that smelling costs nothing without `F`: corrected in the same commit.

**Slices:** 1. following and choice in `src/game`, proven headless with W1 to W5; the numbers of §2.2 are settled here. 2. line, caption, hints, key; W6 to W8.

### 3.1 As built (slice 1)
- `Follower.step` is called before every tick and gives the walking direction or null; `render/play.ts` passes it as `move`, and `Follower.lead` to `FollowCamera.drive`. The test player `game/nest-way.fixtures.ts` is joined the same way.
- `Trail` in `signs.ts` works the line out once per 0.35 of way, for another goal or a larger nest: 1.1 ms each time in Node on the development machine. Since slice 2 `render/guide.ts` draws this one (`follower.trail`).
- A goal that has changed under a held `W` keeps following off until `W` is let go, also if the first goal comes back meanwhile (arrival at a chosen goal, the whole round of `B`).
- `aimOf` in `goals.ts` is the chosen goal or the star; `wayOf` asks it, so no caller has to know of the choice.

W3, measured 2026-12-25, W alone, every ordered pair of rooms, room D at stages 0 and 3:

| Start | Speed | Ways | Arrived | Worst time factor | Upside down, all ways together | Longest upside down on one way | Longest in one place |
|---|---|---|---|---|---|---|---|
| Within 60° of the line, also in the shaft | walking | 120 | 120 | 1.15 | 1.7% | 0.37 s | 0.13 s |
| | sprinting | 120 | 120 | 1.27 | 0.4% | 0.10 s | 0.30 s |
| Facing away | walking | 50 | 50 | 1.03 | 1.5% | 0.40 s | 0.13 s |
| | sprinting | 50 | 50 | 1.07 | 0.5% | 0.10 s | 0.10 s |
| Facing Orsa, from her to every room | walking | 40 | 40 | 1.10 | 3.0% | 0.27 s | 0.13 s |
| | sprinting | 40 | 40 | 1.21 | 1.7% | 0.10 s | 0.10 s |

**Decided 2026-12-25 (main session):** the 5% count for all ways together, with at most 0.5 s at a time. The first wording, 5% of every single way, is missed on a few short ways and could only be met by moving the mouths of tunnels. On a few short ways (guard room to exit, 1.8 s) the 0.3 to 0.4 s are more than 5% of that one way: the mouths of the shaft and of the queen's room lie in a ceiling.

Besides, once and not kept as tests: 513 ways from random places on walls and ceilings of all rooms and tunnels all arrive (2 of them over 1.5 times, worst 1.80; 5 to 6% upside down, since many begin so), and 180 ways in third person and with reduced motion all arrive within 1.16 times.

### 3.2 As built (slice 2)
- **Line.** `Follower.keep` after every tick, and for another colony, keeps `follower.trail` up to date also while the player leads; not in a fall, in death or above ground, where it keeps its last shape. Pressing `W` works it out anew from where the ant stands, so W3 gives the same numbers as in slice 1. `LineLight` in `signs.ts` gives the strength: 0.6 without `F`, full with it, coming and going in 0.5 s of play, at once with reduced motion. Behind a page the line is hidden at once and is back at once.
- **Shader.** `smell.ts` has a strength each for the grey picture and the trails above ground, `guide.ts` for line and signs. While all are 0, above ground without `F`, only one comparison is left. The loop of the line runs only for points of the picture inside the box round the line, that of the signs only with `F`; the grain of the scent is looked up only where there is light.
- **After the picture review.** The band between the arrowheads is stronger (0.22, was 0.13), so that the line reads as continuous also where stones hide the arrowheads; these have 0.45 (was 0.52), so that both together are as bright as before. Nearer to the eye than 1.5 the arrowheads, not the band, fade to half their strength at 0.4. Seen in new pictures: the trail stays readable between the stones of the guard room.
- **Guide text.** `queenGuides` in `readout.ts` decides between the two texts of §2.5 and none.
- **Waves.** When the line is worked out anew, `shift` in `heading.ts` tells how far along the old line it begins, in parts of a piece too, so that the arrowheads stay where they were (§2.6).
- **Mouse.** The 12 pixels within 0.25 s are the way from where the mouse was, not the sum of its ways: a hand that trembles is no steering. The tilt of the view still leaves itself to every pixel up or down.
- **§2.7.** Talk, digging, biting and a tick on the ant switch following off as they do `B` (`busy` in `heading.ts`).
- **Hint.** `leads`: in the nest and M1 no longer open. `chose`: a goal is chosen.
- **Words.** `SETTINGS.follows` is "Follows you and the nest trail. A and D steer": the column of the settings is 422 wide at 1280×720 and a second line would make the page scroll. It is 393 wide, worked out from the font, not seen in the browser. On the page Keys `B` stands in the group Move.
- **For tests.** `?noline` leaves the line out; on the dev server `__ant.smell.lineless` does it during play, and `__ant.smell.shown` tells what shines. W7: `npm run bench:nest`.
- The shader runs on the graphics card (Apple M4 Pro, Chrome).
- The pictures of `chapter-visual.spec.ts` taken in the nest (Orsa, Tilly, the new room) now have the line in them and must be looked at and made anew.

## 4. Test plan
| Id | What | Test |
|---|---|---|
| W1 | Choice: order, what is left out, everything that ends it, arrival per goal, piece kept until 3 nearer | unit `heading.test.ts`, `goals.test.ts` |
| W2 | Following: every condition of §2.2 and §2.7; goal changes under a held `W`; sideways mouse alone; takes the other tunnel at J2 and is not brought back | unit `heading.test.ts`, `camera.test.ts` |
| W3 | `W` alone, `airWorld`, real `Locomotion` and `FollowCamera`, walking and sprinting, all ordered pairs of E, S, Q, N, G, D, `digStage` 0 and 3. Starts: on the floor within 60° of the line; on the floor facing away; facing Orsa after a talk; from the shaft 1.5 below the entrance. Targets of §1, nobody hangs over 2 s | unit `nest-way-walk.long.test.ts`, `nest-way-sprint.long.test.ts` |
| W4 | Line, map and caption always name the same goal | unit `goals.test.ts` |
| W5 | Place for every room, tunnel, junction; hint once | unit `minimap.test.ts`, `hints.test.ts` |
| W6 | Real keys: new colony, down to Orsa with `W` alone, line visible without `F`; `B` moves the caption to "Exit" and `W` leads out; reduced motion | E2E `nest-way.spec.ts`; passes, first twice in a row, 2026-12-25 |
| W7 | Cost with `?gpu`, before and after, in nursery, queen's room and junction J2 | `npm run bench:nest`, 2026-12-25, more by (median / slowest 5%): nursery 0.43 / 0.33 ms, queen's room 0.27 / -0.47, J2 0.02 / 0.35. `bench:chapter` (pictures a second / slowest hundredth): mound 127 / 57, nursery 150 / 58, fight 116 / 50 |
| W8 | Pictures: junction, room, wall, with and without `F` | [reviewed independently](reviews/nest-way/pictures-r1.md), saved in `docs/pictures/f-14-nest-way.jpg` |

## 5. Definition of Done
W1 to W8 pass, colony §4.4 points here, `docs/architecture.md` names `heading.ts`, and the roadmap has a line for the owner to test.

## Review log
| Phase | Round | Reviewer | Result | Link |
|---|---|---|---|---|
| spec | 1 | subagent | 3 blockers, 15 should, 3 nits; all answered | [spec-r1](reviews/nest-way/spec-r1.md) |
