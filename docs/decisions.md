# Decisions

Short list of decisions that are hard to undo. Newest last. A changed decision gets a new row that names the old one.

| # | Date | Decision | Why |
|---|---|---|---|
| 1 | 2026-12-23 | Three.js with WebGPU, desktop Chrome first | Runs without installing; realistic light is possible in the browser |
| 2 | 2026-12-23 | Free CC0 assets; creatures from own Blender scripts | No licence costs, models can be made again and changed |
| 3 | 2026-12-23 | First person is the main view, `V` switches | Owner's choice after playing |
| 4 | 2026-12-23 | Building the colony is the main game; racing is a separate mode, later | Owner's choice; gives a reason to come back |
| 5 | 2026-12-23 | Rules are kept apart from engine and browser, checked by lint | Mobile, and perhaps another engine, later |
| 6 | 2026-12-23 | Every feature starts with a reviewed specification | Owner's choice |
| 7 | 2026-12-23 | The main session plans and checks, subagents with a fresh context implement | Owner's choice; keeps the main session clear over a long project |
| 8 | 2026-12-23 | Planned work goes on without waiting for the owner; an independent reviewer gives advice; the owner tests later | Owner's choice |
| 9 | 2026-12-23 | Sound comes before the spider fight | Suggested by Claude, approved by the owner: the game is silent, and sound adds much realism |
| 10 | 2026-12-24 | The queen has a solid body; other characters do not block | From close by one looked into her hollow body; small ones are passed quickly and would get in the way |
| 11 | 2026-12-24 | Growth: egg 60 s, larva 120 s, cocoon 60 s (was 30/40/30); nestmates fetch loose pieces of food from the ground and strengthen the trail, so meat thrown down from the branch is carried home by the colony | In 20 simulated minutes only 1 or 2 of the 4 brood places were in use, so a second nursery would not have been felt. Advice by Codex: with 240 s four places allow 1 birth per minute, ten allow 2.5. Cheaper eggs, free eggs and a second meat source were turned down: they would make growth run by itself |
| 12 | 2026-12-24 | "Room to Grow" asks for 9 loads (3 for each stage) instead of 12 | Digging alone took 218 s of nearly the same trip, and the longest time without progress was 307 s (limit 300). A free egg or meat as reward was turned down: it would hide the problem, not shorten the trips |
| 13 | 2026-12-24 | Old Bark has a solid body too, for the player and for nestmates; changes 10 | He stands beside the entrance, where everybody passes, and nestmates walked through him (B-09). Going round him costs 0.15 s on the worst way |
| 14 | 2026-12-24 | Longshadow is more dangerous and lasts a little longer than first written: turns at 2.2 rad/s (was 1.6), strikes every 1.5 s (2.5), is held for 5 s (6), leaps from 400 health on and every 9 s (300, 12), the player's bite in a hold takes 6 (8); being shaken off costs nestmates 2 (3) | With the first numbers a simulated player who does everything right won in 42 to 47 s (the criterion asks for at least 45), saw 1 to 3 strikes, and lost nobody; a beginner won 9 of 10. Now 51 to 60 s; an average player wins 40 of 40, a beginner 31 of 40, so the second try should be enough for most. The criteria are unchanged |
| 15 | 2026-12-24 | Old Bark calls the march at the talk after his story, not in the same talk | Who has just heard of the spider can first eat, or fetch Nettle; the march lasts only 240 s |
| 16 | 2026-12-24 | Longshadow's breathing warns from 18 on (was 8), the player is kept out of its body by a wider ring than the nestmates, and nobody can be spoken to during the fight | Found by playing in the forest: the fight starts at 10, so the warning never came; the eyes were inside the abdomen; the word "talk" stood there in the middle of the fight. The same wide ring for nestmates was tried and turned down: one got stuck behind it and a fight could no longer be won |
| 17 | 2026-12-24 | If the player and Longshadow die in the same tick, the fight is won. Ants still walking home are not called to a second march; Old Bark then calls nobody and a message says why | The spec left both open. A win taken away by a coincidence would feel unfair; and a march of ants that are still scattered would arrive in pieces. `m4.few` would be wrong there, since the colony is large enough |
| 18 | 2026-12-24 | The sleeping Longshadow is drawn rising and turning to whoever comes in M4, from 27 to 19 away, and the eyes see sharp that far; for the rules it sleeps until 10 | The first sight is the big moment of the chapter and was a dark smear. Changing the rules (waking earlier) would have changed the balance of the fight; a lower bank alone, tried in the game, changed almost nothing |
