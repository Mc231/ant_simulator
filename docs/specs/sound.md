# Ant simulator: sound and music

| Field | Value |
|---|---|
| Status | Approved in advance by the owner. Reviewed three times; the answers to round 3 are not reviewed again |
| Workflow phase | implementation: all steps of §8 are built, see §10; the owner has not listened yet (see ~/.claude/skills/feature) |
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
**Not in:** voices (characters speak in text), racing.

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

Between outside and nest both cross over with depth: `deep` = 0 at the entrance to 1 at 3 units below the soil. Effects heard in the nest go through a low-pass at 2.5 kHz and a short room echo in the same measure.

### 4.2 Effects

| Id | When | Sound |
|---|---|---|
| `step` | Feet of the player touch down; those of one drawn frame together are one sound; at most 21 per second | Tiny tick, by ground: `soil` dull, `wood` (branch, stone, bark) hard, `grass` soft |
| `bite`, `pickup`, `drop`, `eat` | events of the session | Crunch; light tap; soft thud; three small crunches |
| `deliver`, `nestmate-deliver` | events | Warm two-note signal; the same at a quarter of the level, at most one per 2 s |
| `spray`, `strike`, `clank` | events | Hiss; wet crack; hard click |
| `alarm` | event | Fast stridulation: 40 pulses per second for 0.6 s, twice |
| `attached`, `shaken`, `tick-dead` | events | Low hit with a hiss; falling scrape; long crack |
| `heart` | Health below 30 and alive | Two dull beats per second, louder towards 0 |
| `die`, `takeover`, `ended` | events | One low, long breath-like fall of 1.5 s; soft rising swell of 1 s; slow falling three notes. The fading of everything else is the table of §5 |
| `tick-near` | An unattached living tick within 6 of the player | Slow leg scrape from its direction |
| `ant-near` | Up to 4 nearest nestmates within 4 | Very soft steps from their direction |
| `born`, `quest-new`, `quest-done`, `talk` | events of chapter 1 | Small rising chirp; two notes; four notes; soft antenna taps per line, a different pitch for each character |
| `soil` | a load is dug or dumped (`dig`, `dump`, also by helpers); lower when room D has grown (`grown`) | Crumbling |

Longshadow, added with F-07. All are low (most of their strength below 450 Hz) and none is shrill; what warns lasts as long as what it warns of:

| Id | Event | Sound |
|---|---|---|
| `boss-breath` | `breath`, asleep and the player within 18 | Air drawn in and let go, five soft beats on the ground |
| `boss-wakes` | the fight begins | Growl that swells, soil that falls |
| `boss-hiss` | `boss-lifts`; higher and softer for `boss-blind` | Hiss that rises for 0.9 s |
| `boss-creak` | `boss-crouches` | Joints under load, eight creaks, slower and slower, 1.2 s |
| `boss-thud` | `boss-lands` | Deep blow, crumbs that fall after it |
| `boss-strike` | `boss-strikes`; softer for `boss-leaps` (lower) and `boss-throws` (higher) | Rush of air and a blow |
| `boss-caught` | `boss-held` | Jaws close, rough strain |
| `boss-shake` | `boss-shakes` | Rough beats, 15 a second |
| `boss-dead` | `boss-dead` | Long breath out, legs that fold, a dull fall |
| `march` | `march` | Three rasping calls, each higher, and many feet |

`rally` is `alarm` at 0.9 of its pitch, `march-over` a talk of Old Bark, `bark-down` is `shaken`, a bite is `strike` or `clank`. **Silent:** `boss-lost`, whose cause was just heard, and `march-late`, which comes with a line of Old Bark.

Events that came with digging and Nettle use the sounds above:

| Event | Sound |
|---|---|
| `help` (call for diggers in the nest) | `alarm` at half level: the same key and the same call, but no danger |
| `waits`, `comes`, `nettle-back` | `talk` with Nettle's pitch from her place; lower for waiting, higher for coming |
| `nettle-bite` | `strike` at 0.6 from her place |
| `nettle-down` | `shaken` at 0.6 from her place |
| **Silent:** `laid` | Eggs are laid out of sight; the birth is heard |
| **Silent:** `freed` | Comes with the last line of the talk, which was just heard |

