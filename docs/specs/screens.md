# Ant simulator: designed screens

| Field | Value |
|---|---|
| Status | Approved in advance by the owner, review passed. All six slices of §8 are built, see §10. Code review 4 and three independent looks at the pictures are done, no blockers open. Finished 2026-12-24; the owner's play-test is still to come |
| Workflow phase | beta (see ~/.claude/skills/feature) |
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

The food colours of the map (`#e5443b`, `#d9a45a`, `#f0d9a8`) stay for marks only, never for letters: berry red has 3.1 on a plate over white. `minimap.ts` takes amber, root and soil from the tokens. No meaning is carried by colour alone: danger also has a triangle, low values also a word, the way also a star or dots.

### 3.2 Type
One family: **Commissioner** (Kostas Bartsocas; SIL Open Font License 1.1; variable, with the axes `wght`, `FLAR`, `VOLM`, `slnt`). With `FLAR` and `VOLM` at 0 it is a clear sans for small text on a moving picture; at 100 the strokes widen towards their ends like blades of grass, which gives the headings a voice of their own from the same file. It has Latin and Cyrillic, if the game is ever translated.
Delivered as one WOFF2 with the game, reduced to Latin and the axes `wght` 500 to 700, `FLAR`, `VOLM`; at most 80 KB. Fallback: `system-ui, sans-serif`.
| Use | Size at 1280×720 | Weight, `FLAR`/`VOLM` |
|---|---|---|
| Name of the game, always in two lines | 84 / 0.95 | 600, 100 / 100 |
| Page heading | 44 / 1.1 | 600, 100 / 100 |
| Menu choice | 30 / 1.2 | 600, 40 / 0 |
| Spoken line, danger | 26 / 1.35 | 500, 0 / 0 |
| Everything else | 20 / 1.4 | 500, labels 600, 0 / 0 |
| Names on the map | 14 | 600, 0 / 0 |

Nothing is smaller than 20 except the names on the map. No capitals for whole words, no letter spacing.

### 3.3 Size, spacing, shape, movement, icons
- **One place for the scale,** `tokens.css`, with two steps from the same number. `--page: clamp(1px, min(100vw / 1280, 100vh / 720), 2px)` for pages: `html { font-size: calc(16 * var(--page)) }`, every size of a page in `rem`; 1.0 at 1280×720, 1.5 at 1920×1080, 2.0 at 2560×1440, so that a page looks there as it does at 1280×720. `--play: min(var(--page), 1.6px)` for the read-out and the word on the sound, which stands over both: their sizes are `calc(n * var(--play))`, never `rem`, so nothing jumps when a page opens. The `zoom` rule goes. Below 1280×720 the scale stays 1 and pages scroll.
- **Spacing:** steps of 4, 8, 12, 20, 32, 56. Read-outs keep 24 from the edges of the window. Words of pages begin at 7% of the width.
- **Plate:** no frame, no shadow, no bar at the side. Its edge is slightly uneven like cut soil: one small SVG as `border-image` with `fill`, corners about 6, padding 8 by 14. Three uses only: read-outs, talk box, key caps. Pages have no plate: they darken the picture.
- **Menu choice:** plain words, no box. With the focus: amber trail up to it, the word in `root`; the others in `straw`. The mouse over a choice gives it the focus, but only once it has moved on this page. In forced colours the trail is hidden and the choice has an outline of 3 in `Highlight`. Clickable height at least 44.
- **Trail** (`ui/trail.ts`): dots in the 48 left of the words, about 12 apart and 5 wide, each a little different in size and place, fainter towards the beginning, on a slight curve with a drop at its end. When the focus moves it is laid anew in 180 ms.
- **Movement:** plates fade in 120 ms and do not slide; messages and short words also fade out in 250 ms. Orders of the fight, danger and the talk box stand there at once, since they must be read at once. Only danger may pulse, twice, by its triangle, then stand. With reduced motion: no fades, trail at once, no pulse.
- **Icons:** own SVG paths in `ui/icons.ts`, 24×24, filled, no thin lines: star, drop (acid), triangle (danger), check mark (done), loudspeaker on and off. Everything else is a word, since a new player does not know signs.

## 4. Pages
Common to all pages: `role="dialog"`, name from its heading, focus never leaves the page. Test ids are those of today unless marked **new**.
| Key | On a page |
|---|---|
| `Tab`, `Shift+Tab` | next, previous; go round |
| Arrows | on a slider with the focus all four change its value and never move the focus (sound §5); elsewhere `↑` `↓` go round |
| `Enter`, `Space` | choose; on a switch both turn it; on a slider nothing |
| `PageUp`, `PageDown` | scroll a page that does not fit |
| `Esc` | back, or on to the game; never deletes or replaces anything |
| `M` | sound |
- **Only fresh presses count.** A page ignores every key that was already down when it opened, its repeats and its release, until it is pressed anew: in play Space lays scent and the arrows walk. The second click of a double click counts nowhere, so that a double click on New colony cannot also hit Replace. For 0.25 s after any page has opened over play, `Esc` does nothing (today only in the pause).
- **Text column and shade:** on the main menu, its notes and Settings every text lies between 7% and 40% of the width (422 of 1280 px); longer lines break, and if "Simulator" were wider, the name gets smaller. The shade of `soil` is 88% at the left edge, falling to 78% at 40% of the width, 78% on to 42%, 0 at 60%, so that the right side shows the picture bare; in windows narrower than 1280 it is 78% everywhere. Pages with a second column (pause, Keys, chapter page), the question and the end: 78% everywhere. So the least shade behind any text is 78%: over white `root` has 8.0, `straw` and amber 5.3; `coral` is not used on pages. No `backdrop-filter`: it costs a pass over the whole window.

### 4.1 Loading (`loading`)
```
   Ant
   Simulator
   Loading the forest
   ● ● ● ● ● ● ● · · · · ·
```
Full `soil`. 24 dots; `floor(24 × share)` are amber, never fewer than before; the others are `straw` at 30%. The share is that of the files in `ui/files.ts`, a fixed list, plus one part for the first pictures: with every file there 23 dots are amber, and the last one comes only when the game is ready. `role="progressbar"` stays. When the graphics card has really drawn the first pictures (not only been given them, `Stage.drawn`) it fades out in 250 ms into the main menu, whose name stands at the same place.

A fault stands alone: everything behind it is `inert`, and of several faults the first one stays (§4.10).

