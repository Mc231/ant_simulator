# Ant simulator: "Racing", first track

| Field | Value |
|---|---|
| Status | **On hold.** Draft, not reviewed. The colony is the main game; racing becomes a separate mode after chapter 1 (owner, 2026-12-23) |
| Workflow phase | spec (see ~/.claude/skills/feature) |
| Platform | Desktop Chrome with WebGPU, keyboard; the mouse is optional |
| Language | English |
| Builds on | [mvp-forager.md](mvp-forager.md) (world, movement), [colony.md](colony.md) (nest, camera world). Colony rules stay as they are |

1 unit = 1 cm. Simulation at 30 ticks/s; durations are rounded to whole ticks, half upwards.

## 1. Why

Racing as an ant is understood in seconds and shows what is special here: the track runs over the forest floor, along a branch,
over a blade of grass and through the nest, on walls and ceilings, in first person.

| Metric | Source (§10) | Target |
|---|---|---|
| Time from opening the page, loaded, to the first start signal | `msToFirstGo` | median of the owner's play-test below 20 s |
| First race finished | `result` of the first race record | finished, not left |
| Races per visit | number of race records with the same `visit` | at least 3 in the play-test |
| Frame rate in a race with 6 ants, 2560×1440, High | E2E benchmark R14 | average ≥ 60 fps, 1% low ≥ 45 fps |

The frame rate is a known risk: the forest alone runs at about 40 fps on the owner's Mac today. §11, slice 0 deals with it first.

## 2. Scope

**In:** one track, 3 laps, the player and 5 rivals, nectar and acid drops, race camera, start screen, results, best times.
**Not in this version:** ticks on the track, more tracks, more players, choosing or changing the ant, sound, touch and gamepad.
They are decided after the owner has played this one.

## 3. The track: "Round the Nest"

A closed circuit of about 245 units; a lap takes about 30 s. The world is that of the colony game with three additions that exist
only in a race: a second nest exit, a grass bridge and one stone.

| # | Checkpoint gate (centre x, z; height follows the surface) | Section that ends there | Length |
|---|---|---|---|
| 0 | Start and finish (8, −18) | from the nest exit, open ground | 9 |
| 1 | (−20, −29) | forest floor to the west | 30 |
| 2 | (−50, −41) | floor, then the low east end of the fallen branch as a ramp | 32 |
| 3 | (−80, −56), on top of the branch | along the top of the branch, up to 4.4 above the soil | 34 |
| 4 | (−76, −38), on top of the added stone | grass bridge | 18 |
| 5 | (−38, −19) | down the stone, forest floor to the east | 43 |
| 6 | Nest entrance E (0, 0) | forest floor, mound | 42 |
| 7 | Dead end D of the nest (12, −10, −9 below `y0`) | shaft, junction J1, guard room G | 23 |
| 0 | Start and finish | new tunnel D–X, out at X (16, −15), then line | 12 + 9 |

- **Centre line:** a list of points at most 1.0 apart, worked out at load: the control points of §3.1 joined by a centripetal
  Catmull-Rom curve and dropped onto the surface; on the bridge the blade's own line; in the nest the tunnels' curves. `s` is the
  distance along it, from 0 at gate 0 to `L`.
- **3.1 Control points** above ground, besides the gates: (−8, −24), (−35, −35), (−57, −45), (−64, −48), (−72, −52), (−60, −30),
  (−24, −18.5), (−12, −8). The line keeps at least 1.0 from every obstacle disc of the level except the branch.
- **Second exit:** tunnel D–X from (12, −10, −9) to X (16, +1.5, −15), radius as in colony §4.1, bow (0.6, 0, −0.4). Built only when
  `new Nest(y0, { exit: true })`. In the colony game D stays a dead end. X's rim is cut into the ground like the entrance's.
- **Grass bridge:** one blade of the type `Stem`, 18.5 long, half width 0.5, from the top of the branch to the top of the stone,
  sagging 0.6 in the middle. An ant that touches either end region (first or last 0.8) while moving towards the blade holds it
  without a key; at the other end it steps off onto the surface below its feet. New for `Locomotion`: `bridge` stems with
  stepping off at both ends. Falling off is not possible except by pressing `C`; then the ant falls to the ground.
