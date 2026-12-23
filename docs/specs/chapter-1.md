# Ant simulator: chapter 1, "The Hungry Queen"

| Field | Value |
|---|---|
| Status | Draft for review |
| Workflow phase | spec-review (see ~/.claude/skills/feature) |
| Platform | Desktop Chrome with WebGPU, keyboard and mouse |
| Language | English |
| Builds on | [colony.md](colony.md) and [mvp-forager.md](mvp-forager.md); replaces steps 3 and 4 of colony.md. Characters and lines: [../story/chapter-1.md](../story/chapter-1.md) |

1 unit = 1 cm; 30 simulation ticks per second; times are rounded to whole ticks, half upwards. "Near" a thing means the distance between body centre and its centre.

## 1. Why

The game has a world, a nest and fights, but nothing that they lead to. The goal is now to **build the colony**; quests give the next step,
characters give the reason, and a boss ends the chapter. The chapter takes 20 to 30 minutes.

| Metric | Source (§9) | Target in the owner's play-test |
|---|---|---|
| Chapter finished | `chapterDone` | yes |
| Playing time to the end | `playS` when `chapterDone` turns true | 1200 to 2400 s |
| Longest time without a quest step or a birth | `longestGapS` | below 300 s |
| Side quests done | `sideDone` | at least 1 |
| Frame rate at 30 ants, and in the boss fight, 2560×1440, High | E2E benchmark Q15 | average ≥ 60 fps, 1% low ≥ 45 fps |

## 2. Scope

**In:** growth, one room to dig, dialogue, 4 main quests, 2 side quests, 5 characters, one companion, one boss, saving, a start screen with Continue and New colony.
**Not now:** racing (own mode, later), traders, more rooms, seasons, night, sound, voices, choices in dialogue, a second chapter.

## 3. Growth

- **Ants:** the colony has places for 60 nestmates. A new game starts with 12: 5 searching, 7 idle. The others are `unborn` and do not exist for any rule.
  This replaces the 40 of the forager spec. The player comes on top; "ants" on screen counts both.
- **An egg** costs 1 meat and 2 of fruit or seed, taken from the store at laying (of these two the kind there is more of; ties: fruit). The queen lays one every 15 s while the store can pay, a brood place is free,
  ants and brood together are below 60, and quest M1 is done. She never takes the last 2 units of the store.
- **Brood:** egg 30 s, larva 40 s, cocoon 30 s, then a new idle nestmate in the lowest `unborn` slot with full health. Brood needs no care in this chapter.
  Places: 4 in the nursery N, 6 more in D once it is dug (§4).
- **Safety net:** with fewer than 5 ants in all, no brood and no way to pay, the queen lays one free egg every 30 s. If the player dies while no nestmate lives but brood exists, the oldest brood hatches at once and becomes
  the player. Only without ants and brood the colony has died out (colony spec §7).
- **Seen in the nest:** the queen in Q, Tilly and the brood in N (later also D), 6 caretakers as in colony spec §4.5. Caretakers are not counted.

## 4. Digging

- Room D starts as today with half axes 1.4. Quest M2 widens it in 3 stages, after 4, 8 and 12 loads, to 1.9 × 1.4 × 1.9, 2.4 × 1.5 × 2.4 and 3.0 × 1.6 × 2.8 around the same centre.
  `Nest` gets `digStage` 0 to 3; `distance` follows it. All 4 stages of the wall mesh are built at load; the change shows one of them and throws crumbs.
  A body that the new wall would hold is impossible, since rooms only grow.
- **A load:** in D, within 0.9 of the wall and not carrying, holding `E` for 1.5 s gives a piece of `soil`. It is carried like food (speed × 0.7).
- **Dumping:** `Q` anywhere above ground at least 5 from the entrance counts the load; the crumb stays as decoration (the last 40). Dropped elsewhere it lies there and can be picked up again. Soil is never
  food: it cannot be stored or eaten, and nestmates leave it alone.
- **Help:** `R` inside the nest during M2 calls up to 4 idle nestmates to dig. Each takes 20 s per load, unseen on the way, and stops when 12 loads are reached. The wait of 15 s between calls stays. Above ground `R` is the alarm as before.
- Loads count at dumping, by player or helper. More than 12 are not possible: `E` gives no soil when dumped plus carried loads reach 12.

## 5. Talking and quests