### 4.2 Main menu (`page-start`)
```
 without a colony                      with a saved colony
   Ant                                   Ant
   Simulator                             Simulator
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
| Note | `start-note` | texts of `NOTE`; it describes the choice with the focus (`aria-describedby`), so that it is read out with it |
- **Racing** later stands between New colony and Settings. Until it exists nothing is shown: no grey entry, no "coming soon". `Esc` does nothing here, as today.

### 4.3 The living picture behind the main menu
**What it shows.** Late afternoon light, low over the ground at the foot of the mound, as today: one nestmate stands large in the picture, now at 60 to 68% of the width instead of the middle, her antennae moving. **New:** behind her, others walk along a trail: out with empty jaws, home with a piece of berry. The eye swings slowly round her as today (`overNest`).
- **How many** walk: 4 without a colony; with one `round(ants / 4)`, halves upwards, at least 4, at most 10; `ants` counts the player as everywhere. The large one in front is not among them. So a grown colony is seen at once.
- **Extras, not the colony.** `game/title-scene.ts` (new, pure): `extras(time, ants, list)` writes places, headings, `searching` or `returning` and `carrying` into a list of its own that is as long as `colony.ants`. Place 0 is the large one: `searching`, standing at `SISTER` of `standing.ts` (the point moves to this file), looking as today. Then come the walkers; the rest is `unborn`. `createSisters` already asks a function for its ants: in state `title` it gets this list, otherwise the colony. The session is neither ticked nor written to; the menu has a clock of its own, 30 steps a second, that moves the list and calls `sisters.tick`; in state `title` `sisters.draw` gets `dt`, `alpha` and `time` from it, or legs and antennae would stand still.
- **Where:** two lanes 0.8 apart, behind the standing one as seen from the eye. They begin under the shade of the page and end outside the picture, keep 1.0 from her and 0.5 from stones, litter and Old Bark, and follow each other with gaps of at least 1.5, at 3 units/s out and 2.8 home. Some stop beside her for up to 1.6 s. **On each lane at least one walker is in view at every moment**, so there are always two to five, whatever the size of the colony (`render/standing.test.ts`). The points are a small table in that file, fixed while looking at the picture.
- **Leaving:** when play begins, the views take over the real ants as `begin` does (`tick` twice), also for Continue from the save, so that nobody slides across the picture.
- **Cost:** no new mesh, material, light or pass. Today the menu makes about 79 pictures a second at 2560×1440 without the limit of the screen (short look, other work running). Limit: median 14 ms with `?gpu`. If it is missed: fewer extras first, then `scale` 0.7 behind this page.
- **Not faster than needed:** at most 60 pictures a second behind the main menu, 30 behind every other page. This is a limit in `stage.loop`, taken off within one picture when play begins, and with `?gpu`.
- **Reduced motion:** eye still; extras stand where they are at second 12; antennae still. Settings, Keys and question opened from here keep the picture.

### 4.4 New colony with its question (`page-replace`)
```
   Start a new colony?
   This replaces your colony of 23 ants
     Replace
  ·● Cancel
```
`replace-yes`, `replace-no` (focus). For a save that can be neither read nor copied: "The old save cannot be kept. Start anyway?", "Start anyway", "Cancel". Without anything to lose there is no question and the game begins at once. If another window has saved since (§4.9): "This replaces your colony of 23 ants and the one that another window has saved", or without an own colony "This replaces the colony that another window has saved", with Replace and Cancel. If that happens while the question stands there, it is asked again in these words. After Cancel and `Esc` the focus is on New colony. The buttons say what they do; neither is coloured.

### 4.5 Settings (`page-settings`)
```
   Settings
   Camera and mouse
     Automatic camera            On   (▮ )
       Follows you and the nest trail. A and D steer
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
Order, ids and ranges as today: `set-autoCamera`, `set-sensitivity`, `set-invertY`, `set-reducedMotion`, `volume`, `music`, `muted`, `sound-unavailable`, `settings-back`. Rows are 44 high and 440 wide, sliders 140, so all fits into the text column and at 1280×720 without scrolling. Changes count at once. `Tab` leads from row to row, arrows too except on sliders. Switch and slider are native inputs; "On" and "Off" are written out; filled part `root`, focus an amber outline of 3. Picture quality is not shown while it changes nothing.

### 4.6 Pause (`page-start`, state `paused`)
```
   Paused                                    Your colony
  ·● Continue                                Ants 23   Young 3   Food 13
     New colony                              ★ Room to Grow: 3 / 9 loads
     Settings                                  The High View: 1 / 3 tall blades
     Keys                                    ✓ A Hungry Queen
   The colony is saved                       25 minutes played
```
Heading "Paused" instead of the name of the game; "Continue" without small print. On the right the colony (`pause-colony` **new**): figures, then the tracked quest with its star (`start-quest`), the other open ones, the finished ones. It is a group with the name "Your colony", without focus and without scrolling of its own: with all six quests it fits at 1280×720. In a smaller window the whole page scrolls, by `PageDown`, wheel, and to whatever gets the focus. Behind it stands what the player saw. `Esc` goes on, with the wait of 0.25 s of today. In a fight the note says "In a fight the colony is not saved".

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
| Move | W S Walk · A D Turn · Shift Run · Mouse Look, after a click · C Climb grass, let go · V View from behind · T Automatic camera · B Choose where the trail leads |
| Work | E Talk, bite, take food, dig, eat · Q Put down · Space Lay a scent trail · F Smell trails, and the way in the nest |
| Together | R Call for help, also to dig · G Nettle waits, or comes · X or Right mouse Spray acid |
| Game | Tab Next quest · M Sound on or off · Esc Pause |

### 4.8 Chapter complete (`chapter-page`)
```
   Chapter 1 complete                        Playing time       27 min
  ·● Keep playing                            Ants               24
     Save and go to the menu                 Born               19
                                             Died                7
   Chapter 2 is still to come                Food brought in    61
                                             Ticks killed        4
                                             Side quests done    2
```
F-07 builds it in plain form; texts (`CHAPTER`), figures (`chapter-figures`) and behaviour stay: it opens when the last line of `m4.done.3` is closed, once per colony. `chapter-keep` (focus; `Esc` does the same), `chapter-start`, which saves and leads to the page Paused. `seeChapter` comes with the choice, so a reload before it shows the page again. New is the look, shaded as in pause.

