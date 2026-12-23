# Ant simulator MVP: "Forager"

| Field | Value |
|---|---|
| Status | Spec and design approved by the owner, 2026-12-23 |
| Workflow phase | implementation (see ~/.claude/skills/feature) |
| Platform | Desktop Chrome with WebGPU, keyboard and mouse |
| Language | English |

## 1. Why

You are one wood ant (*Formica rufa*) on a forest floor, filmed as if through a macro lens. The MVP must prove two
things: that the world looks like macro photography, and that foraging with a responsive colony is fun.

Success metrics (owner play-test, from the run summary in §8):

| Metric | Target |
|---|---|
| First delivery by the player, first run ever (`ant.firstRun`) | within 180 s of run start |
| Nestmates recruited by the player's trail | at least 5 deliveries by nestmates in a won run |
| Frame rate on the M4 Pro at High, 2560×1440 | average ≥ 60 fps, 1% low ≥ 45 fps |
| Realism | owner approves the look-dev screenshots at the design gate |

## 2. Core loop

Leave the nest → find food → bite off a piece → carry it home while laying scent → nestmates follow the scent and
haul too → fill the food store before dusk.

- A run lasts **600 s**. The store target is **30 units**.
- **Won** the moment the store reaches 30. **Lost** at 600 s with less than 30, or when energy reaches 0.
  If the target is reached on the same tick as either loss condition, the run is won. If both loss conditions fall on
  one tick, the reason is exhaustion.
- Ground food totals 26 units, so every win needs at least 4 units that the player carries down from F3. This is
  intended: recruit the colony for F1 and F2, fetch the beetle yourself.
- **Clock:** all times are simulation time (30 Hz ticks); 600 s is 18,000 ticks. A frame runs at most 5 ticks and the
  excess backlog is dropped, so below 6 fps the whole game slows down together. Pausing clears the backlog.
- **Tick order:** input → player movement → bite/pick-up → delivery → energy → nestmates in index order → scent
  update → win/loss check.

## 3. World

- Scale: 1 world unit = 1 cm. Ant body length 0.8. Playable area is a 200 × 200 square centred on the origin.
- Within 10 of the border the ground rises into dense litter. Movement is clamped at the border.
- Nest entrance at the origin. Delivery zone: radius 4 around it.
- Fixed hand-authored layout (no random world): forest soil with displacement, leaf litter, moss, stones, twigs,
  one fallen branch, a tree root, grass blades.
- Climbable: ground, stones, branch, root, large twigs. Small litter and low plants are visual only: no collision.
  Grass blades do not block the ant but can be climbed (§4.1).
- Food sources, always in the same places:

| Id | Kind | Distance from nest | Units |
|---|---|---|---|
| F1 | fallen berry | 30 | 12 |
| F2 | seed cluster | 55 | 14 |
| F3 | dead beetle, on top of the fallen branch | 80 | 20 |

- *As built:* ground detail and litter exist only around the ant and follow it, always with the same content in the same
  place. The nest entrance cannot be entered; the ant walks round its edge. Nestmates are posed on the processor and drawn as
  instances of the ant's parts, with about 42k triangles near the player and 7k further away; the player's ant has about 304k.
  One sun shadow map follows the ant instead of cascades.
- Sun moves from afternoon to dusk over the 600 s: elevation falls linearly from 35° to 3°, colour temperature from
  5200 K to 2600 K. Colour temperature and shadow length follow it; the remaining
  time can be read from the light as well as from the HUD.

## 4. Player ant

### 4.1 Movement
- **Views (owner, 2026-12-23):** the main view is first person, through the ant's eyes; `V` switches to the view from behind
  and back. In first person the body always faces where the player looks, W/S/A/D also walk backwards and sideways, and the
  wheel does nothing. The rest of this section describes the view from behind; surfaces, speeds and falling are the same.
- WASD gives a direction relative to the camera; opposite keys cancel and diagonals are normalised. The body turns
  towards the direction at up to 360°/s and the ant always walks head first, so S turns it round. Shift sprints.
  Mouse orbits the camera; the wheel zooms.
- Walk 5 units/s, sprint 9. Carrying multiplies speed by 0.7. Speed ramps linearly: 0 to full in 0.15 s, and back.
- The ant walks on any climbable surface at any slope, including upside down. "Up" is the ant's own up axis: the surface
  normal smoothed with a 0.1 s time constant. It cannot jump.
- **Surface probes, each tick, first hit wins:** (1) forward along the heading, 0.5 units from the body centre: a hit is a
  wall or inner corner, and the ant moves onto it; (2) local down, 1 unit: normal walking; (3) from 0.5 ahead and
  0.5 below, back towards the body, 1 unit: an outer edge, and the ant wraps round it. Only climbable surfaces count.
