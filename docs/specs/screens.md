# Ant simulator: designed screens

| Field | Value |
|---|---|
| Status | Draft, not reviewed yet. Approved in advance by the owner once an independent review has passed |
| Workflow phase | spec (see ~/.claude/skills/feature) |
| Platform | Desktop Chrome, 1280×720 to 2560×1440; texts, sizes and display rules are chosen so that phones can follow |
| Roadmap | F-08 with idea I-07, built after F-07 |
| Builds on | [chapter-1.md](chapter-1.md) §5, §7 to §9, [sound.md](sound.md) §5. Where §9 of this document lists a difference, this document counts |

## 1. Why
The screens are plain: they were built so that the game could be played. They hide part of the forest, are hard to read against the sky, and tell a new player little about what to do next.

| Metric | Source | Target |
|---|---|---|
| Contrast of every text | test U7, worst 5% of the ground behind it | at least 4.5:1 (today 1.0 to 2.2 against the sky) |
| Picture left free in quiet play | test U8, area of all read-outs without the map | at most 4% at 1280×720 |
| Cost of the read-out | benchmark U14 | at most 0.3 ms script per frame on average; frame rate at most 1% lower than with it hidden |
| Main menu with its living picture, 2560×1440 | U14 | median at most 14 ms per frame |
| First steps | owner's play-test: "Did you know what to do in the first minute, without reading the keys?" | yes |
| Look | owner: "Does it look like part of this forest?" "Was anything in your way?" | yes; no |

## 2. What is wrong now
Seen in own pictures of 2026-12-24 at 1280×720 and 2560×1440. Contrast is the text colour against the picture right beside it, middle value and brightest 5%; the soft shadow round the letters is not counted.

| Where | Fault | Measured |
|---|---|---|
| Status line, messages, map caption | White and amber text straight on sky and bright leaves | status 2.2 and 1.0 at 720p, 3.4 and 2.1 at 1440p; message 1.6 and 1.1; caption 1.1 |
| Status line | Six numbers of equal weight, always there, also when all is well. Nobody sees which one matters | 650 px wide |
| Top of the picture | Status, quest, guide and message lie within 110 px | At 720p with `F` held the guide (986 px wide) covers the quest and touches the map |
| 1280×720 menu | The 17 keys slip below the buttons and run out of the page | The list ends at 1017 of 720 px |
| 2560×1440 play | Text does not grow with the window: 20 px, Nettle's line 16 px | Pages grow by 1.4 through `zoom`, the read-out does not |
| Map | Names 10 px high at 720p; "New room" and "Guards" lie on each other | 13 units on a canvas of 250 shown at 200 |
| Menu | Keys lie on the ant, the one thing worth looking at, and the picture stands still. The pause looks the same: nothing says that the game is waiting | |
| Look | Yellow filled button, thin rounded frames, bar on the left edge of boxes: could belong to any website. Amber means "button", "name", "message" and "go here" | |
| Fonts | Avenir Next and Iowan Old Style belong to macOS; other computers show something else, and they may not be delivered with the game | |
| Texts | "Longshadow: 0 / 1 spider". The first thing a new player reads is a list of keys | |

What is good and stays: the picture itself, short sentences, one star that leads, keyboard alone is enough, everything comes from `texts.ts`.

## 3. The look: a scent trail through dark soil
**Idea.** An ant finds its way by scent. The game already draws its way as a dotted amber line, on the map and on the walls of the nest. The screens use the same sign and only it: **a dotted amber line always means "this way"**. In the menu it runs from the name of the game to the choice that has the focus; while loading it grows; in play it stands on the map; the quest line carries its star. Everything else is quiet: dark soil, light letters, no frames.

### 3.1 Colours
In play every text stands on a **plate**: `soil` at 86%. Pages darken the picture instead (§4). So the contrast is known, whatever the forest shows.