- **Talk:** within 1.5 of a character, with nothing in the mandibles' way (no enemy as target), the prompt says "E to talk to Orsa". `E` opens the box, `E` shows the next line, the last `E` closes it. This comes before all other
  meanings of `E` except biting an enemy and finishing a started bite. The world does not stop. Moving more than 2.5 away or being hurt closes it; the lines start again at the next talk, and only the last line changes the quest.
- **Box:** name and one line, bottom centre, at most 90 characters, at least 20 px, contrast 4.5:1, text at once. Who has something new carries an amber mark above the head and on the mini map.
- **What a character says,** first that applies: `again` once after a death (only the character spoken to last) → the end of a quest whose goal is reached → the start of a quest that is open → `wait` of an active one → `idle`.
- **States of a quest:** `closed` → `open` → `active` → `ready` (goal reached) → `done`. No quest can fail. Goals count from the start of the quest unless said otherwise.
- **Read-out:** below the status line the tracked quest with its count, for example "Room to Grow: 7 / 12 loads". `Tab` tracks the next active one. New main quests are tracked by themselves. Its target is on the mini map as a star, as an arrow on the rim when far.

| Quest | Opens | Goal | Given / ended by | On `done` |
|---|---|---|---|---|
| M1 A Hungry Queen | at the start | 5 units delivered by anybody | Orsa / Orsa | Laying begins; 3 eggs at once, free |
| M2 Room to Grow | M1 done | 12 loads dumped | Tilly / Tilly | 6 more brood places |
| M3 Meat for the Young | M2 done | 20 ants at one moment, all counted | Tilly / Tilly | Helpers per alarm 6 → 8 |
| M4 Longshadow | M3 done | boss dead | Old Bark / Orsa (`m4.done.1` is said by Old Bark at the place of the fight) | Chapter end (§8) |
| S1 Nettle Is Missing | M1 done | Nettle is home | Old Bark / Old Bark | Nettle goes with the player (§6) |
| S2 The High View | M1 done | top of 3 marked blades | Old Bark / Old Bark | Mini map reaches 70 instead of 45 above ground |

- **S1:** Nettle lies at (41, 26), beside the stone at (34, 30), next to a tick of her own that crawls round her within 3 and does not leave. `s1.found.1` is said when the player is within 5. With that tick dead, talking frees her. She follows at up to
  3 units/s, 1.0 behind the player, waits when more than 10 away, and is home when within 4 of the entrance. She cannot die here. The tick is extra to the usual 6 and does not come back.
- **S2:** at the start of the quest 3 blades are chosen: the longest that `suits` allows, at least 40 from each other and without a tick, the nearest of each candidate set to (30, 20), (−30, 20), (0, −45). A blade counts when the
  player holds it above 85% of its length. No tick is placed on them while the quest is active.
- **Old Bark** stands at (2.6, 3.0) on the mound, Orsa at the centre of Q, Tilly at the centre of N. Characters cannot be hurt, except Nettle and Old Bark in §6 and §7 as stated there.

## 6. Nettle, the companion

- From S1 `done` on she follows 1.2 behind and beside the player, above and below ground, at up to 9.5 units/s; if she is more than 15 away or cannot get there for 3 s she reappears behind the player out of view.
- She fights the nearest enemy on the ground within 5 of the player: 6 on soft parts, 1 on armour, once per 0.8 s. Health 60, +2 per second in the nest.
- At 0 she says `nettle.down`, walks home without being a target, and is back beside the player 120 s later at 60. She never dies, is not one of the 60 and is no ant to take over.
- `G` tells her to wait where she is, and again to come.

## 7. Longshadow, the boss

- **Hollow** at (−62, 62), a shallow dip with silk and empty shells, radius of the fight 14. Body 2.2 long, legs reach 3.5. Health 400. It is there from the start; before M4 is active it sleeps, cannot be hurt and drives away: within 8 the ground drums
  and the text says "Something large is breathing". It does not attack while asleep.
- **March:** in M4, with at least 12 nestmates alive, talking to Old Bark calls 12 of them (idle first, then the nearest) and himself: state `marching`, they follow the player in a loose column at up to 7 units/s. Fewer: `m4.few`. The march ends when
  the boss is dead, the player dies, or after 240 s without a fight; then they go home as `lost`.
- **The fight** starts when the player comes within 10 of the hollow while marchers are within 15 of the player, or at once if the player goes there alone.

