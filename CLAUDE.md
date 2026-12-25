# Ant simulator

A realistic game about an ant colony. The main game is **building the colony**; quests, characters and bosses serve it.
Racing is a separate mode for later. Desktop Chrome first, mobile or another engine later.

## Rules that always apply

1. **Spec first.** Every feature has a specification in `docs/specs/<feature>.md` before its code: why, behaviour, data, architecture, test plan.
   It is reviewed independently (skill `feature`, settings in `.claude/feature-workflow.md`). The owner has approved going on without waiting, see "Decisions without waiting".
   When behaviour changes, the spec changes in the same commit. Bug fixes that change no intended behaviour need no spec.
2. **The game can be ported.** Rules, numbers and content know nothing of the engine or the browser. See `docs/architecture.md`.
   - `src/sim`: the world and its rules. Imports nothing from outside `src/sim`.
   - `src/game`: sessions, quests, camera, saving. Imports only from `src/sim` and itself.
   - `src/render`, `src/input`, `src/ui`: Three.js, browser, screens. They show the state and pass on input; **they decide no rules**.
   - What the rules need from outside comes in through a small interface (`World`, `Body`, storage).
   - `npm run lint` enforces the imports, the browser globals and `Math.random`. Never switch these rules off to get something through.
3. **The same game every time.** Fixed 30 steps per second; all chance comes from `Rng` with the seed of the session; no clock and no frame rate in the rules.
4. **Content is data.** Lines, quests, layouts and balance numbers are tables, not spread through the code. Spoken lines have their source in `docs/story/`.
5. **Tested.** At least 90% of lines and branches per file in `src/sim` and `src/game`. Pictures and real keys are checked in the real game.
6. **Speed is a feature.** Measure before and after every change that draws something new. Goal: 60 frames per second at 2560×1440.
7. **Documents stay true.** A new system, interface or dependency goes into `docs/architecture.md` in the same commit; a decision that is hard to undo into `docs/decisions.md`; a new asset with its licence into `ASSETS.md`.

## What we build and in which order

`docs/vision.md` says what the game is; **`docs/roadmap.md` is the one list of features, ideas and faults.** Read it at the start of every session and when the owner asks what is next.

- The owner says "idea: ..." or "bug: ...": add it to the list with the next free id, say so in one line, and go on with the current work.
- Work comes from **Now** and **Next**, from the top. Nothing is built that is not on the list. Something new only goes first when the owner says so.
- Hold new ideas against the vision, and say so if one does not fit.
- A finished feature moves to **Done** in the same commit; the next one moves up to **Now**.
- When it is not known whether an idea is fun, build a rough version to play first, then write the spec.

## Unreal first, the web version rests (owner's choice, 2026-12-25)

- **Work on the web version has stopped.** It stays in this repository as the playable reference: rules, content, story, numbers. No polish, faults or new features there unless the owner asks.
- **Now: a test scene in Unreal Engine 5.9** (F-15): nest entrance, one tunnel, one walking ant in first person, compared with the web version on the Mac and on a phone. The owner wants the best 3D graphics, and later Android, iOS, tablets and Mac. After the comparison the owner decides about moving the whole game.
- In Unreal, as much as possible is made by code and scripts (C++, Python), without the visual editor; the owner plays and judges.
- The owner allows Claude to use the Epic Games Launcher and Unreal Engine on this Mac. Signing in, accepting licences and paying stay with the owner.

## Decisions without waiting (owner's rule, 2026-12-23)

- The owner approves the suggestions made so far and wants all planned tasks (`docs/roadmap.md`) done one after the other, **without waiting for a decision**. The owner tests later and reports then.
- Where advice or a second opinion is needed, **ask an independent reviewer** (Codex, otherwise a fresh subagent), decide, and go on.
- Where a spec says "the owner sees", "plays" or "decides": save the pictures or the choice, note it under "For the owner to test" in the roadmap, and go on.
- Decisions made this way are written down with their reason in `docs/decisions.md` or the spec, so that the owner can change them later.

## How we work: main session and subagents

**All tasks follow the orchestrator pattern (owner's rule):** the main session passes each task to a subagent, which implements it in a fresh context.

- **Main session:** talks with the owner, keeps specs and plan, cuts the work into tasks, hands them out, checks the results, commits.
- **Subagent:** a fresh one per task (`general-purpose`, not a fork). It builds one task, tests it and reports. It does not commit, push, or start further agents.
- **The hand-over contains:** the goal; the spec and its sections; files to read first; what is already known or ruled out; what must not change; the checks to pass; what to report (changes, measurements, open points, deviations from the spec).
- **Never two at once** on the same files, or while one measures speed: they would falsify each other's results. Independent tasks may run at the same time.
- **Before a commit** the main session reads the diff and runs the checks itself; a report alone is not proof.
- What a later task needs to know goes into the spec or `docs/`, because the next subagent sees nothing else.

## Commands

| | |
|---|---|
| Play | `npm run dev` |
| Check before every commit | `npm run typecheck`, `npm run lint`, `npm run test:coverage` |
| Real keys in Chrome, about a minute, opens windows | `npm run e2e` |
| Build | `npm run build` |
| Unreal: rules in C++, 10 s | `npm run unreal:test` |
| Unreal: export ground, nest and walks anew | `npm run unreal:export` |

Units: 1 unit = 1 cm. Work is committed step by step; nothing is pushed or published without the owner's go-ahead.

## Where things are

| File | What it holds |
|---|---|
| [docs/vision.md](docs/vision.md) | What the game is and is not |
| [docs/roadmap.md](docs/roadmap.md) | What is now, next and later; ideas; faults; what the owner can test |
| [docs/specs/](docs/specs/) | One specification per feature; now: [chapter-1](docs/specs/chapter-1.md) |
| [docs/specs/reviews/](docs/specs/reviews/) | What the independent reviewers found, and the answers |
| [docs/story/](docs/story/) | Characters and every spoken line; now: [chapter-1](docs/story/chapter-1.md) |
| [docs/architecture.md](docs/architecture.md) | How it is built, and how to port it |
| [docs/decisions.md](docs/decisions.md) | Decisions and their reasons |
| [.claude/feature-workflow.md](.claude/feature-workflow.md) | Settings of the skill `feature`: checks, reviewer, approval |
| [ASSETS.md](ASSETS.md) | Where pictures and models come from, licences |
| [tools/blender/](tools/blender/) | Scripts that make the models |