| Token | Value | Used for | Contrast on a plate over white / over black |
|---|---|---|---|
| `--soil` | `#17120c` | plates; full ground of loading and failure pages | |
| `--root` | `#f3ece0` | text | 10.7 / 16.2 |
| `--straw` | `#cdc2b0` | second rank: labels, who speaks, units | 7.1 / 10.8 |
| `--amber` | `#ffb52e` | only the way: trail, star, focus, amber drop. Never a message, never a filled button | 7.1 / 10.8 |
| `--moss` | `#9fc46a` | done, saved, "It is held" | 6.3 / 9.6 |
| `--coral` | `#ff8f73` | danger, low values | 5.6 / 8.6 |

The food colours of the map (`#e5443b`, `#d9a45a`, `#f0d9a8`) stay. `minimap.ts` takes amber, root and soil from the tokens. No meaning is carried by colour alone: danger also has a triangle, low values also a word, the way also a star or dots.

### 3.2 Type
One family: **Commissioner** (Kostas Bartsocas; SIL Open Font License 1.1; variable, with the axes `wght`, `FLAR`, `VOLM`, `slnt`). With `FLAR` and `VOLM` at 0 it is a clear sans for small text on a moving picture; at 100 the strokes widen towards their ends like blades of grass, which gives the headings a voice of their own from the same file. It has Latin and Cyrillic, if the game is ever translated.
Delivered as one WOFF2 with the game, reduced to Latin and the axes `wght` 500 to 700, `FLAR`, `VOLM`; at most 80 KB. Fallback: `system-ui, sans-serif`.

| Use | Size at 1280×720 | Weight, `FLAR`/`VOLM` |
|---|---|---|
| Name of the game | 84 / line 0.95 | 600, 100 / 100 |
| Page heading | 44 / 1.1 | 600, 100 / 100 |
| Menu choice | 30 / 1.2 | 600, 40 / 0 |
| Spoken line, danger | 26 / 1.35 | 500, 0 / 0 |
| Everything else | 20 / 1.4 | 500, labels 600, 0 / 0 |
| Names on the map | 14 | 600, 0 / 0 |

Nothing is smaller than 20 except the names on the map. No capitals for whole words, no letter spacing.

### 3.3 Size, spacing, shape, movement, icons
- **One scale:** `html { font-size: calc(16 * var(--u)) }` with `--u: clamp(1px, min(100vw / 1280, 100vh / 720), 1.6px)`; every size in `rem`. 1.0 at 1280×720, 1.5 at 1920×1080, 1.6 at 2560×1440. The `zoom` rule goes. Below 1280×720 the scale stays 1 and pages scroll.
- **Spacing:** steps of 4, 8, 12, 20, 32, 56. Read-outs keep 24 from the edges of the window. Words of pages begin at 7% of the width.
- **Plate:** no frame, no shadow, no bar at the side. Its edge is slightly uneven like cut soil: one small SVG as `border-image` with `fill`, corners about 6, padding 8 by 14. Three uses only: read-outs, talk box, key caps. Pages have no plate: they darken the picture.
- **Menu choice:** plain words, no box. With the focus: amber trail up to it, the word in `root`; the others in `straw`. The mouse over a choice gives it the focus. In forced colours the browser's own outline shows. Clickable height at least 44.
- **Trail** (`ui/trail.ts`): an SVG path in the 48 left of the words, `stroke-dasharray: 0 12`, round ends, width 5, slightly curved, with a drop at its end. When the focus moves it is laid anew in 180 ms.
- **Movement:** plates fade in 120 ms and out 250 ms and do not slide. Only danger may pulse, twice, then stand. With reduced motion: no fades, trail at once, no pulse.
- **Icons:** own SVG paths in `ui/icons.ts`, 24×24, filled, no thin lines: star, drop (acid), triangle (danger), loudspeaker on and off. Everything else is a word, since a new player does not know signs.

