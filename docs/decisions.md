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
