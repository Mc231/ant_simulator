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
| Cost of the sound code | benchmark S10 | at most 0.3 ms script per frame on average; average frame rate at most 2% lower than muted |
| Added download | sum of the gzip sizes of all `.js` files of `vite build`, before and after | at most 30 KB more, no sound files |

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
- **Voices:** one effect that is sounding is one voice, whatever it is made of. Beds, `heart` and music do not count. At most 24 voices, those that are fading out included. *Protected* are `alarm`, `attached`, `die`, `ended`, `quest-new`, `quest-done`; the last 4 places are kept for them.
  An unprotected effect that finds 20 unprotected voices replaces the quietest of them if it is louder itself, otherwise it is left out. Replacing means: the old one is faded in 20 ms and the new one starts after that in its place. A protected effect that finds all 24 taken replaces the quietest unprotected one, or if there is none, the oldest protected one.
- **`tick-near`:** state `waiting`, `dropping`, `crawling`, `climbing` or `flipped` (every living tick that is not attached); repeats every 1.2 s while within 6; at most the 2 nearest; ends in 0.2 s when the tick dies, attaches or is beyond 6.5.
- **`ant-near`:** nestmates that are seen (not `idle`, `resting`, `dead`, `unborn`) and moved in this step; only when player and nestmate are both above ground; the 4 nearest within 4 (ties: lower index); each every 0.18 s; height is that of the ground below them.
- **`step`** comes from the drawn legs, see §6.

### 4.3 Music

- Quiet and sparse: single soft tones of a pentatonic scale over a low chord, made by rule from a seed, so that no loop repeats. It plays for 60 to 90 s, then rests 60 to 150 s.
- Three moods, changed over 4 s: `calm` outside, `home` in the nest (warmer, slower), `danger` (low pulse, no melody).
  Causes of `danger`, looked at in every step: an enemy is attached; an enemy within 6 is `dropping`, `crawling` or `flipped`; one of the events `strike`, `clank`, `spray`, `attached`. Each sets the end of danger to 5 s after this step. Biting food is no cause. It begins at once, even in a rest; at its end the change of 4 s back starts.
- Its gain is fixed at 0.33 of that of the effects at equal volume settings.

## 5. Settings and behaviour

- **Three gains one after the other:** channel (`effects`, `beds`, `music`) → place and state (table below) → master. Master = (`volume` / 100)², or 0 when muted. Music channel = 0.33 × (`music` / 100)². Effects and beds have no slider of their own.
  Master 0: the output is exactly silent and no channel starts anything. `music` 0: only the music is silent, effects and beds go on.
- **Settings:** `volume` (exists, default 70), `music` (new, default 60), `muted` (new, true or false, default false). `music` is checked like `volume` today: a number from 0 to 100, everything else becomes the default. All other fields are checked and kept as they are; the version does not change. Blocked storage: the values hold for the visit.
- **`M`** changes `muted` once per press (no repeat), in play and on every page except while a text field has the focus. Message for 2 s "Sound off" / "Sound on" (test id `sound-message`), also in the polite live region.
- The main menu gets two sliders, **Volume** and **Music** (test ids `volume`, `music`), native range inputs with a label and the value, steps of 5 with the arrow keys, and a box **Mute** (`muted`). Changes are heard at once and stored.

| State | effects | beds | music | How |
|---|---|---|---|---|
| playing | 1 | 1 | 1 | 0.5 s |
| dying | 0.2 | 0.2 | 0.2 | over 1 s; `die` itself is started before and not lowered; back over 1 s at `takeover` |
| colony has died out | 0 | 0.3 | 0 | over 2 s, after `ended` has sounded in full; a new colony begins with *playing* |
| page open | 0 | 0.3 | 1 | 0.2 s; running effects end, protected ones too; none is made up for later |
| tab hidden | 0 | 0 | 0 | 0.2 s, then the sound system is suspended |

  When several apply, the lowest value of each column counts. Mute and volume come on top.
- **Life of the sound system** (`engine.state`):

| State | Meaning | Leaves to |
|---|---|---|
| waiting | Before the first key or click. The game runs silently, nothing is remembered | running at the first `keydown` or `pointerdown` that the browser accepts, fade in 1 s; failed |
| running | | suspended: tab hidden, or the system stops it; failed |
| suspended | Nothing is started and nothing made up for | running: when the tab returns it is resumed at once (heard within 0.5 s); if the browser refuses, at the next key or click |
| failed | No Web Audio, or creating it threw an error. The game runs on; one warning in the console; beside the sliders "Sound is not available in this browser" (`sound-unavailable`, live region) | waiting: at the next visit only |

- Muted: beds and the time of the music go on without sound, so that nothing starts anew when it comes back.
- **Nothing is told by sound alone:** every signal here has a text or picture already (colony §6, chapter 1 §9.1).

## 6. Architecture