## 4. Pages
Common to all pages: `role="dialog"`, name from its heading, focus never leaves the page; `Tab`, `Shift+Tab`, `↑`, `↓` go round; `Enter` chooses, `Space` too; `Esc` = back; `M` = sound. Test ids are those of today unless marked **new**. Shade: `soil`, 88% at the left edge, 78% at 40% of the width, 0 at 62%, so that the right side shows the picture bare. Pages with a second column (pause, Keys, chapter page) and the question: 78% everywhere. At 78% `root` has 8.0 and `straw` 5.3 over white; `coral` is not used on pages. No `backdrop-filter`: it costs a pass over the whole window.

### 4.1 Loading (`loading`)
```
   Ant Simulator
   Loading the forest
   ● ● ● ● ● ● ● · · · · ·
```
Full `soil`. 24 dots; as many are amber as the share of the files, never fewer than before; the others are `straw` at 30%. `role="progressbar"` stays. When the first pictures are drawn it fades out in 250 ms into the main menu, whose words stand at the same place.

### 4.2 Main menu (`page-start`)
```
 without a colony                      with a saved colony
   Ant Simulator                         Ant Simulator
 ·                                     ·
  ·● New colony      (living             ·● Continue                 (living
     Settings         picture)              Room to Grow: 3 / 9 loads  picture)
     Keys                                   23 ants, 25 minutes played
                                            New colony
                                            Settings
                                            Keys
                                         The saved colony could not …
```
| Choice | Test id | Shown |
|---|---|---|
| Continue, below it quest and figures in 20 `straw` | `start-continue`, `start-quest` | with a readable save; has the focus |
| New colony | `start-new` | always; has the focus without a save |
| Settings; Keys | `start-settings`; `start-keys` **new** | always |
| Note | `start-note` | texts of `NOTE`, `role="status"` |

- **Racing** later stands between New colony and Settings. Until it exists nothing is shown: no grey entry, no "coming soon".
- `Esc` does nothing here, as today.

### 4.3 The living picture behind the main menu
**What it shows.** Late afternoon light, low over the ground at the foot of the mound, as today: one nestmate stands large in the picture, now at 60 to 68% of the width instead of the middle, her antennae moving. **New:** behind her, others walk along a trail: out with empty jaws, home with a piece of berry. The eye swings slowly round her as today (`overNest`).
- **How many:** 4 without a colony; with one, a quarter of its ants, at least 4, at most 10. So a grown colony is seen at once.
- **Extras, not the colony.** `game/title-scene.ts` (new, pure): `extras(time, ants, list)` writes places, headings, `searching` or `returning` and `carrying` into a list of its own that is as long as `colony.ants`; the rest is `unborn`. `createSisters` already asks a function for its ants: in state `title` it gets this list, otherwise the colony. The session is neither ticked nor written to.
- **Where:** two lanes 0.5 apart, 1.2 to 2.5 behind the standing one as seen from the eye. They begin and end outside the picture, keep 1.0 from her and 0.5 from stones and litter, and follow each other with gaps of 1.5 to 4, at 3 units/s. The points are a small table in that file, fixed while looking at the picture.
- **Leaving:** when play begins, the views take over the real ants as `begin` does (`tick` twice), also for Continue from the save, so that nobody slides across the picture.
- **Cost:** no new mesh, material, light or pass. Today the menu makes about 79 pictures a second at 2560×1440 without the limit of the screen (short look, other work running). Limit: median 14 ms with `?gpu`. If it is missed: fewer extras first, then `scale` 0.7 behind this page.
- **Not faster than needed:** at most 60 pictures a second behind the main menu, 30 behind every other page. This is a limit in `stage.loop`, taken off in play and with `?gpu`.
- **Reduced motion:** eye still; extras stand where they are at second 12; antennae still. Settings, Keys and question opened from here keep the picture.

