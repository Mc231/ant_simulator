# F-15: Test scene in Unreal Engine 5.9

| | |
|---|---|
| Roadmap | F-15 |
| Workflow phase | implementation, slice 1 (see ~/.claude/skills/feature) |
| Engine | Unreal Engine 5.9.0, from the Epic launcher |
| Platforms | Mac (Apple M4 Pro) first, then iPhone 17 Pro Max |

## 1. Why

The owner wants the best 3D graphics and doubts that the web can give them. Before the whole game moves (6,600 lines of rules, all
pictures, screens and sounds), one small scene shows what Unreal gives, what it costs, and how much can be made without its visual editor.

**The scene answers four questions:**

| Question | Measured by | Good enough |
|---|---|---|
| Does it look clearly better? | Four pairs of pictures from the same places, web and Unreal (§6) | The owner says so |
| Is it fast enough on the Mac? | Packaged game, 2560×1440, 60 s walk (§7) | Median at most 16.6 ms, 99th percentile at most 20 ms |
| Does it run on a phone? | iPhone 17 Pro Max, 10 minutes (§7) | Median at most 16.6 ms, 99th percentile at most 25 ms, still so in the last minute |
| Can it be made by scripts? | One command makes everything from the repository | No step in the visual editor; exceptions are listed in the comparison (slice 7) |

It is a test, not the start of the port: what does not serve the four questions stays out.

## 2. What the player gets

- Start on the mound, 6 from the entrance, looking at it. First person, as in the web version.
- Walk down through tunnel E–J1 to junction J1 and out again; walls and ceiling can be walked on. The other tunnels and rooms are there
  with bare walls, because the nest is one shape; only the ground within 14 of the entrance, E–J1 and J1 are dressed.
- **Edge:** above ground the ant gets no farther than 14 from the entrance; it slides along that circle. Below ground there is no edge.
- `W` `A` `S` `D` walk (5 units/s), Shift runs (9 units/s, never tires), mouse looks, `V` shows the ant from behind, Esc leaves. View angle upright
  68° in first person, 35° from behind.
- On the phone: landscape only, the upright angle stays. The left half is a stick that appears under the thumb, radius 60 pt: from 15% it walks, from 90% it
  runs. The right half looks, 0.2° per pt. One button, 48 pt, top right, changes the view.
- The game goes on hold when its window or the app is left, and forgets held keys.
- The walking ant: legs step in the tripod gait and stand on the soil, antennae feel. In first person the own antennae are seen.
- **Not in it:** other ants, food, fights, quests, map, texts, sound, saving, the guiding line, automatic camera, climbing blades, solid stones.

## 3. The world

**Same place as in the web version.** What the rules stand on is exported once from the web version into `unreal/Data/` and committed (about 10 MB), so
that building the scene needs no browser. Each file begins with its origin, spacing and size:

| File | What | Precision |
|---|---|---|
| `soft.bin` | The surface the body walks on: the knots of `createClimbWorld` (`render/surface.ts`), spacing 0.22, thatch (`mound`) included, square of ±20 | The knots of the web version themselves (they start at −102, so the square is the nearest whole knots), 32-bit; between them the same bilinear formula |
| `exact.bin` | The surface the feet stand on: `terrain.height` + `mound`, spacing 0.04, square of ±16 | The table with bilinear values between its knots **is** the ground of this scene. Its difference from the web version is reported: 99th percentile at most 0.02, no limit for single places (the scans have steps between pixels) |
| `ground.bin` | The ground to look at: spacing 0.04 within 14.5 of the entrance (the same knots as `exact.bin`, without thatch), beyond it the rings of `terrain.ts` out to 143, banked litter at the border included, so that the view closes as in the web version. Each corner also carries the mix of soil and litter (`leafiness`) | On the phone 0.08 |
| `thatch.bin` | The thatch of the mound from `render/sets.ts`: place, turn and size of each piece, and the shape of a strand | – |
| `walls.bin` | The walls from `nest-mesh.ts`, cut into pieces: one per half tunnel, junction and room, equal corners at the cuts, facing the inside | – |
| `rig.json` | Leg lengths, joints and resting feet from the extras of `ant.glb` | – |
| `walks.json` | Recorded walks and points for the tests (§8) | – |