- A sound that comes from a place is panned by its direction in the view and gets quieter with distance `d`: level 1 / (1 + (d / 2)²). What Longshadow does carries farther: 10 in place of 2, its breath 12. Voices (`talk`) carry 10 too.
- Pitch and level of `step`, `bite`, `strike`, `clank` vary by ±12% and ±20%, so that repetitions do not sound like a machine.
- **Voices:** one effect that is sounding is one voice, whatever it is made of. Beds, `heart` and music do not count. At most 24 voices, those that are fading out included. *Protected* are `alarm`, `attached`, `die`, `ended`, `quest-new`, `quest-done`, `boss-hiss`, `boss-creak`; the last 4 places are kept for them.
  | Newcomer | Fewer than 24 voices in all, and (if unprotected) fewer than 20 unprotected | Otherwise |
  |---|---|---|
  | unprotected | starts | replaces the quietest unprotected one if it is louder than that; else it is left out. No unprotected one there: left out |
  | protected | starts | replaces the quietest unprotected one; if there is none, the oldest protected one |

  Replacing: the old voice fades in 20 ms, then the new one starts in its place; the pair counts as one voice. A voice that is already being replaced cannot be replaced again, and is not looked at in the search; if nothing is left to replace, the newcomer is left out. "Quietest" is by `level`; ties: the older.
- **`tick-near`:** state `waiting`, `dropping`, `crawling`, `climbing` or `flipped` (every living tick that is not attached); repeats every 1.2 s while within 6; at most the 2 nearest; ends in 0.2 s when the tick dies, attaches or is beyond 6.5.
- **`ant-near`:** Nettle counts like a nestmate, moved by her own speed, and is not heard while she is away or in the nest. Nestmates that are seen (not `idle`, `resting`, `dead`, `unborn`) and moved in this step; only when player and nestmate are both above ground; the 4 nearest within 4 (ties: lower index); each every 0.18 s; height is that of the ground below them.
- **`step`** comes from the drawn legs, see §6.

### 4.3 Music

- Quiet and sparse: single soft tones of a pentatonic scale over a low chord, made by rule from a seed, so that no loop repeats. It plays for 60 to 90 s, then rests 60 to 150 s.
- Three moods, changed over 4 s: `calm` outside, `home` in the nest (warmer, slower), `danger` (low pulse, no melody).
  Causes of `danger`, looked at in every step: an enemy is attached; an enemy within 6 is `dropping`, `crawling` or `flipped`; one of the events `strike`, `clank`, `spray`, `attached`. Each sets the end of danger to 5 s after this step. Biting food is no cause. It begins at once, even in a rest; at its end the change of 4 s back starts.
  The plan of playing and resting runs on by the sound clock underneath, also during danger and while muted; `danger` only replaces what is heard. After it the music is where the plan is: in a playing part it joins in with the next tone, in a rest it stays silent.
- Its gain is fixed at 0.33 of that of the effects at equal volume settings.

## 5. Settings and behaviour

- **Three gains one after the other:** channel (`effects`, `beds`, `music`) → place and state (table below) → master. Master = (`volume` / 100)², or 0 when muted. Music channel = 0.33 × (`music` / 100)². Effects and beds have no slider of their own.
  Master 0: the output is exactly silent and no channel starts anything. `music` 0: only the music is silent, effects and beds go on.
- **Settings:** `volume` (exists, default 70), `music` (new, default 60), `muted` (new, true or false, default false). `music` is checked like `volume` today: a number from 0 to 100, everything else becomes the default. All other fields are checked and kept as they are; the version does not change. Blocked storage: the values hold for the visit.
- **`M`** (`KeyM`) changes `muted` once per press: no repeat, not with Cmd, Ctrl or Alt held (Cmd+M hides the window on a Mac), not while a text field has the focus. It works in play and is the one key of the game that also works on every page. It stands in the list of keys, on the page **Keys**. Message for 2 s "Sound off" / "Sound on" (test id `sound-message`) with a loudspeaker, bottom right, also in a polite live region of its own (`live-sound`), so that it cuts off nothing that somebody says.
- The page **Settings** (`start-settings`), reached from the main menu, gets two sliders, **Volume** and **Music** (test ids `volume`, `music`), native range inputs with a label and the value, steps of 5; on a slider with the focus the arrow keys change the value and do not move the focus; and a box **Mute** (`muted`). Changes are heard at once and stored.