- *As built:* a surface tilted less than about 45° against the ant counts as a bump and is walked over, not climbed. A drop
  of more than 0.35 counts as an edge if probe 3 finds one. The normal is averaged over five points under the body.
- **Grass (owner, 2026-12-23):** `C` within 0.75 of a blade in front of the ant grabs it; `C` again lets go and the ant falls,
  unhurt. On a blade W/S go up and down, sideways goes round it (at most 200°/s), and the feet hold both edges. The ant stops at
  93% of the length and steps off by itself when it comes within 0.3 of the ground. In first person the view tilts up to
  24° towards the surface the steeper the ant climbs, on any surface.
- If all three miss, the ant falls along world down (981 units/s², terminal 200) until it hits a climbable surface,
  then attaches to it with no damage. If it is outside the area, more than 1 unit below the terrain, or has fallen for
  2 s, it returns to its last attached position.

### 4.2 Gait
- Six legs, alternating tripod gait. Feet are planted by two-bone IK on the real surface; stance feet do not slide more
  than 0.05 units. Step rate scales with speed. Antennae
  sweep continuously (never still for more than 0.5 s) and point at the nearest non-empty food source within 5 units.
  While the second hint (§6) is active they point at F1 instead, at any distance.

### 4.3 Energy
- Starts at 100, clamped to 0–100. Drains 0.15/s idle (also biting and falling), 0.25/s walking, 0.6/s sprinting.
- Inside the delivery zone the change is +10/s instead of any drain, at no cost to the store. The zone is applied after
  movement, so reaching it on the last tick saves the ant.
- At 20 or below the HUD bar pulses and sprint is disabled.

### 4.4 Food and carrying
- `E` within 1.5 units of a food source: 1.0 s bite, then the ant carries one piece worth **1 unit**. Moving or
  releasing `E` cancels the bite with no effect. Only one piece at a time; `E` does nothing while carrying.
- `Q` drops the piece where the ant stands (since 2026-12-24 it falls to the ground and nestmates fetch it: [chapter-1.md](chapter-1.md) §3.1). The player can pick it up with `E` within 1.5 units, with no bite time;
  the nearest piece wins, then the oldest.
- Being in the delivery zone while carrying delivers at once: store +1. `Q` inside the zone has therefore no effect.
- If a loose piece and a source are both in range, `E` takes the loose piece. An empty source shows its remains only.

### 4.5 Scent
- Hold **Space** to lay food scent (amounts in §5). Free, and unlimited. On a raised surface it lands on the ground cell
  straight below the ant; since 2026-12-24 beside a branch or stone, not under it ([chapter-1.md](chapter-1.md) §3.1).
- Hold **F** for scent vision: the picture desaturates and trails glow. Off on release.

## 5. Colony