### 4.9 Colony died out (`page-ended` **new**)
```
 died out                                  failure (4.10)
   The colony has died out                   Could not load the game files
   31 minutes, 42 food brought in            Check your connection and try again.
  ·● Start again                            ·● Retry
```
Today a line at the bottom; `Enter` deletes the save, and so does every loss of the mouse, since `onLeave` calls `over()`. New:
- **At `ended`:** `Controls.active` goes off, which lets go of the mouse and forgets held keys; `onLeave` does nothing while `run.ended`. For 3 s the picture darkens to 60%, the whole read-out is hidden, and no key but `M` does anything. The state stays `play`, so that the sound of the end is heard; a hidden tab stops the 3 s.
- **Then the page,** with **Start again** (`ended-start` **new**, focus). **Only a fresh `Enter`, `Space` or click on it deletes the save**; then comes the main menu, without Continue. `Esc` does nothing here.
- **Everything else deletes nothing:** losing the mouse, changing window or tab, closing, reloading, lost graphics, before or on this page. After a reload the colony stands in the menu again as it was last saved.
- **If it cannot be deleted:** `SaveBook.clear()` gives false when the text can still be read afterwards. The main menu comes all the same, with the note "The old colony could not be deleted. It will be back when the page is opened again" (`start-note`). New colony works; its first save, if it can be written, replaces the old one.

- **Another window of the browser** may have the same colony open. `SaveBook` knows the text that it last read or wrote. If another one lies there (`changed`), it neither writes nor deletes. An empty place may always be written to.
  - **Continue** on the main menu reads the save again and goes on with the newer colony. If it is broken by now, the note of §4.10 comes instead.
  - In play, once as `message`: "Another window has saved a colony since. This one is no longer saved". On every pause, as `start-note`, also the way to that colony: "… Reload the page to play that one". Playing on is possible.
  - **Start again** keeps it: main menu with Continue for that colony and "Another window has saved a colony since. It was kept".
  - Only New colony with its question (§4.4) replaces it. Whatever is saved elsewhere after that is protected anew.

**The only ways a save is lost:** this button, and the first save of a new colony after Replace or Start anyway. Until that first save (30 s, `Esc`, hidden or closed page) the old one is still there.

### 4.10 Failures
Full `soil`, words at the left as everywhere, no picture, no trail except to the button. `role="alert"`. They must stand without the font, too.
| Case | Text | Button, test id |
|---|---|---|
| No WebGPU | "This game needs WebGPU" / "Please use a current desktop version of Chrome." | none; `failed-gpu` |
| Files | "Could not load the game files" / "Check your connection and try again." | Retry `failed-reload`; `failed-files` |
| Graphics lost | "Graphics were reset" / "The graphics card stopped answering. Your colony goes on from its last save." | Reload `failed-reload`; `failed-graphics`. Also while loading, as soon as the graphics card was asked for. It is final (`Shell.state` `lost`): the colony is saved where that is allowed, no page opens any more, no picture is drawn |
| Broken save | Main menu with `start-note`: "The saved colony could not be read. A copy was kept", or that no copy could be made | |
| Save cannot be deleted | §4.9 | |
| Storage blocked | Once per visit "Saving does not work in this browser": as `message` in play, as `start-note` on a page | |
| Saved by another window | §4.9 | |
| No sound | Settings, below the group Sound: "Sound is not available in this browser" (`sound-unavailable`) | |

## 5. Read-out in play
### 5.1 Places
```
 ★ Room to Grow: 3 / 9 loads        [ Longshadow ▬▬▬▬▬▬▬ ]            ( map )
 Ants 23  Young 3  Food 13          [ one word from above ]             ( map )
                                                                      Nest 28 cm
                                             ·
                                    [ short word: Hit! ]
                                    [ call-out ]
 Nettle ▬▬▬▬ 34 / 60                [ prompt: E  to talk to Orsa ]
 Health ▬▬▬  64                     [ talk box, otherwise the hint    ]
 Energy ▬▬   41   Acid ●●○          [                                 ]   Sound off
```
Quest and colony top left, map top right, body and companion bottom left, words in the middle column. The middle of the picture, between 25% and 62% of the height, stays free except for the dot to aim with.

### 5.2 What is shown when
"Shown for 4 s" starts again with each change. **Holding `F` shows all of this table**, but not the sound: an ant that smells takes stock. In the first 60 s of a new colony the body is shown too, so that the player learns where it stands.
| What | Shown | Test id |
|---|---|---|
| Quest with star | always, if one is tracked; 4 s in full strength after a change, then the plate at 86% stays and the text turns `straw` | `quest` |
| Colony: ants, young, food | in the nest; above ground 4 s after an ant more or less (not after eggs and food, see §10) | `status` |
| Health | below 100, or a tick or Longshadow within 6; `coral` and the word "low" below 30 | `status` |
| Energy | from `HUNGRY` (75, from where on the ant can eat) down, with the word "hungry"; `coral` below 30 | `status` |
| Acid: three drops | below the full number, or an enemy within 6 | `status` |
| Nettle: name, bar, number of 60 ("34 / 60"), since her bar ends at 60 and that of the player at 100 | when she is hurt, waits, is down, or fights; 4 s after `G` | `companion` |
| Map; dot to aim with | always; as today | `minimap` |
| Sound: loudspeaker and "Sound off" or "Sound on" | 2 s after `M`, bottom right, on every page too; above all else but failures, and in nobody's way, so it has no rank | `sound-message` |

`status` stays one element that always holds its full text ("Health 100", "Food in the nest 6"); parts that are not shown are hidden for the eye only. Tests and screen readers find the same words as today. The words "in the nest" are hidden for the eye. Hidden for the eye means the class `sr`, not `display: none`; while a page is open the whole read-out is `display: none`, except live regions and `sound-message`.

### 5.3 The middle column: one word at a time
| Place | What may stand there, first that applies | Test ids |
|---|---|---|
| Boss | bar with name, while the fight is on | `boss` |
| Upper word | 1. alert of the fight; 2. danger; 3. message of the game, then of the page; 4. guide: the hint about ticks, with `F` in the nest the signs, somebody is on the floor below, the queen waits (or only the trail, see nest-way §2.5), digging | `message`; `warning`; `message`; `warning` for the hint about ticks, `guide` |
| Short word | "Hit!", "Help is coming", … 0.7 s | `blow` |
| Lower word | 1. dying (picture dark, text as today); 2. answer to a key that could not do anything (`notice`); 3. prompt | `prompt` |
| Call-out | between short word and prompt; may stand together with both | `call` |
| Hint | at the lower edge, one of the list below | `hint` |
| Talk box | while it is open: no short word, call-out or lower word, no hint, no guide, no message, no body; only the alert of the fight and danger may stand above. The start of the fight closes an open box (`Session`, as being hurt does) | `talk` |