### 4.4 New colony with its question (`page-replace`)
```
   Start a new colony?
   This replaces your colony of 23 ants
     Replace
  ·● Cancel
```
`replace-yes`, `replace-no` (focus). For a save that can be neither read nor copied: "The old save cannot be kept. Start anyway?", "Start anyway", "Cancel". Without anything to lose there is no question and the game begins at once. After Cancel and `Esc` the focus is on New colony. The buttons say what they do; neither is coloured.

### 4.5 Settings (`page-settings`)
```
   Settings
   Camera and mouse
     Automatic camera            On   (▮ )
       It follows the ant. A and D steer
     Mouse sensitivity          1.0   ──●────
     Invert mouse up and down   Off   ( ▯)
   Comfort
     Reduced motion             Off   ( ▯)
   Sound
     Volume                      70   ─────●─
     Music                       60   ────●──
     Mute                       Off   ( ▯)
     Back
```
Order, ids and ranges as today: `set-autoCamera`, `set-sensitivity`, `set-invertY`, `set-reducedMotion`, `volume`, `music`, `muted`, `sound-unavailable`, `settings-back`. Rows are 44 high, so all fits at 1280×720 without scrolling. Changes count at once. Switch and slider are native inputs; "On" and "Off" are written out; filled part `root`, focus an amber outline of 3. Picture quality is not shown while it changes nothing.

### 4.6 Pause (`page-start`, state `paused`)
```
   Paused                                    Your colony
  ·● Continue                                Ants 23   Young 3   Food 13
     New colony                              ★ Room to Grow: 3 / 9 loads
     Settings                                  The High View: 1 / 3 tall blades
     Keys                                    ✓ A Hungry Queen
   The colony is saved                       25 minutes played
```
Heading "Paused" instead of the name of the game; "Continue" without small print. On the right the colony (`pause-colony` **new**): figures, then the tracked quest with its star (`start-quest`), the other open ones, the finished ones. It cannot be focused and only shows. It scrolls if it does not fit. Behind it stands what the player saw. `Esc` goes on, with the wait of 0.25 s of today. In a fight the note says "In a fight the colony is not saved".

### 4.7 Keys (`page-keys` **new**)
The list moves off the main menu to a page of its own; id `keys` stays on the list, `keys-back` **new** has the focus. Two columns with four groups, each key as a cap; both columns fit at 1280×720.

```
   Keys
   Move    [W][S] Walk  …              Together  [R] Call for help …
   Work    [E] Talk, bite …            Game      [Tab] Next quest …
  ·● Back
```
| Group | Keys |
|---|---|
| Move | W S Walk · A D Turn · Shift Run · Mouse Look, after a click · C Climb grass, let go · V View from behind · T Automatic camera |
| Work | E Talk, bite, take food, dig, eat · Q Put down · Space Lay a scent trail · F Smell trails, and the way in the nest |
| Together | R Call for help, also to dig · G Nettle waits, or comes · X or Right mouse Spray acid |
| Game | Tab Next quest · M Sound on or off · Esc Pause |

### 4.8 Chapter complete (`chapter-page`)
```
   Chapter 1 complete                        Playing time   27 minutes
   The Hungry Queen has daughters again      Ants           24
                                             Born           19
  ·● Keep playing                            Died            7
     Start screen                            Food brought in 61
                                             Ticks killed    4
   Chapter 2 is not made yet                 Side quests     2 of 2
```
Figures as in chapter-1 §8, those of `end` where it holds them. `chapter-keep` (focus; `Esc` does the same), `chapter-start`. Behind it the game as it stands, shaded as in pause. Once per colony (`chapterSeen`).

### 4.9 Colony died out (`page-ended` **new**)
```
 died out                                  failure (4.10)
   The colony has died out                   Could not load the game files
   31 minutes, 42 food brought in            Check your connection and try again.
  ·● Start again                            ·● Retry
```
Today one long line at the bottom, and only `Enter`. New: for 3 s the picture darkens to 60% and nothing else is shown (the sound of the end lasts as long); then a page: "The colony has died out", "31 minutes, 42 food brought in", one button **Start again** (`ended-start` **new**, focus). `Enter`, click or `Esc` do what `Enter` does today: the save is deleted and the main menu comes, without Continue. Closing the tab instead deletes nothing.