- **The hole:** the export leaves out the ground inside the slanting tube of `terrain.open`, with a rim of at most 0.02 per edge. Thatch lies over the rim as in the web version.
- `soft` and nest are joined by a translation of `airWorld`. Stones, stems and capsules of other bodies are left out. Whatever is higher than 0.1 (stones, bark, plants) stands with all its parts beyond 18.5 from the entrance,
  where neither the ant nor the camera behind it gets; the stone at (9, −15) and the bark at (14, 8) and (−17, 6) are left out, in the web version's pictures too. Pebbles and litter within 14 are lower than 0.1 and not solid.
- **Scale and axes:** 1 unit of the game (1 cm) = 100 Unreal units, because Unreal's light and shadows are made for metres. The game is right-handed with y up:
  `Unreal (X, Y, Z) = 100 · (−z, x, y)`. Ahead (−z) becomes +X, right (+x) becomes +Y. One C++ function does this (`ToUnreal`), for the player and, called from Python, for every exported mesh; normals without the 100. The formula mirrors, so the order of the corners of each triangle is turned round.
- `ant.glb` is in millimetres (0.1 per unit) and comes in through Unreal's importer, which has its own conversion (head towards −Y, left at −X, 10 times too large: tried); the script then turns it by +90° round Z and scales it by 0.1. X4 checks the result in the scene.
- **Near plane:** 3 Unreal units (0.03, as in the web version); the eye keeps 0.07 from walls.
- Soil, stones, litter and moss from the scans in `ASSETS.md` (CC0), the ant from `public/ant.glb`. No new assets, nothing from Fab.
- **Fine relief:** the walls are divided to 0.03 within E–J1 and J1 and moved by the height picture of the soil by at most 0.02 either way round the surface of the rules, fading to nothing at the cuts,
  where the coarse edge stays; normal pictures and crumbs on top. Crumbs, grit and roots are placed by script with a fixed seed. At most 8 million triangles before Nanite on the Mac; at most 500,000 in the whole scene on the phone.

## 4. Light

| | Mac (renderer for SM6) | iPhone (mobile renderer) |
|---|---|---|
| Bounced light | Lumen, software ray tracing; hardware ray tracing is the way out if the walls show faults | None. Sky light, ambient occlusion and one weak fill light in the nest |
| Shadows | Virtual Shadow Maps | Ordinary shadow maps, sun only |
| Fine meshes | Nanite for ground, walls, stones | Reduced meshes made by the script |
| Sharpness | Temporal Super Resolution from at least 67% per side | What the mobile renderer offers, tried first in slice 4, from at least 60% per side |

- **Lumen on the phone:** Unreal 5.9 has a beta for iOS 26 with an A17 Pro or newer, not recommended for finished games. Slice 7 tries it for at most half a day and reports; nothing depends on it.
- Outside: the web version at the start of its day: sun 35° high, 5200 K, direction from `render/stage.ts`, sky from the `forest_slope` picture.
- In the nest: the shaft of daylight through the entrance, and the dim warm light at the ant's head (reach 4), as in colony spec §4.4. `inside` as there; exposure changes over 1.5 s.
- Lumen may not leak daylight into J1. With the lamp off and the exposure fixed, the mean linear brightness of a patch of 0.5 × 0.5 on J1's floor, out of sight of the entrance, is at most 2% of that of
  a sunlit patch of soil 3 from the entrance.

## 5. Architecture

A new folder `unreal/` in this repository, so that rules, story and assets stay in one place. The web version is not changed, except for the export script.

| Part | What it is |
|---|---|
| `unreal/AntSim.uproject`, `Config/`, `Source/` | The project, written by hand |
| `unreal/Source/AntCore/` | Rules in plain C++ without any Unreal type. Translated from `src/sim`, `src/game` and `src/render`, only what this scene needs |
| `unreal/Source/AntSim/` | The Unreal side: the pawn that collects input, runs the steps and draws; the ant's parts; light at the head; measuring |
| `unreal/tools/` | `make.sh` and Python scripts for the editor that import, build materials and place things |
| `unreal/Data/` | The exported files of §3 |
| `tools/unreal-export/` | The export: ground through the running web version (Chrome), all else with Node. Joins `npm run lint` and `typecheck` |

