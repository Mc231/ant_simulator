# Ant simulator: sound and music

| Field | Value |
|---|---|
| Status | Draft for review |
| Workflow phase | spec-review (see ~/.claude/skills/feature) |
| Platform | Desktop Chrome; the parts are chosen so that phones can follow |
| Roadmap | F-10, built after F-06 and before the spider (F-07) |
| Builds on | [colony.md](colony.md), [chapter-1.md](chapter-1.md); replaces the line "Sound" in §7 of [mvp-forager.md](mvp-forager.md) and its criterion A18 |

## 1. Why

The game is silent. Sound makes the forest believable, tells what happens outside the picture (a tick behind you), and gives weight to bites and steps.

| Metric | Source | Target |
|---|---|---|
| Owner's judgement | play-test, asked: "Did any sound annoy you? Did you turn it off?" | no, twice |
| Cost per frame of the sound code | benchmark S9 | at most 0.3 ms script on average |
| Added download | size of the build | at most 30 KB, no sound files |

## 2. Scope

**In:** surroundings, steps, own actions, other ants, enemies, quest and colony signals, quiet music, volume setting.
**Not in:** voices (characters speak in text), sounds of the spider (F-07 adds them to the table of §4), racing.

## 3. How it should sound

An ant hears a large, close world: deep, slow and wide outside; near, dull and warm in the nest. Natural, not comic. No sound may be sharp or sudden enough to startle, except the alarm and a tick that grabs you.
All sounds are **made by code** at run time from noise, oscillators and filters. There are no sound files and no licences.

## 4. Sounds

### 4.1 Beds (always running, level follows the place)

| Id | Sound | Level |
|---|---|---|
| `forest` | Wind in leaves: filtered noise with slow, irregular swells of 6 to 14 s; now and then a far bird, every 8 to 25 s | 1 outside, 0 in the nest |
| `nest` | Low hum of many ants with a soft rustle; grows with the number of ants from 0.4 (1 ant) to 1 (40 or more) | 0 outside, 1 in the nest |
| `scent` | Faint shimmer while `F` is held | follows how strongly scent is shown |

Between outside and nest both cross over with depth: `inside` = 0 at the entrance to 1 at 3 units below the soil. Effects heard in the nest go through a low-pass at 2.5 kHz and a short room echo in the same measure.

### 4.2 Effects

| Id | When | Sound |
|---|---|---|
| `step` | A foot of the player touches down, at most 14 per second | Tiny tick, by ground: `soil` dull, `wood` (branch, stone, bark) hard, `grass` soft |
| `bite`, `pickup`, `drop`, `eat` | events of the session | Crunch; light tap; soft thud; three small crunches |
| `deliver`, `nestmate-deliver` | events | Warm two-note signal; the same at a quarter of the level, at most one per 2 s |
| `spray`, `strike`, `clank` | events | Hiss; wet crack; hard click |
| `alarm` | event | Fast stridulation: 40 pulses per second for 0.6 s, twice |
| `attached`, `shaken`, `tick-dead` | events | Low hit with a hiss; falling scrape; long crack |
| `heart` | Health below 30 and alive | Two dull beats per second, louder towards 0 |
| `die`, `takeover`, `ended` | events | Sound fades to 0.2 in 1 s; rises again in 1 s; slow falling three notes |
| `tick-near` | An unattached living tick within 6 of the player | Slow leg scrape from its direction |
| `ant-near` | Up to 4 nearest nestmates within 4 | Very soft steps from their direction |
| `born`, `quest-new`, `quest-done`, `talk` | events of chapter 1 | Small rising chirp; two notes; four notes; soft antenna taps per line, a different pitch for each character |
| `soil` | a load is dug or dumped | Crumbling |

- A sound that comes from a place is panned by its direction in the view and gets quieter with distance `d`: level 1 / (1 + (d / 2)²).
- Pitch and level of `step`, `bite`, `strike`, `clank` vary by ±12% and ±20%, so that repetitions do not sound like a machine.
- At most 24 voices at once. When a 25th is needed, the quietest running one ends in 20 ms. `alarm`, `attached`, `die` and quest signals are never ended early.

### 4.3 Music

- Quiet and sparse: single soft tones of a pentatonic scale over a low chord, made by rule from a seed, so that no loop repeats. It plays for 60 to 90 s, then rests 60 to 150 s.
- Three moods, changed over 4 s: `calm` outside, `home` in the nest (warmer, slower), `danger` (low pulse, no melody) while an enemy is attached or within 6 and awake, or the player has bitten or been hurt in the last 5 s. `danger` begins at once, even in a rest, and ends 5 s after its last cause.
- At most a third as loud as the effects.

