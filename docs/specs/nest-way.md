# Ant simulator: finding the way in the nest

| Field | Value |
|---|---|
| Status | Draft, in review. Asked for by the owner while playing, 2026-12-25: "it is very complicated to navigate inside of hive" |
| Workflow phase | spec-review (see ~/.claude/skills/feature) |
| Platform | Desktop Chrome; the rules in `src/game` hold for every platform |
| Roadmap | F-14, first in line |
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
| Upside down (`up.y < -0.3`) on these ways | test W3 | at most 5% of the time |
| Cost of the line at 2560×1440 | W7, median and slowest 5% of the graphics time, before and after | at most 0.5 ms more; and the limits of `bench:chapter` (60 / 45) |
| Owner's play-test | "Can you find the queen, the store and the way out without thinking about it?" | yes |

## 2. Behaviour
1. **The line is always there.** In the nest the line shows without `F`, at 0.6 of its full strength; the picture keeps its colours and the signs stay hidden. `F` as today: grey picture, signs, full line, all blended by the same 0.3-per-step rise as today. At the entrance the line fades over 0.5 s, keeping its last shape while it fades.
2. **`W` alone leads there.** *Following* is on when: in the nest, automatic camera on (both views), `W` held, no A, D or S, neither key A/D nor mouse (sideways or up and down) used for 1.5 s, and the way is not nearly done (1 before its end).
   - The **ant's walking direction** is then towards the point of the line about 1 ahead of it, whatever the view does. So it keeps to the line's lane on the floor and cannot overshoot a mouth. The **view** turns after it smoothly, at most 3 rad/s. Neither changes the speed of walking or sprinting; if sprinting cannot meet the targets of §1, the ant slows in bends while it follows, and the number is written here.
   - **Line behind the player** (over 120° from the view): in a tunnel following stays off, and the tunnel is followed as today: whoever walks away wants to. In rooms and junctions it is on, except for 1.5 s after steering; so after a talk with Orsa `W` leads out, and who steers into another tunnel is not brought back.
   - **When the goal changes** while `W` is held, the line changes at once, but following stays off until `W` is let go and pressed again.
   - Following is the same whether the player presses `W` by key or another device: the rules get only "ahead".
3. **Choosing a goal.** `B` in the nest goes through star, exit, store, queen, nursery and back; every one that is the same room as the present goal, or in which the player stands, is left out. The words under the map show the choice.
   - For queen and nursery the line ends 1 before Orsa or Tilly, for the store 1 before the pile, as for the star today.
   - The choice ends, and the star counts again: on arrival (Q, N: within talking reach of the person; S: `inStore`; E: no longer inside), when something is picked up or put down, when the tracked quest or its state changes, and at death. It does not end because `starOf` finds another piece nearer.
   - Pieces of soil and meat: `starOf` keeps the one it has until it is gone or another is nearer by more than 3.
4. **Where am I.** In the nest the caption under the map has a first line with the place: "Entrance" (tunnel E–J1), "Tunnel" (other tunnels and junctions), "Guard room", "Store", "Queen's room", "Nursery", and for D "New room". The second line is the way as today: "Queen 23 cm". The place also goes into the `aria-label` of the canvas.
5. **Texts.** `GUIDE_INSIDE` becomes "Hold {W} and follow the glowing trail to your queen"; `WAY_TO_DIG` loses its sentence about `F`; `SIGNPOSTS.line` becomes "The line leads to your goal."; `SETTINGS.follows` also says that it follows the trail in the nest; the page "Keys" gets "{B} choose where the trail leads" and must still fit at 1280×720. A new hint "{B} chooses where the trail leads" shows after the first talk with Orsa, in the nest, until it was seen for 10 s or `B` was pressed; once per browser, kept like the other hints in `game/hints.ts`.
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
| `src/game/camera.ts` | View follows a given direction at a given rate; one timer for every use of mouse or A/D |
| `src/game/minimap.ts`, `src/render/minimap.ts` | `placeName(nest, p)`; caption of two lines |
| `src/game/hints.ts`, `src/ui/texts.ts`, `src/ui/hud.ts`, `src/input/controls.ts` | hint, texts, key |
| `src/render/smell.ts`, `src/render/guide.ts` | Separate strengths for grey, line and signs; the signs' loop runs only with `F`; pixels outside the box round the line are left out first |
| `src/render/play.ts` | Works the line out once per move of 0.35 or change of goal, and gives it to both the steps and the shader |

`docs/architecture.md` today says that smelling costs nothing without `F`: corrected in the same commit.

**Slices:** 1. following and choice in `src/game`, proven headless with W1 to W5; the numbers of §2.2 are settled here. 2. line, caption, hints, key; W6 to W8.

## 4. Test plan
| Id | What | Test |
|---|---|---|
| W1 | Choice: order, what is left out, everything that ends it, arrival per goal, piece kept until 3 nearer | unit `heading.test.ts`, `goals.test.ts` |
| W2 | Following: every condition of §2.2 and §2.7; goal changes under a held `W`; sideways mouse alone; takes the other tunnel at J2 and is not brought back | unit `heading.test.ts`, `camera.test.ts` |
| W3 | `W` alone, `airWorld`, real `Locomotion` and `FollowCamera`, walking and sprinting, all ordered pairs of E, S, Q, N, G, D, `digStage` 0 and 3. Starts: on the floor within 60° of the line; on the floor facing away; facing Orsa after a talk; from the shaft 1.5 below the entrance. Targets of §1, nobody hangs over 2 s | unit `nest-way.long.test.ts` |
| W4 | Line, map and caption always name the same goal | unit `goals.test.ts` |
| W5 | Place for every room, tunnel, junction; hint once | unit `minimap.test.ts`, `hints.test.ts` |
| W6 | Real keys: new colony, down to Orsa with `W` alone, line visible without `F`; `B` moves the caption to "Exit" and `W` leads out; reduced motion | E2E `nest-way.spec.ts` |
| W7 | Cost with `?gpu`, before and after, in nursery, queen's room and junction J2 | bench, noted here |
| W8 | Pictures: junction, room, wall, with and without `F` | reviewed independently, saved in `docs/pictures/f-14-nest-way.jpg` |

## 5. Definition of Done
W1 to W8 pass, colony §4.4 points here, `docs/architecture.md` names `heading.ts`, and the roadmap has a line for the owner to test.

## Review log
| Phase | Round | Reviewer | Result | Link |
|---|---|---|---|---|
| spec | 1 | subagent | 3 blockers, 15 should, 3 nits; all answered | [spec-r1](reviews/nest-way/spec-r1.md) |