Something of a lower rank waits and comes afterwards (messages) or comes back while it still holds (danger, guide). A guide can stand for minutes, so a message takes its place for its 3 s; otherwise it would never be seen. Messages keep the rules of `messages.ts`. No plate in the middle column is wider than 60% of the window; longer texts break into two lines, so nothing reaches quest or map.
- **Prompts** show the key as a cap: `[E] to talk to Orsa`, `Hold [E] to dig`. In `texts.ts` a key stands in braces (`'{E} to talk to …'`); the text content stays "E to talk to Orsa".
- **Hints** (`hint`): one at a time, the first that applies. Time counts only while the hint can be seen: in a pause, behind a talk box, in a fight with Longshadow or a tick on the back, in a hidden tab and while dying it stands still and goes on afterwards. The queen's guide has its own place above and may stand there together with a hint.
| Rank | Text | From | Until |
|---|---|---|---|
| 1 | "Click to look with the mouse" (no longer a message) | play goes on by key or click and the mouse was refused | mouse taken, or 10 s; anew each time |
| 2 | "W and S walk, A and D turn" | play begins, hint `move` not done | the ant has walked 5: done |
| 3 | "Hold Space on the way home. Your sisters follow the trail" | first food in the jaws, `scent` not done | 10 dots laid: done. Gone while the jaws are empty |
| 4 | "B chooses where the trail leads" ([nest-way.md](nest-way.md) §2.5) | in the nest after the first talk with Orsa, `goal` not done | 10 s, or a goal was chosen: done |
| 5 | "Esc menu and keys" | first play of a visit, once nothing above applies | 10 s; once per visit |

  2 and 3 come from `Hints` in `game/hints.ts`, which nothing uses yet; `berry` and `deliver` have no text, since prompt and star say it. Done ones stay done, also for a new colony: `ant.hints` is written as the union with what is stored, as `hinted()` in `play.ts` does, since `saved` and `tick` stand there too; whoever comes back with an undone one sees it again. With blocked storage they stay done for the visit.

### 5.4 Danger, boss, talk
- **Danger** (`warning`): triangle, 26, `coral`, plate: "A tick is on you. Sprint to shake it off", then the advice in the fight, then "You smell a tick in the grass above you". The red edge of the picture stays, at most 55% dark, so that texts at the edge stay readable.
- **Boss** (F-07: `ui/boss.ts`, `game/advice.ts`, texts `BOSS`; ids, texts and conditions stay). Bar `boss`, `role="meter"`: name and health, 420 wide, top centre, a notch at 400 of 600, from where it leaps.
  **Alert** (`message`, 28, inside the bar in the place of the name, so that it covers as little as possible of the raised legs): "It lifts its legs. Run!", "It will jump. Move!" in `coral` with the triangle; "It is held! Bite!" in `moss`, and under the health a bar that runs out in the 5 s of the hold.
  **Advice** (`warning`): such as "They let go. R calls them back to its legs". While an alert stands it is hidden, today both stand there. "Stay behind it until they hold its legs" is what is said most of the time: it is no danger, has the rank and look of a guide (`root`, no triangle), and so has "Something large is breathing". The others are warnings: "You are leaving the fight. Go back, or it is lost", "You cannot win alone. …", "Too few are left to hold it. …".
  **After a bite that did next to nothing** the same advice has other words (`BOSS.hard`), such as "Its hide is too hard now. Bite when they hold its legs": with the look of the advice it stands for. The words on the march ("Twelve march with you …") are messages of the game; so are the ends of the fight ("The fight is lost. …", "Longshadow is dead"). "Acid in its eyes! …" and "They run back to its legs" are short words, "Hold E to bite" a prompt.
- **Talk box** (`talk`, `talk-name`, `talk-line`): 760 wide, at most 88% of the window, 7% above the lower edge, always as high as two lines so that it does not jump. Name in `straw` 600, line in 26 `root`, at the right `[E]` with "next", at the last line "close". Text stands there at once. **Call-out** (`call`): name in `straw`, line in `root`, 20, 4 s.

### 5.5 Map
Size as today (27% of the height, now up to 380).
- **Names and marks are two things.** Marks (dots, arrows at the rim, crosses, star, player) are always drawn, those of star and of nest or exit over the other places. Names are 14 and grow with `--play`, in `root`, the one of the star in `--amber`, each on a small ground of 86% `soil` drawn over all marks but dangers, star and player: at least 10.7:1, amber 7.1:1.
- **Danger is never hidden.** Longshadow is drawn over the names, ticks over everything. Both are drawn whole: near the rim they are moved inwards (`dangerAt`). A tick out of the range of the map is not on it; Longshadow always is.
- **The star has a name now:** the label it already has for screen readers (`Goal.label`: "Orsa", "Tall blade", "Dig here").
- **Which names:** in the order star, nest or exit, queen, nursery, store, others. One that would touch a name already placed, the player or Longshadow is left out; its mark stays. So is a name that would stand nearer to the legs of Longshadow than to the edge of its own mark, or it would seem to be its name. If a tick lies where a name would stand, the name goes to the other side, or to the nearest free place round its mark; if there is none it is left out. Only the star's name is certain: with no free place it stands as far from the ticks as it can. If the star stands on a place with a mark (marks nearer than 8 units of the map's canvas of 250), the star covers it and only the star's name is written; the caption still says "Nest 28 cm".
- Which names stand where is a pure function in `game/minimap.ts` (`names`); it is given the width of each word, measured by the canvas. The caption stands on a plate in 20 `root`, in the nest with the place in 600 on a line of its own above the way; star, dotted way and its arrow in `--amber`; ground of the map 86% `soil`; ticks stay red crosses.

### 5.6 Wording that changes
| Now | New |
|---|---|
| "Longshadow: 0 / 1 spider" | "Longshadow: ask Old Bark for a march"; with fewer than 12 nestmates "Longshadow: too few ants to march"; on the march "Longshadow: lead them to the hollow"; in the fight "Longshadow: bite when they hold its legs" |
| "Food in the nest 13" (seen) | "Food 13" |
| "The line leads to your goal. Green arrows: out. Amber: store. White: nursery. Violet: queen" | Same words in two lines, each colour with a dot of it before the word |
| "Esc: This menu" | "Esc: Pause" |