### 4.10 Failures
Full `soil`, words at the left as everywhere, no picture, no trail except to the button. `role="alert"`.
| Case | Text | Button, test id |
|---|---|---|
| No WebGPU | "This game needs WebGPU" / "Please use a current desktop version of Chrome." | none; `failed-gpu` |
| Files | "Could not load the game files" / "Check your connection and try again." | Retry `failed-reload`; `failed-files` |
| Graphics lost | "Graphics were reset" / "The graphics card stopped answering. Your colony goes on from its last save." | Reload `failed-reload`; `failed-graphics` |
| Broken save | Main menu with `start-note`: "The saved colony could not be read. A copy was kept", or that no copy could be made | |
| Storage blocked | Once per visit "Saving does not work in this browser": as `message` in play, as `start-note` on a page | |
| No sound | Settings, below the group Sound: "Sound is not available in this browser" (`sound-unavailable`) | |

The font may be missing on every one of these pages; they must stand with the fallback.

## 5. Read-out in play
### 5.1 Places
```
 ★ Room to Grow: 3 / 9 loads        [ Longshadow ▬▬▬▬▬▬▬ ]            ( map )
 Ants 23  Young 3  Food 13          [ one word from above ]             ( map )
                                                                      Nest 28 cm
                                             ·
                                    [ short word: Hit! ]
                                    [ prompt: E  to talk to Orsa ]
 Nettle ▬▬▬▬ 34
 Health ▬▬▬  64                     [ talk box                        ]
 Energy ▬▬   41   Acid ●●○          [                                 ]
```
Quest and colony top left, map top right, body and companion bottom left, words in the middle column. The middle of the picture, between 25% and 62% of the height, stays free except for the dot to aim with.

### 5.2 What is shown when
"Shown for 4 s" starts again with each change. **Holding `F` shows everything**: an ant that smells takes stock. In the first 60 s of a new colony the body is shown too, so that the player learns where it stands.

| What | Shown | Test id |
|---|---|---|
| Quest with star | always, if one is tracked; 4 s in full strength after a change, then the plate at 86% stays and the text turns `straw` | `quest` |
| Colony: ants, young, food | in the nest; above ground 4 s after one of them changes | `status` |
| Health | below 100, or a tick or Longshadow within 6; `coral` and the word "low" below 30 | `status` |
| Energy | from `HUNGRY` (75, from where on the ant can eat) down, with the word "hungry"; `coral` below 30 | `status` |
| Acid: three drops | below the full number, or an enemy within 6 | `status` |
| Nettle: name, bar, number | when she is hurt, waits, is down, or fights; 4 s after `G` | `companion` |
| Map; dot to aim with | always; as today | `minimap` |
| "Esc: menu and keys" | 10 s after play begins, after the first hint | `hint` |

`status` stays one element that always holds its full text ("Health 100", "Food in the nest 6"); parts that are not shown are hidden for the eye only. Tests and screen readers find the same words as today. The words "in the nest" are hidden for the eye.

### 5.3 The middle column: one word at a time
| Place | What may stand there, first that applies | Test ids |
|---|---|---|
| Boss | bar with name, while the fight is on | `boss` |
| Upper word | 1. danger; 2. guide; 3. message of the game; 4. message of the page | `warning`, `guide`, `message` |
| Short word | "Hit!", "Help is coming", … 0.7 s | `blow` |
| Lower word | 1. dying (picture dark, text as today); 2. answer to a key that could not do anything (`notice`); 3. prompt | `prompt` |
| Call-out | in the place of the short word, which waits | `call` |
| Talk box | while it is open: no lower word, no guide, no message, no body; only danger may stand above | `talk` |