- **Marking:** the way is shown by small white stones every 4 units at 1.6 to both sides above ground, amber scent dots on the wall every 2 in the
  nest, and an arch of two crossed needles with a leaf at each gate. The next gate glows amber; the finish has a red leaf.
- **Leaving the track** is allowed; only gates count.

## 4. Gates, laps and places

- A gate counts when the ant's centre comes within 3.0 of its centre (2.0 in the nest), and only if it is the ant's next gate.
- **Laps:** each racer starts with next gate 1. Gate 0 after gate 7 completes a lap. The race is 3 laps.
- **Progress** of a racer = laps × `L` + the largest `s` reached between its last gate and its next one, found by the nearest centre-line point in that
  stretch. Order by progress; ties by the lower start number. Finished racers rank by finishing time, before all others.
- Two racers finishing in one tick: the one that is further past gate 0 along the line wins, then the lower start number.
- **Wrong way:** when the player's nearest `s` in its stretch falls for 1.5 s without a break and by at least 3, the message "Wrong way" shows
  until it rises for 0.5 s.
- **Back to the track:** `Backspace` puts the player on the line at its last gate, facing the next one, at rest. It happens by itself when the
  player has made no progress for 8 s after "Go" while a movement key is held. Rivals: after 3 s without progress. At most once per 2 s.

## 5. Race course

| State | What happens | Leaves to |
|---|---|---|
| loading | as in the colony game | start screen |
| start screen | live view of the track (§8) | countdown, colony |
| countdown | 6 ants in 2 rows of 3 behind gate 0: rows 1.2 apart, ants 0.9 apart; the player starts in the middle of the second row. "3", "2", "1", one second each. Keys do nothing, the camera already works | racing at "Go" |
| racing | clock runs | finished; paused |
| paused | `Esc`, `P`, a hidden tab. Nothing moves, the clock stops | racing after "3, 2, 1"; restart; start screen |
| finished | the player has completed lap 3. Its ant walks on by the rivals' steering. Rivals still under way get the time they would need at their average speed so far; the order cannot change any more | restart, start screen |

- The race also ends 60 s after the first rival has finished: the player's result is then "not finished".
- `Enter` on the results starts a new race at once, without loading.
- Same seed and inputs give the same race.

## 6. Moving

| | Speed |
|---|---|
| Running (`W`) | 7 |
| Sprint (`Shift`) | 10, uses stamina |
| Nectar | 12 for 2 s, whatever else is pressed with `W` |
| Slowed by acid | × 0.6 for 1.5 s; a new hit starts the time again |

- **Stamina** 0 to 100, full at the start: −25 per second in a sprint, +12 otherwise. At 0 no sprint until it is back at 30.
- No energy, health, carrying, scent, biting or alarm in a race. `C` lets go of the bridge and does nothing else.
- **Ants meet:** two ants closer than 0.7 are pushed apart sideways along their surface, at most 2 units/s each. Nobody is stopped. Not on the bridge and not in the
  first 2 s.
- **On the bridge** ants run one behind the other or pass through each other; the picture shows the one behind on the under side (angle + half a turn).
- **Falling** (§3, edges): movement as in the forager spec §4.1.

### 6.1 Drops
- 6 **nectar** drops (golden) and 4 **acid** drops (pale green), at fixed `s` as a share of `L`: nectar 0.06, 0.21, 0.36, 0.55, 0.68, 0.93;
  acid 0.13, 0.30, 0.61, 0.80; offset from the line, alternately +0.7 and −0.7 along the surface, except at 0.36 and 0.93 (0).
- Touching one (centre within 0.5) takes it. It comes back after 5 s. Two racers in one tick: the lower start number gets it.
- Nectar works at once. Acid is kept, at most one; with one in store an acid drop stays where it is.
- **Spraying** (`X`, right mouse button, or `E`): uses it up; hits the first racer within 6 of the head point and 15° of the heading, with a free line. The spray of the
  colony game is shown. No racer can be hit for 3 s after the slowing has ended.

## 7. Rivals

- They are ants with the same body code (`Locomotion`) as the player, no cheating with walls or gates.
- **Steering:** aim at the centre-line point 2.0 ahead (1.0 in the nest), shifted sideways by the rival's own offset (−0.6, −0.3, 0, 0.3, 0.6; × 0.5 in the nest and on
  the branch, 0 on the bridge), which drifts by at most 0.3 per second to avoid ants within 1.2 in front and to pick up drops within 1.0 of its path.