| State | effects | beds | music | How |
|---|---|---|---|---|
| playing | 1 | 1 | 1 | 0.5 s |
| dying | 0.2 | 0.2 | 0.2 | over 1 s; back over 1 s at `takeover` |
| colony has died out | 0 | 0.3 | 0 | over 2 s, beginning 3 s after the event `ended`; a new colony begins with *playing* |
| page open | 0 | 0.3 | 1 | 0.2 s; running effects end, protected ones too; none is made up for later |
| no colony yet (first menu) | 0 | `forest` 0.3 | 1, `calm` | from the first key or click |
| tab hidden | 0 | 0 | 0 | 0.2 s, then the sound system is suspended |

  `die`, `takeover` and `ended` go past the effects gain of *dying* and *died out* and sound at full level; page, hidden tab, volume and mute hold for them too. `ended` lasts 3 s.
  When several apply, the lowest value of each column counts. Mute and volume come on top.
- **Life of the sound system** (`engine.state`):

| State | Meaning | Leaves to |
|---|---|---|
| waiting | Before the first key or click. The game runs silently, nothing is remembered | running at the first `keydown` or `pointerdown` that the browser accepts, fade in 1 s; failed |
| running | | suspended: tab hidden, or the system stops it; failed |
| suspended | Nothing is started and nothing made up for | running: when the tab returns it is resumed at once (heard within 0.5 s); if the browser refuses, at the next key or click |
| failed | No Web Audio, or creating it threw an error. The game runs on; one warning in the console; beside the sliders "Sound is not available in this browser" (`sound-unavailable`, live region) | waiting: at the next visit only |

- **One engine per visit,** made with the first page and kept. `cues` belongs to a session: **New colony** and **Continue** from the save make a new one, so rate limits, danger and near sounds start empty, and end all effects of the old one in 0.2 s; the music goes on. **Continue** from memory keeps the `cues` it had.
- Muted: beds and the time of the music go on without sound, so that nothing starts anew when it comes back.
- **Nothing is told by sound alone:** every signal here has a text or picture already (colony §6, chapter 1 §9.1).

## 6. Architecture

