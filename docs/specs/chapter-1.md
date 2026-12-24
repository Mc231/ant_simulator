# Ant simulator: chapter 1, "The Hungry Queen"

| Field | Value |
|---|---|
| Status | Approved by the owner (2026-12-23). Reviewed three times; the answers to round 3 are not reviewed again |
| Workflow phase | beta: all is built, the owner's play-test is still to come (see ~/.claude/skills/feature) |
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
| Playing time to the end | `playS`, frozen when the chapter ends | 1200 to 1800 s |
| Longest time without progress | `longestGapS` (§9.3) | below 300 s |
| Side quests done | `sideDone` | at least 1 |
| Frame rate at 30 ants, and in the boss fight, 2560×1440, High | E2E benchmark Q15 | average ≥ 60 fps, 1% low ≥ 45 fps |

## 2. Scope

**In:** growth, one room to dig, dialogue, 4 main quests, 2 side quests, 5 characters, one companion, one boss, saving, a start screen with Continue and New colony.
**Not now:** racing (own mode, later), traders, more rooms, seasons, night, sound, voices, choices in dialogue, a second chapter.

## 3. Growth

- **Ants:** the colony has places for 60 nestmates. A new game starts with 12: 5 searching, 7 idle. The others are `unborn` and do not exist for any rule.
  A dead nestmate's place becomes `unborn` again when its body disappears after 20 s; the place of an ant that the player takes over, at once. So births never run out of places.
  This replaces the 40 of the forager spec. The player comes on top; "ants" on screen counts both.
- **An egg** costs 1 meat and 2 of fruit or seed, taken from the store at laying (of these two the kind there is more of; ties: fruit). The queen lays one every 15 s while the store can pay, a brood place is free,
  ants and brood together are below 60, and quest M1 is done. She never takes the last 2 units of the store.
- **Brood:** egg 60 s, larva 120 s, cocoon 60 s (30, 40 and 30 until 2026-12-24, [decision 11](../decisions.md)), then a new idle nestmate in the lowest `unborn` slot with full health; if a body still blocks the last one, it waits. Brood needs no care in this chapter.
  Places: 4 in the nursery N, 6 more in D from the moment M2 is `done` (§5), not before.
- **Safety net:** with fewer than 5 ants in all, no brood and no way to pay, the queen lays one free egg every 30 s. If the player dies while no nestmate lives but brood exists, the oldest brood hatches at once and becomes
  the player. Only without ants and brood the colony has died out (colony spec §7).
- **Seen in the nest:** the queen in Q, Tilly and the brood in N (later also D), 6 caretakers as in colony spec §4.5. Caretakers are not counted.

**As built (rules, slice 1):**
- "Ants" in both limits (60, fewer than 5) includes the player while it lives. The two pieces of fruit and seed are chosen one after the other, so 1 fruit and 1 seed also pay.
- 15 s is the least time between two paid eggs; if she could not pay or had no place, she lays as soon as she can. The time starts when laying is switched on.
- The safety net also works before M1 is done; its 30 s start again whenever it is not needed. Free eggs too need a place and keep the limit of 60.
- The last brood that becomes the player gives the events `born` and `takeover`. The place taken over is free at once; the player's old body lies there for the 2.5 s of dying, as before.
- Until quests exist the queen lays from the start (`SessionOptions.laying`). M1 will set `brood.laying` and call `layFree(3)`, M2 will set `brood.second`.
- Caretakers go round the middle of rooms on a ring and stand at least 1.2 from brood places. In a tunnel they keep to one side of the floor, and opposite the player when that one is near.

**As built (picture, slice 1):**
- Orsa looks at the tunnel that the shortest way from the entrance comes through, Tilly at the four brood places of N. Stones, needles and roots keep clear of both, of all 10 places, and larger ones also of the way round them.
- Orsa's room has a faint warm light of its own, above and behind her, so that her outline shows from the mouth of the tunnel. N has none: Tilly and the pale brood show in the light round the player's head.
- When Orsa lays she leans forward, lifts her gaster and a wave runs down it (2.2 s). The eggs grow in at their place in N. Tilly carries an egg of her own, which is only part of the picture and is not counted.
- Read-out: "Young 2" after the ants in the status line, and "A new ant is born" for 3 s.