- 40 nestmates, simulated at 30 Hz on the ground surface only (they do not climb, so F3 is the player's prize).
- **Scent field:** one `food` field on a 200 × 200 grid (1-unit cells), values clamped to 0–1.
  - Deposit: on entering a cell, and every 0.5 s while staying in it. Player +0.6, returning nestmate +0.15.
  - Per tick, dt = 1/30 s, after deposits: `c += 0.02 · dt · (sum of 4 neighbours − 4c)`, then `c *= 0.5^(dt/60)`. Edges are
    zero-flux. Values below 1e-9 become 0 (housekeeping only; the 1e-6 first planned removed about 2% of an isolated deposit and broke A4). One player pass stays followable for about 60 s (diagonal)
    to 85 s (straight).
  - Reading: sensors and thresholds use bilinear interpolation between cell centres, except where a cell is named.
- **Way home:** a static flow field, computed once at load, gives each free cell its walking distance to the nest around
  obstacles (`homeDist`) and the direction home. Nestmates always know it.
- **States.** At start 10 are searching, spread evenly on a circle of radius 8, and 30 are idle.

| State | Behaviour | Leaves to |
|---|---|---|
| idle | Invisible in the nest | following, by recruitment |
| searching | Random walk: each tick the heading changes by a normal random angle, mean 0, standard deviation 40° × √(1/30) ≈ 7.3°. Turns home at `homeDist` 25 | following when `food` ≥ 0.05 at any sensor |
| following | Sensors 1.2 units ahead at −40°, 0°, +40°; turns to the strongest, ties go straight. On entry faces, among the 8 neighbouring cells with `food` ≥ 0.05, the one with the largest `homeDist` (ties: lowest cell index); if none, directly away from home on the flow field | biting within 1.5 of a non-empty ground source; returning (no scent) within 1.5 of an empty one; lost after all sensors < 0.05 for 5 s |
| lost | Walks home until `homeDist` ≤ 25 | searching at that point; following if a sensor finds scent after 2 s |
| biting | Stands for 2 s, then takes 1 unit | returning with food; returning without scent if the source is empty by then |
| returning | Follows the way home, laying scent only when carrying | at `homeDist` ≤ 4 delivers if carrying, then rests |
| resting | In the nest for 3 s | idle |

- **Recruitment:** every 1.5 s, if any cell with `homeDist` 4–6 has `food` ≥ 0.05, the lowest-index idle ant appears in the
  strongest such cell (ties: lowest cell index) in state following.
- Nestmate speed 4, or 2.8 when carrying. They steer around obstacles and each other. They do not block the player.
- A source never goes below 0. When two ants finish biting the last unit on one tick, the player wins, then the lowest
  ant index. A player who loses the race gets nothing; a nestmate goes to returning without scent.

## 6. Screens and HUD

| State | Behaviour |
|---|---|
| Unsupported | No WebGPU adapter: "This game needs WebGPU. Please use a current desktop version of Chrome." No game loads |
| Loading | Progress bar by bytes. If a file fails after 2 retries: "Could not load the game files." and **Retry** |
| Title | Live view of the nest, game name, **Play**, **Settings**, controls list |
| Playing | HUD: store "12 / 30", time left, energy bar, prompt "E: take food" when in range |
| Paused | Esc, lost pointer lock, or a hidden tab. Simulation and time stop. **Resume**, **Settings**, **Restart** |
| Won / Lost | Result, time, deliveries by you and by nestmates, **Play again**. Lost gives the reason: dusk or exhaustion |

- **Pointer lock:** Play and Resume request it; the run starts or resumes only once it is granted. If refused: "Click to
  capture the mouse", and the next click tries again. Pausing clears held keys and cancels a bite.
- If the GPU device is lost, a "Graphics were reset" message offers **Reload**.
- First-run hints, one at a time in this order, each stored as done in `ant.hints` and never shown again:

| Hint | Done when |
|---|---|
| "WASD to walk, mouse to look" | walked 5 units |
| "Follow the smell of fruit. Hold E to bite" (antennae point to F1 at any distance) | carrying a piece |
| "Hold Space on the way home to call your sisters" | 10 player scent deposits |
| "Bring the food to the nest" | first player delivery |

- Settings, stored in localStorage: quality (Low / Medium / High, default High), mouse sensitivity (0.2–3, default 1),
  invert Y (default off), master volume (0–100, default 70), reduced motion (no camera sway, no depth-of-field pulls, no pulsing;
  default follows the system setting).
- Saved data carries a version and is validated field by field: a missing, unreadable or out-of-range field takes its
  default. If writing fails, the game carries on for the session without saving. A run itself is not saved.
- Menus work by keyboard, with visible focus. HUD text contrast ≥ 4.5:1.

## 7. Look and sound

- *As built:* plants between the camera and the ant fade out in a circle around it, and with less than 1.6 units of room the
  camera rises instead of moving into the ant.
- **Camera, first person (main):** eyes 0.2 ahead of and 0.13 above the body centre, antennae in view, 68° vertical field of
  view, looking up and down to about 70°, never inside geometry. Near things are sharp; only the far background softens.
- **Camera, from behind (V):** macro lens feel. Distance 2–8 units (default 3.5), vertical field of view 35°, never inside geometry.
  Physically plausible depth of field focused on the ant, with the background strongly blurred.
- **Rendering:** three.js `WebGPURenderer` and TSL. HDR forest environment light, one sun with cascaded shadows, ambient
  occlusion, temporal anti-aliasing, subtle bloom, filmic tone mapping. Light passes through leaves and grass.
  Dust and pollen drift in sun shafts.
- **Ant:** Blender script builds a rigged *Formica rufa*: head with mandibles and compound eyes, elbowed antennae,
  thorax, petiole, gaster, six segmented legs with tarsal claws, and short hairs. Dark gaster, red-brown thorax,
  glossy cuticle with fine surface relief. Three levels of detail: about 60k, 12k and 2k triangles.
- **Environment:** Poly Haven scans (CC0), listed with their source in `ASSETS.md`. Textures compressed to KTX2.
- **Size budget:** first load ≤ 120 MB.
- **Quality levels:** Low (half-resolution effects, 1 shadow cascade, no depth of field), Medium (2 cascades),
  High (3 cascades, everything on). Rendering is capped at 2560×1440 pixels and scaled up to larger screens.
- **Sound:** forest ambience, soft footsteps, bite, deliver, win and lose cues; CC0 or synthesised, listed in `ASSETS.md`.

## 8. Run summary (no remote analytics)

When a run ends, one record is added to localStorage `ant.runs` (last 20 kept). When the very first run starts,
`ant.firstRun` is written with result `abandoned`; it is updated at the first player delivery and at the end of that run,
and never by a later run. Restart during a run records `abandoned`; closing the page adds nothing to `ant.runs`.

| Field | Meaning |
|---|---|
| `result`, `reason` | `won` / `lost` / `abandoned`; `dusk` / `exhaustion` / null |
| `durationS` | simulation seconds |
| `firstPlayerDeliveryS` | simulation seconds, null if none |
| `playerDeliveries`, `nestmateDeliveries` | counts |
| `avgFps`, `low1Fps` | see below; null with fewer than 300 samples |
| `quality`, `renderWidth`, `renderHeight` | at the end of the run; `mixed` quality if changed during it |

**Frame-rate definition:** samples are the times between consecutive frames while playing, without the first 5 s of the
run and the first second after each pause. `avgFps` = samples ÷ their total time. `low1Fps` = 1 ÷ the mean of the slowest
1% of samples, rounded up to a whole number (301 samples → 4). Nothing leaves the machine.

**Benchmark:** seed 1, High, render size exactly 2560×1440, all 40 nestmates out on trails to F1 and F2, a scripted 60 s
camera flight nest → F1 → F2 → F3, after a 5 s warm-up, on the M4 Pro.

## 9. Architecture

Vite, TypeScript (strict), three.js, three-mesh-bvh for surface queries, Vitest, Playwright.

| Path | Responsibility |
|---|---|
| `src/sim/` | Pure logic, no three.js rendering: scent fields, nestmates, food, energy, seeded random |
| `src/game/` | Run state machine, 30 Hz fixed step (at most 5 steps per frame), settings, run summary |
| `src/render/` | Renderer, lighting, materials, post-processing, ant animation, scenery |
| `src/input/`, `src/audio/`, `src/ui/` | Input, sound, HTML overlay |
| `tools/blender/` | Scripts that generate the ant and export glTF |
| `tools/assets/` | Asset download and compression, with fixed versions and checksums |

- Rendering interpolates between simulation steps. The simulation is deterministic for a given seed and inputs.
- Nestmates are drawn instanced, with leg animation in the vertex shader.
- Test hooks (`window.__ant`: state, seed, time scale, teleport) exist only in builds with `VITE_E2E=1`.

## 10. Test plan

| Id | Criterion | Test |
|---|---|---|
| A1 | Win, both losses, precedence and reasons on shared ticks, tick order, backlog drop at 5 fps, pause (§2) | unit `run.test.ts` |
| A2 | Energy rates, clamp, zone refill replacing drain, last-tick rescue, sprint lock (§4.3) | unit `energy.test.ts` |
| A3 | Bite, cancel, one-piece limit, drop, pick-up choice, delivery in the zone, last-unit rule (§4.4, §5) | unit `food.test.ts` |
| A4 | Deposit, half-life, diffusion conserving total before decay, an isolated deposit keeping 50% ± 1% of its total after 60 s, straight and diagonal trail lifetimes, interpolation, edges, raised-surface mapping (§4.5, §5) | unit `scent.test.ts` |
| A5 | Every nestmate transition and recruitment; heading spread of the random walk; trail entry on a diagonal trail and with no candidate cell; without a trail no nestmate delivers in 600 s; speeds; steering round obstacles and each other (§5) | unit `nestmates.test.ts` |
| A6 | Player walks F1 → nest along the way home at 3.5 units/s laying scent, once; at least 5 nestmate deliveries within 180 s of arriving, for seeds 1–20. The same from F2, and with a trail that bends round an obstacle | unit `colony.test.ts` |
| A7 | Speeds, diagonals, sprint; floor → wall → underside → outer edge fixtures; falling, recovery, border clamp (§4.1) | unit `locomotion.test.ts` |
| A25 | Grass: grab only near and in front, climb, tip, going round, head down, stepping off, letting go, all feet on the blade; steep view (§4.1) | unit `stems.test.ts`, `camera.test.ts` |
| A8 | Defaults, per-field validation, failed writes, run cap of 20, first-run record (§6, §8) | unit `storage.test.ts` |
| A9 | Stance feet slide ≤ 0.05 units; tripod order; step rate rises with speed; antennae keep moving, track food within 5 units, and track F1 during the hint (§4.2) | unit `gait.test.ts` |
| A10 | Title → play → bite F1 → deliver; store shows 1 / 30; prompt appears in range | E2E `forage.spec.ts` |
| A11 | Pause on Esc, lost pointer lock and hidden tab; time stops; keys cleared; bite cancelled; lock refused; resume; restart | E2E `pause.spec.ts` |
| A12 | Won and Lost screens with reasons, and the run record written | E2E `result.spec.ts` |
| A13 | Unsupported, load failure with retry, device lost | E2E `failure.spec.ts` |
| A14 | Settings persist and take effect; keyboard-only menus; focus; contrast ≥ 4.5:1; hints in order and once; reduced motion | E2E `settings.spec.ts` |
| A15 | Frame-rate targets in the benchmark of §8; first load ≤ 120 MB | E2E `perf.spec.ts` |
| A16 | Fixed views (nest, berry, branch, dusk, scent vision) match approved images | E2E `visual.spec.ts` |
| A17 | Climb the branch and take from F3; nestmates never reach it | E2E `climb.spec.ts` |
| A18 | Sound cues fire on their events; volume 0 is silent | E2E `audio.spec.ts` |
| A19 | A scripted full run wins before dusk with real inputs: trails from F1 and F2, then at least 4 from F3 | E2E `fullrun.spec.ts` |
| A20 | Camera zoom limits and never inside geometry; F-release ends scent vision | E2E `camera.spec.ts` |
| A21 | Same seed and inputs give the same state hash after 18,000 ticks | unit `determinism.test.ts` |
| A22 | The production bundle contains no `__ant` hook | unit `bundle.test.ts` |
| A24 | Sun elevation and colour temperature at 0, 300 and 600 s, falling throughout (§3) | unit `daylight.test.ts` |
| A23 | Frame-rate formulas sample exclusions, rounding at 301 samples (§8) | unit `fps.test.ts` |

## 11. Not in the MVP

Everything here that concerns enemies, the nest, resources and the colony is planned in [colony.md](colony.md).

Enemies and combat, the inside of the nest, brood and queen, colony management, other castes or species, weather, random
worlds, saving mid-run, gamepad, mobile, other browsers, online features.

## 12. Risks

| Risk | Response |
|---|---|
| A scripted ant may not reach "ultrarealistic" in close-up | Built first, judged at the design gate. Fallback: buy a rigged model |
| Browser graphics stay below Unreal's film-like quality | Small scene, macro depth of field and scanned assets play to the strengths |
| Walking on scanned meshes can jitter | Simplified collision meshes and smoothed normals; prototyped in the first slice |

## 13. Phases

1. **Look-dev (design gate):** ant model, lighting, one square of forest floor, HUD screens. Owner judges the look.
2. **Slices:** pure simulation → locomotion and gait → world → colony rendering → HUD and menus → sound → tuning.
3. **Code review, E2E, owner play-test.**

## 14. Owner decisions (2026-12-23)

1. No enemies in the MVP: dusk and energy are the pressure. A predator is the first candidate afterwards.
2. The automated coverage gate applies to game logic only; graphics are checked by screenshots and frame-rate tests.
3. A local git repository is used, with a commit per slice. Nothing is pushed without the owner's go-ahead.
4. First person is the main view and V switches to the view from behind. The screens and in-play pictures of the design are
   redone for first person and reviewed again before the HUD slice.

## 15. Definition of Done

All A1–A24 pass, coverage gate met, no open review blockers, `ASSETS.md` complete, owner has played a full run.

## Review log

| Phase | Round | Reviewer | Blockers / should / nits | Result | Link |
|---|---|---|---|---|---|
| spec | 1 | codex | 6 / 7 / 0 | blocked, all answered | [r1](reviews/mvp-forager/spec-r1.md) |
| spec | 2 | codex | 1 / 5 / 0 | blocked, all answered | [r2](reviews/mvp-forager/spec-r2.md) |
| spec | 3 | codex | 0 / 0 / 0 | pass; owner approved 2026-12-23 | [r3](reviews/mvp-forager/spec-r3.md) |
| design | 1 | codex | 10 / 4 / 0 | blocked, all answered | [r1](reviews/mvp-forager/design-r1.md) |
| design | 2 | codex | 5 / 5 / 1 | blocked, all answered | [r2](reviews/mvp-forager/design-r2.md) |
| design | 3 | codex | 4 / 2 / 0 | round limit reached; owner approved the look and screens 2026-12-23, props (D15) improved in the world slice | [r3](reviews/mvp-forager/design-r3.md) |