| Path | Layer | What |
|---|---|---|
| `src/game/cues.ts` | rules, tested | `cues.step(snapshot)` once per simulation step, `cues.feet(touches, dt)` once per drawn frame with the time of that frame in seconds. Both return cues `{ id, level, pan, pitch, ground?, key? }`: `ground` (`soil`, `wood`, `grass`) only with `step`, `key` names a lasting sound that may be ended. `cues.scene({ page, hidden, dying, ended, session })` gives the gains of the table in §5; it is called once per drawn frame and at every change of a page or of the tab, **also while the simulation stands still**, and never makes an effect. Besides: the levels of the beds and the mood. Rate limits, distance, variation (own `Rng`, so the game's chance is not touched) |
| `src/game/voices.ts` | rules, tested | Who gets a voice (§4.2) |
| `src/game/music.ts` | rules, tested | `music.until(t, mood)`: the tones up to the sound time `t` |
| `src/audio/engine.ts` | shell | Web Audio: volumes, limiter, filter and echo of the nest, voices |
| `src/audio/sounds.ts` | shell | One recipe per id |
| `src/sim/gait.ts` | rules, tested | `touched`: feet that touched down in the last `update`, see below |
| `src/sim/locomotion.ts`, `src/render/surface.ts` | rules, shell | `Hit.solid`; `plant` returns `{ at, ground }` |
| `src/render/play.ts` | shell | Builds the snapshot, calls `cues` and passes the result to the engine |

- `src/audio` counts as a shell like `src/render`; the lint rule for `src/sim` and `src/game` forbids it too. `docs/architecture.md` gets a row.
- `cues.scene` needs no session: before the first colony a `cues` without one is made for it. **Seeds:** `cues` takes the seed of the session; the music takes one drawn by the shell at each visit, so that no two visits sound the same, and a fixed one in tests.
- **Snapshot** for `cues.step`: player (position, health, `inside`, depth, dying, ended), direction of the view and its right side, number of ants, strength of the shown scent, nestmates and enemies (index, state, position), and `events`. `cues` only reads. The game must be the same with and without sound.
- **Events with a place:** `session.events` stays a list of words, since the shell and tests use it. Beside it comes `session.heard: { id: GameEvent, at?: Vec3, who?: string }[]`, filled in the same places: `tick-dead` with the tick's position, `nestmate-deliver` with the store's (so it is heard in and near the store only), `soil` with the place of the load, `talk` with the place of the character if that is within 21 (farther away it is a memory of the voice and has no place). Without `at`, as for the player's own `deliver`, it sounds in the middle at full level.
- **Signals of chapter 1:** `quest-new` when a quest changes from `closed` to `open`, `quest-done` when it becomes `done`; both at most once per step. `talk` when a line appears, call-outs too. `born` at every birth, at most one per second. `soil` when the player gets a load, and at every dumping by player or helper.
- **Steps of the player:** `Gait.update` runs once per drawn frame and moves the feet; there `touched: { leg, at, ground }[]` is filled anew in each call with the feet that ended their swing in it. After a fall, a takeover, or being placed elsewhere no foot counts as touched in that call. `Plant` returns `{ at, ground }`; `ground` is `grass` on a blade, `wood` when the hit of `World.ray` has `solid: true` (new, optional), else `soil`.
  All touches of one call make one `step`, with the ground that most of them have (ties: the first). Limit, with remainder: in every call `wait = max(wait − dt, −1/21)`; it sounds when `wait ≤ 0`, then `wait += 1/21`. Three feet land together every 72 ms when walking, so every landing is heard at an even pace. `cues.feet` has a random row of its own, so the number of frames changes no other cue. A group of feet that `Gait` skips because a frame was too long does not count as touched.
- **Two clocks:** effects, beds and moods follow the simulation step. Music follows the clock of the sound system, given in as a plain number `t`, because it goes on while a page is open. Every 0.1 s and at most 0.3 s ahead the engine asks for the tones up to `t`. While suspended this clock stands still, so nothing is made up for; after a gap of more than 1 s the music goes on from the present tone. A change to `danger` drops tones that were asked for but have not begun.
- Noise buffers are made once (2 s, mono) and shared. No `AudioWorklet`.
- Last in the chain is a limiter, then a hard bound; the peak of the output never exceeds −1 dBFS.

## 7. Test plan

| Id | Criterion | Test |
|---|---|---|
| S1 | Every `GameEvent`, the four signals of chapter 1 included, has a cue or stands in a written list of silent ones; quest changes, births at most one per second | unit `cues.test.ts` |
| S2 | Rate limits, distance, pan left and right, variation in range, heart below 30; `tick-near` and `ant-near`: states, repeating, number, ties, ending | unit `cues.test.ts` |
| S3 | Beds: outside, entrance, 3 deep, number of ants, scent. State table of §5, two states at once; `die`, `takeover` and `ended` at full level, start of the last fade | unit `cues.test.ts` |
| S4 | Moods: each cause, food is none, start in a rest, end after 5 s | unit `cues.test.ts` |
| S5 | Music: same seed same tones, however `until` is cut into calls; lengths of playing and rest; only tones of the scale; in 20 minutes no two playing parts have the same first 16 tones; standing clock, gap, dropping tones; danger in a playing part, in a rest and while muted: afterwards the same plan as without it | unit `music.test.ts` |
| S6 | Same game with and without `cues`: equal hash after 60 s of inputs. `feet` at 20, 60 and 144 frames per second: touches of one call are one sound; `ground` of the most; with the real `Gait` at 60 and 144 frames per second and the speeds 3.5, 5 and 9: every landing sounds, no gap is longer than 1.5 times the time between two landings (plus one frame). `scene` with the simulation standing still: page opened during an effect, closed again, no effect made up for | unit `cues.test.ts` |
| S7 | Feet: every foot that ended its swing is given once at 20, 60 and 144 frames per second and with several steps in a frame; ground of each kind; none after falling and placing | unit `gait.test.ts` |
| S8 | Voices: every row of the table in §4.2, also 19 + 5, 20 + 4 and 0 + 24, louder and quieter newcomers, replacing during a replacement, never above 24. Settings: defaults, old data, wrong types, other fields untouched, blocked storage. `heard` names the right places with two deaths in one step | unit `voices.test.ts`, `storage.test.ts`, `session.test.ts` |
| S9 | Each effect rendered with `OfflineAudioContext`: not silent, no broken numbers, ends within 3 s; each bed 10 s: not silent; 24 voices with beds and music: peak at most −1 dBFS; the four cases of volume and music 0 or not, and muted: silent exactly where §5 says | E2E `audio.spec.ts` |
| S10 | Real keys: silent before, sound after the first key, and in a second run after a click; `M` held down changes once, Cmd+M changes nothing; `M` and the arrow keys on the sliders in Settings, stored after reload; page open; hidden and back; suspended from outside and woken by a key; no Web Audio; texts and live region; first menu before a colony exists; New colony and Continue: one engine, no old effects. **Benchmark:** seed 1, High, 2560×1440, automatic camera, player placed at (3, −6), 30 ants out by the test hook, one tick at (6, −9) held in `waiting` by the hook, energy and health kept full; keys `W`, `Shift` and `D` held for 25 s, of which the last 20 are measured. Page loaded anew for each run, order: sound, muted, muted, sound. Script time of `cues`, `voices` and engine together. Sound nodes: the engine tells how many are alive per channel. After the run `Esc`, 4 s of waiting, count; then 20 s more of play, `Esc`, 4 s, count: effects 0 both times, beds equal, music never above 40 | E2E `audio.spec.ts` |

Coverage at least 90% per file in `src/game`. New E2E tests run twice. How it *sounds* cannot be judged by a test: a mix of 30 s from each place is saved for the owner under "to test" in the roadmap.

## 8. Order of work

1. `cues`, settings, engine, own steps and actions. 2. Beds, nest filter, ants and ticks from their direction. 3. Music and moods. 4. Sliders, `M`, E2E.

## 9. Decisions

1. Generated instead of recorded sounds: no licences, no download, small on phones. If the owner finds them artificial, single recipes can be replaced by CC0 recordings without touching the rules.
2. Sound comes before the spider (owner approved, 2026-12-23).

## 10. As built

### Steps 1 and 2: effects and surroundings

| What | Differs from the text above | Why |
|---|---|---|
| Limit of `step` | 21 per second instead of 18 | A run at speed 9 lands 20.5 times a second. With 18, S6 (every landing is heard, at an even pace) cannot hold |
| Snapshot | `heard` instead of `events`; of the view only its right side | `heard` holds every event already; only the right side is needed for the direction |
| `heard` | Loads dumped by helpers stand only there, not in `events` | Helpers had no event so far, and the HUD and quests that read `events` need none |
| `cues.feet` | Returns one cue or null, not a list | There is never more than one |
| No picture comes | While the graphics card is too busy for a picture (first seconds of a cold start) the engine is followed all the same, with a time of 0 (`waits` in `render/play.ts`); E2E `audio.spec.ts` | Volume and `M` did nothing until the next picture |
| `Cues.over` | Keys of the sounds that end after a step | The spec names no way back for "ends in 0.2 s" |
| Scene | Also gives `signals`, the gain for `die`, `takeover` and `ended`, and the levels of the beds with `deep` | One result for all that the engine follows in a frame |
| Between `ended` and the last fade | The 3 s keep the gains of *dying* | Else everything would swell up once more at the end |
| First menu with a saved colony | Sounds like "no colony yet": forest at 0.3 | The picture shows the forest over the nest, not the ant in it |
| Outside | Effects go through a low-pass at 6.5 kHz | Nothing is to be sharp (§3); in the nest it falls to 2.5 kHz as written |
| Files | `src/audio/mixer.ts` (everything between cues and loudspeaker, can be rendered offline), `kit.ts` (noise, tones), `beds.ts`; `src/render/hearing.ts` joins the parts instead of `play.ts` | `engine.ts` keeps only the life of the sound system; `play.ts` does not grow |
| Voices | Go by time: a sound says how long it lasts | No calls back from the browser, and it can be tested without one |

### Steps 3 and 4: music, sliders, `M`

| What | Differs from the text above, or was left open there | Why |
|---|---|---|
| Danger comes in 1 s, not 4 | §4.3 asks for both "changed over 4 s" and "it begins at once". All other changes, and the way back, take 4 s (`CHANGE` in `music.ts`) | With 4 s its first pulses would hardly be heard, in a rest least of all. 1 s is there at once and startles nobody |
| `nettle-bite` is a cause of danger | Only within 6 of the player | She bites enemies only, so it is a fight. Far away it is no danger to the player; an enemy counts from 6 on too |
| `home` | Begins where `inside` begins, not with the depth | 4 s of change are slower than anyone walks in and out |
| Mood behind a page | Stays as it was, danger too | Moods follow the simulation step (§6), which stands still |
| Scales | Outside C D E G A, in the nest F G A C D | The hum of the nest lies on F and C. Four notes are the same, so that one mood can fade into the other |
| Harmony | No two notes closer than three half tones below middle C; no single tone within two half tones of a chord that sounds with it | Nothing harsh, checked by a test |
| The plan | Starts 2 s after the sound clock with a playing part. For every part both quiet moods are made in advance | So neither danger nor the way into the nest changes the plan |
| `until` | Gives a list; `drops` beside it says that tones not begun yet are not to be played | The rules keep no list of what the shell plays |
| Arrow keys | Change the value on every slider, that of the mouse too, where up and down moved the focus | One behaviour for all sliders. Tab leads on |
| Message | At the bottom, over pages as well; the live region is the one of the read-out | The read-out is hidden behind pages |
| Without Web Audio | `M` and the sliders still change and store the settings | They hold for a visit with sound |
| Files | `src/audio/music.ts` plays the tones, `level.ts` is taken out of `mixer.ts` | |
| Benchmark | `e2e/sound.bench.ts`, `npm run bench:sound`, not in `audio.spec.ts` | About four minutes, and it wants the computer for itself |
| `Mixer.alive.music` | Counts tones, as `effects` counts sources | |

**Measured** (2026-12-24, S10, two runs each, frame rate not bound to the screen):

| | Sound | Muted | Limit |
|---|---|---|---|
| Frames per second | 112.7 and 112.2 | 112.6 and 113.0 | at most 2% lower; it is 0.3% |
| Script per frame, `cues`, `voices` and engine | 0.026 and 0.024 ms | 0.011 and 0.013 ms | 0.3 ms |
| Alive after 4 s on a page, first and second time: effects, beds, music | 0, 48, 4 and 0, 48, 6 | 0, 48, 0 both times | effects 0, beds equal, music 40 |

Download: 435,987 bytes gzip of `.js`, 10.4 KB more than before F-10 (limit 30).

Nobody has listened to the music yet: levels, spectrum, gaps and intervals were only measured.

### Longshadow (F-07)

Measured offline, one sound alone at level 1; `attached` and `alarm` for comparison. Nobody has listened to them yet.

| Sound | Peak | Middle of its spectrum | Above 2 kHz |
|---|---|---|---|
| `attached`, `alarm` | 0.33, 0.24 | 222, 1387 Hz | 2%, 20% |
| `boss-breath`, `boss-wakes` | 0.24, 0.35 | 107, 58 Hz | 0% |
| `boss-hiss`, `boss-creak` | 0.25, 0.26 | 426, 148 Hz | 6%, 1% |
| `boss-thud`, `boss-strike` | 0.70, 0.48 | 88, 154 Hz | 0%, 1% |
| `boss-caught`, `boss-shake` | 0.24, 0.38 | 306, 175 Hz | 2%, 1% |
| `boss-dead`, `march` | 0.39, 0.29 | 153, 202 Hz | 0%, 1% |

## Review log

| Phase | Round | Reviewer | Blockers / should / nits | Result | Link |
|---|---|---|---|---|---|
| spec | 1 | codex | 4 / 9 / 0 | blocked, all answered | [r1](reviews/sound/spec-r1.md) |
| spec | 2 | codex | 3 / 4 / 0 | blocked, all answered | [r2](reviews/sound/spec-r2.md) |
| spec | 3 | subagent (Codex reached its limit) | 1 / 4 / 3 | blocked; none disputed, all answered | [r3](reviews/sound/spec-r3.md) |