- **Skill:** top speeds × 0.90, 0.93, 0.95, 0.97, 0.99, drawn to the start places by the seed. Sprint whenever stamina is above 60 until it is
  below 15.
- **Keeping it close:** a rival more than 15 behind the player runs × 1.04, more than 15 ahead × 0.95. Shown to nobody, stated here.
- **Acid:** used when a racer in front fulfils §6.1 for 0.3 s without a break.
- Each rival has a name and a tint of the gaster: Rust, Coal, Amber, Moss, Ash. The player is "You".

## 8. Camera and screens

### 8.1 Automatic camera (built, both modes)
- On by default; `T` switches it, stored as `autoCamera` in `ant.settings`. `A`/`D` steer: at most 2.7 rad/s, 2.1 in a sprint. The mouse still turns and tilts.
- It tilts by itself: up towards a wall within 2.4, down over an edge or slope 1.3 ahead; 1.5 s after the last vertical mouse movement.
- In a tunnel it follows the bends while no key steers. In rooms the player chooses.
- The view opens by 7° in a sprint, not with reduced motion. Small bumps are smoothed.
- **New for a race:** instead of the tunnel, it follows the centre line within 3 of it, with at most 1.2 rad/s above ground and 2.4 in the nest, while `W` is held
  and no key steers. This is the setting "Steering help", on by default.
- `V` still switches to the view from behind.

### 8.2 Screens

| Screen | Content |
|---|---|
| Start | Name of the game, **Race** (focused), **Colony**, **Settings**, best time and best lap, keys. The camera flies slowly along the centre line; with reduced motion it stands at gate 0 |
| Race HUD | place "3 / 6", lap "Lap 2 / 3", time "1:04.32", stamina bar, held acid, mini map with centre line, racers as coloured dots and the next gate; at each lap the lap time for 2 s |
| Messages | countdown, "Go", "Wrong way", "Back to the track", "Last lap", "Hit by Amber" |
| Pause | **Go on**, **Restart**, **Settings**, **Leave race** |
| Results | place, table of 6 with times, best lap, "New best time" when it is one; **Race again** (focused), **Start screen** |
| Settings | automatic camera, steering help, mouse sensitivity, invert Y, reduced motion, quality |

- All screens work with keyboard alone, with visible focus; text contrast at least 4.5:1; state is never shown by colour alone (names or numbers beside it).
- Colony starts exactly as today. `?mode=colony` and `?mode=race` skip the start screen. Changing mode reloads the page with that address.
- A failed load and a missing WebGPU show the messages of the forager spec §6.
- Test ids: `start-race`, `start-colony`, `hud-place`, `hud-lap`, `hud-time`, `hud-stamina`, `hud-acid`, `message`, `pause-resume`,
  `pause-restart`, `pause-leave`, `results`, `results-again`, `results-start`, `settings`.

## 9. Architecture

| Path | New or changed |
|---|---|
| `src/sim/track.ts` | Centre line, gates, nearest `s` in a stretch, control points |
| `src/sim/racer.ts` | A racer: body, stamina, boosts, gates, progress |
| `src/sim/rival.ts` | Steering, skill, use of drops |
| `src/game/race.ts` | States, order of a tick, places, results, drops |
| `src/sim/nest.ts` | Option `exit`; entrances as a list |
| `src/sim/locomotion.ts` | `bridge` stems |
| `src/game/camera.ts` | Built; `drive` gets the direction of the line instead of the tunnel |
| `src/game/storage.ts` | §10 |
| `src/render/race.ts`, `src/render/track.ts`, `src/ui/` | Loop of a race; markers, gates, drops, bridge; screens and HUD |
| `src/render/stage-world.ts` | What both loops share, taken out of `play.ts` |
| `src/render/terrain.ts` | `open()` for more than one hole |

- **Order of a tick:** state and clock → player input → rivals' decisions → movement by start number → pushing apart → drops → acid → gates, laps, finishing → places → messages.
- Movement rays: 6 bodies cost at most 2.0 ms per tick (measured in R14).

## 10. Data