| Path | Layer | What |
|---|---|---|
| `src/game/cues.ts` | rules, tested | `cues.step(snapshot)` once per simulation step, `cues.feet(touches)` once per drawn frame. Both return cues `{ id, level, pan, pitch, key? }`; also the levels of the beds, the mood and the state of the table in §5. Rate limits, distance, variation (own `Rng`, so the game's chance is not touched) |
| `src/game/voices.ts` | rules, tested | Who gets a voice (§4.2) |
| `src/game/music.ts` | rules, tested | `music.until(t, mood)`: the tones up to the sound time `t` |
| `src/audio/engine.ts` | shell | Web Audio: volumes, limiter, filter and echo of the nest, voices |
| `src/audio/sounds.ts` | shell | One recipe per id |
| `src/sim/gait.ts` | rules, tested | `touched`: feet that touched down in the last `update`, see below |
| `src/render/play.ts` | shell | Builds the snapshot, calls `cues` and passes the result to the engine |

- `src/audio` counts as a shell like `src/render`; the lint rule for `src/sim` and `src/game` forbids it too. `docs/architecture.md` gets a row.
- **Snapshot** for `cues.step`: player (position, health, `inside`, depth, dying, ended), direction of the view and its right side, number of ants, strength of the shown scent, nestmates and enemies (index, state, position), page open, and `events`. `cues` only reads. The game must be the same with and without sound.
- **Events with a place:** `session.events` stays a list of words, since the shell and tests use it. Beside it comes `session.heard: { id: GameEvent, at?: Vec3, who?: string }[]`, filled in the same places: `tick-dead` with the tick's position, `nestmate-deliver` and `deliver` with the store's, `soil` with the place of the load, `talk` with the character. Without `at` it sounds in the middle.
- **Signals of chapter 1:** `quest-new` when a quest changes from `closed` to `open`, `quest-done` when it becomes `done`; both at most once per step. `talk` when a line appears, call-outs too. `born` at every birth, at most one per second. `soil` when the player gets a load, and at every dumping by player or helper.
- **Steps of the player:** `Gait.update` runs once per drawn frame and moves the feet; there `touched: { leg, at, ground }[]` is filled anew in each call with the feet that ended their swing in it. After a fall, a takeover, or being placed elsewhere no foot counts as touched in that call. `Plant` returns `{ at, ground }`; `ground` is `grass` on a blade, `wood` when the hit of `World.ray` has `solid: true` (new, optional), else `soil`.
  The limit of 14 per second is measured in the time of the frames. `cues.feet` has a random row of its own, so the number of frames changes no other cue.
- **Two clocks:** effects, beds and moods follow the simulation step. Music follows the clock of the sound system, given in as a plain number `t`, because it goes on while a page is open. Every 0.1 s and at most 0.3 s ahead the engine asks for the tones up to `t`. While suspended this clock stands still, so nothing is made up for; after a gap of more than 1 s the music goes on from the present tone. A change to `danger` drops tones that were asked for but have not begun.
- Noise buffers are made once (2 s, mono) and shared. No `AudioWorklet`.
- Last in the chain is a limiter, then a hard bound; the peak of the output never exceeds −1 dBFS.

## 7. Test plan

| Id | Criterion | Test |
|---|---|---|
| S1 | Every `GameEvent`, the four signals of chapter 1 included, has a cue or stands in a written list of silent ones; quest changes, births at most one per second | unit `cues.test.ts` |
| S2 | Rate limits, distance, pan left and right, variation in range, heart below 30; `tick-near` and `ant-near`: states, repeating, number, ties, ending | unit `cues.test.ts` |
| S3 | Beds: outside, entrance, 3 deep, number of ants, scent. State table of §5, two states at once | unit `cues.test.ts` |
| S4 | Moods: each cause, food is none, start in a rest, end after 5 s | unit `cues.test.ts` |
| S5 | Music: same seed same tones, however `until` is cut into calls; lengths of playing and rest; only tones of the scale; in 20 minutes no two playing parts have the same first 16 tones; standing clock, gap, dropping tones | unit `music.test.ts` |
| S6 | Same game with and without `cues`: equal hash after 60 s of inputs. Same cues of `step` at 20, 60 and 144 frames per second | unit `cues.test.ts` |
| S7 | Feet: every touch once at 20, 60 and 144 frames per second and with several steps in a frame; ground of each kind; none after falling and placing | unit `gait.test.ts` |
| S8 | Voices: full with unprotected, kept places, all protected, louder and quieter newcomers, never above 24. Settings: defaults, old data, wrong types, other fields untouched, blocked storage. `heard` names the right places with two deaths in one step | unit `voices.test.ts`, `storage.test.ts`, `session.test.ts` |
| S9 | Each effect rendered with `OfflineAudioContext`: not silent, no broken numbers, ends within 3 s; each bed 10 s: not silent; 24 voices with beds and music: peak at most −1 dBFS; the four cases of volume and music 0 or not, and muted: silent exactly where §5 says | E2E `audio.spec.ts` |
| S10 | Real keys: silent before, sound after the first key, and in a second run after a click; `M` held down changes once; `M` and the arrow keys on the sliders in the menu, stored after reload; page open; hidden and back; suspended from outside and woken by a key; no Web Audio; texts and live region. **Benchmark:** seed 1, High, 2560×1440, on the mound with 30 ants out and one tick near, sprinting in a circle, 5 s warm-up, 20 s with sound and 20 s muted, twice; script time of `cues`, `voices` and engine together; number of sound nodes after 60 s not higher than after 20 s plus 10% | E2E `audio.spec.ts` |

Coverage at least 90% per file in `src/game`. New E2E tests run twice. How it *sounds* cannot be judged by a test: a mix of 30 s from each place is saved for the owner under "to test" in the roadmap.

## 8. Order of work

1. `cues`, settings, engine, own steps and actions. 2. Beds, nest filter, ants and ticks from their direction. 3. Music and moods. 4. Sliders, `M`, E2E.

## 9. Decisions

1. Generated instead of recorded sounds: no licences, no download, small on phones. If the owner finds them artificial, single recipes can be replaced by CC0 recordings without touching the rules.
2. Sound comes before the spider (owner approved, 2026-12-23).

## Review log

| Phase | Round | Reviewer | Blockers / should / nits | Result | Link |
|---|---|---|---|---|---|
| spec | 1 | codex | 4 / 9 / 0 | blocked, all answered | [r1](reviews/sound/spec-r1.md) |
