# Architecture

The game is split so that everything that makes it *this* game can move to another engine or language, and only the picture and the controls are made anew.

```
 src/render  src/audio  src/input  src/ui   engine and browser: Three.js, Web Audio, keys, screens   made anew in a port
        \        |        |        /
             src/game              session, camera, map, hints, saving             translated, tests with it
                 |
             src/sim               world, movement, ants, food, fights             translated, tests with it
```

A layer imports only from the layers below it. `npm run lint` checks this.

## The core (`src/sim`, `src/game`)

- Plain TypeScript without libraries. Vectors are plain `{ x, y, z }` (`vec.ts`), y up, 1 unit = 1 cm.
- `Session` (`game/session.ts`) is the whole game. Once per step (30 per second) the shell calls `tick(input)`, then reads the state and the `events` of that step.
- `sim/brood.ts` (queen's laying, young) changes the game; `sim/caretakers.ts` only supplies walkers to draw, but runs in the core with its own `Rng`, so that a port shows the same nest.
- Digging: `sim/dig.ts` keeps the 9 loads and sets `nest.digStage`. The nest changes its shape during play: ask `nest.half(room)`, never the table. `sim/diggers.ts` says where helpers would be seen; `sim/walkway.ts` holds how anyone walks in the nest for the picture.
- `game/signs.ts`: scent signs and the guiding line in the nest; a shell only draws them. `Trail` keeps the line and works it out anew only after some way or for another goal; `LineLight` gives how strongly it shows, once per picture.
- Finding the way in the nest: `game/heading.ts`. `Session.destination` (`Destination`) is the goal chosen with `PlayerInput.choose`, or none, and then the star counts; ask `aimOf` and `wayOf` in `goals.ts`, never the star alone. It changes nothing in the world and is not saved. `Follower` belongs to the shell's input: before each tick `step(run, view, keys)` gives the direction in which the ant walks along the line by itself, for `PlayerInput.move`, or null; its `lead` goes to `FollowCamera.drive`, so that the view turns after the ant. `keep(run)` after each tick, and once for another colony, keeps the line (`follower.trail`) up to date for the picture, whoever leads. A view that leads the ant instead makes it circle in tunnels ([specs/nest-way.md](specs/nest-way.md)).
- `sim/rest.ts` works out where loose food comes to rest, `sim/trail.ts` where the player's scent lands beside obstacles. `Food.loose` holds the place of rest at once; `flying` gives the shell the way there.
- `game/save.ts`: what is kept of a colony (`SaveData`, `repair`, `snapshot`), the one place it is kept in (`SaveBook`), and when (`Autosave`). `SessionOptions.from` builds a session from it. A new system adds its fields with a default, so that older saves load.
- Talking and quests: `game/quests.ts` (states) reads the table `quest-data.ts`; `dialogue.ts` chooses lines from `lines.ts` and reports a finished talk to `Quests`; `goals.ts` says where the star stands. `Session` feeds both and gives the rewards. A new quest is a row in the table with its switch `made`.
- Solid bodies that nobody climbs (the queen, Old Bark, the two balls of the boss) are capsules (`sim/queen.ts`, `barkBody` in `game/people.ts`); `Locomotion` slides along them, and nestmates go round those in `Colony.solid`. A character that moves must move its capsule with it.
- Nettle: `sim/companion.ts` is one ant beside the colony, never counted among `Colony.ants`. It sees the player as `Lead` and the world as `Paths`, and walks with `tread` over a `Surface` (`sim/walkway.ts`). `Session.escort` drives it after the enemies, turns what she does into events (`freed`, `waits`, `comes`, `nettle-bite`, `nettle-down`, `nettle-back`) and shows her to enemies as a `helper`. Whoever adds an enemy gives it the same list.
- Longshadow: `sim/spider.ts` is the boss, `sim/march.ts` the twelve who go along (`March`, through `Colony.orders`) and Old Bark (`Elder`), who moves his capsule with him. The boss is not among `Session.enemy.all`: a shell reads `run.boss` (`state`, `seconds`, `position`, `height`, `heading`, `speed`, `health`, `blind`, `landing`, `legs`) and `run.march`. Ticks and boss are both a `Target` of `sim/combat.ts`, a list of balls that can be bitten and sprayed, so `run.target` may be either. `Session` hands the boss everybody it can hurt (`Victim`) and everybody who can hold a leg (`Fighter`) in each step.
- A boss fight: `Session.startBattle()` one step before (so that it is saved), `endBattle()` after it; `run.battle` in between, `run.savable` is false. `run.chapterEnds` asks the shell for the page at the end of the chapter, `run.seeChapter()` answers.
- Sound: `game/cues.ts` works out what is heard (which sound, how loud, from which side, how loud the beds), `game/voices.ts` who gets one of the 24 voices. `Session.heard` holds the events of a step with their places. `Cues` also gives the mood of the music, and `game/music.ts` its tones: `until(t, mood)` by the clock of the sound system, which goes on behind a page; the plan is fixed by a seed of the visit, and the mood only chooses from it. `Snapshot.battle` (required) holds the mood of danger through a boss fight. `Cues` has random numbers of its own and changes nothing in the game. A new `GameEvent` needs a row in `EVENTS`, with a sound or silent.
- Nothing in it reads a clock, the screen or an unseeded random number. Same seed and inputs give the same game.

## What a shell must provide

| Interface | Where | What it is |
|---|---|---|
| `World` | `sim/locomotion.ts` | `ray` against everything solid, `terrain` height, optional `stems` to climb |
| `Body` | `game/session.ts` | The player's body; `PlayerBody` (`game/body.ts`) makes it from `Locomotion` |
| `PlayerInput` | `game/session.ts` | What the player wants in this step, whatever device it comes from. Touch and gamepad fill the same structure. `eye` is the place of the camera if it is not the ant's head: what must happen unseen is held against it |
| `litter` | `SessionOptions` | Optional: whether a loose thing of the shell's own scenery lies on the ground there; Nettle goes round it |
| `SessionOptions` | `game/session.ts` | Seed, heights, nest, blades of grass, free line of sight |
| storage | `game/storage.ts`, `game/save.ts` | An object with the methods of the browser's `localStorage`, or null |

A shell's frame: collect input → run as many steps as time has passed (`FixedClock`) → draw between the last two states → show what `events` report.

## What a shell only shows

Legs (`Gait` works out where the feet stand), camera (`FollowCamera` works out where it is), daylight, map, hints: the core supplies numbers, the shell draws them.

## Screens (`src/ui`)

Plain DOM and style sheets, no framework. Look and rules: [specs/screens.md](specs/screens.md).

| File | What it does |
|---|---|
| `shell.ts` | Leads from page to page and into the game, saves, holds the settings in use. States: `loading`, `title`, `paused`, `play`, and `lost` after the graphics card has gone, from which nothing leads on; the rules run only in `play` |
| `menu.ts` | The frame of every page: which is open, focus, keys, mouse, trail |
| `pages.ts` | Builds the pages: main menu and pause, question, settings, keys, end of the chapter, colony died out |
| `keys.ts` | Which keys count as fresh: a key that was down when the page opened counts only when pressed anew |
| `parts.ts`, `icons.ts`, `trail.ts` | Headings, choices, key caps, texts with keys in braces; own icons; the dotted scent trail |
| `tokens.css` | The only style sheet with colours, sizes, scale and font. `ui.css` is shared, `pages.css` for pages, `hud.css` for play |
| `hud.ts` | What is written over the picture in play, and the live regions (`live`, and `live-sound` for the sound alone). It asks `game/readout.ts` what is shown and chooses texts and places |
| `state.ts` | Body, colony and Nettle. All words are always there; what does not matter now has the class `sr` and is hidden for the eye only |
| `messages.ts` | Which message about the colony is shown, one after the other; the game before the page. `urge` puts what must be read at once in their place, `held` stops their time |
| `live.ts` | Gathers what is to be read out; `Hud.draw` writes it to the live region once in a picture. Nobody else writes there |
| `boss.ts` | Longshadow's name and health, and the words for what to do; which of them applies is worked out by `game/advice.ts` |
| `talk.ts` | Dialogue box with what its key does next, call-outs |
| `notices.ts` | Loading, no WebGPU, failed files, lost graphics |
| `files.ts` | Every file that three.js fetches before the game begins, so that the way of loading knows its end. Who adds or removes a file of the game changes this list; its test fails otherwise |
| `texts.ts` | Every text |

- `render/play.ts` puts world, shell and rules together. Another colony replaces the `Session` without loading anew, so views ask for the present one (`() => run`) and never keep it.
- What is shown in play and when is a rule of `game/readout.ts` (`Readout`, `promptOf`), first steps are in `game/hints.ts`. Both get plain values and give names, never texts.
- The map: `game/minimap.ts` works out where marks stand (`marksOf`) and which names have room (`names`), and where dangers stand (`dangerAt`); `render/minimap.ts` measures the letters and draws, with the colours of `tokens.css` and letters that grow with `--play`.
- What the quest line says about Longshadow is chosen by `huntOf` in `game/goals.ts`.
- The scale stands in `tokens.css` only. Pages are in `rem`, and `html` grows with the window (`--page`, 1 to 2). The read-out and the word on the sound use `--play` (1 to 1.6) and no `rem`.
- In texts keys stand in braces (`{E}`): `write` in `parts.ts` draws them as caps, `bare` in `texts.ts` takes the braces away for live regions.
- Behind the main menu extras walk, not the colony: `game/title-scene.ts` writes them into a list of its own by a clock of its own, and `sisters.ts` draws that list instead. The session is neither run nor changed.
- What an ant smells and which enemy is near is worked out by `game/senses.ts` (`Nose`, `nearestEnemy`).
- Another window may write to the same storage. `SaveBook.changed` tells that something lies there which this window has neither read nor written; `write` and `clear` touch nothing then, `read` takes it over, `giveUp` agrees to lose it.
- A save is deleted in one place, `Shell.bury`, from the button on the page of a colony that has died out. `SaveBook.clear` tells whether it worked.
- The font in `src/ui/fonts` is made by `tools/assets/font.sh`; the game needs neither the script nor Python.
- `Controls.active` is off while a page is open; switching it forgets held keys and gives the mouse back.

## Sound (`src/audio`)

Everything is made by code from noise and tones; there are no sound files. See [specs/sound.md](specs/sound.md).

| File | What it does |
|---|---|
| `engine.ts` | The life of the sound system: begins with the first key or click, rests while the tab is hidden |
| `music.ts` | Plays the tones that `game/music.ts` gives; one gain for each mood, so that one fades into the other |
| `level.ts` | A value of the sound system that glides, touched only when it changes |
| `mixer.ts` | Gains, voices, filter and echo of the nest, limiter. Knows no page, so tests render it offline |
| `sounds.ts`, `beds.ts` | One recipe per sound; forest, nest and scent, which always run |
| `kit.ts` | Shared noise, shaped noise and tones |

- `render/hearing.ts` joins it to the game: once per step `cues.step`, once per frame `cues.feet` and `cues.scene`.
- A sound for a new cue: its name in `CUES`, its recipe in `sounds.ts`. The length given there must be true: it frees the voice.
- `Shell.soundless` tells the settings page that there is no sound. `M` comes from `Controls.onMute`, the one key that works on every page.

## Addresses and tests with real keys

- `/` start screen. **`/?play`** a new colony (seed 1) at once, without reading or writing a save: for scripts and measurements, also `/?play&gpu`, `/?play&laying` for a queen that lays without quest M1, and `noline` to leave out the line in the nest and see what it costs. `scale=`, `taps=` lighten the picture. `?view=`, `?set=`, `?scene=nest-life` and `?scene=spider` (Longshadow alone, in every state) are the look tests.
- The dev server offers `window.__ant` (session, body, camera, world, shell, hearing, map, timer, smell, follower); a build does not. Whoever replaces `timer.getDelta` holds the time of the whole game: `game.freeze()` stops it, `e2e/chapter-visual.spec.ts` lets it go on tick by tick.
- Shared by the E2E tests: `fixtures.ts` (the game), `hunt.ts` (march and fight), `contrast.ts` (letters against what is behind them), `measure.ts` (pictures a second). Pictures to compare lie in `e2e/*.spec.ts-snapshots`, made on macOS; `npx playwright test <file> --update-snapshots` makes them anew after a wanted change, and somebody has to look at them.
- `npm run bench:sound` measures what the sound costs (`e2e/sound.bench.ts`, about four minutes), `npm run bench:screens` the main menu and the limit of pictures behind pages (`e2e/screens.bench.ts`, about one minute), `npm run bench:chapter` places, fight and first picture of chapter 1 (`e2e/chapter-perf.bench.ts`), `npm run bench:nest` the line in the nest (`e2e/nest-way.bench.ts`, about two minutes), all with nothing else running. Files `*.bench.ts` are left out of `npm run e2e`.
- `npm run e2e` runs `e2e/` in the installed Chrome with a window, so that the real graphics card draws. One window at a time (`workers: 1`), and traces without pictures, to spare the display service (B-20). Chrome started by Playwright goes on drawing when its window is covered. It starts its own server on a free port with its own cache; `E2E_URL=http://localhost:5199 npm run e2e` uses a running one. Its own server does not watch the files, so that a file saved meanwhile loads no page anew in a test; one at `E2E_URL` does. A test waits for the first pictures with `game.open()` and `game.reload()`, never with `page.reload()` alone. A window steered by a test does not get the mouse lock, so that is played in the test. Chrome runs with `--mute-audio`; the tests of the sound measure inside Web Audio, before the loudspeaker.

## How the forest stays fast

- `render/parts.ts`: large meshes (ground, litter, thatch, nest) are cut into parts with a sphere round each, and every pass, shadows included, draws only the parts its camera can see. All draw commands share one buffer. Colours that differ per piece use `pieceIndex`, never `instanceIndex`. Parts farther from the camera than `reach` are left out, which is for things too small to be seen from there.
- `render/soil.ts`: the soil of the nest and what lies in it. Fine relief takes its slope from a 3D texture, not from the difference between pixels (`reliefNormal`): that one is the same for two by two pixels and breaks fine soil up into specks. Each layer fades before it gets as small as a pixel. `lifted` keeps normals from turning away from the eye, because the only lamp is there and the rest would be black. Whoever looks along the ground sees a flat pattern shrink to level streaks, whichever scan it is: there the pattern fades, and real crumbs (`grit`) take its place. `closeGrain` adds the finest grain within 1.9 of the eye, for ground and stones above as well, where a scan is too coarse.
- `render/shelter.ts`: shadows where something touches the soil of the nest. The lamp is at the ant's head, so every real shadow hides behind what casts it. Whoever is drawn in the nest gives its thick parts as balls (`shelter.part`, `shelter.ball`, between `begin` and `end` in `play.ts`), and the soil works out what they cover; only the 28 nearest count. Besides, the ambient occlusion, which in three.js dims only indirect light, dims the lamps there too (`dimmed`). Somebody new in the nest must be given to it, or seems to float.
- `render/feelers.ts`: the player's own antennae, and `behindEyes`, which keeps its body out of its own sight: it goes back where a wall keeps the camera back (`FollowCamera.kept`) and nods when the eyes look down.
- `render/nest.ts`: from above ground only what lies in sight of the entrance is drawn of the nest. This is worked out once at load; when the shape of the nest changes near the entrance, it must be worked out again.
- `render/dug.ts`: room D and half its tunnel exist in 4 stages, all built at load; one is visible. `show()` changes it, and `fromAbove` in `nest.ts` is worked out with the stage shown.
- `render/guide.ts`: signs and line on the nest walls are part of the pass of `smell.ts`. In the nest the line always shows and costs time in every picture; the signs only with F. Points of the picture outside the box round the line are left out before the loop over its pieces. It draws `follower.trail` and works out no line of its own.
- `render/crowd.ts`: all nestmates are a few meshes with one upload per frame, however many limbs they have.
- `render/loose.ts`: loose food, loose soil and the last 40 dumped loads are one mesh per kind, sent only when a piece comes, goes or falls.
- `render/nest-people.ts`: whoever lives in the nest is posed and drawn only while a free line leads from the camera to them. Anyone new in the nest goes in here, and is drawn once during the first pictures so that nothing is prepared later.
- `render/stage.ts`: things in the nest are lit by three lights only (sun, head, and one that moves between the entrance and the queen's room by depth). A further one would cost time on every wall; move this one instead. Only the player's antennae have a weaker lamp of their own in place of the one at the head (`litNear`). Deep in the nest there is no sun, and the pass for its shadows is left out.
- `render/smell.ts`: the mist over scent trails is worked out only while F is held. Above ground without F the whole pass costs nothing but one comparison; in the nest it runs for the line. Grey picture, trails, line and signs have a strength each. It is part of the pass that finishes the picture, where three.js' own camera nodes (`cameraWorldMatrix`, `cameraProjectionMatrixInverse`) mean the camera of that pass and not the one in the forest: give the matrices as uniforms.
- `render/quest-world.ts`: what the quests add to the world above ground; also drawn once during the first pictures.
- `render/longshadow.ts`: the boss, its hollow and the shadow of its leap; also drawn once during the first pictures, and only within 60 of the camera. It is drawn before the ants of a frame, because those who hold a leg ask it where that leg is (`Hands`). `seen` is the ground for the camera, which also stays out of its body. While M4 is active the sleeping boss is drawn rising (`SpiderPose.stirs`, `beside`), which the rules know nothing of; `sharp()` tells `Stage.render` how far the ant's eyes must see sharp.
- `render/spider-coat.ts`: skin and fur of the boss are three meshes moved by one block of matrices. The fur thins with the distance of the camera, and the hairs that are left get wider.
- `render/nettle.ts`: Nettle's body and her place. She belongs to `quest-world.ts` but is drawn in the nest too, there without a shadow.
- `render/stage.ts`: at most 4 frames wait for the graphics card. `loop` takes a limit of pictures a second: 60 behind the main menu, 30 behind other pages, none in play and with `?gpu`. A frame that fails gives its place back (`render/turns.ts`). A picture that found no place begins as soon as one is free (`Turns.next`) and does not wait for the next call of the browser, which comes only after a long pause then; that pause made the slowest pictures of the fight. While the card is so busy that no picture may come, `loop` calls `waits` instead, so that the sound follows all the same; `drawn()` says when all pictures so far are really there. `createStage` listens for the loss of the graphics card before the renderer starts: the loop then stops for good, or never begins, and `onLost` is called once.
- Never give an attribute `DynamicDrawUsage`: three.js then sends it again in every pass.
- Measure with `?gpu`, and with Chrome's `--disable-frame-rate-limit --disable-gpu-vsync`; otherwise the screen's own rate is measured.

## The Unreal test scene (`unreal/`, F-15)

Spec: [specs/unreal-scene.md](specs/unreal-scene.md). Decisions 21 to 23.

| Part | What it is |
|---|---|
| `tools/unreal-export/` | Writes `unreal/Data/` from the web version: ground, walls, thatch, rig of the ant, recorded walks. `npm run unreal:export`, about 10 s, headless Chrome, needs `public/assets` |
| `unreal/Data/` | The exported files, committed; formats in its [README](../unreal/Data/README.md). Units of the game, y up |
| `unreal/Source/AntCore/` | The rules this scene needs, in plain C++20 without Unreal. A shell calls `Scene::step` 30 times a second (`Clock`), `Scene::draw` for every picture, and `Walker` for legs and antennae |
| `unreal/Tests/`, `unreal/tools/test-core.sh` | Their tests, against the recorded walks: `npm run unreal:test`, about 10 s. Fails when a file of `AntCore` includes anything but its neighbours and standard C++ |

- `AntCore` follows the files of the same name in `src/sim`; `Plant` and `Ground` come from `render/surface.ts`, `View` from `game/camera.ts`, `AntPose` from `render/ant.ts`. Where it differs on purpose, a comment says "Beyond the web version".
- `tools/unreal-export/plant.ts` and `pose.ts` are copies of code closed inside `src/render`; the export compares them with the running game each time.

## Known gaps

These are in the shell today but belong to the core. Each is moved when the code next to it is changed, not in one big rebuild.

| Gap | Where | Why it matters |
|---|---|---|
| Shape of the ground and places of the grass blades | `render/terrain.ts`, `render/world.ts` | The rules use both. A port would have to get exactly the same world |
| Ground reads its small relief from pictures | `render/terrain.ts`, `render/ground.ts` | Should become a data file |
| The order of a frame | `render/play.ts` | Every shell would repeat it |
| Texts on the screen | `ui/texts.ts` | One table now, but a port needs it too |
| Which page leads where | `ui/shell.ts` | Every shell would repeat it |

## Porting

**A. Phone, same engine (first choice).** Browser with WebGPU, or packed as an app. New: touch input that fills `PlayerInput`, a lighter picture, smaller files. The core stays as it is.

**B. Another engine (Unity, Godot, Unreal).**
1. Close the known gaps.
2. Translate `src/sim`, then `src/game`, file by file, each with its tests.
3. Record runs of the present game (seed, inputs, state after each second) and compare the translation with them. Use a small tolerance: last digits of numbers can differ between languages.
4. Import the models (`.glb`; made by `tools/blender/`), build materials, light, effects and screens anew.