Something of a lower rank waits and comes afterwards (messages) or comes back while it still holds (guide). Messages keep the rules of `messages.ts`. No plate in the middle column is wider than 60% of the window; longer texts break into two lines, so nothing reaches quest or map.
- **Prompts** show the key as a cap: `[E] to talk to Orsa`, `Hold [E] to dig`. In `texts.ts` a key stands in braces (`'{E} to talk to …'`); the text content stays "E to talk to Orsa".
- **First steps** (`hint`, from `Hints` in `game/hints.ts`, which nothing uses yet): "W and S walk, A and D turn" until the ant has walked 5; when the first food is in the jaws: "Hold Space on the way home. Your sisters follow the trail" until 10 dots are laid. The hints `berry` and `deliver` have no text: prompt and star say it already. Each once per browser (`ant.hints`). "Click to look with the mouse" stands here too, until the mouse is taken or 10 s are over.

### 5.4 Danger, boss, talk
- **Danger** (`warning`): triangle, 26, `coral`, plate. Order: Longshadow's signs, "A tick is on you. Sprint to shake it off", "You smell a tick in the grass above you", the hint about ticks. The red edge of the picture stays, at most 55% dark, so that texts at the edge stay readable.
- **Boss** (`boss`): "Longshadow" and a bar, 420 wide, at the top centre; a notch at 400 of 600, from where it leaps. `role="progressbar"` with its health in percent. Its messages count as danger, with their ids from F-07: "It lifts its legs. Run!", "It will jump. Move!" in `coral` with the triangle; "It is held! Bite!" in `moss` with a full bar under the words that runs out in the 5 s of the hold. "Something large is breathing" is a guide, not danger.
- **Talk box** (`talk`, `talk-name`, `talk-line`): 760 wide, at most 88% of the window, 7% above the lower edge, always as high as two lines so that it does not jump. Name in `straw` 600, line in 26 `root`, at the right `[E]` with "next", at the last line "close". Text stands there at once.
- **Call-out** (`call`): name in `straw`, line in `root`, 20, 4 s.

### 5.5 Map
Size as today (27% of the height, now up to 380). What changes: names 14 at 1280×720 and growing with `--u`; names are placed in the order star, nest or exit, queen, nursery, store, then the others, and a name that would touch one already there is left out, its dot stays; the caption ("Nest 28 cm") stands on a plate in 20 `root`; star, dotted way and arrow of the way in `--amber`; the ground of the map 86% `soil`. Ticks stay red crosses. The logic stays in `game/minimap.ts`; which names are left out is a pure function there (`fits`).

### 5.6 Wording that changes
| Now | New |
|---|---|
| "Longshadow: 0 / 1 spider" | "Longshadow: call the others at Old Bark"; with fewer than 12 nestmates "Longshadow: too few ants to march"; on the march "Longshadow: lead them to the hollow"; in the fight "Longshadow: bite while they hold it" |
| "Food in the nest 13" (seen) | "Food 13" |
| "The line leads to the star. Green arrows: out. Amber: store. White: nursery. Violet: queen" | Same words in two lines, each colour with a dot of it before the word |
| "Esc: This menu" | "Esc: Pause" |

All other texts of `texts.ts` stay. Spoken lines stay as in the story file.

## 6. Architecture
| Path | New or changed |
|---|---|
| `src/ui/tokens.css` | **New.** Colours, sizes, scale, font. The only place with a colour or a size for the screens |
| `src/ui/ui.css` | Uses tokens only; split into `pages.css` and `hud.css` |
| `src/ui/fonts/` | **New.** `commissioner.woff2` and `OFL.txt`; `index.html` preloads the font |
| `src/ui/trail.ts`, `icons.ts`, `parts.ts` | **New.** Trail; icon paths; plate, key cap, bar, text with keys in braces |
| `src/ui/menu.ts` | Frame of a page, focus and keys; `src/ui/pages.ts` (**new**) builds the pages of §4 |
| `src/ui/hud.ts`, `talk.ts`, `messages.ts`, `notices.ts`, `texts.ts` | New look; `hud.ts` draws what `Readout` says |
| `src/game/readout.ts` | **New, pure.** What is shown when |
| `src/game/title-scene.ts` | **New, pure.** Extras of §4.3 |
| `src/game/minimap.ts`, `src/render/minimap.ts` | `fits`; tokens, sizes, order of names |
| `src/render/play.ts`, `standing.ts`, `stage.ts` | Which ants are drawn; place of the eye; limit of pictures behind pages |
| `src/ui/shell.ts` | Page `ended`, page `keys`; states stay as they are; `page-ended` stands in `paused` |