- `ant.races`: `{ version: 1, data: RaceRecord[] }`, the last 50. A record: `track` ("round-the-nest"), `result` (`finished`, `not-finished`, `left`), `place`, `timeMs`, `lapsMs[]`,
  `msToFirstGo` (first race of a visit, otherwise null), `visit` (random id kept in `sessionStorage`), `avgFps`, `low1Fps`. Written when a race ends or is left through the menu.
  Closing the page writes nothing.
- `ant.best`: `{ version: 1, data: { "round-the-nest": { raceMs, lapMs } } }`. Only finished races count for `raceMs`; every completed lap for `lapMs`.
- `ant.settings` gets `autoCamera` (built) and `steeringHelp`, both true when missing. No version change.
- Unreadable or missing data is replaced field by field as in the forager spec; blocked storage keeps it for the visit. Nothing leaves the computer.

## 11. Order of work

Each slice is tested and committed before the next.

0. **Speed first:** find what costs the forest its frame rate and bring the colony's trail scene to ≥ 60 fps on High at 2560×1440. If High cannot reach it, High is redefined with the
   owner's consent, after seeing both pictures.
1. Track, gates, racer and rules without pictures, with a scripted race of 6.
2. Second exit, bridge, stone and markers in the world. **The owner sees pictures of the track** (design gate).
3. Rivals and race loop, plain text HUD: the first playable race. **The owner plays it.**
4. Drops and acid.
5. Start screen, HUD, pause, results, settings from an approved design.
6. E2E tests, code review, play-test.

## 12. Test plan

| Id | Criterion | Test |
|---|---|---|
| R1 | Centre line: closed, steps ≤ 1.0, on the surface or in the nest's air, away from obstacles, length 220 to 270 | unit `track.test.ts` |
| R2 | Gates in order only, 3.0 and 2.0; laps; progress; places; ties; wrong way; back to the track (§4) | unit `race.test.ts` |
| R3 | States and times of §5: countdown, pause, finish, 60 s limit, estimated times, start again | unit `race.test.ts` |
| R4 | Speeds, stamina, nectar, slowing, immunity, pushing apart (§6) | unit `racer.test.ts` |
| R5 | Drops: taking, coming back, full store, ties; acid cone and line (§6.1) | unit `race.test.ts` |
| R6 | Bridge: on and off at both ends in both directions, `C`, no falling (§3) | unit `locomotion.test.ts` |
| R7 | Second exit: ant walks D → X → ground; colony nest unchanged; soil between parts at least 0.8; X at least 1.0 from obstacles | unit `nest.test.ts`, `airworld.test.ts` |
| R8 | Five rivals finish 3 laps on the real track within 75 to 130 s for seeds 1 to 10, with at most 2 resets each | unit `race.long.test.ts` |
| R9 | Same seed and inputs, same race | unit `race.long.test.ts` |
| R10 | Automatic camera: steering, tilt, mouse, tunnel, line, view angle, bumps (§8.1) | unit `camera.test.ts` |
| R11 | Records, best times, missing and damaged data, old settings (§10) | unit `storage.test.ts` |
| R12 | Real keys: start screen → Race → countdown → 1 lap → pause → go on → finish (3 laps with `VITE_E2E` hooks at 4× speed) → results → again | E2E `race.spec.ts` |
| R13 | Start screen → Colony; the colony game starts as before; both addresses; keyboard only; reduced motion | E2E `start.spec.ts` |
| R14 | Frame rate of §1 over one whole lap in the middle of the field; cost of movement ≤ 2.0 ms | E2E `race-perf.spec.ts` |
| R15 | Fixed views match approved pictures: start, branch, bridge, shaft, exit, HUD, pause, results | E2E `race-visual.spec.ts` |

R1 and R8 use the real terrain function; the branch and stones enter as simplified meshes exported once by a script to `src/sim/data/`.
Coverage as in the project: at least 90% of lines and branches per file in `src/sim` and `src/game`. New E2E tests run twice.

## 13. Owner decisions

1. The colony is the main game, racing a separate mode (2026-12-23; replaces the decision of the same day that racing is the main game).
   The start screen in §8.2 is to be changed accordingly before the review.
2. Automatic camera (2026-12-23).

Open, with the author's recommendation: 3 laps and 5 rivals; acid against rivals: yes; ticks on the track only after the first play-test.

## Review log

| Phase | Round | Reviewer | Blockers / should / nits | Result | Link |
|---|---|---|---|---|---|