| Part of `AntCore` | From |
|---|---|
| `Vec`, `Nest`, `AirWorld`, `Gait` | the files of the same name in `src/sim` |
| `Ground`, `Plant` | `soft`, `exact` and `plant` in `render/surface.ts`, without solids |
| `Locomotion` | `sim/locomotion.ts`, without stems and capsules, with the edge of §2 |
| `Body`, speeds | `game/body.ts`, `WALK` and `SPRINT` of `game/session.ts` |
| `View` | `game/camera.ts` without `drive` (no automatic camera) |
| `AntPose` | legs and antennae from `render/ant.ts`, `behindEyes` and `kept` from `render/feelers.ts` |
| `Scene` | the order of one step: view, body, inside |

- **Steps:** body, view and `inside` run 30 times per second; the web version runs the view once per picture. Input of one step: right, ahead, run, turn, tilt, change of view.
- **Drawing:** the place of body and eye and the direction up are blended between the last two steps. Turn and tilt come from the **newest** step plus the turn of the mouse that no step has used yet, without blending, so
  that looking round neither lags nor jumps back. At most 5 steps are made up for in one picture; the rest is dropped.
- **Legs and antennae** (`Gait`, `AntPose`) run once per picture on the blended body, as in the web version: 30 steps would give a running foot two places in the air. Nothing in the rules depends on them.
- **`AntCore` decides, Unreal shows.** Unreal's own collision, character movement and physics are not used. `make.sh` fails when a file of `AntCore` includes a header of Unreal.
- The ant is 36 rigid parts of the body and 37 meshes of hair (304,500 triangles), not a skinned mesh, and stays so. On the phone the hair is left out except on the antennae.
- **Not in git:** `Binaries`, `Intermediate`, `Saved`, `DerivedDataCache`, `Content` (made anew by `make.sh`).
- **`make.sh`** checks first and says what is missing: Unreal 5.9, Xcode, the scans (`node tools/assets/fetch.mjs`), 25 GB of free disk. Then: tests of `AntCore`, build, import and scene, package (`mac` or `ios`).
- Changes of `docs/architecture.md`, `docs/decisions.md` and the commands in `CLAUDE.md` come with slice 2.

## 6. Pictures to compare

Same place, direction, upright angle and time of day in both versions, 2560×1440, nothing written on top. Exact numbers stand in `unreal/tools/views.json`, which both sides read.

| Picture | Camera | Angle | Judged by |
|---|---|---|---|
| P1 mound and entrance | free: 6 from the entrance, 2.5 above the soil, looking at the entrance | 35° | soil, litter, sunlight |
| P2 tunnel | the ant's eye in the middle of E–J1, looking down the tunnel | 68° | relief of the walls, light of the head |
| P3 way out | the ant's eye in the middle of J1, looking at the opening | 68° | daylight from above |
| P4 the ant | behind and above it (`V`), 6 from the entrance on bare soil, standing, legs at rest | 35° | cuticle, hair, feet on the soil |

In the web version other ants, characters, grass, weeds, marks and the read-out are hidden for these pictures through its test access (`window.__ant`). So the pairs compare graphics, not content; the report says so.
An independent reviewer gets the pairs without being told which is which, then the owner sees them, with a film of 30 s and the game to play.

## 7. Speed

- **What is measured:** time from picture to picture and time of the graphics card, from Unreal's own recorder, in a packaged Development build (the recorder is off in Shipping). Reported: median and 99th percentile, output size and
  share of it really drawn, both renderers' settings.
