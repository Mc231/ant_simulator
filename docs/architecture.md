# Architecture

The game is split so that everything that makes it *this* game can move to another engine or language, and only the picture and the controls are made anew.

```
 src/render  src/input  src/ui     engine and browser: Three.js, keys, screens     made anew in a port
        \        |        /
             src/game              session, camera, map, hints, saving             translated, tests with it
                 |
             src/sim               world, movement, ants, food, fights             translated, tests with it
```

A layer imports only from the layers below it. `npm run lint` checks this.

## The core (`src/sim`, `src/game`)

- Plain TypeScript without libraries. Vectors are plain `{ x, y, z }` (`vec.ts`), y up, 1 unit = 1 cm.
- `Session` (`game/session.ts`) is the whole game. Once per step (30 per second) the shell calls `tick(input)`, then reads the state and the `events` of that step.
- `sim/brood.ts` (queen's laying, young) changes the game; `sim/caretakers.ts` only supplies walkers to draw, but runs in the core with its own `Rng`, so that a port shows the same nest.
- Nothing in it reads a clock, the screen or an unseeded random number. Same seed and inputs give the same game.

## What a shell must provide

| Interface | Where | What it is |
|---|---|---|
| `World` | `sim/locomotion.ts` | `ray` against everything solid, `terrain` height, optional `stems` to climb |
| `Body` | `game/session.ts` | The player's body; `render/play.ts` builds it from `Locomotion` |
| `PlayerInput` | `game/session.ts` | What the player wants in this step, whatever device it comes from. Touch and gamepad fill the same structure |
| `SessionOptions` | `game/session.ts` | Seed, heights, nest, blades of grass, free line of sight |
| storage | `game/storage.ts` | An object with the methods of the browser's `localStorage`, or null |

A shell's frame: collect input → run as many steps as time has passed (`FixedClock`) → draw between the last two states → show what `events` report.

## What a shell only shows

Legs (`Gait` works out where the feet stand), camera (`FollowCamera` works out where it is), daylight, map, hints: the core supplies numbers, the shell draws them.

## How the forest stays fast

- `render/parts.ts`: large meshes (ground, litter, thatch, nest) are cut into parts with a sphere round each, and every pass, shadows included, draws only the parts its camera can see. All draw commands share one buffer. Colours that differ per piece use `pieceIndex`, never `instanceIndex`.
- `render/nest.ts`: from above ground only what lies in sight of the entrance is drawn of the nest. This is worked out once at load; when the shape of the nest changes near the entrance, it must be worked out again.
- `render/crowd.ts`: all nestmates are a few meshes with one upload per frame, however many limbs they have.
- `render/nest-people.ts`: whoever lives in the nest is posed and drawn only while a free line leads from the camera to them. Anyone new in the nest goes in here, and is drawn once during the first pictures so that nothing is prepared later.
- `render/stage.ts`: things in the nest are lit by three lights only (sun, head, and one that moves between the entrance and the queen's room by depth). A further one would cost time on every wall; move this one instead. Deep in the nest there is no sun, and the pass for its shadows is left out.
- `render/stage.ts`: at most 4 frames wait for the graphics card.
- Never give an attribute `DynamicDrawUsage`: three.js then sends it again in every pass.
- Measure with `?gpu`, and with Chrome's `--disable-frame-rate-limit --disable-gpu-vsync`; otherwise the screen's own rate is measured.

## Known gaps

These are in the shell today but belong to the core. Each is moved when the code next to it is changed, not in one big rebuild.

| Gap | Where | Why it matters |
|---|---|---|
| Shape of the ground and places of the grass blades | `render/terrain.ts`, `render/world.ts` | The rules use both. A port would have to get exactly the same world |
| Ground reads its small relief from pictures | `render/terrain.ts`, `render/ground.ts` | Should become a data file |
| `PlayerBody` and the order of a frame | `render/play.ts` | Every shell would repeat them |
| Texts on the screen | `render/play.ts` | Should be one table, also for translation |

## Porting

**A. Phone, same engine (first choice).** Browser with WebGPU, or packed as an app. New: touch input that fills `PlayerInput`, a lighter picture, smaller files. The core stays as it is.

**B. Another engine (Unity, Godot, Unreal).**
1. Close the known gaps.
2. Translate `src/sim`, then `src/game`, file by file, each with its tests.
3. Record runs of the present game (seed, inputs, state after each second) and compare the translation with them. Use a small tolerance: last digits of numbers can differ between languages.
4. Import the models (`.glb`; made by `tools/blender/`), build materials, light, effects and screens anew.
