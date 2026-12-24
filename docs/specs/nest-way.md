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
| Ways walked with `W` alone, no steering | test W3, between every pair of rooms | all arrive, in at most 1.5 times the time of the line's length at walking speed |
| Picture time in the nest at 2560×1440 | `npm run bench:chapter`, nursery | average at least 60, slowest hundredth at least 45 pictures/s |
| Owner's play-test | "Can you find the queen, the store and the way out without thinking about it?" | yes |

## 2. Behaviour
1. **The line is always there.** In the nest the line of `guideLine` shows without `F`, at 0.6 of its present strength. The picture keeps its colours, and the signs at the mouths stay hidden. `F` works as today: grey picture, signs, full line. The line fades in and out over 0.5 s at the entrance. It is hidden while a page is open, in a talk, and behind the main menu.
2. **`W` alone leads there.** With the automatic camera on, `W` held, no steering key and no mouse movement for 1.5 s, the view turns towards the line instead of along the tunnel, in tunnels, junctions and rooms, over walls where the line does. It aims at the point of the line about 1.2 ahead and turns at most 2.4 rad/s. A steering key or the mouse takes over at once. If the line is behind the player (more than 120° off) the camera leaves the direction alone: whoever walks away from the goal wants to; then the tunnel is followed as today. The last 1 before the goal it does not steer.
3. **Choosing a goal.** `B` in the nest goes through: star, exit, store, queen, nursery, and back to the star. A goal in whose room the player stands is left out. The choice moves the line, the dotted way on the map and the words under it. It ends, and the star counts again, on arrival, on leaving the nest, when something is picked up or put down, and when the tracked quest or its star's room changes. It is not saved.
4. **Where am I.** The caption under the map has a first line in the nest with the name of the room, for example "Guard room"; in tunnels and junctions it says "Tunnel". The second line is the way as today: "Queen 23 cm".
5. **First time.** On the first way down in a new colony the hint reads "Hold {W} and follow the glowing trail to your queen", in place of `GUIDE_INSIDE`. After the first talk with Orsa, once: "{B} chooses where the trail leads". `WAY_TO_DIG` loses its sentence about `F`. The page "Keys" gets a line for `B`.

Not part of this: other shapes or light for the rooms, and a map in several levels. They come only if the play-test still says "complicated".

## 3. Architecture
| File | Change |
|---|---|
| `src/game/heading.ts` (new) | `Destination`: the choice of §2.3, its rules for ending; `aim(line, position, forward, up)`: the direction of §2.2 or null. Pure |
| `src/game/goals.ts` | `wayOf` and `guideLine` take the choice into account, so map, caption and line cannot disagree |
| `src/game/camera.ts` | `drive` gets the direction to follow; whether it may be followed either way round (tunnel) or not (line) |
| `src/game/readout.ts`, `src/ui/hud.ts`, `src/ui/texts.ts` | caption, hints, key |
| `src/input/controls.ts` | `B` as one press |
| `src/render/smell.ts`, `src/render/guide.ts` | the line without the grey picture and the signs; the signs' loop does not run then |
| `src/render/play.ts` | joins them; the line is worked out once per move of 0.35, not per picture |

Save version stays 1; nothing new is stored but the hint that was shown, in the way hints are stored today.

## 4. Test plan
| Id | What | Test |
|---|---|---|
| W1 | Choice: order, own room left out, every reason to end | unit `heading.test.ts` |
| W2 | Aim: ahead, behind (120°), near the goal, on a wall, without a line; mouse and keys take over | unit `heading.test.ts`, `camera.test.ts` |
| W3 | `W` alone with the real camera and locomotion between all pairs of E, S, Q, N, G, D (stage 0 and 3): arrives in time, nobody hangs for more than 2 s | unit `nest-way.long.test.ts` |
| W4 | Line, map and caption always name the same goal | unit `goals.test.ts` |
| W5 | Caption for every room, tunnel, above ground; hints once each | unit `readout.test.ts` |
| W6 | Real keys: new colony, down to Orsa with `W` alone and the line visible without `F`; `B` moves the caption to "Exit" and `W` leads out | E2E `nest-way.spec.ts` |
| W7 | Speed before and after | `npm run bench:chapter` |
| W8 | Pictures: junction, room, wall, with and without `F` | reviewed independently, saved in `docs/pictures/f-14-nest-way.jpg` |

## 5. Definition of Done
W1 to W8 pass, colony §4.4 points here, `docs/architecture.md` names `heading.ts`, and the roadmap has a line for the owner to test.

## Review log
| Phase | Round | Reviewer | Result | Link |
|---|---|---|---|---|