- **Mac:** output 2560×1440, no limit of pictures and no waiting for the screen (which may run at 30 Hz). A recorded way of 60 s: outside, down, J1, back.
- **iPhone:** native size of the screen (scale factor 3, the real size is reported), drawn at the share of §4, screen at up to 120 Hz so that 60 is not a ceiling. The same way in a loop for 10 minutes, with the heat state of the system each minute.
- **Known already:** a room of six boxes with one lamp takes 15.9 ms at 2560×1440 with Lumen and 9.8 ms without; at 1280×720 with Lumen 10.1 ms. Measured in the editor's program. The packaged game: 16.2 ms with Lumen,
  9.8 ms without, 18.1 ms with Lumen and 67% per side. That upscaling makes it slower was seen once and is not explained; slice 3 looks at it first. The first start also has pauses of up to 57 ms while shaders are prepared, so a run is measured from its second start.
- So speed is measured **before** anything is made beautiful (slice 3). If the packaged game then needs more than 12 ms, these are tried in this order: Lumen at lower quality, upscaling from 67%, a simpler light in the nest.
- **Web version:** the same way on the Mac in the same session, time from picture to picture, limits of the browser off. It runs its whole game (40 ants, quests, sound) and draws 80% per side; its number is given with that remark and is no contest.

## 8. Test plan

| Id | What must be true | Checked by |
|---|---|---|
| X1 | Distance to nest, soft and exact ground as in the export's own reading of the tables, at 10,000 recorded points, within 0.001 | `AntCore` test |
| X2 | Recorded walks: outside, down, ceiling, back, running. Recorded in Node at 30 steps per second with the web version's own `Nest`, `airWorld`, `Locomotion` and `FollowCamera` over the tables. Body within 0.02 and 1° for the first 10 s; after 60 s on the same surface and never more than 0.02 in soil | `AntCore` test |
| X2b | The edge: never beyond 14, slides along it, no hold when going down the entrance | `AntCore` test |
| X3 | At 30, 60 and 144 pictures a second: feet stand still while they carry; tripod order; feet at most 0.03 from the surface; knees, ankles and feet as recorded within 0.01. Recorded with the web version's own `Gait`; `plant` and the poses are small copies in `tools/unreal-export/`, because the originals are closed in the drawing code, checked once against the running web version | `AntCore` test |
| X4 | Units and axes there and back; right stays right. In the finished scene: left front leg on the left, the ant's length and three wall points within 1% of the exported values, a free line through the entrance, walls seen from inside, feet at most 0.03 from the *drawn* wall and ground, where the thatch lies (within 4 of the entrance) from the drawn ground plus `mound` | `AntCore` test; script in the scene |
| X5 | The same input per step gives exactly the same state per step, whether 30, 60 or 144 pictures a second are drawn; a pause of 1 s makes at most 5 steps; with an even mouse the drawn turn never goes back | `AntCore` test |
| X6 | `make.sh mac` makes the game from a fresh copy of the repository with the scans in place, without a window; the copy is deleted afterwards | run once |
| X7 | The game starts, walks the recorded way, writes no error to its log; leaving and coming back holds it | packaged game, Mac and iPhone |
| X8 | On the recorded way the eye is at least 0.05 from every wall in each step and between steps; no picture looks behind a wall or into the own head | `AntCore` test; a picture every second, looked at |
| X9 | P1 to P4 in both versions; dark J1 (§4) | script; reviewer |
| X10 | Speed (§7) | script, Mac and iPhone |
| X11 | Touch: walk, run, look and change the view, two thumbs at once | by hand on the iPhone |

`AntCore` tests are one small program built with `clang++`, so that they run in seconds. At least 90% of lines and branches per file.

## 9. Slices

1. **Export and `AntCore`:** the files of §3, translation, X1 to X3, X5, X8 (test).
2. **Project and `make.sh`:** import, plain soil material, pawn, walking ant, first person (X4, X6).
3. **First speed on the Mac:** packaged, undressed nest; faults of Lumen on the walls; settings (X7, X10 on the Mac).
4. **First speed on the iPhone:** the same undressed nest, touch (X7, X11). Before the beauty, because most is unknown here.
5. **Beauty:** soil, litter, light, the ant's cuticle and hair, antennae; P1 to P4; picture review (X8 pictures, X9, X10 on the Mac again).
6. **iPhone again:** lighter picture, 10 minutes (X10 on the iPhone).
7. **Comparison** for the owner: pictures, film, numbers, a list of what scripts could not do, the try of Lumen on the phone, estimate for moving the whole game.