| State | What it does | Leaves to |
|---|---|---|
| stalking | Turns to the nearest of player, Nettle and marchers at 1.6 rad/s, walks at 4 units/s, stays within 14 of the hollow | lifting: target within 3.2 and within 40° of its front, at most every 2.5 s; held; leaping |
| lifting | Lifts the front legs for 0.9 s, does not turn | striking |
| striking | Hits everyone within 3.2 and 50° of its front once: player 30, Nettle 20, nestmates 10. Lasts 0.4 s | stalking |
| held | When 8 ants each hold a leg place (within 0.5, 8 places on a circle of 2.0; each ant takes the nearest free one), it cannot move for 6 s. The belly is open | shaking |
| shaking | 0.8 s: throws all holders 2.5 away, 5 damage each; no holding for 6 s | stalking |
| leaping | Only below 200 health, every 12 s: crouches 1.2 s with a dark circle on the ground at the player's place at that time, lands there: 40 within 2.0 | stalking |
| dead | Falls, legs curl; a source of 30 meat that does not refill | — |

- **Damage to it:** belly (within 60° of straight behind, or anywhere while held): bite of the player 8, held 20; nestmate 1, held 2. Elsewhere player 1, nestmate 0. Acid 12 anywhere; into the face (within 40° of the front) it breaks off `lifting` and gives 2 s in which it does not turn.
- Marchers go for leg places by themselves. `R` in the fight sends all marchers to the legs at once and shortens the pause between two holds from 6 s to 3 s, once per 15 s.
- **Losing:** when the player dies the fight ends, survivors go home, the boss is at full health again after 20 s without anyone within 20. `m4.lost` is said at the next talk. M4 stays active.
- Old Bark fights as a nestmate with 60 health and cannot die: at 0 he sits down until the fight is over.
- Its health shows as a bar with its name at the top centre while the fight is on.

## 8. End of the chapter

After `m4.done.3` a plain page over the running world: "Chapter 1 complete", playing time, ants, births, deaths, food brought in, ticks killed, side quests; **Keep playing** (focused) and **Start screen**. The game goes on without limits; the way north of the seeds is said to be open and nothing is there yet:
the page says "Chapter 2 is not made yet".

## 9. Start screen and saving

- **Start screen:** name of the game, **Continue** (only with a readable save; shows quest, ants and playing time), **New colony**, **Settings**, keys. New colony with a save present asks "This replaces your colony of 23 ants" → **Replace** / **Cancel**, Cancel focused.
- **Save:** key `ant.save`, `{ version: 1, data }`, one place. Written at every change of a quest state, at every birth and death, every 30 s, and on `visibilitychange` to hidden. Not written while the boss fight is on or the player is dying.
- **Contents:** seed, playing time, store units, nestmates alive (number), brood (kind of stage, time left), quest states and counts, `digStage` and loads, sources (units left), Nettle's state, helpers per alarm, map reach, energy, health, whether M1 paid its eggs, counters of §1 and of the record.
  Not saved: positions, scent, ticks, dropped pieces. What anybody carries is lost, except that a soil load is given back as "not yet dug".
- **Loading:** the player starts in G with saved energy and health (at least 20 health); a third of the nestmates searching, the rest idle; ticks are placed anew. The session is deterministic from there for seed, playing time and inputs.
- **Bad data:** fields out of range get their nearest allowed value; unreadable text or an unknown version is moved to `ant.save.broken` before anything is written, and the start screen says "The saved colony could not be read". A save that fails to write shows "Saving does not work in this browser" once.
- `ant.runs`, `ant.settings`, `ant.hints` and `ant.firstRun` stay as they are. `ant.chapter`: `{ version: 1, data: { chapterDone, playS, longestGapS, sideDone, births, deaths } }` holds the figures of §1. Nothing leaves the computer.
- A colony that has died out deletes the save after "The colony has died out" has been shown and `Enter` pressed.

## 10. Architecture

| Path | New or changed |
|---|---|
| `src/sim/brood.ts` | Queen, eggs, stages, places |
| `src/sim/nestmates.ts` | 60 places, `unborn`, `marching`, digging helpers |
| `src/sim/nest.ts`, `nest-mesh.ts` | `digStage` |
| `src/sim/dig.ts` | Loads, dumping, helpers |
| `src/sim/spider.ts` | The boss |
| `src/sim/companion.ts` | Nettle |
| `src/game/quests.ts`, `src/game/quest-data.ts` | States, goals, rewards; the table of §5 as data |
| `src/game/dialogue.ts`, `src/game/lines.ts` | What is said and when; lines of the story file |
| `src/game/save.ts` | §9 |
| `src/game/session.ts` | Order of a tick, quest events |
| `src/render/characters.ts`, `brood.ts`, `spider.ts`; `tools/blender/queen.py`, `spider.py`, `brood.py` | Models and movement |
| `src/ui/` | Dialogue box, quest line, start screen, chapter page, boss bar |

