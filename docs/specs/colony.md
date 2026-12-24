# Ant simulator: "Colony"

| Field | Value |
|---|---|
| Status | Spec passed review; direction, order of work and death rule approved by the owner, 2026-12-23 |
| Workflow phase | implementation, step 1 (see ~/.claude/skills/feature) |
| Platform | Desktop Chrome with WebGPU, keyboard and mouse |
| Language | English |
| Builds on | [mvp-forager.md](mvp-forager.md); its rules stay in force except where this file changes them |

## 1. Why

The forager game shows a believable world but offers little to do in it. This expansion adds danger, a home worth
returning to, and growth: go out → gather → fight or avoid enemies → carry it home underground → the colony grows → go further.

| Metric | Source | Target |
|---|---|---|
| First delivery into the underground store | `firstPlayerDeliveryS` | within 240 s |
| Ticks killed in a session of at least 600 s (from step 2) | `ticksKilled`, `ticksKilledWithHelp` | at least 2, at least 1 with help |
| Player deaths in the first 600 s | `deathsFirst600S` | 0 to 3 |
| Frame rate in the store, the queen's room, and a fight with 6 nestmates, 2560×1440, High | E2E benchmark C14, not the record | average ≥ 60 fps, 1% low ≥ 45 fps |

## 2. Steps

Each step is playable, tested and committed before the next begins. **Steps 1 and 2 are specified here in full.** Steps 3
and 4 are fixed in direction only; each gets its details in this file, and its review, before its code.

1. **Underground nest:** §3, §4, health and starvation (§5.1), death and takeover (§7), record (§9), and the E2E set-up:
   Playwright config, `npm run e2e`, hooks behind `VITE_E2E=1`.
2. **Fighting:** §5.2 to §5.6; the tick.
   **Replaced by [chapter-1.md](chapter-1.md)** from here on (owner, 2026-12-23):
3. **Resources and growth:** sugar, protein and building material; new ants; digging rooms.
4. **More enemies:** ambush spider, thieving rival ants, ground beetle as a boss.

Menus, the designed HUD and sound follow after step 2. Until then the plain text read-out carries every message named here,
and there is no pause: a hidden tab stops the clock, as the backlog rule already does.

**Replaced criteria of the forager spec:** A1 (win, dusk and exhaustion), A12 and A19 are replaced by C3, C8 and C12; the
zone refill in A2 and delivery in the surface zone by the player in A3 by C3; A10 by C12. A11, A13, A14 and A18 (pause, failure
screens, settings, sound) are **deferred** to the step for menus and sound and are not part of the gates of steps 1 and 2.
Everything else stays in force.

## 3. The session replaces the run

- **No dusk deadline and no store target.** A session goes on until the page is closed or no ant is left (§7). Daylight runs
  down over 600 s as before, then stays at dusk; night and morning come with step 3.
- Durations in this file are rounded to whole ticks of 1/30 s, half upwards.
- **Food has a kind:** F1 `fruit`, F2 `seed`, F3 `meat`. Player, nestmates and dropped pieces carry the kind with them.
  At most 40 dropped pieces lie around; one more removes the oldest. Where they fall and who fetches them: [chapter-1.md](chapter-1.md) §3.1.
- **Store:** counts per kind, starting with 2 fruit, 2 seed, 1 meat. Eating takes the kind with the highest count (ties: fruit,
  seed, meat).
- **Eating:** pressing `E` inside the nest, within 2.5 of the centre of room S, not carrying: 1 unit becomes +50 energy
  (at most 100), one unit per press of `E`, only while energy is 75 or less. Above that the read-out says "Not hungry". With an empty store the read-out says "The store is empty".
  The free refill in the delivery zone is removed.
- **Refill:** a source among F1 to F3 is full again 120 s after it became empty, or later at the first moment when the player is
  more than 40 away from it.

## 4. Step 1: the underground nest

### 4.1 Layout
- One fixed, hand-made labyrinth below the mound, in the same coordinates as the world above: no separate level, no loading.
- **Datum:** `y0` is the mean soil height at 16 even points on the circle of radius 1.2 round the origin. All y below are
  relative to `y0`. The shaft term in the terrain's height function is removed; the mound stays.