If slice 3 or 4 misses its number after the listed remedies, the work goes on and the number is reported as missed: the owner decides with it. Slice 4 waits for §11; slice 5 does not wait for slice 4.

## 10. What was tried on 2026-12-25

| Tried | Result |
|---|---|
| C++ project with Xcode 26.6 | Builds without errors, 22 s. Epic names 26.1.1 and excludes only 26.4 |
| Python without a window: `UnrealEditor-Cmd <project> -run=pythonscript -script=<file> -AllowCommandletRendering` | Makes levels and materials, calls own C++ classes. With `-nullrhi` materials cannot be compiled |
| Picture and measurement without a window: `-game -RenderOffscreen`, `HighResShot`, `-csvCaptureFrames=700 -ExitAfterCsvProfiling` | Work. Files go to `~/Library/Application Support/Epic/UnrealEngine/5.9/Saved` |
| Lumen in a scene capture from Python | Not active there; pictures come from the running game |
| Import of `ant.glb` by script (`AssetImportTask`) | Works in 26 s: 73 meshes under their names, 3 materials, Nanite on. The extras (leg lengths) are not looked for, `rig.json` holds them |
| Packaging for the Mac: `RunUAT.sh BuildCookRun -platform=Mac -build -cook -stage -pak -package -archive` | Works; the empty room is 897 MB as a Development build |
| Python's `unreal.log` | Not on the output of the program, but in `~/Library/Logs/Unreal Engine/ProbeEditor` (named after the project) |
| iPhone | Not tried yet |

### As built, slice 1

- X1, X2, X2b, X3, X5 and the test of X8 pass with wide margins (`npm run unreal:test`). `exact.bin` against the web version: median 0.0014, 99th percentile 0.018, at worst 0.15.
- **Beyond the web version:** feet feel back over an edge (decision 22; X3 is recorded with this rule, so there is no outside reference for that part), the eye keeps clear of walls on every side (decision 23).
- X3, tripod order: near the entrance all six feet may be in the air for up to 3 pictures at 144 a second, because stretched feet take an extra step, as in the web version. On open ground the test forbids it.
- X2's walks were chosen where the web version keeps out of the soil. With wild running it does not (B-24).
- Turning very fast (6 rad/s) or running with turns lifts all six feet for a picture or two on open ground too, a rule of the web version's gait (B-25). X3's recording turns more slowly.
- **B-24 is fixed in `AntCore`** (decision 24): a stride that would leave the body's centre too little room is walked again in short pieces along the real slope. In seeded wild runs (walking, running, both views, whole nest, rim, edge) the centre never comes into soil and nobody falls. The centre keeps 0.07 of room, 0.05 on the way between steps. The recorded walks keep it too, and are compared over their whole length; running over the rim is therefore only in the wild runs.
- `ground.bin`: the fine part is a square of ±14.72, then a ring at 0.08; 1.4 million triangles. The data are 11.5 MB in all.

## 11. Open

- **iOS part of Unreal** is not installed; it is added in the launcher (needs the unlocked Mac). Its size is looked at first; 25 GB of disk stay free. Needed from slice 4.
- **Signing for the iPhone** uses the owner's Apple developer team; the owner is asked before the first installation on the phone. The team id stands in a local file outside git. The phone needs developer mode, which only the owner can switch on.
- **Android** waits: no phone is known. It would also need NDK r27c and JDK 21.

## Review log

| Phase | Round | Reviewer | Blockers / should / nits | Result |
|---|---|---|---|---|
| spec | [1](reviews/unreal-scene/spec-r1.md) | subagent (Codex could not be reached) | 3 / 16 / 5 | blocked; all 24 answered |
| spec | [2](reviews/unreal-scene/spec-r2.md) | the same | 1 / 7 / 4 | blocked; round 1 verified, all 12 answered |
| spec | [3](reviews/unreal-scene/spec-r3.md) | the same | 0 / 1 / 0 | **pass**; the one answered |