All other texts of `texts.ts` stay. Spoken lines stay as in the story file.

## 6. Architecture
| Path | New or changed |
|---|---|
| `src/ui/tokens.css` | **New.** Colours, sizes, scale, font. The only place with a colour or a size for the screens |
| `src/ui/ui.css`; `src/ui/fonts/` | Use tokens only: `pages.css` and `hud.css` (**new**) for pages and read-out, `ui.css` for what both share; **new:** `commissioner.woff2` and `OFL.txt`, preloaded by `index.html` |
| `src/ui/trail.ts`, `icons.ts`, `parts.ts` | **New.** Trail; icon paths; plate, key cap, bar, text with keys in braces |
| `src/ui/menu.ts` | Frame of a page, focus and keys; `src/ui/keys.ts` (**new**) which keys count as fresh; `src/ui/pages.ts` (**new**) builds the pages of §4 |
| `src/ui/hud.ts`, `boss.ts`, `talk.ts`, `messages.ts`, `notices.ts`, `texts.ts` | New look; `hud.ts` draws what `Readout` says |
| `src/game/readout.ts`, `title-scene.ts` | **New, pure.** What is shown when; extras of §4.3 |
| `src/game/minimap.ts`, `src/render/minimap.ts` | `names`; tokens, sizes, order of drawing |
| `src/render/play.ts`, `standing.ts`, `stage.ts` | Which ants are drawn; place of the eye; limit of pictures behind pages |
| `src/ui/shell.ts` | Page `ended`, page `keys`; states stay as they are; `page-ended` stands in `paused`; `onLeave` never ends a colony |
| `src/game/save.ts`, `session.ts`; `package.json` | `clear()` tells whether it worked; the fight closes the talk box (unit `boss.test.ts`); scripts of §7 |
- **Screens decide no rules.** `Readout.step(dt, snapshot)` gets plain values (health, energy, sprays, ants, distance of the nearest enemy, inside, smells, boss, dialogue open, warnings, prompt, way walked, dots laid, mouse held) and gives `Shown`: `health`, `energy`, `acid`, `colony`, `companion`, `news` (of the quest), `upper`, `lower`, `words` (short word and call-out), `hint`: names of texts and yes or no, never texts, colours or pixels. The order of prompts is there too (`promptOf`). The screens never write to the session; they call only what `Shell` calls today.
- **Canvas and tokens:** the map reads the colours once with `getComputedStyle`; the scale is `--play`, not the font size of `html`, which belongs to the pages (for example the `font-size` of `.hud` / 20); read again when the size of the window changes.
- **Live regions,** polite: `live` for messages, danger, talk and call-outs as today; `live-sound` **new** for the sound alone, so that `M` never swallows a spoken line.
- **For a phone** stay: `readout.ts`, `messages.ts`, `texts.ts`, tokens, pages. New there: `--page` from the short side, places of §5.1, buttons in place of prompts with keys, no `Keys` page. Choices are already 44 high.
- **No new package.** Playwright compares pictures by itself. The font is made smaller once with `fonttools` on the developer's computer; script and command go into `tools/assets/`, source and checksum into `lock.json`, the result into the repository.