- **Volume:** the union of ellipsoids (rooms) and tubes (tunnels) as one distance function `nestDistance(p)`, negative inside.
  A tube follows a quadratic curve whose middle control point is the middle of its ends moved by the listed bow. Its radius is
  0.8 at every end and 0.65 in the middle. Relief of at most 0.05 is added for walls that are not smooth.

| Node | Kind | Position | Half axes |
|---|---|---|---|
| E | entrance, top end of the first tube | 0, +1.5, 0 | — |
| J1 | junction | 1, −5, 1 | 1.2 |
| G | guard room | 5, −6, −2 | 2.4 × 1.3 × 2 |
| J2 | junction | −4, −9, 3 | 1.2 |
| S | food store | −10, −11, −2 | 4 × 1.8 × 3.2 |
| J3 | junction | 3, −13, 6 | 1.2 |
| N | nursery | 10, −14, 9 | 3.6 × 1.6 × 3 |
| Q | queen's room | −2, −20, 11 | 4 × 2.2 × 3.6 |
| D | dead end, half dug | 12, −10, −9 | 1.4 |

| Tunnel | Bow (x, y, z) | Tunnel | Bow |
|---|---|---|---|
| E–J1 | 0.6, 0, −0.4 | J3–N | 0, −0.8, −1.5 |
| J1–G | 0, −0.5, −0.8 | J3–Q | 2, 0, 1 |
| J1–J2 | −0.5, 0.8, 1.5 | G–D | 1.5, 0, 0 |
| J2–S | 0, −0.8, 1.5 | S–Q | −3, −1, 1 |
| J2–J3 | 0, −1, 2 | | |

- Parts that share no node are at least 0.8 of soil apart, and apart from E–J1 every part is at least 2 below the soil.
- All inner surfaces can be walked on, with the movement rules of the forager spec §4.1.
- **The player** delivers only in room S. The surface zone of radius 4 stays for nestmates only.

### 4.2 Going in and out
- **One world, one rule:** a point is air if it is above the (softened) soil or inside the nest volume. The air's distance is
  `max(y − soil, −nestDistance)`. The ant's probes march through this function, so mound, entrance and tunnel are one surface;
  its gradient is the normal. Solid scans (stones, branch) are searched as before. The barrier round the entrance is removed.
- **Lost ants:** a falling ant returns to its last hold after 2 s, outside the area, or when it is more than 0.3 deep in
  something that is not air. This replaces "1 unit below the terrain".
- **Inside** is a state: it becomes true when the body centre is 0.7 or more below the soil surface at its place, false at
  0.5 or less, and keeps its value between. It is worked out afresh, with 0.6 as the limit, when an ant is placed.
- The camera uses the same world and therefore stays inside the tunnel.

### 4.3 Food store
- Carrying a piece within 2.5 of the centre of S delivers it at once. Nestmates' deliveries add to the same store.
- The pile shows min(60, units) pieces: first in, first shown; when units are eaten, the newest of that kind goes first.

### 4.4 Light and finding the way
- Below ground there is no sunlight except a shaft from the entrance that fades out within 6 of it.
- The player sees by a dim warm light around the head, reach 4, brightest within 1.5. Exposure moves to its new value over 1.5 s
  when `inside` changes.
- **Since 2026-12-25 [nest-way.md](nest-way.md) counts where it differs:** the line shows without `F`, the ant follows it while `W` is held, `B` chooses another goal, and the words under the map name the place. `F` adds the signs, the grey picture and the full strength of the line.
- **Scent signs:** while `F` is held, the walls within 2 of a tunnel's mouth at a junction carry the sign of what lies that way:

| Leads to | Colour | Pattern |
|---|---|---|
| store | amber | dots |
| nursery | white | rings |
| queen | violet | waves |
| exit | green | arrows |

  A mouth carries the sign of each of these four whose shortest way from this junction begins with it.
- `F` also shows a line along the shortest way through the tunnels: to S when carrying, otherwise to E. Length is measured
  along the curves; between equal ways the one whose next node comes first in the table of §4.1 wins. Inside a room the line
  starts at the point of the graph nearest to the ant.