- **Screens decide no rules.** `Readout.step(dt, snapshot)` gets plain values (health, energy, sprays, ants, young, food, distance of the nearest enemy, inside, smells, boss, dialogue open, warnings, prompt) and gives `{ body, colony, companion, quest, upper, lower, short }`: names of texts and yes or no, never texts, colours or pixels. The order of prompts, today one long expression in `hud.ts`, moves there. The screens never write to the session; they call only what `Shell` calls today.
- **Canvas and tokens:** the map reads the tokens once with `getComputedStyle`, and again when the size of the window changes.
- **For a phone** stay: `readout.ts`, `messages.ts`, `texts.ts`, tokens, pages. New there: `--u` from the short side, places of §5.1, buttons in place of prompts with keys, no `Keys` page. Choices are already 44 high.
- **No new package.** Playwright compares pictures by itself. The font is made smaller once with `fonttools` on the developer's computer; script and command go into `tools/assets/`, source and checksum into `lock.json`, the result into the repository.

## 7. Test plan
| Id | Criterion | Test |
|---|---|---|
| U1 | `Readout`: every row of §5.2 and §5.3 with its limits (health 99/100, energy 75/76, 29/30, 4 s, 6 away), `F`, first 60 s, order in each place, what waits and what comes back | unit `readout.test.ts` |
| U2 | Extras: 4, a quarter, 10; same time gives same places; distances of §4.3; list as long as the colony; the session's numbers are the same before and after 60 s of menu | unit `title-scene.test.ts` |
| U3 | Names on the map: none touch, star and nest always there | unit `minimap.test.ts` |
| U4, U5 | Real keys (U4) and the mouse, where hover gives focus and click chooses (U5): every page of §4 opened, gone round with `Tab`, `Shift+Tab` and arrows in the order written there, left with `Esc`, focus where it belongs afterwards; `M` on every page | E2E `screens.spec.ts` |
| U6 | Live region: message, danger, talk, call-out are written there once each; numbers never | E2E `screens.spec.ts` |
| U7 | Contrast at least 4.5:1 for each text of each page and read-out over a white, a black and the brightest real ground (mound, looking to the sky). Measured: letters made transparent, picture taken, worst 5% of the pixels behind each text against its colour. Focus sign at least 3:1 | E2E `screens-look.spec.ts` |
| U8 | No two read-outs overlap and none leaves the window, with everything shown at once and with the longest texts; quiet play covers at most 4%; at 1280×720, 1366×768, 1920×1080, 2560×1440. No page scrolls, except pause with many quests | E2E `screens-look.spec.ts` |
| U9 | Reduced motion: no animation or transition runs (`getAnimations()` is empty), eye and extras stand still; also when it is switched on in Settings | E2E `screens.spec.ts` |
| U10 | Pictures (Q16): each page, talk box, boss bar and full read-out over a flat ground, `toHaveScreenshot`, at most 0.5% other pixels, 1280×720 and 2560×1440 | E2E `screens-look.spec.ts` |
| U11 | Pictures with the forest (Q14, Q16): main menu with and without colony, dialogue, fight, chapter page. Not compared by pixels, since the picture lives: taken by the test, looked at by an independent reviewer, kept in `docs/pictures/f-08-screens.jpg` | E2E, by eye |
| U12 | Failures: no WebGPU, one file blocked, lost graphics, broken save with and without copy, blocked storage, no Web Audio, font blocked | E2E `screens.spec.ts`, `save.spec.ts` |
| U13 | Died out: 3 s nothing, then the page; `Enter`, click and `Esc`; save deleted only then | E2E `save.spec.ts` |
| U14 | Cost, 2560×1440, High, Chrome without the limit of the screen, nothing else running, two runs: main menu with 10 extras; play on the mound with everything shown, and with the read-out hidden | `e2e/screens.bench.ts` |
| U15 | Only `tokens.css` holds colours, among the style sheets | unit, reads the files |