## 5. Settings and behaviour

- Volumes 0 to 100: **Volume** (`volume`, exists, default 70), **Music** (`music`, new, default 60). `M` mutes everything and again brings it back; `muted` is stored. `ant.settings` keeps its version; missing fields get the defaults, values out of range the nearest allowed one.
  Loudness = (value / 100)². At 0 or muted the output is exactly silent and no voices are started.
- The menu of chapter 1 gets the two volumes as sliders (test ids `volume`, `music`) with the name and value readable by a screen reader, steps of 5 with the arrow keys. In play the message is "Sound off" / "Sound on".
- **Browsers allow sound only after a key or click.** Until then the game runs silently; the first key press or click starts sound with a fade of 1 s. No error, no message. Events before it are not played later.
- **Pages** (menu, chapter page) and pause: effects stop, beds go to 0.3, music goes on. **Hidden tab:** all off within 0.2 s, back within 0.5 s after return.
- Without Web Audio or when starting it fails, the game runs without sound; one warning in the console, the menu says "Sound is not available in this browser" beside the sliders.
- When the output device changes or the system suspends the sound, it is resumed at the next key press.
- **Nothing is told by sound alone:** every signal here has a text or picture already (colony §6, chapter 1 §9.1).

## 6. Architecture

| Path | Layer | What |
|---|---|---|
| `src/game/cues.ts` | rules, tested | From the state and the events of a step it makes a list of cues `{ id, level, pan, pitch, ground? }`, the levels of the beds and the mood. Rate limits, distance, variation (own `Rng`, so the game's chance is not touched) |
| `src/game/music.ts` | rules, tested | Which tone when, from seed, mood and time |
| `src/game/storage.ts` | rules | `music`, `muted` |
| `src/audio/engine.ts` | shell | Web Audio: volumes, limiter, filter and echo of the nest, voices |
| `src/audio/sounds.ts` | shell | One recipe per id |
| `src/render/play.ts` | shell | Passes state, feet that touched down and direction of the view to `cues`, and the result to the engine |

- `src/audio` counts as a shell like `src/render`; the lint rule for `src/sim` and `src/game` forbids it too. `docs/architecture.md` gets a row.
- `cues` runs once per simulation step, after `session.tick`. It only reads the session. The game must be the same with and without sound.
- Ground of a step: `grass` on a blade; `wood` when the ray for the foot hit a solid object, else `soil`. `World.ray` hits get an optional `solid: true` for this.
- Noise buffers are made once (2 s, mono) and shared. No `AudioWorklet`.
- Last in the chain is a limiter; the peak of the output never exceeds −1 dBFS.

## 7. Test plan

| Id | Criterion | Test |
|---|---|---|
| S1 | Every event of `GameEvent` has a cue or stands in a written list of silent ones | unit `cues.test.ts` |
| S2 | Rate limits, distance, pan left and right, variation in range, ground of steps, heart below 30, nearest 4 ants | unit `cues.test.ts` |
| S3 | Beds: outside, entrance, 3 deep, number of ants, scent | unit `cues.test.ts` |
| S4 | Moods: each cause, start in a rest, end after 5 s | unit `cues.test.ts` |
| S5 | Music: same seed same tones; rests; no two equal minutes in 20; only tones of the scale | unit `music.test.ts` |
| S6 | Same game with and without `cues`: equal hash after 60 s of inputs | unit `cues.test.ts` |
| S7 | Settings: defaults, old data, wrong values, mute stored | unit `storage.test.ts` |
| S8 | Every recipe rendered with `OfflineAudioContext`: not silent, no broken numbers, ends, peak at most −1 dBFS; 24 voices at once stay below it; volume 0 is exact silence | E2E `audio.spec.ts` |
| S9 | Real keys: silent before the first key, sound after it, `M`, hidden tab, page open, no sound available; cost per frame | E2E `audio.spec.ts` |

Coverage at least 90% per file in `src/game`. New E2E tests run twice. How it *sounds* cannot be judged by a test: a mix of 30 s from each place is saved for the owner under "to test" in the roadmap.

## 8. Order of work

1. `cues`, settings, engine, own steps and actions. 2. Beds, nest filter, ants and ticks from their direction. 3. Music and moods. 4. Sliders, `M`, E2E.

## 9. Decisions

1. Generated instead of recorded sounds: no licences, no download, small on phones. If the owner finds them artificial, single recipes can be replaced by CC0 recordings without touching the rules.
2. Sound comes before the spider (owner approved, 2026-12-23).

## Review log

| Phase | Round | Reviewer | Blockers / should / nits | Result | Link |
|---|---|---|---|---|---|