Order of a tick, new parts in bold: input → **talk** → alarm → movement → inside → bite and acid → ticks → **boss** → **companion** → food, **digging**, delivery, eating → health and energy → nestmates → **brood** → scent → death and takeover → **quests** → **save**.

## 11. Order of work

Each slice is tested, committed and playable.

0. **Speed:** find what costs the forest its frame rate; aim for ≥ 60 fps on High at 2560×1440. If that is impossible without a visible loss, the owner decides with both pictures at hand.
1. **The nest lives:** queen, Tilly, brood, caretakers, growth. *Pictures for the owner.*
2. **Saving** and the start screen in plain form.
3. **Talking and quests:** Old Bark, M1, S2.
4. **Digging:** M2.
5. **M3 and Nettle:** S1. *The owner plays up to here.*
6. **Longshadow:** M4 and the chapter page. *Pictures for the owner before it is finished.*
7. Designed screens, E2E tests, code review, play-test.

## 12. Test plan

| Id | Criterion | Test |
|---|---|---|
| Q1 | Growth: cost, order of kinds, last 2 units, places, stages, 60 limit, free eggs, last brood becomes the player (§3) | unit `brood.test.ts`, `session.test.ts` |
| Q2 | Digging: stages, distance, loads, dumping by place, helpers, never more than 12, soil is no food (§4) | unit `dig.test.ts`, `nest.test.ts` |
| Q3 | An ant can walk through D in every stage; soil to other parts ≥ 0.8 | unit `airworld.test.ts` |
| Q4 | Talking: distance, order of `E`, next, closing by distance and hurt, only the last line counts (§5) | unit `dialogue.test.ts` |
| Q5 | Choice of lines by priority; every quest and character has all its lines; none over 90 characters; ids and texts equal the story file | unit `lines.test.ts` |
| Q6 | Quest states, goals, openings, rewards, tracking (§5) | unit `quests.test.ts` |
| Q7 | S1 and S2: places free of obstacles, the extra tick, following, three blades for seeds 1 to 20 | unit `quests.test.ts` |
| Q8 | Nettle: following, fighting, down and back, wait, never counted or taken over (§6) | unit `companion.test.ts` |
| Q9 | Boss: every row of the table, damage by side and state, holding, acid in the face, leap, losing, asleep before M4, march with 11 and 12 (§7) | unit `spider.test.ts` |
| Q10 | A scripted player with 12 marchers wins in 60 to 240 s for seeds 1 to 10; alone it does not win within 300 s | unit `spider.long.test.ts` |
| Q11 | Save and load give the same colony; every rule of §9 for bad, old and blocked data; no save during a fight; replacing | unit `save.test.ts` |
| Q12 | A scripted player finishes the chapter in 1200 to 2400 simulated seconds for seeds 1 to 3; same inputs, same state | unit `chapter.long.test.ts` |
| Q13 | Real keys: new colony → talk to Orsa → deliver 5 → eggs are seen → reload → Continue shows the same colony | E2E `chapter.spec.ts` |
| Q14 | Real keys with test hooks: dig one load, dump it; free Nettle; fight won; chapter page; keep playing; replace dialog by keyboard | E2E `chapter.spec.ts` |
| Q15 | Frame rate of §1 at 30 ants outside and in the nest, and in the fight with 12 marchers | E2E `chapter-perf.spec.ts` |
| Q16 | Fixed views match approved pictures: Orsa, Tilly with brood, Old Bark, Nettle, D before and after, the boss lifting and held, dialogue, start screen, chapter page | E2E `chapter-visual.spec.ts` |

Coverage at least 90% of lines and branches per file in `src/sim` and `src/game`. New E2E tests run twice.

## 13. Owner decisions (2026-12-23)

1. Building the colony is the main goal; quests, side quests, characters and bosses serve it. Racing is a separate mode, later.
2. Characters speak in short text.
3. First chapter: growth, 3 main quests before the boss, 2 side quests, the spider as boss.

## Review log

| Phase | Round | Reviewer | Blockers / should / nits | Result | Link |
|---|---|---|---|---|---|
