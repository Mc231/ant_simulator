# Spec review, round 1: unreal-scene

| Field | Value |
|---|---|
| Feature / spec | `docs/specs/unreal-scene.md` |
| Phase | spec |
| Round | 1 of max 3 |
| Reviewer | subagent (general-purpose); Codex could not be reached |
| Date | 2026-12-25 |
| Artifacts reviewed | first draft of the spec, not committed |
| Verdict | blocked (3 blockers) |

## Findings

| Id | Severity | Location | Problem | Why it matters | Suggested fix |
|---|---|---|---|---|---|
| S1 | blocker | §3, §5 `AntCore`, X1–X3 | **The world the ant walks on is not defined, and the list of parts leaves it out.** The web body does not walk on `terrain.height`. `src/render/surface.ts` (`createClimbWorld`, not named in the spec) gives it a softened copy: knots every 0.22, a 5-point average, plus the thatch `mound()` up to 0.25 high. The feet use the exact height plus thatch. `airWorld` joins soil and nest. Stones, bark and branch are a third source (BVH). The spec says only "the web version's height function" and "a table of heights", with no grid step, no word on which surface, and no solids. `AntCore` also lacks `AirWorld` and `plant`. `locomotion.ts` further imports `config` (`DT`, `HALF`), `queen.ts` (`Capsule`, `wayOut`) and `stems.ts`. `PlayerBody` (which way the body faces), the speeds (`WALK` 5, `SPRINT` 9 in `session.ts`) and the 1.5 s inside/exposure state have no home either. | X1 (0.001) and X2 (0.02) depend on which surface is exported. Two engineers would build different ones, and one of them fails. | Name two tables: (a) the softened body surface as its own 0.22 knots, which is exact by construction; (b) the exact foot surface, with its step and allowed error. Add `AirWorld`, `Plant`, `Body` and the speeds to `AntCore`. State that stems and capsules are left out. Say whether stones are solid; if not, record the walks in a world without solids. |
| S2 | blocker | §5, X5 (also X2, X3) | **"The same input gives the same walk at 30, 60 and 144 pictures a second" is not true of the code being translated.** The walking direction comes from `FollowCamera.direction()`. Its `up` and `forward` are smoothed once per picture (`update(dt)`) towards an interpolated, moving target. `Gait.update` also runs per picture. No tolerance is given, and "input" could mean keys or world directions. | On the curved way E–J1 a faithful translation drifts with the frame rate. X5 then fails, or passes only because the test feeds world vectors and proves nothing about the game. | Decide: either step the view frame that steers (and the gait) at 30 Hz and interpolate for drawing, noted as a deliberate deviation; or define recorded input as world move and face vectors per tick. Define "same" as identical body state per tick. Say at which rate the gait is tested. |
| S3 | blocker | §1, §7, X10 | **The speed limits cannot be judged as written.** (a) This Mac's screen runs at **30 Hz** now (the roadmap warns of it too), and nothing is said about vsync or frame caps. (b) On the phone, a run capped at 60 Hz has a median of about 16.67 ms against a limit of 16.7, and one missed refresh is 33 ms, so the result says nothing about headroom. (c) "Slowest hundredth" can be the 99th percentile or the mean of the worst 1%; `e2e/measure.ts` uses the mean. (d) No build configuration: the CSV profiler from §10 is off in Shipping by default. (e) The phone's output resolution is missing ("at least 60%" of what?); the iOS profile sets `r.MobileContentScaleFactor=2`. | Speed answers two of the four questions. The same build could pass or fail by settings alone. | Mac: Development package, vsync and frame cap off, frame time and GPU time both reported, real output 2560×1440 plus render percentage. Phone: state output pixels; measure with `bSupportHighRefreshRates` and a 120 cap, or report GPU time next to the 60 Hz result; allow for jitter (e.g. median ≤ 17.0). Define the slowest hundredth once. |
| S4 | should | §4 table | **"Lumen: not available on iOS" is wrong for 5.9.** The engine has a `METAL_SM6_IOS` platform with Lumen, Nanite and ray tracing marked as supported, and a project switch `bSupportsMetalMobileSM6` ("Experimental"). Epic's 5.9 notes: SM6 on iOS needs iOS 26 and an A17 Pro or better, in Beta, not recommended for production. The paired iPhone 17 Pro Max is new enough; I did not check its iOS version. | The owner would be told "phones cannot have this light", which may be false for this very phone. It bears directly on the decision to move the game. | Keep the mobile renderer as the main phone path. Correct the reason to "beta in 5.9". Add one time-boxed try of SM6 on the phone in slice 5, reported but not required. |
| S5 | should | §2, §4 Lumen | "The nest is one shape", exported as one mesh. Epic's Lumen page says only meshes with simple interiors are supported, that walls, floors and ceilings should be separate meshes, and that a mesh gets 12 cards by default. The nest is a single inside-out shell of about 116,000 triangles, some 30 × 27 × 30 units. | Expect missing surface cache, black or view-dependent bounce light, and leaks: exactly what P2, P3 and the 2% rule judge. | Export the walls in pieces (per tunnel section or blocks of a few units, corners shared). Check the surface cache view in slice 3. Name hardware ray tracing (supported by Mac SM6) as the fallback. |
| S6 | should | §3 scale | The near plane is given as a reason for the scale, but no value is set. Unreal's default is 10 Unreal units = 0.1 game units. The web uses 0.03, and the first-person eye is kept only 0.07 from walls (`EYE_MARGIN`). | With the default, the camera cuts through walls it stands close to, so X8 fails. | Set the near plane to 3 Unreal units (0.03) in the project config and name it in §3. |
| S7 | should | §3, §5, X6 | **The export needs a browser.** `terrain.height` reads JPEGs through `fetch`, `createImageBitmap` with resizing, and `OffscreenCanvas` (`render/ground.ts`). `public/assets` is not in git (download by `tools/assets/fetch.mjs`), and exported meshes are not either. Yet X6 wants everything from a clean checkout "without a window", while §3 says the script exports "once". | `make.sh` silently depends on Node, `npm ci`, network and Chrome. Another JPEG decoder or resizer gives other heights and breaks X1. | List the prerequisites and steps of `make.sh`. Run the export in headless Chrome, or commit the height tables and recorded walks as small data files (this also closes a "Known gap" in `architecture.md`). |
| S8 | should | §3 ground mesh | The hole at the entrance is not mentioned. In the web the ground is one closed sheet, and `terrain.open()` masks pixels in a slanting tube. The rim is hidden by thatch and by the nest mesh, clamped to the exact soil height. | An exported ground mesh would close the entrance, or show a jagged or gaping rim in P1 and P3. | Cut the hole in the export with the same tube (`points[1]`, `points[5]`, `radius[3] − 0.03`) and a fine rim. Add a check that the entrance is open. Include the thatch. |
| S9 | should | §2, §3 | No behaviour at the edge. The ground ends at 40, but `Locomotion` lets the ant walk to 99.5 (`HALF` − 0.5). Nothing is said about walking beyond 12, reaching 40, or into stones. In the web, litter banks up at 88–116 and closes the view. | The player can walk off the table, and P1 and P4 may show the world's edge against the sky. | Stop the ant at e.g. 35 (a parameter of `AntCore`). Say what closes the view: a raised rim, plants, or plain ground out to the sky. |
| S10 | should | §6, §2 | **The picture pairs are not like for like.** The web version also draws Old Bark at (2.6, 3), nestmates, weeds, grass, needles and HUD, and its sun changes with play time. The Unreal scene has none of these, and the sun's direction and strength are not given (`forest_slope` is only the sky; the web adds a separate sun). | An "independent" reviewer can tell the versions apart at once and will judge content, not graphics. | List per picture what is hidden in the web version (possible through the dev hook `__ant`) and which plants and needles Unreal gets. Fix one time of day and copy sun azimuth, elevation, temperature and the vertical view angle (68° first person, 35° behind). Fix the ant's pose for P4. |
| S11 | should | §7 last point | The web speed run is not comparable. The web runs the whole game (40 ants, quests, smell, map, sound) and renders at `scale=0.8`. Its `?gpu` figure times one picture at a time over 200 pictures, not frame intervals over 60 s. | The comparison would flatter Unreal in content and mix two kinds of milliseconds. | Same metric on both sides (frame intervals over the same walk, vsync off as in `nest-way.bench.ts`). Report real render resolution. Hide what Unreal lacks, or state plainly that the web number includes the whole game. |
| S12 | should | §6 P1 | From 6 away the entrance cannot be seen. The eye is about 0.29 above the soil, the mound about 0.8 high at the rim, and the opening faces up. | "Mound and entrance" will show only the side of the mound. | Raise the camera for P1 (free camera, e.g. 2 above the soil, looking down), or place it on the rim. Give every picture as position, target and angle in numbers. P2 and P3 are possible: I computed a free line from the middle of J1 to the opening with 0.49 to spare. |
| S13 | should | §5 "45 rigid parts" | `ant.glb` has **73 meshes: 36 body parts and 37 separate hair or down meshes** (about 304,500 triangles). The legs are not a chain: all segments hang flat under the root, and `render/ant.ts` works out hip, knee and ankle from leg lengths stored as JSON in the node's extras (`rig`). The antennae and `behindEyes` are also render code. | The number is wrong, and leg solving, antennae and head nod are assigned to nobody. The importer may not carry the extras over. | Correct the numbers. Name an `AntPose` part (legs, antennae, behind the eyes), preferably in `AntCore` so it can be tested. Export the rig table as data. Say how the 37 hair meshes are drawn on the phone. |
| S14 | should | §3 conversion, X4 | The meshes reach Unreal by two roads, `ToUnreal` and the glTF importer with its own axis and unit rules. The ant model is in millimetres (scale 0.1), so 1 unit of the file is 10 Unreal units. X4 tests only `AntCore`, and the mapping itself is not written down. | A mirrored or 10× wrong mesh passes X4. | Write the mapping as a formula. Add a check in the imported scene: the left front leg is on the left, and the ant's bounding size and three wall points match exported values. |
| S15 | should | §4 "Nanite for ground, walls" | The exported walls have cells of 0.13 (13 Unreal units) and a relief of at most 0.05. In the web the fine relief comes from shader code and 42,000 pieces of grit. The spec does not say where Unreal's relief comes from. | Nanite adds nothing to a coarse mesh, and P2 is judged on "relief of the walls". | Decide: denser exported mesh displaced from the scans, Nanite displacement, or normal maps plus grit. Give a triangle budget for Mac and phone. |
| S16 | should | §4 "Sharpness" | "Same" temporal upscaling on the iPhone is doubtful. The flag for Unreal's modern upscaler (`bSupportsGen5TemporalAA`) is set for Mac and for iOS SM6, but not for the normal iOS mobile platform. | The planned method may not exist on the chosen phone path. | Name the method per platform (TSR on the Mac; mobile temporal AA with upsampling, or plain screen percentage, on the phone) and test it first in slice 5. |
| S17 | should | §9 order, §10 | Import of `.glb`, packaging and the iPhone are all "not tried yet", and the phone comes fifth, after the beauty work. | The riskiest unknowns (signing, iOS part, phone renderer) surface after most of the effort. | Before slice 1, a short trial: import `ant.glb` by script and package an empty project for the Mac. Right after slice 3, put the undressed nest on the iPhone. |
| S18 | should | §9, §11 | Disk space is not planned: 78 GB free, with the iOS part, derived data, shader caches, a packaged build per platform and a second full checkout for X6 still to come. | A full disk stops the build and the Mac. | Set a floor (e.g. stop below 25 GB free, checked by `make.sh`), delete the X6 copy afterwards, and note the size of the iOS part before installing. |
| S19 | should | §8 X8, X9; §4 | X8 looks only at one picture per second, so clipping between pictures is missed. The J1 darkness rule does not say where or how brightness is measured (linear or after tone mapping, mean or maximum). | Two of the look criteria depend on who checks. | X8: also test in `AntCore` that the eye is at least 0.05 from any wall on every frame. X9: mean linear luminance of a named wall patch against a named soil patch, fixed exposure. |
| S20 | nit | §2 phone, §4 | Missing touch details: size of the stick, sensitivity, how to run, orientation, and which view axis is kept on the wide phone screen. | Small differences between builders. | Landscape only, vertical angle kept, full stick deflection runs. |
| S21 | nit | §2 "Shift runs" | In the web, running costs energy and stops when tired. | Unclear whether to translate it. | Say "no energy; running never tires". |
| S22 | nit | §8 | "90% of its lines" is weaker than the project rule (lines **and branches**, per file). | Contradicts CLAUDE.md rule 5. | Adopt the rule, or state the exception. |
| S23 | nit | §5 | `tools/unreal-export/` is outside `npm run lint` (`src e2e *.ts`) and `tsconfig`. Updates to `architecture.md` and `decisions.md` are not mentioned. | CLAUDE.md rule 7. | Add the folder to both, and list the document updates in slice 1. |
| S24 | nit | §11 signing | Not said where the team id and bundle id live, or that the phone needs developer mode and trust. | The first installation stalls. | Keep the team id in an ignored local config and list the owner's steps. |