## 7. Test plan
| Id | Criterion | Test |
|---|---|---|
| U1 | `Readout`: every row of §5.2 and §5.3 with its limits (health 99/100, energy 75/76, 29/30, 4 s, 6 away), `F`, first 60 s, order in each place (an alert over an advice, an alert over an open box, a message over a standing guide), what waits and comes back. Hints: first run with all four one after the other, each limit, pause and talk in the middle, coming back with none, one and all done, new colony in the same visit; `saved` and `tick` survive in `ant.hints` | unit `readout.test.ts` |
| U2 | Extras: 4 walkers without a colony and with 1, 17; 5 with 18; 10 with 40 and 60; place 0 stands and is not counted; same time gives same places; distances of §4.3 from her, stones and Old Bark (from litter: by eye in slice 3); list as long as the colony; the session's numbers are the same before and after 60 s of menu | unit `title-scene.test.ts` |
| U3 | Names on the map: none touch; star's name always; star on the nest, on Orsa, at the rim, none at all; marks of star and nest always. Dangers whole inside the circle; no name touches Longshadow or is nearer to it than to its own mark | unit `minimap.test.ts` |
| U4, U5 | Real keys (U4) and the mouse, where hover gives focus and click chooses (U5): every page of §4 opened, gone round with `Tab`, `Shift+Tab` and arrows in the order written there; on each slider all four arrows change the value and keep the focus, `Tab` leaves it; left with `Esc`, focus where it belongs afterwards; `M` on every page; no entry for racing. Space, Enter and `↑` held in play while the page opens choose and move nothing until pressed anew; a double click on New colony does not replace; a mouse that lies still takes no focus. Pause at 1280×560 with six quests: `PageDown` leads to the last one | E2E `screens.spec.ts` |
| U6 | Live regions: message, danger, talk, call-out once each in `live`, numbers never; `M` during a talk, in danger, in Settings: `sound-message` seen for 2 s bottom right, covering nothing, word in `live-sound`, spoken line still in `live` | E2E `screens.spec.ts`, `audio.spec.ts` |
| U7 | Contrast at least 4.5:1 for each text of each page and read-out over a white, a black and the brightest real ground (mound, looking to the sky). Measured: letters made transparent, picture taken, worst 5% of the pixels behind each text against its colour. The map too: canvas drawn once without letters, once with, all names of `names` in forest and nest, among them Berry over a stone. Focus sign at least 3:1 | E2E `screens-look.spec.ts` |
| U8 | No two read-outs overlap and none leaves the window, with everything shown at once and with the longest texts; quiet play covers at most 4%; at 1280×720, 1366×768, 1920×1080, 2560×1440. On the main menu, its notes and Settings no text reaches beyond 40% of the width. No page scrolls, pause with six quests included | E2E `screens-look.spec.ts` |
| U9 | Reduced motion: no animation or transition runs (`getAnimations()` is empty), eye and extras stand still; also when it is switched on in Settings | E2E `screens.spec.ts` |
| U10 | Pictures (Q16): each page, talk box, boss bar and full read-out over a flat ground, `toHaveScreenshot`, at most 0.5% other pixels, 1280×720 and 2560×1440 | E2E `screens-look.spec.ts` |
| U11 | Pictures with the forest (Q14, Q16): main menu with and without colony, dialogue, fight, chapter page, the end. Not compared by pixels, since the picture lives: taken by the test, looked at by an independent reviewer, kept in `docs/pictures/f-08-screens.jpg` | E2E, by eye |
| U12 | Failures: no WebGPU, one file blocked, lost graphics (also in the 3 s of U13), broken save with and without copy, blocked storage (hints too), no Web Audio, font blocked | E2E `screens.spec.ts`, `save.spec.ts` |
| U13 | Died out. In the 3 s and on the page: mouse lost, window and tab changed, `Esc`, Space and Enter held since before, reload: the save is there each time, and after a reload Continue. Fresh `Enter`, fresh Space, click: deleted. `removeItem` that throws, and one that does nothing: note, menu without Continue, New colony plays | E2E `save.spec.ts`; `clear()` in unit `save.test.ts` |
| U14 | Cost of read-out and menu, as below | `e2e/screens.bench.ts` |
| U15 | Only `tokens.css` holds colours, among the style sheets | unit `style.test.ts`, reads the files |
| U16 | Loading: share 0, 0.5, 0.4, 1 gives 0, 12, 12, 24 dots; the name of the game stands at the same place (±1 px) before and after the change to the menu; then no `loading` is left | dots: pure function `reached(share, before)`, unit `trail.test.ts`; the list of files, and never 24 dots before the end: unit `files.test.ts`; the page: E2E `screens.spec.ts` |
| U17 | Pictures per second over 5 s without the limit of the screen: at most 61 behind the main menu, 31 behind pause; above 61 again in the first second of play | `e2e/screens.bench.ts` |
| U18 | Forced colours (`emulateMedia`): on every page the choice with the focus has a visible outline, no other has | E2E `screens.spec.ts` |
| U19 | Quest line of M4 in each state: open, too few ants, call them, march, fight, ready; same words in `quest`, `start-quest` and pause | unit `texts.test.ts`, E2E `screens.spec.ts` |
| U20, U21 | What is really seen (U20): for quiet play, first 60 s, hurt, hungry, `F`, nest, talk, fight, dying: listed parts are seen, all others not (seen = its box is larger than 1 px and nothing round it has the class `sr`; Playwright's `toBeVisible` does not tell); `status` holds its full text in the accessibility tree each time, and nothing of the read-out while a page is open. Every hint at its place (U21): new colony by keyboard, refused mouse, return with done ones, blocked storage | E2E `screens.spec.ts` |
| U22 | Chapter page: opens after the last line, texts and figures, `Esc`, both buttons, held keys, reload before the choice and after it | E2E `chapter.spec.ts` |
| U23 | Another window has saved: Continue, play, pause, question, died out (§4.9) | unit `save.test.ts`, `shell.test.ts`; E2E `save.spec.ts` |
| U24 | Graphics lost while loading, in play and on a page: fault alone, no menu, no more pictures | unit `shell.test.ts`, `turns.test.ts`; E2E `screens.spec.ts` |
| U25 | Window loses the focus: pause; focus that comes back at once: none | unit `controls.test.ts`; E2E `screens.spec.ts` |

**U14, exactly.** Window 2560×1440, the game's own settings (`scale` 0.8, `taps` 14; the stored quality changes nothing), Chrome with `--disable-frame-rate-limit --disable-gpu-vsync --mute-audio`, nothing else running. Read-out: `?play`, on the mound at (3, −6), 30 ants out as in `sound.bench.ts`, `F` not held, one tick near, health 60, energy 50, Nettle hurt, a message every 4 s; view turns once round. 5 s warm-up, 20 s measured, in the order shown, hidden, hidden, shown; mean of the two of each kind. *Hidden* = `.hud` is `display: none` and its code and the map's are not called. Script = `performance.now()` round `Readout.step`, `hud.tick`, `read`, `draw` and `map.update`, summed and divided by the pictures. Menu: a saved colony of 60 ants, 5 s warm-up, then the median of 200 pictures that `?gpu` gives; twice, the worse one counts.

**The end of chapter 1.** This feature closes the chapter, so what its test plan still lacks is done here. The builder of slice 6 looks first at what F-07 has brought, and adds the rest:
| Chapter-1 §12 | Here |
|---|---|
| Q13, Q14 | `chapter.spec.ts`: digging, Nettle and the queen are there; to add: fight won and lost by retreat, save after it, `Esc` in the fight, chapter page (U22) |
| Q15: 60 on average, 1% low 45, places (a), (b), (c), benchmark as written there; time to the first picture at most 1.0 s more than at commit c1799d7, the last before the chapter | `e2e/chapter-perf.bench.ts` with the read-out shown. If it fails, that is a fault of its own in the roadmap, and F-08 is not done |
| Q16, world: Orsa, Tilly with brood, Old Bark, Nettle, room D before and after, boss lifting and held | `e2e/chapter-visual.spec.ts`: fixed place and tick, simulation stopped, reduced motion, 1280×720. An independent reviewer approves the first pictures; then `toHaveScreenshot`, at most 2% other pixels |
| Q16, screens | U7, U9, U10, U11 |

The tests of today stay green. Changed on purpose: the first hint, `keys` on its own page, one more choice when going round, ants and time in `pause-colony` instead of `start-continue` in the pause, the end of the colony on a page, `live-sound`. New E2E tests run twice. `bench:sound` runs every `*.bench.ts` today: it gets its file as an argument, and `bench:screens` and `bench:chapter` come beside it.

## 8. Order of work
Each slice is tested and committed. The main session starts slice 1 only when F-07 is committed, since both change `hud.ts`, `shell.ts` and `play.ts`.
1. **Ground:** tokens, font, scale, plate, icons, key caps; loading and failure pages. U15; of U12 no WebGPU, blocked file, lost graphics, blocked font; of U16 the dots.
2. **Pages:** keys that count only fresh, trail, main menu, question, Settings, Keys, pause; **died out**, with `clear()`, since a save is lost there today. U4, U5, U13, U18; the rest of U16; of U12 all but the hints.
3. **Living picture:** extras, place of the eye, limit of pictures. U2, U9, U17; cost of the menu from U14.
4. **Read-out:** `readout.ts`, places, body and colony, one word at a time, hints, sound. U1, U6, U8, U20, U21; U12 with hints.
5. **Talk, boss, map, chapter page.** U3, U19, U22.
6. **Proof and end of the chapter:** U7, U10, U11, U14; the table "The end of chapter 1"; pictures for the owner; documents.

**Done** when U1 to U22 and Q13 to Q16 pass, the targets of §1 that can be measured are met, `npm run typecheck`, `lint`, `test:coverage`, `e2e` and `build` pass, the main session has looked at every page at both sizes, and in the same commits are changed: chapter-1 §5 (the fight closes the box), §9.1, §9.2 (how the save of a dead colony is deleted), §9.4 and §12 (names of the test files) and sound §5 (see §9), `docs/architecture.md` (Screens, Known gaps), `ASSETS.md` (font), `docs/roadmap.md` (F-08 to Done, row under "For the owner to test" with the three questions of §1).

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
| 9 | Died out becomes a page after 3 s; only its button deletes | Today losing the mouse deletes the save. `Esc` means "back" everywhere, so it must not delete |
| 10 | One font file, Commissioner | Free to deliver, two voices in one file. Checked on 2026-12-24: licence and axes in the Google Fonts list. `OFL.txt` reserves no name, so the reduced file keeps it |
| 11 | Pages grow up to 2.0, the read-out in play up to 1.6 (was 1.6 for both) | At 2560×1440 the pages looked small in the corner; in play the forest stays free |

**To be found out while building:** whether the energy bar is there too often from 75 down (a question for the owner's play-test). That 10 extras stay within 14 ms is measured, see §10.

## 10. As built
### Slices 1 and 2: ground and pages
| What | How it is, or differs from the text above | Why |
|---|---|---|
| Font | 56.7 KB with `FLAR` and `VOLM`. `tools/assets/font.sh` makes it again; copyright and licence also stay inside the file | Under the limit of 80 KB |
| Trail | Single circles, not a dashed line; laid one after the other in 180 ms | A dash is always the same: it looked like the border of a web page. The uneven dots are fixed, so the trail is the same every time |
| Plate and cap | Ground of the cap: `root` at 13%. Their colours stand once more inside the small pictures in `tokens.css` | A picture inside a style sheet cannot take a colour from outside. Who changes `--soil` changes `--plate` too |
| Check mark | Own icon `check` | The font has no ✓ |
| Hidden for the ear | A finished quest in the pause is read out with "(done)" | The check mark alone says nothing there |
| Double click | A `click` with `detail` above 1 counts nowhere on a page, and its press moves no focus | Works also when the second page has another choice at the same place |
| `Esc` | The 0.25 s end as soon as another page is opened | Whoever goes on to Settings quickly gets back quickly |
| Dying out | `Shell.darken` counts 90 steps of the rules (test id `dusk`), then `Menu.end`. `Shell.bury` is the only place that calls `SaveBook.clear` | One place to look at when a save is lost |
| Lost graphics | The open page is closed before the fault is shown | Otherwise its keys would still be heard behind it |
| Tab changed (U13) | Loss of the window's focus is real in the test; the hidden tab is played | Playwright cannot make Chrome hide a page |
| Contrast of a cap | `root` on a cap over white: 5.7 on a page, 7.3 on a plate | Worked out then; measured since (U7) |

### Slices 3 and 4: living picture and read-out
| What | How it is, or differs from the text above | Why |
|---|---|---|
| Trail behind the menu | Six points in `title-scene.ts`; lanes 0.8 apart, not 0.5; each walker winds a little in its own way. Everything follows from the time alone | At 0.5 legs of those who met went through each other |
| Stops | About 7 of 10 walkers stop beside the large one for a moment, those coming home farther to the left. Where a lane has few walkers, each has to stop. Each lane has walkers of its own; the next sets out 0.56 to 0.6 s after the last, later by the time that one stops | An even stream looked like a machine. Before, there were moments with nobody in view (look review 1, L14), and those who stopped stood behind her |
| Entering play | `sisters.settle()` puts everybody on their feet at once, instead of `tick` twice | They would have faded in anew |
| Eye | It looks past her by 0.143 of its distance: she stands at about 64% of the width | |
| Colony above ground | Shown 4 s after an ant more or less only | Food and eggs change as well: above ground the plate came and went 7 times in 45 s and stood there a fifth of the time |
| Quest | Always two lines, name and what is to be done | A long line broke in the middle ("0 / 5 pieces") and made the plate as wide as it may be |
| Widths | Left column at most 26% of the window, upper word 46%, words below 47% (§5.3 allows 60%) | At 60% they would touch quest, map or body |
| Queen's guide | New within 3 of the entrance: "Your queen waits below. Walk down into the nest" | The star on the map then lies under the player, and "Follow the star" says nothing |
| Hints | None during a fight; their time stands still | "Esc menu and keys" stood under "It lifts its legs. Run!" |
| Climbing | "C to climb the grass" is not said with a tick on the back | It flickered while running through grass |
| Tick in the grass | Smelled from 5 on, lost again from 5.6 on | The word came and went at the edge |
| Signs of the nest | The first line also holds "Green arrows: out." | Four in one line are wider than the column |
| "Something large is breathing", "Stay behind it …", the hint about ticks | Look of a guide, test id still `warning` | Tests and texts stay |
| Messages | `Messages.held` stops their time while something more urgent stands there or somebody talks | |
| State | `ui/state.ts` (new) draws body, colony and Nettle; the read-out is worked out after the rules, at most 30 times a second | |

**Speed** (2560×1440, `?gpu`, `scale` 0.8, median and 95%, before → after in turns): main menu with 10 extras 11.9 / 16.8 → 11.7 / 14.6 ms and 14.0 / 19.5 → 12.8 / 22.3 ms; mound in play 11.3 / 14.1 → 10.9 / 15.8 ms and 12.0 / 15.5 → 10.5 / 13.2 ms. The differences are within what the same code varies by. `npm run bench:screens`: menu 11.7 and 11.6 ms; 60 pictures a second behind the menu, 30 behind the pause.

**Pictures:** `docs/pictures/f-08-menu-play.jpg`.

### After code review 4
| What | How it is, or differs from the text above | Why |
|---|---|---|
| Plates going away | They go at once; only messages and short words fade out | A plate that is leaving would keep its place in the column for 250 ms and push the next word down, and its words are gone by then |
| Pulse | Only the triangle grows, by a third, twice in 0.9 s; "It is held! Bite!" has no triangle and stands still | Letters that move are hard to read, and only a transform is moved, which costs nothing |
| Losing the window's focus | In play it opens the pause, with or without the mouse. It counts after 0.15 s, if the focus is still away | While the browser hands over the mouse the focus may leave for a moment |
| Hint about ticks | Its 20 s run only while it stands there | Danger or a message in its place used them up |
| Live region | Written once in a picture, with everything that was said since the last one | The last line of a talk and "Longshadow is dead" came in the same step, and only one was read out |

### Slices 5 and 6: talk, boss, map, proof
After [look review 1](reviews/screens/look-r1.md) loading, map, bar of the boss, walkers behind the menu, some words and the tests were changed, and all pictures of the screens taken anew.

| What | How it is, or differs from the text above | Why |
|---|---|---|
| Talk box | `[E]` with "next" or "close" stands in the line of the name, at the right. `Dialogue.closes` says which | Beside the line it would take width from the longest lines, which fit into two only just |
| Choices | There are none: chapter 1 has no answers to choose from ([chapter-1.md](chapter-1.md) §2, "Not now") | |
| Loading and sound | While the graphics card is still busy no picture comes. The page of loading stays until then, and the levels of the sound are followed all the same (`waits` of `Stage.loop`) | On a cold start the menu stood there without a picture for over 10 s, and `M` changed nothing that could be heard |
| Win | "Longshadow is dead" is said before "Done. Go back to Orsa" | The event before what follows from it |
| Alert | 28 instead of 38, in the place of the name in the bar; the line is 36 high while it stands there, so the bar of health moves down 8 | Bar and alert covered the raised legs (look review 1, L13) |
| Hold | The bar is part of the plate of the boss, beneath its health, and shows `HELD` of `sim/spider.ts`; the notch shows `LEAPS_AT` | The numbers of the rules, not copies of them |
| Quest line of M4 | `huntOf` in `game/goals.ts` decides (few, ask, march, fight), `HUNT` in `ui/texts.ts` has the words. Whoever fights alone also reads "bite when they hold its legs"; the advice then says to run | |
| Nettle's number | "34 / 60" instead of "34" | Her bar ends at 60, the player's at 100, and nothing said so (look review 2, M15) |
| Map | Circle 122 of 250, caption under it on a plate of its own instead of inside | The caption covered what lies there |
| Names on the map | They also keep clear of the marks of star and nest. The name of the star looks for a place nearer to the star than to any tick (look review 2, M14); in 120 of 4000 arrangements none is found (460 before), and a search four times as fine still leaves 92. The name of a star in a room of the nest carries the arrow for its level like the others | A name over the nest hid it |
| Star on Longshadow | It stands on its back, over the legs; the rim of the spider no longer changes colour | |
| Colours of food, ticks, ants and tunnels on the map | Stand in `render/minimap.ts` | They are marks, and U15 is about style sheets. Letters, star, way and ground come from `tokens.css` |
| U7 | Worst twentieth = mean of the 5% of points with the lowest contrast | |
| U10 | Read-out at rest, filled by the game's own functions (`full` in `screens-look.spec.ts`), health 25 in coral; the test only chooses that everything is shown at once. `talk-boss` shows box and boss together, which the game never does. Loading at a share of 0.5. Taken anew after look review 1: `loading`, `keys`, `chapter`, `ended`, `read-out`, `talk-boss` | Filled by hand it showed what the game never shows (look review 1, L5) |
| U11, `f-08-screens.jpg` | Made anew by `PICTURES=1 npx playwright test screens-look.spec -g U11`; otherwise the sheet stays among the test results | So that `npm run e2e` changes no document |
| Save of a dead colony | The page of the end once failed to open in a test: food was left, the queen laid an egg in the 3 s of dying, and the colony lived on, as it should. `game.dies()` now stops her laying | |
| Mouse in the E2E tests | Every spec plays the lock of the mouse (`game.mouse()`) or its refusal (`game.refuses()`); only the test of B-17 does not | Chrome sometimes gives a test window the real mouse. When it was lost again, the game went to the pause as it should, and two tests failed |
| Real mouse over the test window | `game.still()` keeps its movements from the page in the tests of pictures. Tests that move the mouse themselves do not use it: the page cannot tell the two apart | It could turn the view in a picture |
| B-17 | The test asks for the real focus again before each change; if another window does not take it, its own is put away (minimized). Only if it keeps the focus even then does the test skip itself | Every reload plays the focus anew, so `hasFocus()` stayed true |

**Measured** (2560×1440, 2026-12-24)
- U7, lowest contrast over white, black and forest: pages 4.7 (pause over white), read-out 5.6, names on the map 7.3; sign of the focus 5.3.
- U14: menu 12.6 and 12.3 ms; read-out 0.044 ms of script for each picture, 0.74% fewer pictures (112.3 against 113.1). U17: 60.0 behind the menu, 29.8 behind the pause, 206 in play.
- `?gpu`, before and after in turns, median: near the mound 11.4 and 11.4 → 11.3 and 11.5 ms; fight 12.2 to 12.6 → 12.1 to 12.4 ms. No difference.
- After look review 2, `?gpu` in turns against 7c18f26, other programs running, median: nursery 13.0 → 13.4 ms, room of the queen 13.3 → 13.5, menu 15.0 and 15.3 in both versions. The menu passed its 14 ms in the run before that. U17: 60.0 and 30.0. U14 anew on a quiet Mac, commit e2be050: the read-out costs 0.037 ms of script and no pictures (136.9 against 136.5). Menu, four rounds in turns with 52eb246 and 7c18f26: median 11.2 to 11.5 ms, the older ones 11.3 to 12.6. Two runs before that gave 14.0 to 15.8 ms with the same code; why is not known, so measure in rounds before believing one.
- Q15: [chapter-1.md](chapter-1.md) §12.

**Not met by a test:** U11 and Q16 ask for an independent reviewer. All their pictures are approved, see [look review 3](reviews/screens/look-r3.md); what is left is polish (B-22 in the roadmap).

**Pictures:** `docs/pictures/f-08-talk-fight-map.jpg`, `docs/pictures/f-08-screens.jpg`.

## Review log
| Phase | Round | Reviewer | Blockers / should / nits | Result | Link |
|---|---|---|---|---|---|
| spec | 1 | codex | 7 / 5 / 0 | blocked, all answered | [r1](reviews/screens/spec-r1.md) |
| spec | 2 | fresh subagent (Codex reached its limit) | 0 / 2 / 9 | pass, all worked in | [r2](reviews/screens/spec-r2.md) |