**As built (Orsa's body, slice 2):** `sim/queen.ts` holds where she looks and her capsule; `Session` gives it to the body (`Body.avoid`), `Locomotion` slides along it. Whoever is inside comes out at up to 1.5 units/s and never gets deeper. The ring of the caretakers in Q is wider (0.73 of the room instead of 0.65).

### 3.1 Loose food

Added 2026-12-24 ([decision 11](../decisions.md)). Replaces "`Q` drops the piece where the ant stands" (forager spec §4.4) and "at the ground below the ant" for ants that die or are taken over.

- **Before this** a dropped piece hung where the middle of the ant had been: in the air on a blade of grass, on the wall of a tunnel, on top of the branch. Nestmates never took one. On the beetle `E` took the piece just dropped instead of biting off the next.
- **Where it comes to rest** is worked out at once; the flight is only shown. Above ground: straight below, if that place is free. A place is free when it is in no obstacle, can be reached on foot, is at least 5 of walking from the nest (so outside the delivery zone and the entrance),
  at least 1.2 from an obstacle, at least 1 from the edge of the area, and at least 0.4 from every other loose piece. Otherwise the piece rolls to the nearest free place; one from which the straight way to the nest is closed within the first 20 counts as 4 farther, so that pieces from the branch all lie on its home side.
- **In the nest** it falls to the floor below, up to 2 aside if a piece lies there. In the entrance tunnel it falls down to the first junction.
- **The flight** is a low arc of 0.2 s and 0.07 s more per cm, at most 1 s. The player can take the piece at any moment, nestmates once it has landed.
- **Nestmates notice** a landed piece above ground within 4, in a straight line without obstacles, while searching, following or lost. The nearest that no other nestmate is after is theirs: state `fetching`, straight there at speed 4, taken within 0.5, then `returning` with food and scent as from a source.
  If the piece is gone they follow the trail again; after 6 s without reaching it they go home. They do not climb and do not look for far pieces: the player's trail leads them there. An alarm calls them away as others.
- **Scent from above:** on the branch and on stones, and within 1.2 beside them, the player's scent used to land in cells that no nestmate can enter, so trails from the beetle were followed only by luck. It now runs down to the ground at their foot and goes along there without a gap, on the side on which it began (on the beetle: the side of the food).
  If the player climbs down more than 7 from it, on the other side, the trail begins anew there.
- **How many, how long:** 40 at most, one more removes the oldest (as before). They do not spoil. The player can pick each one up again with `E` within 1.5.
- **Saved** as `loose` (§9.2). What an ant carries at that moment lies nowhere and does not count for the 40: it is saved apart (`carried`, `load`), and whoever carried it goes on carrying it after loading. So no save ever loses food (until 2026-12-24 it was added to the loose pieces and could push out the oldest).
- **Whose delivery:** of whoever brings it home. A piece thrown down by the player and fetched by a nestmate counts for the nestmates; every delivery counts for M1.

**As built and measured (2026-12-24):** `sim/rest.ts` (where a piece lies), `sim/trail.ts` (where scent lands), `Food.drop` and `flying`, state `fetching` in `sim/nestmates.ts`, `render/loose.ts`. Loose pieces above ground are dots on the mini map.
- From the beetle, 6 pieces are thrown down in about 8 s with today's controls (hold `E` for 1 s, `Q`, again). One trail then brings all 6 home, the last about 55 s after the player reached the nest.
- **Not covered:** if the player climbs down the side of the branch that is turned away from the nest and goes home there, nestmates do not find the pieces on the other side.
- Growth by simulation: real layout, flat ground, no ticks, seeds 1 to 3 (which agree to within one second), laying from the start, plants supplied, same inputs with 4 and with 10 places. Every 4 minutes the player throws down that many pieces and lays one trail; helpers bring in all of it. Births per minute count from minute 4, when the first can be.

| Player | Places | Ants after 5 / 10 / 15 / 20 min | Births per minute | 13 to 20 ants | Longest time without a birth |
|---|---|---|---|---|---|
| passive, brings nothing | 4 or 10 | 14 / 14 / 14 / 14 | 0.06 (one egg from the first store) | never | no end |
| average, 6 meat | 4 | 14 / 21 / 25 / 29 | 1.0 | 9.7 min | 255 s |
| average, 6 meat | 10 | 14 / 23 / 31 / 34 | 1.3 | 6.7 min | 255 s |
| active, 10 meat | 4 | 14 / 21 / 25 / 29 | 1.0 | 9.7 min | 255 s |
| active, 10 meat | 10 | 14 / 27 / 41 / 53 | 2.5 | 6.7 min | 255 s |

- The 255 s are the first egg (15 s) and its growing up (240 s). A pause in laying of more than 60 s with no brood left would break the 300 s of §1, unless a quest makes progress meanwhile.
- The beetle holds 20 and refills 120 s after it is empty; that limits the average player to 26 pieces in 20 minutes instead of 30, and the active one to 50.
- The colony of a passive player loses an ant each time the player starves, about every 12 minutes once the store is empty; it has 12 after 40 minutes. Below 5 the safety net (§3) lays free eggs.

## 4. Digging

- Room D starts as today with half axes 1.4. Quest M2 widens it in 3 stages, after 3, 6 and 9 loads (12 in all until 2026-12-24, [decision 12](../decisions.md)), to 1.9 × 1.4 × 1.9, 2.4 × 1.5 × 2.4 and 3.0 × 1.6 × 2.8 around the same centre.
  `Nest` gets `digStage` 0 to 3; `distance` follows it. The walls of D and the tunnel G–D up to its middle are a mesh of their own, built in 4 stages at load; the rest of the nest is built once. The change shows one of them and throws crumbs. Together at most 15% more triangles and 0.5 s more loading than today.
  A body that the new wall would hold is impossible, since rooms only grow.
- **A load:** while M2 is `active`, in D, body centre within 0.9 of the wall, not carrying: holding `E` for 1.5 s gives a piece of `soil`. Releasing `E`, moving, being hurt or dying cancels it. It is carried like food (speed × 0.7).
- **Dumping:** `Q` anywhere above ground at least 5 from the entrance counts the load; the crumb stays as decoration (the last 40). Dropped elsewhere it lies there and can be picked up again. Soil is never
  food: it cannot be stored or eaten, and nestmates leave it alone.
- **Help:** `R` inside the nest during M2 calls up to 4 idle nestmates to dig. Each takes 20 s per load, unseen on the way, and stops when 9 loads are reached. The wait of 15 s between calls stays. Above ground `R` is the alarm as before.
- **9 loads exist in all.** Each is in the wall, reserved by a helper, carried, lying loose, or dumped. Digging and helpers take only from the wall; when it has none left, `E` and `R` give "Nothing left to dig". A helper
  reserves its load when it starts and dumps it at the end of its 20 s. If it dies, is taken over by the player or is called to an alarm, its load is in the wall again. Diggers that find no load left become idle. A dying player drops its load loose. Loose soil has a list of its own: the limit of 40 loose food pieces does not touch it.
  In one tick the player takes first, then helpers by index. The stage follows the dumped loads.

### 4.1 As built (slice 4)

- **Where:** `sim/dig.ts` keeps the 9 loads and sets `nest.digStage`; `sim/food.ts` holds the act of digging (`Mandibles.did`, `DIG_SECONDS`); `sim/nestmates.ts` has the state `digging`; `Session` joins them. `nest.half(room)` gives the present half axes; nothing else may read the size of a room from the table.
- **Star with soil:** inside to the entrance, above ground to a "Soil heap" at (6.6, 0.9), because the entrance itself is too near to count. With no load left in the wall it leads to loose soil. Without soil: "Dig here" on the floor of room D as deep as it is dug by then, which the map calls "New room". The guiding line ends there; in the store it ends before the pile.
- **Soil above ground nearer than 5** lies there and says so; `Q` further away counts it.
- **Helpers** are shown walking in, digging and carrying out while the player could see them (`sim/diggers.ts`). That is a picture only: the rules count the 20 s. An alarm takes diggers only when the idle ones are not enough.
- **`R`** says "They come to dig", "Nobody is free to help" or "They are digging already"; the last two start no wait of 15 s.
- **After M2** the brood uses places 4 to 9 and the caretakers walk to D.
- **Measured** (`growth-chapter.long.test.ts`, walking only, seed of the test): M2 alone 165 s, with helpers 99 s. The longest gap without progress is 254 to 267 s alone and 203 to 211 s with helpers, below the 300 s of §1. 20 ants after 600 to 612 s alone, 548 to 556 s with helpers. With 12 loads it was 212 s alone, 102 to 119 s with helpers, and a gap of 307 s alone: during M2 the player brings no meat, and an egg takes 240 s ([decision 12](../decisions.md)).

## 5. Talking and quests

- **Where they are:** characters stand on the floor below the point given, body centre at their own standing height (Orsa 0.5, others 0.155). Orsa blocks (decided 2026-12-24, since one looked into her hollow body): the player's centre stays out of a capsule along her body, from 1.6 behind to 1.3 in front of her centre, radius 0.7, and slides along it. Old Bark blocks too, in the same way (since 2026-12-24, [decision 13](../decisions.md)): 0.3 behind to 0.3 in front, radius 0.5, for the player and for nestmates above ground. Tilly and Nettle do not block. Distances are to that centre.
- **Talk:** within 1.5 (Orsa 2.2) of a character, the prompt says "E to talk to Orsa". `E` opens the box, `E` shows the next line, the last `E` closes it. Carrying does not matter.
- **Order of `E`** on pressing: finish a started bite → bite an enemy that is a target → next line of an open box → talk → pick up → bite food → dig → eat. A press does one thing; the key must be released before the next, except where holding is asked for. The world does not stop. Moving more than 2.5 away, being hurt or the start of the fight with Longshadow closes it; the lines start again at the next talk, and only the last line changes the quest.
- **Box:** name and one line, bottom centre, at most 90 characters, at least 20 px, contrast 4.5:1, text at once. Who has something new carries an amber mark above the head and on the mini map.
- **What a character says,** first that applies: `again` once after a death (only the character spoken to last) → the end of a quest whose goal is reached → the start of a quest that is open → `wait` of an active one → `idle`.
  Several quests of one character: the order of the table below. A character without `idle` or `wait` lines for a case says nothing and shows no prompt.
- **Call-outs** are lines shown for 4 s without a key and without holding the player up: `s1.found.1`, `s2.top`, `nettle.down`, and `m4.done.1` when the boss dies with Old Bark within 20, otherwise at the next talk with him. No quest depends on a call-out.
- **States of a quest:** `closed` → `open` → `active` → `ready` (goal reached) → `done`. No quest can fail. Goals count from the start of the quest unless said otherwise.
- **Read-out:** below the status line the tracked quest with its count, for example "Room to Grow: 7 / 9 loads". `Tab` tracks the next one that is open, active or ready, in the order of the table; a newly opened main quest is tracked by itself, and so is one that becomes ready. The star on the mini map, an arrow on the rim when far, shows: open and ready → who gives or ends it; active →
  M1 the nearest source with food, or the store when carrying; M2 room D, or the entrance when carrying soil; M3 the nearest source of meat; M4 Old Bark, on the march the hollow; S1 the big stone, then Nettle, then the entrance; S2 the nearest blade not yet climbed. In the nest the dotted way leads towards the same goal.

| Quest | Opens | Goal | Given / ended by | On `done` |
|---|---|---|---|---|
| M1 A Hungry Queen | at the start | 5 units delivered by anybody | Orsa / Orsa | Laying begins; 3 eggs at once, free |
| M2 Room to Grow | M1 done | 9 loads dumped | Tilly / Tilly | 6 more brood places |
| M3 Meat for the Young | M2 done | 20 ants at one moment, all counted | Tilly / Tilly | Helpers per alarm 6 → 8 |
| M4 Longshadow | M3 done | boss dead, whoever helped | Old Bark / Orsa (`m4.done.2`, `m4.done.3`) | Chapter end (§8), exactly once |
| S1 Nettle Is Missing | M1 done | Nettle is home | Old Bark / Old Bark | Nettle goes with the player (§6) |
| S2 The High View | M1 done | top of 3 marked blades | Old Bark / Old Bark | Mini map reaches 70 instead of 45 above ground |

- **S1** has the steps searching → freed → home. Nettle lies at (41, 26), beside the stone at (34, 30), next to a tick of her own that crawls round her within 3 and does not leave. `s1.found.1` is said when the player is within 5. With that tick dead, talking frees her. She follows at up to
  3 units/s, 1.0 behind the player, waits when more than 10 away, and is home when within 4 of the entrance. She cannot die here. The tick is extra to the usual 6 and does not come back.
- **S2:** the 3 blades are the same in every game. From all blades that `suits` allows and whose root is in no obstacle, in catalogue order: for each of the points (30, 20), (−30, 20), (0, −45) in turn, take the longest blade with its root within 15 of the point and at least 25 from
  those already taken (ties: nearer to the point, then catalogue order); if there is none, widen 15 by 5 until there is. Ticks are never placed on them. A blade counts when the player holds it above 85% of its length; what is climbed stays climbed.
- **Old Bark** stands at (2.6, 3.0) on the mound, Orsa at the centre of Q, Tilly at the centre of N. Characters cannot be hurt, except Nettle and Old Bark in §6 and §7 as stated there.

### 5.1 As built (slice 3: talking, M1, S2)

- **Where:** `game/lines.ts` (every line, compared with the story file by a test), `quest-data.ts` (table), `quests.ts` (states, counts, repair, tracking), `people.ts` (who stands where), `dialogue.ts`, `goals.ts` (star and way), `sim/lookouts.ts` (blades of S2). `render/quest-world.ts` draws Old Bark, the amber drops and the ripe blades; `ui/talk.ts` box, call-outs, quest line and hint.
- **Not offered before it can be finished:** each quest has a switch `made` in `quest-data.ts`, true for M1 and S2 only. An unmade quest stays `closed`, also in a save; once `made` is true, `repairQuests` opens it in old colonies by itself.
- **After M2, until M3 is made,** Tilly says `tilly.idle`, Orsa `orsa.idle`, and Old Bark offers S2.
- **A save without `quests`** comes from a time when the queen laid from the start. If it shows young, a birth or 5 deliveries, M1 counts as `done` and she goes on laying; otherwise M1 is `open`. No reward is given again.
- **Order of `E`:** a press that goes to a talk does nothing else until the key is let go. "Hurt" means by an enemy; hunger does not close the box. A short tap between two steps counts.
- **In the nest** the dotted way leads to the star. If the star is above ground, it leads first to the store for whoever carries food or is hungry, then out. If star and player are on different sides of the ground, the star stands at the entrance.
- **Tracking is not saved:** after loading, a quest that is ready comes first, then the first in the table that is not done.
- **S2:** if the forest has not got three such blades, there are none (only in tests). A marked blade is golden above a third of its length and carries a ripe ear beyond its tip; both vanish once it is climbed. Against the low sun the ear is hard to see from afar; the star leads there.
- **Added after playing:** whoever comes into a room along its ceiling did not find the queen: "Orsa is on the floor of this room. Walk down a wall". Old Bark's place is kept free of needles, or he would stand in the thatch.
- **Old Bark's body:** `barkBody` in `game/people.ts`; `Session` gives it to the player's body and to `Colony.solid`. A nestmate takes no step that leads deeper into it, but any that leads out; its usual search for a free direction then takes it round him. Who comes out of the nest where he stands begins beside him. The field of the ways home does not know him: it has whole cells, and he would close half the mound.
  Measured with a trail from 12 directions, 20 seeds each: never nearer than 0.5; the way home straight behind him takes 6.60 s instead of 6.45 s; as many deliveries within 1%.
- **Laying in tests and scripts:** `SessionOptions.laying`, in the browser `?play&laying`.
- **What later slices do:** set `made`; report progress with `quests.add(id, n)` or `reach(id, n)` in `Session.advance`; put a lasting reward into `Session.reward` **and** into the constructor (`quests.has(...)`); give the star its goals in `starOf`; add people in `peopleOf`; say lines in passing with `dialogue.call`; add their fields to `QuestRecord`, `repairQuests` and `Quests.numbers`. M2: `quests.has('places')` already switches `brood.second` and the 10 places in `save.ts` on. M4: `m4.done.1` is not part of the queen's lines; `Dialogue` has no rule yet for a line depending on the number of ants (`m4.few`).

### 5.2 As built (slice 5: M3, S1)

- **M3:** `Session` reports the number of living ants with `quests.reach('M3', ants)`. It may fall again while the quest runs; a fall is no progress. The star stands at the nearest meat: a carcass, loose meat or the beetle, or at the store for whoever carries meat.
- **After M3** nothing announces M4: `m3.done.2` sends the player to Old Bark, who had only `bark.idle` until M4 was made (§7.1). No line was invented for this.
- **S1 steps** are `s1Step`: `searching`, `freed` (by the end of the talk), `home` (she is within 4 of the entrance). The star: the big stone while further than 14 from her, then Nettle, then the entrance. The amber drop hangs over her only within 14, so that one looks for the stone first.
- **Her last steps:** within 8 of the entrance she goes alone to her place beside Old Bark. Whoever walks straight to him and stops would otherwise keep her just short of home, and he would have nothing new to say.
- **Her tick** is a seventh one, `Ticks.guard`. It never leaves, does not come back, and stays dead (`s1TickDead`), also if killed before the quest. The six ordinary ticks keep more than 20 away from her place, also those that come back later. Loose litter is left out within 2.3 of her, since a dead leaf hid her.
- **Measured, fight at her place right after M1** (12 directions each, health 100): careful player 0 deaths, 4 to 7 s; careless one (shakes the tick off after 6 s, aims 0.7 s late) 0 deaths, 5 to 24 s, lowest health 78; one who never shakes it off dies 8 times of 12, and 2 of 12 if they call with `R`.
- **Measured, course from the first second** (M1, M2, S1, M3; simulated player, seeds 1 to 3): M3 done after 577, 569 and 576 s; longest time without progress 217, 210 and 216 s; no deaths.

## 6. Nettle, the companion

- From S1 `done` on she follows 1.2 behind and beside the player, above and below ground, at up to 9.5 units/s; if she is more than 15 away or cannot get there for 3 s she reappears behind the player out of view.
- She fights the nearest enemy on the ground within 5 of the player: 6 on soft parts, 1 on armour, once per 0.8 s. Health 60, +2 per second in the nest.
- At 0 she says `nettle.down`, walks home without being a target, and is back beside the player 120 s later at 60. She never dies, is not one of the 60 and is no ant to take over.
- `G` tells her to wait where she is, and again to come. Waiting, she does not reappear and fights only what comes within 1.5 of her. Being down comes before everything; afterwards she follows, even if she was waiting. The player's death changes nothing: she goes to the new ant, or keeps waiting.
- Against Longshadow the damage **she does** is that of a nestmate; what she suffers stands in the table of §7. She holds no leg, and bites the belly.

### 6.1 As built (slice 5)

- **Where:** `sim/companion.ts` (`Companion`: errands `stuck`, `limping`, `home`, `with`, `down`), driven by `Session.escort`; `render/nettle.ts` draws her. No new navigation: in the open she uses the field of the ways home and tries turns round obstacles; at the entrance and in the nest she follows the player's own marks, a third of the way round the tunnel beside them (`tread` and `towardsSide` of `sim/walkway.ts`).
- **On blades, the branch and in the air** the player is not `grounded`: she waits at the foot.
- **Making room:** she steps aside for whoever comes within 0.8. She is not solid, so she can never close a tunnel.
- **Reappearing** needs both places, old and new, to be out of the picture. For this the shell gives the place of the camera in `PlayerInput.eye`.
- **Talking to her** as a companion takes `E` only if the player looks at her and the key has nothing else to do.
- **Down:** she walks to the entrance and down the shaft, is `away` until 120 s are over, and comes back unseen. If there is no unseen place for 10 s more, she comes back beside the player all the same. Limping she walks at 3, hurt at 3.5 units/s.
- **Picture:** she casts no shadow in the nest. The camera behind the player (`V`) can pass right through her at the entrance; nearer than 0.5 she is then left out. In first person she is always drawn.
- **Measured** (60 to 80 journeys through all rooms and the entrance, 5 seeds): walking she is never more than 1.8 behind, sprinting 6.4; never lost, no visible leap.

## 7. Longshadow, the boss

- **Hollow** at (−62, 62), a shallow dip with silk and empty shells. The boss never leaves the circle of 14 round it. Health 600. It is there from the start; before M4 is active, and until a fight starts, it sleeps, cannot be hurt and does not attack:
  within 18 of it the ground drums and the text says "Something large is breathing".
- **Body:** a point on the ground with a front direction. Two spheres: *belly*, centre 0.9 behind the point and 0.6 up, radius 0.7; *head*, centre 0.6 in front and 0.5 up, radius 0.5. Eight *leg places* on the ground on a circle of 2.0, every 45° beginning 22.5° beside the front.
  Nettle, Old Bark and nestmates are pushed out of the spheres sideways, to 0.2 from their surface; the player to 1.2 from the middle of the belly and 0.95 from that of the head, so that the eyes stay out of the fur; legs do not block.
- **Hitting it:** as in colony spec §5.2 and §5.3, but measured to the nearest point of each sphere; the nearer sphere is hit. Nestmates that hold bite from their leg place.
- **March:** in M4, with at least 12 nestmates alive, talking to Old Bark calls 12 of them (idle first, then the nearest) and himself: state `marching`; they follow the player in a loose column at up to 7 units/s. Fewer: `m4.few`. Those who are still `homing` do not count and are not called: with 12 alive but fewer than 12 free he calls nobody, and a message says that the others are still on their way home. After 240 s without a fight they go home; he can be asked again.
  There is one march at a time: while it lasts he says `m4.wait` and calls nobody. A marcher that dies is not replaced; an ant that the player takes over leaves the march, and the march goes on with it if no fight was on. After a win, a loss or the time limit every marcher changes in the same tick to a new state `homing`: it walks straight to the entrance at its normal speed, follows no scent, takes no food, answers no call of `R` or Old Bark, and becomes `idle` within 4 of the entrance. Nettle follows the player again. `R` before the fight does not touch marchers.
- **The fight starts** when M4 is active and the player is within 10 of the hollow, with or without marchers.

| Order | State | What it does | Leaves to |
|---|---|---|---|
| — | stalking | Turns to its target at 2.2 rad/s and walks at 4 units/s until it is 2.4 away. Target: the nearest of player, Nettle, Old Bark and marchers inside the circle of 16 (ties: in this order, then index); none: it walks back to the hollow | the first possible of held, leaping, lifting |
| 1 | held | Entered from stalking, lifting or leaping's crouch, at once, when 6 ants stand within 0.5 of different leg places and the pause between holds is over. Cannot move, turn or attack for 5 s. If fewer than 4 are left it ends at once | shaking |
| 2 | leaping | Only with a target, at 400 health or less, 9 s after the last leap ended (the first at once): crouches 1.2 s; the dark circle shows the target's place at the beginning of the crouch, moved to the edge of the circle of 14 if it lies outside. It lands there even if the target has left or died. Lands: within 2.0 the player loses 40, Nettle and Old Bark 25, others 10 | stalking |
| 3 | lifting | Only with a target. Target within 3.2 and 40° of the front, 1.5 s after the last strike ended. Lifts the front legs for 0.9 s without turning | striking |
| 4 | striking | At once: everybody within 3.2 and 50° of the front loses: player 30, Nettle and Old Bark 20, others 10. Lasts 0.4 s | stalking |
| 5 | shaking | 0.8 s; then holders are thrown 2.5 away and lose 2 each. The pause between holds starts: 6 s | stalking |
| 6 | dead | From any state. Legs curl; a source of 30 meat that does not refill | — |

- **Damage to it:** while **held**: player 6 per bite on either sphere, nestmate, Nettle and Old Bark 1 per second each. Otherwise its belly is pressed to the ground: player 1, all others 0. Acid 12 at any time; on the head it also breaks off `lifting` and stops it turning for 2 s.
- **It recovers** 5 per second, up to 600, whenever it is not held and the last hold ended at least 20 s ago; before the first hold of a fight it recovers from the start. One ant alone does at most 3.2 per second (a bite of 1 every 14 ticks, acid 12 every 12 s; the three sprays in stock add 36 once), so it cannot win, however long it lasts.
- **Marchers** in the fight run to the nearest free leg place, by index, and stay there. The others wait 4 away, beside or behind it, not in front, do no damage, and the lowest index takes the place of a holder that dies or is thrown off. During the pause between holds all keep 4 away. An ant holds only when it stands within 0.5 of its place. `R` once per 15 s shortens a running pause to 3 s from its start and sends them back. It works though it is above ground; it calls nobody else.
- **Ends without a win:** the player is dead, in the nest, or more than 25 from the hollow for 5 s. Survivors and Old Bark go home, the boss walks back, sleeps and is at 600 again. M4 stays active, saving works again, and `m4.lost` is said at the next talk.
- **Old Bark** fights as a nestmate with 60 health and cannot die: at 0 he sits down until the end of the fight. After it he walks home; until he is there, he can be talked to where he is.
- Its health shows as a bar with its name at the top centre while the fight is on.

### 7.1 As built (slice 6: the rules, without a picture)

- **Where:** `sim/spider.ts` (`Spider`: body, states, legs, health), `sim/march.ts` (`March`, `Elder` = Old Bark), and in `Session` `hunt` (its step), `judge` (how the fight stands) and `victims`. It is no `Tick` and not in `run.enemy`: a shell reads `run.boss`.
- **Numbers changed after measuring** (they stand in the table and list above; first values in brackets): turning 2.2 rad/s (1.6), hold 5 s (6), strike 1.5 s after the last (2.5), leaps from 400 health on (300) and 9 s after the last (12), the player's bite in a hold 6 (8), harm of the shaking 2 (3). With the first values *Together* won in 42 to 47 s, less than Q10 asks, with 1 to 3 strikes and no nestmate ever lost, and a beginner won 9 of 10. Reasons in `docs/decisions.md`, 14.
- **Leap:** after the crouch it flies for 0.5 s, 3 high at most, and hurts in the tick in which it lands. In the air it cannot be held.
- **Reached by strikes and landings:** every ant above ground, also one that only passes. **Sought** as a target: player, Nettle, Old Bark and marchers. A player on a blade or higher than 1.2 above the soil is sought but not hit.
- **Acid on the face** breaks off the lifting; the wait until the next strike then begins as after a strike.
- **Whom acid hits:** the ball straight ahead first; otherwise the cone of 12° has to touch some part of a ball.
- **Pushing out** moves at most at 8 units/s, so that nobody jumps when it turns. Those who are thrown off fly for 0.2 s.
- **Old Bark** chooses his leg place before the others.
- **The word to march** comes at the end of a talk *after* `m4.start`: a player who has just heard the story still has time to eat. The line is `m4.few` with fewer than 12 alive, after a lost fight `m4.lost`, else `m4.wait` (also when too few are free; then the event `march-late` brings the message); a lost fight goes before too few nestmates, and then calls only if there are enough. During march and fight `m4.wait` calls nobody. The star stands at Old Bark until the march, then at the hollow.
- **On the march** Old Bark and Nettle are spoken to only by looking at them. **In the fight** nobody is spoken to: there `E` must not open a box.
- **`R` in the fight** does something only during a pause between holds. Otherwise nothing happens, and it costs no waiting time.
- **`m4.done.1`** is called out if Old Bark is within 20 of the player at the win, otherwise he says it at the next talk. That he still has to say it, and that a fight was lost, is not saved.
- **The meat** lies where the belly was and stays until it is eaten; then `run.boss.gone`. It is not saved: after loading a won game the hollow is empty. Nestmates take from it when a scent trail leads there, like from any other source; without one they do not search so far from home.
- **Ticks** keep more than 20 away from the hollow. No obstacle is within 20 of it (checked by a test).
- **The fight ends in the same tick** in which the player dies, of whatever cause (boss, tick, hunger), or enters the nest: it is judged after all harm of the tick. If the player and the boss die in the same tick, it is won. The save after it is due at once.
- **Nettle** bites the belly for 0.8 every 0.8 s, only in a hold.
- **Saving:** version 1 with two new fields, `end` (the figures of §9.3, frozen at the end of the tick in which M4 is done, with the births and deaths of that tick) and `counters.chapterSeen`. Older saves load; those with M3 done find M4 open. `run.chapterEnds` says that the page of §8 is due, `run.seeChapter()` that it has been shown.
- **Measured** with simulated players on level ground without grass blades, seeds 1 to 20, each without and with Nettle:

| Player | Won | Length | Hits taken | Of 12, alive | Holds | Strikes | Leaps | Not held |
|---|---|---|---|---|---|---|---|---|
| Together (Q10) | 20 / 20 | 51–60 s | 0 | 6–12 | 5–6 | 2–7 | 3–4 | 26–33 s |
| Average: 0.5 s late, `R` in 60% of the pauses, notices 70% of the warnings | 20 / 20 | 55–68 s | 0–2 | 6–12 | 5–6 | 3–7 | 3–4 | 30–41 s |
| Acid in the face at every lifting | 20 / 20 | 54–61 s | 0 | 9–12 | 5–7 | 0–6 | 3–4 | 29–36 s |
| Beginner: 0.7 s late, never `R`, notices 50% | 16 / 15 of 20 | won in 66–80 s | 0–2, 3 when lost | 6–12 | 6–7 | 5–9 | 3–5 | 38–49 s |
| Careless (Q10), always in front | 0 / 0 | dead after 14–23 s | 4 | 11–12 | 1–2 | 4–5 | 0 | 9–13 s |

  *Alone*, always behind it, never hurt and never tired, 600 s, seeds 1 to 10: the boss is never below 567.
  "Not held" is the time in which the player can only move, dodge and use acid: about half the fight, in pieces of 6 s, or 3 s with `R`.
- **Measured, the whole chapter** (Q12, seeds 1 to 3): M3 done after 569 to 577 s, march 607 to 614, fight 625 to 633, won 677 to 685, end 708 to 715 s; longest time without progress 210 to 217 s; no deaths, 27 ants. S1 is not part of this course.

### 7.2 As built (slice 7: the picture, the words and the sounds)

- **Where:** `render/longshadow.ts` (the body between two ticks, hollow, shadow of the leap, who holds a leg or flies, the camera's way round the body, the shaking of the picture), `render/sisters.ts` and `render/old-bark.ts` (those who march, hold, fly and sit), `game/advice.ts` (which order or advice applies), `ui/boss.ts` (name, bar, words).
- **The ground:** `hollowed` in `render/hollow.ts` shapes it: even at 1.8 round the bank, 0.30 lower in the middle (2.2 and 0.55 before B-14), unchanged from 7.4 on. Rules and picture share the height. The large plant at (−60, 60) moved to (−80, 80). Checked against the world before: the blades of S2, Nettle's place and Old Bark's are the same to the last digit; 10 blades of 2979 near the hollow are gone or moved.
- **Holding:** the rules put an ant at the leg place, where the drawn foot stands. It is drawn a little farther out, jaws at the lower leg, leaning back and tugging. **Thrown off:** the rules move it for 0.2 s; it is drawn for a third of a second in an arc 0.75 high and turns over once.
- **Old Bark** walks with real steps from the march on, holds like the others, and lies low on one side when he is hurt.
- **Changed after playing in the forest:**
  - The breathing is heard from 18 on, not 8. The fight begins at 10, so in M4 nobody ever got the warning.
  - The player is kept farther from the body than the others. With 0.2 from the balls the eyes were inside the abdomen. The nestmates keep 0.2: with more, one of them could no longer pass between the body and those at the legs, and in one simulated fight of 20 the boss was never held again.
  - During the fight nobody answers `E`, at any distance: "E to talk to Old Bark" stood there while the boss lifted its legs.
- **Orders** come at once and large, in the place of the messages (`message`), which wait: `boss-lifts`, `boss-crouches`, `boss-held`, each for as long as it is true. One order at a time; else one line of advice (`warning`): stay behind it, `R` calls them back, too few are left, you are leaving the fight, you cannot win alone. A bite that does next to nothing gives the same advice with the reason for 3 s. A message of the page ("The colony is saved") is given up for an order.
- **Map:** a dark body with eight legs, seen as soon as M4 can be done; when the star leads to it, the star stands on its back.
- **The picture shakes** when it lands, strikes and drums, less with the distance; not with reduced motion.
- **Fights in the real forest**, played by a script through the game's own key handling that turns the view like a mouse: 0.25 s late with `R` and acid it won after 61 s alone with the march and 59 s with Nettle too, 8 of the twelve alive both times; 0.55 s late without `R` and acid after 81 s, all twelve alive; it was never hit itself; always in front of it: dead after 22 s; fleeing: the fight ends, and a save is written. None of the twelve stood still on the way to the hollow; they are at most 15 behind.
- **The first sight (B-14).** Who came from the nest saw only small dark knees at 13 to 18 away. Causes, each change tried alone in the game: above all, through the ant's eyes everything beyond about 10 was soft; then, it slept folded up and very low; least, the bank hid its lowest 0.4 to 0.6. Now, only while M4 is active and before the fight:
  - It rises on its legs and turns its front to the player, from 27 away (nothing) to 19 (fully). **Only the picture:** for the rules it sleeps on, cannot be hurt, and its balls and heading are unchanged.
  - The eyes get used to its distance: the sharp zone reaches 3 beyond it, there and during the fight. Everywhere else it ends at 9.6 as before.
  - The bank is 0.4 lower and the dip flatter. Checked against the world before B-14: S2 blades, Nettle's and Old Bark's places are the same; one blade of 2970 moved, 7.2 from the middle.
  - Before and after at 25, 18, 13 and 10: `docs/pictures/b-14-first-sight.jpg`.
- **Speed (Q15 c)**, 2560×1440, High, 3 from the boss with 12 marchers: median 11.5 to 11.8 ms, 95% of the pictures under 13.6 ms; with the eye at its belly 13.3 and 15.3 ms.

## 8. End of the chapter

After `m4.done.3` a page over the picture: "Chapter 1 complete", playing time, ants, births, deaths, food brought in, ticks killed, side quests, "Chapter 2 is still to come"; **Keep playing** (focused) and **Save and go to the menu**. Afterwards the game goes on without limits. The page comes once per colony.

**As built:** page `chapter` in `ui/menu.ts`, opened by `Shell` after the tick in which `run.chapterEnds` is true, also after loading when it was never answered. Only its own two buttons and `Esc` count as seen. Playing time, births, deaths and side quests are the frozen ones of `end`; ants, food and ticks are those of the moment. Its design: [screens.md](screens.md) §4.8.

## 9. Screens, saving, figures

### 9.1 Screens
- **Start screen:** name of the game, **Continue** (when a game stands in memory, otherwise only with a readable save; shows quest, ants and playing time), **New colony**, **Settings**, **Keys** (a page of its own). Look and wording of all pages: [screens.md](screens.md) §4; over a game that was running this page is the pause. New colony with a save present asks "This replaces your colony of 23 ants" → **Replace** / **Cancel**, Cancel focused.
- While the start screen, the question, settings, the list of keys or the chapter page is open: the simulation stands still, the mouse is released, held keys are cleared, and keys go only to the page (`Tab`, arrows, `Enter`, `Esc` = Cancel or back). In play `Tab` changes the tracked quest and does not move the focus.
  **Where pages lead:** Settings and the question return to the page they were opened from. **Keep playing** and `Esc` on the chapter page return to play. `Esc` in play opens the start screen over the standing game, which stays in memory; there **Continue** (or `Esc`) goes on with exactly that game, also in the middle of a fight, and loads nothing.
  Only after opening the page anew does Continue load the save. On the first start screen `Esc` does nothing. Closing the page during a fight loses what happened since the last successful save, normally the one at the start of the fight; the start screen says so then: "In a fight the colony is not saved".
  In play the automatic camera needs no mouse, so a refused mouse lock changes nothing: "Click to look with the mouse" (`hint`, 10 s).
- In play, a window that loses the focus goes to the pause, as when the mouse is lost: nobody is steering any more.
- **Save and go to the menu** on the chapter page, and `Esc` in play, save first, where saving is allowed.
- First-run hint after New colony: "Your queen wants to speak to you. Follow the star" until the first talk; other words at the entrance and in the nest. First steps at the lower edge (`hint`) and what is shown when: [screens.md](screens.md) §5.

| Case | Text | Test id |
|---|---|---|
| dialogue | name, line, "E" | `talk`, `talk-name`, `talk-line` |
| tracked quest | "Room to Grow: 7 / 9 loads" | `quest` |
| prompts | "E to talk to Orsa", "Hold E to dig", "Q to drop the soil here", "Carry the soil outside", "Too close to the entrance", "Nothing left to dig" | `prompt` |
| Nettle | "Nettle waits here", "Nettle comes with you" (`blow`); name, bar and number | `companion` |
| events | "A new ant is born", "Quest done: Room to Grow", "The colony is saved" (first time only) | `message` |
| boss | "Longshadow" and bar; "It is held! Bite!", "It lifts its legs. Run!", "It will jump. Move!" | `boss`, `message` |
| pages | as above | `start-continue`, `start-new`, `start-settings`, `start-keys`, `keys-back`, `replace-yes`, `replace-no`, `chapter-page`, `chapter-keep`, `chapter-start`, `page-ended`, `ended-start` |

- Text contrast at least 4.5:1, size at least 20 px; nothing is told by colour alone. Dialogue and messages are also written to a polite live region. With reduced motion: no pulsing marks, no shaking of the picture when it lands or drums, crumbs do not fly.

### 9.2 Save
- Key `ant.save`, `{ version: 1, data }`, one place. Written at every change of a quest state or step, at every birth and death, every 30 s, when the page is hidden, and in the last tick before a boss fight starts. **Not** while a boss fight is on, the player is dying, or before the first tick.

| Field | Range, whole numbers unless said | When missing or of the wrong type |
|---|---|---|
| `seed` | 0 to 2³² − 1 | 1 |
| `playS`, `gapS`, `longestGapS` | 0 to 10⁷, decimals allowed | 0 |
| `store` | `{ fruit, seed, meat, pile }`: counts from 0 to 2⁵³ − 1; `pile`: kinds of the first 60 units in their order, unknown entries left out | 0; `pile` built from the counts |
| `nestmates` | 0 to 59: with the player 60 ants | reject |
| `brood` | list of `{ age }`, 0 to 240 s, oldest first. Saves from before 2026-12-24 keep their seconds | empty |
| `eggTimer`, `energy`, `health` | 0–30; 0–100; 20–100, decimals allowed | 0; 100; 100 |
| `quests` | per id a state of §5 | `closed`; M1 `open` |
| `m1Units`, `loads`, `s2` | 0–5; dumped 0–9, more (up to 12 in saves from before 2026-12-24) counts as 9; three yes or no | 0; 0; no |
| `s1Step`, `s1TickDead` | `searching`, `freed`, `home`; yes or no | `searching`; no |
| `sources` | per F1 to F3 `{ left, empty }`: 0 to its units; ticks since empty, 0 to 3600 | full |
| `loose` | up to 40 `{ kind, x, y, z }`, oldest first, decimals allowed; x and z −100 to 100; what has no kind, `x` or `z` is left out, without `y` it lies above ground | empty |
| `carried` | what nestmates carry, `{ kind, x, z }`, ranges as in `loose`, at most one for each of `nestmates`; what has no kind, `x` or `z` is left out | empty |
| `load` | kind of food the player carries, or null; never soil | null |
| `end` | null, or the frozen figures of §9.3: `playS`, `longestGapS`, `sideDone`, `births`, `deaths` | null; with M4 `done`: the present figures |
| `counters` | births, deaths, player and nestmate deliveries, ticks killed, with help, `chapterSeen` | 0, no |

- **Store:** the counts decide; `pile` only says how the visible heap is laid. After loading, the units beyond it follow in the order fruit, seed, meat; a `pile` that has more of a kind than its count loses the surplus from its end, and a short one is filled up in that order. `Store` keeps counts and pile instead of one long list, so it has no limit.
- **Worked out, not saved,** so that it cannot contradict: `digStage` from `loads`; brood places from M2; helpers per alarm from M3; map reach from S2; Nettle as companion from S1; the boss being dead from M4 `ready` or `done`.
- **Repair,** in this order, after bringing numbers into range: main quests: after the first that is not `done`, all later ones are `closed`, **even if they were `done`** (this rule comes before all others); a quest that should be open by §5 and is `closed` becomes `open`; M2 `ready` or `done` sets `loads` to 9; a quest that is **`active`** and whose goal is reached becomes `ready`, one that is `done` after the first rule stays `done`; S1 `ready` or `done` sets `s1Step` to `home`, and `freed` or `home` sets `s1TickDead` to yes;
  S1 not yet `active` sets `s1Step` to `searching` and keeps `s1TickDead`: her tick can be killed before the quest, and stays dead;
  brood beyond the places or beyond 60 with all ants, the player's included, is cut, youngest first.
  Repairing a repaired save changes nothing. Rewards are never given by loading: those that last are worked out from the states, and M1's 3 free eggs are laid only in the tick in which M1 turns `done`.
- **Reject** only: text that is no JSON, not this version, `data` no object, or `nestmates` missing or not a number. A number out of range is brought into range, a fraction rounded down. A save is written only while the player lives, so 0 nestmates and no brood is a valid colony of one ant.
- **Loading:** the player starts in G; with what it carried (`load`); a third of the nestmates (rounded down) searching at radius 8, the rest idle, **all at full health**; the first of them, one for each entry of `carried`, are `returning` with that piece from its place instead (from where they begin, if nobody can stand there); Nettle by `s1Step`: `searching` at her place by the stone, with her tick unless `s1TickDead`; `freed` beside Old Bark, and the step becomes `home` in the first tick (she found the way while you slept); S1 `ready`: beside Old Bark; S1 `done`: beside the player at 60; ticks placed anew; carcasses and scent are gone; loose food lies where it lay (§3.1); soil that was not dumped is in the wall again; the hit timers and the alarm wait are 0; an open dialogue starts again.
  The random numbers continue from `seed` + `playS` in ticks. From there the game is deterministic.
- **A rejected save** is first copied to `ant.save.broken`, or to `ant.save.broken2` if the first exists (the second may be overwritten). Only when the copy was written may `ant.save` be replaced. If no copy can be written, the start screen says so and New colony asks "The old save cannot be kept. Start anyway?". Text otherwise: "The saved colony could not be read. A copy was kept".
- A save that another window of the browser has written since is neither replaced nor deleted before the player was asked; Continue on the main menu goes on with it ([screens.md](screens.md) §4.9).
- A write that fails leaves the old save as it is and shows "Saving does not work in this browser" once per visit; the game goes on.
- A colony that has died out: 3 s later a page says so. Only its button **Start again**, chosen by a fresh `Enter`, `Space` or click, deletes the save. Losing the mouse, `Esc`, another window or tab, closing and reloading delete nothing ([screens.md](screens.md) §4.9). If the browser does not delete it, the start screen says so.
- `ant.runs`, `ant.settings`, `ant.hints` and `ant.firstRun` stay as they are.

### 9.3 Figures
- **Progress** is: a quest changes its state, its count or its step, or an ant is born. `gapS` runs in playing time since the last progress and is saved; `longestGapS` is the largest value it has reached, including the one that is running. Pages and hidden tabs do not count as playing time.
- `ant.chapter`: `{ version: 1, data: { chapterDone, playS, longestGapS, sideDone, births, deaths } }`, a copy for reading only, written after every successful save **from that save** and never read by the game. When M4 becomes `done`, the values are frozen into `end` of `ant.save` in the same write; `chapterDone` is true exactly when `end` is there; keeping on playing does not change them. New colony starts it again. Nothing leaves the computer.

### 9.4 As built (slice 2)

**Save (`game/save.ts`)**
- In it now: `seed`, `playS`, `gapS`, `longestGapS`, `store`, `nestmates`, `brood`, `eggTimer`, `energy`, `health`, `sources`, `counters`. Since slice 3 also `quests`, `m1Units`, `s2` (see 5.1), since slice 4 `loads` (only the dumped ones; the others are in the wall again after loading). **Not yet:** `s1Step`, `s1TickDead`, `end`, `counters.chapterSeen`, and their repair rules. Each slice adds its fields to `SaveData`, `repair` and `snapshot` with the defaults of §9.2; the version stays 1, and saves written now load. Until M2 is `done` the brood is cut to 4 places. `loose` was added on 2026-12-24 (§3.1), `carried` and `load` later that day; saves without them load.
- `eggTimer` is one number for two clocks: while the safety net is needed the time it has waited, otherwise the time since the last paid egg. While she does not lay for food (before M1 is done) that second clock stands at 0, also after loading, and starts with M1. Ages of the young are whole seconds, so a reload takes less than a second from each.
- `counters.deaths` counts nestmates and ants of the player. `longestGapS` is at least `gapS`. A source that has food has `empty` 0. The random numbers go on from `seed` + `playS` in ticks, + 1 for the ticks, + 2 for the caretakers.
- `Store`: while more than 60 units are there, a gap on the pile is filled with fruit, then seed, then meat, no longer in the order in which they came in. Otherwise nothing changed.
- `Autosave` decides when. A birth or death that happens while saving is not allowed is saved as soon as it is. After a failed write it tries again 30 s later. The same broken text is not copied twice.
- **For the boss:** call `Session.startBattle()` inside the tick before the fight: that tick is still saved, from the next one on nothing is, until `endBattle()`. The start screen then shows its text by itself.
- `ant.chapter`: `chapterDone` false and `sideDone` 0 until slice 3; now `sideDone` counts, `chapterDone` comes with M4, and a step of a quest is progress like a birth.
- A write of 60 ants takes 0.6 ms at most (836 bytes).

**Pages (`src/ui`)**
- New colony after a question does not delete the old save; the first save of the new colony replaces it (30 s, `Esc`, or closing the page). Its seed is random. The question also comes when a game stands in memory only.
- Died out: **Start again** deletes the save and leads to the start screen, without Continue. Until F-08 `Enter`, `Esc` and every loss of the mouse did so.
- Behind the first page stands the saved colony, or the new one, seen from beside a searching nestmate; behind `Esc` what the player saw. The simulation stands still.
- `Esc` is noticed as a key and as the loss of the mouse; within 0.25 s after the start screen has opened it does not close it again. Losing the mouse in another way, such as changing windows, opens the start screen too.
- "The colony is saved" is told once per browser, stored in `ant.hints`. When this happens on leaving play, it stands on the start screen.
- **Messages** (`ui/messages.ts`): each stands for 3 s, the next waits. What happened in the game ("A new ant is born", "The room is larger now", quests) comes before what the page says ("The colony is saved", the mouse, storage), which steps back for it and is told afterwards. The same words wait only once. A new colony forgets them.
- Settings: automatic camera, mouse sensitivity, invert, reduced motion. Quality is stored but changes nothing yet, so it is not shown; the sound has its own group ([sound.md](sound.md) §5).
- Failed files give the message with **Retry** (loads the page again); there are no silent retries. The dots count files, not bytes. A lost graphics card saves and offers **Reload**.
- `?play` starts a new colony with seed 1 at once and neither reads nor writes a save.

**Tests:** `save.test.ts` covers Q11, `queen.test.ts` Q17, as far as the systems exist. `e2e/menu.spec.ts` and `e2e/save.spec.ts` cover the parts of Q13 and Q14 about the start screen, question, reload, broken and blocked storage; `e2e/boss.spec.ts` those about march, fight and retreat; `e2e/chapter.spec.ts` the first quest, digging and the chapter page; `e2e/nettle.spec.ts` Nettle; `e2e/screens.spec.ts` every page by keys and mouse, and the failures. The whole list stands in §12.

## 10. Architecture

| Path | New or changed |
|---|---|
| `src/sim/brood.ts` | Queen, eggs, stages, places |
| `src/sim/nestmates.ts` | 60 places, `unborn`, `marching`, `homing`, digging helpers |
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
   *As built (2026-12-23):* median per frame at the mound 11.5 ms (before 16.1 to 17.2), trail 10.8, store 9.7, queen's room 10.4; running 141 fps on average, 1% low 46. No quality setting was lowered. How: `docs/architecture.md`, "How the forest stays fast".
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
| Q18 | Loose food (§3.1): resting places, fall, fetching, trail beside obstacles, saving; growth of the table with 4 and 10 places; nothing lost or doubled when carriers die or the game is loaded | unit `rest.test.ts`, `trail.test.ts`, `food.test.ts`, `nestmates.test.ts`, `save.test.ts`; `loose.long.test.ts`, `growth-*.long.test.ts`, `carcass.long.test.ts` |
| Q1 | Growth: more than 60 births and deaths in one game, places given back; cost, order of kinds, last 2 units, places, stages, 60 limit, free eggs, last brood becomes the player (§3) | unit `brood.test.ts`, `session.test.ts` |
| Q2 | Digging: stages, distance, loads, dumping by place, helpers, never more than 9, helper dies, is taken over or called away; soil is no food (§4) | unit `dig.test.ts`, `nest.test.ts` |
| Q3 | An ant can walk through D in every stage; soil to other parts ≥ 0.8 | unit `airworld.test.ts` |
| Q17 | The player cannot enter Orsa's capsule from any side, slides along it, is pushed out gently when placed inside, and never gets stuck between her and a wall (§5) | unit `session.test.ts` or beside the code |
| Q4 | Talking: distance, order of `E`, next, closing by distance and hurt, only the last line counts (§5) | unit `dialogue.test.ts` |
| Q5 | Choice of lines by priority; every quest and character has all its lines; none over 90 characters; ids and texts equal the story file | unit `lines.test.ts` |
| Q6 | Quest states, goals, openings, rewards, tracking (§5) | unit `quests.test.ts` |
| Q7 | S1 and S2: places free of obstacles, the extra tick, following, three blades for seeds 1 to 20 | unit `quests.test.ts` |
| Q8 | Nettle: following, fighting, down and back, wait, never counted or taken over (§6) | unit `companion.test.ts` |
| Q9 | Boss: every row of the table, damage by side and state, holding, acid in the face, leap, losing, asleep before M4, march with 11 and 12 (§7); all 12 marchers: 8 places, 4 waiting, replacement; no target during and before a leap; asking twice, `homing` with scent and `R` on the way, cleaning up after win, loss and time limit | unit `spider.test.ts`, `boss.test.ts` |
| Q10 | Three scripts for seeds 1 to 10, with real movement. *Together*: 12 marchers, bites the belly while it is held, moves out of its front otherwise, `R` when it can: wins in 45 to 180 s, at least 6 marchers live. *Circling*: alone, always behind it, bites and sprays when it can: boss at 540 or more at every moment, for 600 s, with health and energy kept full by the test. *Careless*: 12 marchers, player stands in front: player dies | unit `spider.long.test.ts`, *Circling* in `spider-alone-1` and `-2.long.test.ts`; other players: `spider-players.long.test.ts` |
| Q11 | Round trip in every state and step of every quest and for each source full, half and empty; every range, default, repair and rejection of §9.2; both copies, failed copy, failed write; no save in a fight and again after it; loading a finished chain twice changes nothing and gives no reward twice; a colony of one ant; every step of S1; her tick killed before the quest; `nestmates` as text; M1 active with M2 and M3 done; a store of 6000; frozen figures after playing on, and with a failed write between the two keys; the save at the start of a fight; figures of §9.3 across a reload and after the end | unit `save.test.ts` |
| Q12 | A script finishes the main quests in 600 to 1800 simulated seconds for seeds 1 to 3, through the inputs of the session only: fetches from F1 and F2 laying scent, eats at energy 30, then digs with `R`, then meat from F3, marches and fights as in Q10 *Together*. Budget it must meet: from 13 ants to 20 are 7 births, 3 free, 4 paid = 4 meat and 8 fruit or seed, 2 in reserve, about 1 meal per 170 s, plus 3 for every ant lost. Same inputs, same state | unit `chapter.long.test.ts` |
| Q13 | Real keys: new colony → talk to Orsa → deliver 5 → eggs are seen → reload → Continue shows the same colony | E2E `chapter.spec.ts`; the pieces are put into the mandibles by the hook |
| Q14 | Real keys with test hooks: dig one load, dump it; free Nettle; fight won; chapter page; keep playing; replace dialog by keyboard; walking to Orsa with real keys and finishing her lines; retreat from the fight into the nest, after which a save is written; `Esc` in play and in a fight, Continue from memory also with blocked storage, settings and cancelling back to the start screen | E2E `chapter.spec.ts` (digging, queen, chapter page), `nettle.spec.ts`, `boss.spec.ts` (fight, retreat, `Esc` in it), `menu.spec.ts`, `save.spec.ts`, `screens.spec.ts` (question, settings, blocked storage) |
| Q15 | Frame rate of §1 at 30 ants outside and in the nest, and in the fight with 12 marchers | `e2e/chapter-perf.bench.ts`, `npm run bench:chapter` |
| Q16 | Fixed views match approved pictures: Orsa, Tilly with brood, Old Bark, Nettle, D before and after, the boss lifting and held, dialogue, start screen, chapter page; the same pictures give the contrast; live region, focus order and reduced motion | world: E2E `chapter-visual.spec.ts`; pages, dialogue and contrast: `screens-look.spec.ts`; live region, focus order, reduced motion: `screens.spec.ts`. Approved by an independent reviewer, [look review 3](reviews/screens/look-r3.md) |

**Benchmark for Q15:** seed 1, High, 2560×1440, first person, 5 s warm-up, 20 s of measuring while the view turns once round: (a) on the mound at (3, −6) with 30 ants out; (b) centre of N with 4 brood and 6 caretakers; (c) the fight, 3 from the boss, 12 marchers whose health the hooks keep full. Also measured: time to the first picture, at most 1.0 s more than before the chapter.

**Result, 2026-12-24** (average / slowest hundredth, pictures a second): (a) 118.8 / 46.5, (b) 135.6 / 51.3, (c) 111.8 / 45.3; wanted 60 / 45. The slowest hundredth has almost no room in (a) and (c). After look review 2, one run of the same day: (a) 134.9 / 54.7, (b) 171.7 / 54.9, (c) 124.3 / 54.9, because a late picture no longer waits for the browser's next call (`Turns.next`). First picture: 3.96 s before the chapter, 3.92 s now.
The comparison needs two built games, so it skips itself without them: `git archive c1799d7` into a folder outside the repository, `node_modules` linked and `public/assets` copied there (it is not in git), `vite build` in both, `vite preview` on two ports, then `BEFORE_URL=… AFTER_URL=… npm run bench:chapter -- -g "first picture"`.

Coverage at least 90% of lines and branches per file in `src/sim` and `src/game`. New E2E tests run twice.

## 13. Owner decisions (2026-12-23)

1. Building the colony is the main goal; quests, side quests, characters and bosses serve it. Racing is a separate mode, later.
2. Characters speak in short text.
3. First chapter: growth, 3 main quests before the boss, 2 side quests, the spider as boss.

## Review log

| Phase | Round | Reviewer | Blockers / should / nits | Result | Link |
|---|---|---|---|---|---|
| spec | 1 | codex | 10 / 10 / 1 | blocked, all answered | [r1](reviews/chapter-1/spec-r1.md) |
| spec | 2 | codex | 3 / 6 / 0 | blocked, all answered | [r2](reviews/chapter-1/spec-r2.md) |
| spec | 3 | codex | 3 / 6 / 0 | blocked; none disputed, all answered; to the owner | [r3](reviews/chapter-1/spec-r3.md) |