The tests of today stay green. Changed on purpose: the first hint, `keys` on its own page, one more choice when going round, ants and time in `pause-colony` instead of `start-continue` in the pause, the end of the colony on a page. New E2E tests run twice.

## 8. Order of work
Each slice is tested and committed. The main session starts slice 1 only when F-07 is committed, since both change `hud.ts`, `shell.ts` and `play.ts`.

1. **Ground:** tokens, font, scale, plate, icons, key caps; loading and failure pages. U12, U15.
2. **Pages:** trail, main menu, question, Settings, Keys, pause. U4, U5.
3. **Living picture:** extras, place of the eye, limit of pictures. U2, U9; cost of the menu from U14.
4. **Read-out:** `readout.ts`, places, body and colony, one word at a time, first steps. U1, U6, U8.
5. **Talk, boss, map, chapter page, died out.** U3, U13.
6. **Proof:** U7, U10, U11, U14; pictures for the owner; documents.

**Done** when U1 to U15 pass, the targets of §1 that can be measured are met, `npm run typecheck`, `lint`, `test:coverage`, `e2e` and `build` pass, the main session has looked at every page at both sizes, and in the same commits are changed: chapter-1 §9.1 and §9.4 and sound §5 (see §9), `docs/architecture.md` (Screens, Known gaps), `ASSETS.md` (font), `docs/roadmap.md` (F-08 to Done, row under "For the owner to test" with the three questions of §1).

## 9. Decisions
Taken without waiting (`CLAUDE.md`); the owner can change each later.

| # | Decision | Why |
|---|---|---|
| 1 | The scent trail is the one sign of the screens; amber means only "this way" | It comes from the game itself, and the player learns one sign for menu, map and nest |
| 2 | Plates behind every text instead of shadows round letters | Only so is the contrast certain on the sky |
| 3 | The read-out shows what matters now; `F` shows all | "Not a game of endless menus and numbers" (vision). A number that is always 100 is noise |
| 4 | Keys leave the main menu; first steps are taught in play. Replaces "keys" in chapter-1 §9.1 and the place of `M` in sound §5 | 17 rows hide the picture and do not fit at 1280×720 |
| 5 | Names on the map may be 14 instead of 20 (chapter-1 §9.1) | At 20 the names would fill the circle. Quest line and caption say the goal in 20 |
| 6 | Extras instead of the running simulation behind the menu | The saved colony must not change while nobody plays |
| 7 | The forest, not the nest, behind the menu | Light, depth and grass sell the game; the nest is dark. The view is there already and its cost known |
| 8 | No entry for racing until it exists; the other choices stay in today's order, Keys last | A dead entry promises something; nobody has to learn anew |
| 9 | Died out becomes a page after 3 s | One cannot press it away by accident, and the mouse works |
| 10 | One font file, Commissioner | Free to deliver, two voices in one file. Checked on 2026-12-24: licence and axes in the Google Fonts list. If `OFL.txt` reserves the name, the reduced file gets another one |

**To be found out while building:** size of the reduced font (over 80 KB: leave out `VOLM`); whether 10 extras stay within 14 ms; whether the energy bar is there too often from 75 down; how the uneven edge looks at scale 1.

## Review log
| Phase | Round | Reviewer | Blockers / should / nits | Result | Link |
|---|---|---|---|---|---|