- **As built (2026-12-24, B-03):** `game/signs.ts` says which signs are near and where the line runs, `render/guide.ts` draws them as scent on the walls. The signs stand at the mouths of rooms as well as at junctions, and are seen only by whoever stands before the mouth.
  The line leads to the goal of the star (chapter-1 §5), not always to S or E, and runs where an ant would walk: along floors and up walls. Without a star it falls back to S when carrying, otherwise E. While `F` is held a line of text explains the signs.
- **Mini map** (asked for by the owner, 2026-12-23): always on screen in the top right corner, in both views. It turns with the
  player: up is where the player looks, and on a ceiling left and right are swapped so that they match the screen. While looking
  straight up or down a wall it keeps still. The player is in the middle. A dotted line and the words under the map give the way
  and its length.
  - Above ground (45 to the rim): nest, food sources (a ring when empty), nestmates that are out, stones, branch, edge of the
    area. The nest and sources beyond the rim become arrows on it. The way leads to the nest.
  - Inside (17 to the rim): tunnels, darker when deeper, and the named rooms with ▲ or ▼ when they are more than 2.5 higher or
    lower. The way leads to S when carrying, or when hungry and there is food; otherwise to E.

### 4.5 Who lives there
- The queen (three times an ant's size, still but for antennae and breathing) in Q; about 40 eggs, larvae and cocoons in N; 8
  **caretakers** that walk between random rooms along the tunnels at 3 units/s and stand 2 to 5 s in each.
- All of these are scenery: not among the 40 ants of the colony, never counted, chosen for takeover, called by an alarm or
  able to help. They do not collide; they walk on the side of the tunnel away from the player.

### 4.6 Look
- Packed soil with roots, small stones and pressed pine needles, from the CC0 scans already in the project. No new downloads
  in step 1. The outside world is not drawn while the player is inside and more than 6 from the entrance, and the nest is
  not drawn while the player is more than 12 from the entrance above ground.

## 5. Health and fighting

### 5.1 Health (step 1)
- 0 to 100, starting at 100. Inside the nest +2 per second, unless energy is 0. No other healing. Falls cost nothing.
- With energy at 0 the ant loses 2 per second until it eats or dies.
- After a **hit** (a tick's bite on an ant, not damage per second) the ant takes no further hit from the same enemy for 0.8 s.

### 5.2 Bite (step 2)
- **Target:** the enemy whose centre is nearest to the head point (body centre + 0.4 × heading), within 1.0, within 60° of the
  heading, with a free line through the world of §4.2. Ties: lowest id. An attached tick is never a target.
- `E` pressed or held with a target starts a bite. 8 ticks (0.27 s) later the target is chosen again by the same rule and takes the
  damage; without one the bite misses. The next bite can start 14 ticks (0.47 s) after the start. Releasing `E` does not stop a started
  bite; death and starting to carry do. Biting does not stop walking.
- Damage: 8 on soft parts, 1 on armour (§5.5). An ant that carries something cannot bite; the read-out says "Q to drop, then bite".

### 5.3 Acid (step 2)
- **Pressing** the right mouse button, or `X`, sprays once; holding does nothing more. At least 0.5 s lie between sprays.
- Hits every enemy whose centre is within 4 of the head point, within 12° of the view direction, with a free line. 12 damage
  regardless of armour.
- Tank: 3, full at the start. While it is not full a timer runs, at speed 1 outside and 6 inside the nest; every 12 s of timer
  add one spray and restart it.

### 5.4 Alarm (step 2)
- `R`, only above ground, once per 15 s. The **alarm point** is the player's position on the ground at that moment. A new alarm replaces the
  old one: ants still helping go to `lost` first and can be called again by the rule below, so there are never more than 6.
- **Called:** nestmates in searching, following, lost or returning, not carrying, within 25 of the point, nearest first
  (ties: lowest index), up to 6. If these are fewer than 3, idle ants by index come out at the edge of the delivery zone until 3 are called.
- State `helping`: runs to the target at 6 units/s with the usual steering round obstacles. The target is the living enemy on the
  ground nearest to the ant among those within 6 of the alarm point (ties: lowest id); without one it is the alarm point,
  where it stops at 1.0.
- Within 0.6 of its target it stops and bites once per 1.0 s, 4 on soft parts, 1 on armour.
- Ends for each ant 20 s after the alarm, or once it has stood at the point for 3 s without a target. Then `lost`.
- **Nestmates' health:** 20, no healing. At 0 the ant is dead, drops what it carries and is not drawn after 20 s.

### 5.5 The tick (step 2)
- 0.45 long, eight legs, flat, dark red-brown. Centre 0.1 above what it sits on. Health 40.
- **Armour** by the direction from the tick's centre to the attacker's head point, in the tick's own frame: *rear* if it is within
  50° of straight behind (measured in its own ground plane), soft; everything else armour. A flipped tick is soft all round.
- **Blade catalogue:** the grass of the whole area is worked out once at load, cell by cell in rows, each blade with the id
  `cell x, cell z, number`. Candidates are blades at least 9 long whose root is more than 20 from the origin and at most 90 in x and z.
- **Places:** the session's random numbers shuffle the candidates; the first 6 that are more than 20 from each other get a tick.
  180 s after a death the first candidate in a new shuffle that is more than 20 from every other tick and more than 30 from the
  player gets a new one; if there is none, it is tried again every 5 s.

| State | Behaviour | Leaves to (first that applies) |
|---|---|---|
| waiting | Sits at 85% of its blade's length, head down | dropping: hurt, or the player on the ground within 1.2 seen from above, or on the same blade within 2.5 |
| dropping | Falls straight down (981 units/s²) | attached: within 0.6 of the player and nobody attached yet; crawling: at the ground |
| attached | On the player's back. 3 damage per second; speed × 0.75; cannot be hurt | flipped, 0.8 behind the player on the ground below: **shaken off** (below); crawling, at the player's place: player dead or within 6 of the entrance |
| crawling | Within 8 of the player: straight to a point 0.3 behind them at 1.6 units/s round obstacles, ground only. Otherwise back to the root of its own blade | flipped: third armour bite within 3 s, or acid; attached: within 0.4 of the player's centre, more than 60° away from the player's heading, player on the ground, nobody attached; climbing: at the root of its blade |
| climbing | Goes up its own blade at 1.6 units/s | dropping: hurt, or either player distance of `waiting`; waiting: at 85% |
| flipped | Lies on its back for 4 s | crawling |
| dead | Curls up, lies on the ground as a source of 3 meat that does not refill | gone after 120 s or when empty |

- Reaching 0 health comes before every other change. Death on a blade or in the air ends in a fall to the ground.
- **Shaken off:** the player sprints without a break for 1.5 s; or lands after letting go of a blade; or a nestmate has been within
  1.0 for 1 s without a break.
- Only one tick can be attached; others keep crawling round the player.
- **Keeps away:** a crawling tick does not enter the circle of 6 round the entrance; it stops at its edge. One that finds itself inside
  (after letting go there) first walks straight outwards until it is out, and does not attach on the way.
- A crawling tick with a helping ant within 0.6 bites it once per 2 s for 5, and follows the player meanwhile. Other nestmates are left alone. A helper at 0 health is bitten no more and shakes nothing off.
- **A death counts** (`ticksKilled`, with help) in the tick in which it happens, also when a helper bites after the ticks have moved.

### 5.6 What the player is told (step 2, plain text for now)
- Always: health, energy, store, ants alive, and sprays from step 2 on.
- **State message** while attached, every time: "A tick is on you. Sprint to shake it off".
- **Hint** `tick`, once ever, stored with the other hints in `ant.hints`: "Ticks are armoured. Spray acid (right mouse button) to turn
  one over. R calls for help". It appears when a tick is first within 6 and is done when a tick dies or after 20 s on screen.
  It does not wait its turn behind the first-run hints: it covers them while it shows. The state message covers both.
- The edge of the picture is dark red while a tick is attached and while the player dies, with a slow pulse; with reduced motion it
  is still. The camera never shakes. (As built: a tick takes 3 per second, so the planned "1 health within 0.3 s" never came true.)
- **As built, added after the first play-through:** "You smell a tick in the grass above you" within 5 of a waiting tick, which is hard
  to see against the sky; red crosses for ticks on the mini map; the target's health in the prompt; a word for every blow ("Hit!",
  "Armour. Get behind it or use acid"); a small aiming dot in first person. A tick killed on its back stays on its back. Blades whose
  root stands in an obstacle carry no ticks.

## 6. Keys

| Key | Meaning |
|---|---|
| `E` | the first that is possible: bite an enemy, pick up, bite food, eat at the store. A started bite at an enemy runs to its end (§5.2). A bite at food is cancelled by moving, releasing `E`, or an enemy becoming a target |
| right mouse button, `X` | acid (step 2). The browser's menu does not open on the picture |
| `R` | alarm (step 2) |
| `C`, `Q`, `F`, `V`, Space, Shift, WASD | as before |

## 7. Death (step 1)

- The moment damage or starvation brings health to 0, death is certain: no healing or eating later in the same tick undoes it.
- At 0 health the player is **dying** for 2.5 s: it drops what it carries, lets go of grass, starts no action and ignores input;
  a started bite is cancelled, an attached tick drops off. This begins with the blow itself: hands, scent and call for help rest already in the rest of that tick.
  Everything else goes on: nestmates, enemies, an alarm, daylight.
- Then **takeover**: the player becomes an ant in the centre of G with 100 health, 100 energy, 3 sprays, no immunity. The acid key is watched all the time: held since before, it sprays only when pressed again; let go meanwhile, its first press counts.
- It uses up one of the 40: the lowest-index idle ant; else the lowest-index resting; else the living one nearest to the
  origin (ties: lowest index), whose carried piece drops where it was. That ant no longer exists.
- If none is left, the session ends at the end of those 2.5 s: "The colony has died out", with time, units brought in and ticks killed,
  and "Press Enter to start again".

## 8. Architecture

| Path | New or changed |
|---|---|
| `src/sim/nest.ts` | Graph, `nestDistance`, routes and signs, the inside state |
| `src/sim/airworld.ts` | The world of §4.2 as rays through a distance function; `surface.ts` adds the solid scans to it |
| `src/sim/locomotion.ts` | `World` gets `depth(p)`, how deep a point is in something solid, for the lost-ant rule |
| `src/sim/health.ts`, `combat.ts`, `tick.ts`, `store.ts` | Health; bite, acid, alarm; the tick; typed store |
| `src/sim/food.ts`, `nestmates.ts` | Kinds instead of booleans; `helping`, health and death of nestmates |
| `src/game/session.ts` | Replaces `run.ts`: order of a tick, death, takeover, refill |
| `src/render/nest.ts` | Mesh from the same distance function (surface nets at load, at most 400k triangles). Only the part below the softened soil surface is meshed, so nothing stands above the entrance; its rim meets the cut in the terrain. Lights, rooms, signs |
| `src/render/terrain.ts` | No shaft; pixels inside the entrance (nest volume at the soil surface) are left out |
| `src/render/tick.ts`, `tools/blender/tick.py` | The tick's model and its movement |
| `e2e/`, `playwright.config.ts` | Browser tests |

- Order within a simulation tick: input → alarm → player movement → inside state → bite and acid → enemies → food, delivery, eating →
  health and energy → nestmates → scent → death and takeover. Deterministic for a seed and inputs.

## 9. Record

- The stored envelope and its version stay as they are; `ant.settings`, `ant.hints` and `ant.firstRun` are untouched. Records in
  `ant.runs` and `ant.firstRun` get optional fields, null when missing: `ticksKilled`, `ticksKilledWithHelp`, `deaths`,
  `deathsFirst600S`. `result` may also be `ended`. Old records keep `won`, `lost` and their reasons.
- "With help": a nestmate dealt damage to that tick at any time.
- `play.ts` writes the records: `ant.firstRun` when the first session starts, at the first delivery and at its end; `ant.runs`
  when a session ends. Closing the page adds nothing, as before.
- `FrameStats` keeps a histogram (0.25 ms classes up to 250 ms) instead of a growing list; `low1Fps` may be off by half a class.

## 10. Test plan

| Id | Step | Criterion | Test |
|---|---|---|---|
| C1 | 1 | Distances and radii of §4.1, no mesh above the soil and no gap at the entrance rim (0.1), soil between parts, depth below the soil; every room reachable; shortest ways, ties, signs; inside state at 0.5, 0.6, 0.7 | unit `nest.test.ts` |
| C2 | 1 | An ant walks from the mound to S, Q, N, G, D and back out without falling or leaving the air; a fall in a room lands; lost ants return (§4.2) | unit `airworld.test.ts` |
| C3 | 1 | Kinds kept through bite, drop, pick-up, death; 40-piece limit; delivery only in S; store order; eating, full, empty; refill at 120 s and by distance; no end at 600 s or at 30 units (§3, §4.3) | unit `session.test.ts`, `store.test.ts` |
| C4 | 1 | Health, starvation, healing and its stop, immunity (§5.1) | unit `health.test.ts` |
| C5 | 2 | Bite: target choice, cover, moving target, release, death, carrying, tick counts. Acid: press only, spacing, cone, cover, armour, tank inside and outside (§5.2, §5.3) | unit `combat.test.ts` |
| C6 | 2 | Alarm: choice, limits, idle ants, underground, repeat, reach, targets, end, deaths (§5.4) | unit `alarm.test.ts` |
| C7 | 2 | Every row and priority of the tick's table, armour at all angles, one attached, keeping away, places and replacement for seeds 1–20 and without candidates (§5.5) | unit `tick.test.ts` |
| C8 | 1 | Lethal damage on the tick of eating or entering the nest, dying, takeover order and ties, carried pieces, end of the colony, start again (§7) | unit `session.test.ts` |
| C9 | 1, 2 | Order of `E` (§6) | unit `session.test.ts` |
| C10 | 1, 2 | Same seed and inputs, same state after 18,000 ticks | unit `determinism.long.test.ts` |
| C11 | 1 | Old and new records mixed, settings and hints unchanged, failed writes; histogram against exact values (§9) | unit `storage.test.ts`, `fps.test.ts` |
| C12 | 1 | Real keys: fetch berry → go in → store shows 6; signs and line on `F`; record written at the end | E2E `nest.spec.ts` |
| C13 | 2 | Real keys: fight a tick with bite, acid and alarm; die; go on as another ant; hint once, message every time; darkening, also with reduced motion | E2E `fight.spec.ts` |
| C14 | 1, 2 | Frame rates of §1; 30 simulated minutes without growing memory (±10%) | E2E `perf.spec.ts` |
| C15 | 1, 2 | Fixed views match approved images: entrance from outside and inside, tunnel, store with 5 and 80 units (60 shown), queen, nursery, signs, tick on a blade, crawling, flipped | E2E `visual.spec.ts` |
| C16 | 1 | Exposure settles within 1.5 s; caretakers keep moving and are not counted; far from the entrance the other side is not drawn, near it both are | E2E `nest.spec.ts` |
| C17 | 1 | Mini map: directions, ceiling, still in a shaft, rim, levels, choice and length of the way (§4.4) | unit `minimap.test.ts`; seen in both views, above and below ground |

**Benchmark for C14:** seed 1, High, 2560×1440, first person, scripted through the test hooks. Three scenes, each 5 s of warm-up and 20 s
of measuring, in which the view turns once round at a constant rate: (a) centre of S with 80 units in the store; (b) centre of Q;
(c) from step 2: on the ground at (30, −36), one crawling tick with unlimited health 2 away and 6 helping ants, whose health and time the hooks keep full. The targets hold for
each scene. The memory test runs at 20 times normal speed for 90 s.

New E2E tests are run twice.

## 11. Design gate

Before their code is finished, the owner sees pictures from the real renderer of: the entrance, a tunnel, the store, the
queen's room, scent signs, the tick waiting, attached and flipped.

## 12. Owner decisions (2026-12-23)

1. The nest comes first, then fighting with the tick, then resources and growth, then more enemies.
2. The player goes on as another ant after death.
3. Grass can be climbed (built; forager spec §4.1).
4. Menus and sound come after step 2.

## Review log

| Phase | Round | Reviewer | Blockers / should / nits | Result | Link |
|---|---|---|---|---|---|
| spec | 1 | codex | 17 / 4 / 0 | blocked, all answered | [r1](reviews/colony/spec-r1.md) |
| spec | 2 | codex | 2 / 5 / 0 | blocked, all answered | [r2](reviews/colony/spec-r2.md) |
| spec | 3 | codex | 0 / 1 / 0 | pass; S27 (benchmark keeps its helpers) fixed in §10; owner approved the plan in advance 2026-12-23 | — |