**Checked and correct:** 6,600 lines of rules (6,586 counted); START is 6 from the entrance (the web looks elsewhere, the spec's change is clear); tunnel E–J1 is 6.7 long; the assets named are CC0 or own work; 78 GB free; Xcode 26.6.

**Engine claims checked, and how**

Read in the installed 5.9 files:
- Mac SM6 supports Nanite, Lumen, TSR and ray tracing; Mac SM5 has Lumen but no Nanite. Virtual Shadow Maps depend on Nanite support, so the Mac build must run SM6. SM5 and SM6 are both Mac targets by default (`DataDrivenPlatformInfo.ini`, `RenderUtils.cpp`, `BaseEngine.ini`).
- iOS SM6 flags and project switches (`Config/IOS/DataDrivenPlatformInfo.ini`, `IOSRuntimeSettings.h`, `MetalRHI.cpp`).
- Default near plane 10 (`BaseEngine.ini`).
- CSV profiler off in Shipping by default (`CsvProfilerConfig.h`).
- Heat state on iOS is available through `GetDeviceThermalState` (`IOSPlatformMisc.cpp`).
- 120 Hz switch and iPhone 17 Pro Max profile exist.
- The iOS part is indeed not installed (no `Binaries/IOS`).
- Highest Xcode allowed is 27.9 (`Apple_SDK.json`), so 26.6 is within range. I did not find the "excludes only 26.4" claim, nor search for it specifically.

Read on Epic's site, through a tool that summarises pages:
- [Lumen Technical Details](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-technical-details-in-unreal-engine): separate meshes, 12 cards, walls at least 10 cm thick, no Lumen in the Mobile Renderer.
- [5.9 release notes](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-5-9-release-notes): iOS SM6 beta, Xcode 26.1.1 recommended. Only the first half of the page was read.

**Not checked:** headless import of `.glb`, whether extras survive import, packaging by command line, real speed, the size of the iOS part, Epic's licence text. S16 is inferred from the platform flags, not tried.

I also ran two small calculations on the nest code from the scratchpad. No project file was changed, and Unreal and the game were not started.

## Responses (implementer)

| Id | Response | Detail |
|---|---|---|
| S1 | fixed | §3: `soft` (its own knots, 0.22) and `exact` (0.04), both committed. §5: `AirWorld`, `Ground`, `Plant`, `Body`, speeds, `Scene`. No solids; big stones stand only where nobody gets |
| S2 | fixed | §5: view and gait run 30 times a second too, a deliberate difference from the web version; the picture adds the mouse turn not used yet. X5 compares the state of every step; X2 records at 30 steps |
| S3 | fixed | §1, §7: median and 99th percentile, packaged Development build, no limit and no waiting for the screen, 120 Hz on the phone, output size and drawn share reported |
| S4 | fixed | §4: beta in 5.9, tried for at most half a day in slice 7. The first draft was wrong |
| S5 | fixed | §3: walls in pieces; §4: hardware ray tracing as the way out; slice 3 looks for faults |
| S6 | fixed | §3: 3 Unreal units |
| S7 | fixed | §3: exported once and committed; §5: what `make.sh` needs; X6 with the scans in place |
| S8 | fixed | §3 "The hole"; X4 checks a free line through the entrance |
| S9 | fixed | §2: edge at 14 from the entrance; the ground reaches out to 160 with the rim of the web version |
| S10 | fixed | §4 sun, §6 what is hidden, angles and pose, `views.json` |
| S11 | fixed | §7: same measure; stated that the web version runs its whole game at 80% per side |
| S12 | fixed | §6: free camera 2.5 above the soil |
| S13 | fixed | §5: 36 and 37 meshes, `AntPose`, `rig.json`, hair on the phone |
| S14 | fixed | §3 formula, X4 in the finished scene |
| S15 | fixed | §3 "Fine relief" with limits of triangles |
| S16 | fixed | §4: what the mobile renderer offers, tried first in slice 4 |
| S17 | fixed | §9: phone moved to slice 4; import and packaging tried at once, results in §10 |
| S18 | fixed | 25 GB floor in `make.sh`, copy of X6 deleted, size of the iOS part looked at first |
| S19 | fixed | X8 in `AntCore` for each step and between; §4 patch, mean, linear, fixed exposure |
| S20 | fixed | §2 |
| S21 | fixed | §2: never tires |
| S22 | fixed | §8: lines and branches per file |
| S23 | fixed | §5 |
| S24 | fixed | §11 |
