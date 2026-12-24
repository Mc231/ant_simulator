# Code review 4: the fight in the game, end of chapter 1, designed screens

Reviewer: fresh independent subagent (Codex had no connection), 2026-12-24, range a6e8823..91ce696, reading, with trial runs of the rules in a copy. No blockers. Lines are those of 91ce696.

| Id | Severity | Where | Fault | Suggested fix | Answer |
|---|---|---|---|---|---|
| R4-1 | should | `game/save.ts:192`, `ui/shell.ts:56` | "Start screen" on the chapter page does not save that the page was answered: `Autosave.now()` returns null because no tick has passed and `due` is only worked out in `step()`. The page comes again in the next visit. Only the flag is lost. Proved by a run | Compare `turns` and `known` in `now()` too; test `step()`, `seeChapter()`, `now()` without a tick between | open |
| R4-2 | should | `render/play.ts:109, 214`, `ui/shell.ts:76, 115` | Graphics lost while loading. (a) Before the 4th picture: the menu opens under the fault page and takes the keys; Enter plays unseen and saves over the colony. (b) Before the handler is set: no fault page at all. After any loss the loop goes on | A final state `failed` in `Shell` that `ready`, `play` and `open` respect; handler set in `createStage`, an early loss remembered; loop stopped on loss; test before picture 4 | open |
| R4-3 | should | `ui/messages.ts:20, 28`, `ui/hud.ts:112, 129` | For screen readers an old message is said again after every alert of the fight, and it can replace Old Bark's line at the win. Proved by a run | Raise `turn` at the end of an alert only if the message still has time; collect what is said in one tick, write it once; test with alert and message | open |
| R4-4 | should | `game/save.ts` write, clear; `ui/shell.ts:119, 153` | Two tabs overwrite or delete each other's colony without a word. Screens §4.9 names only two other ways to lose a save | Keep the text last read or written, compare before writing and deleting; if it differs, do not write, and say so | open |
| R4-5 | nit | `ui/hud.ts:142` | A dead Longshadow still counts as an enemy near by: health and acid show without a reason | `run.boss.open` | open |
| R4-6 | nit | `ui/hud.css` | Fading of plates and the pulse of danger (§3.3) are neither built nor in §10 | Build, or write down why not | open |
| R4-7 | nit | `ui/pages.ts:43` | Notes on a page are probably not read out: `role=status` arrives with its text. Not tried with a screen reader | Fill it in `sync()`, or `aria-describedby` | open |
| R4-8 | nit | `ui/shell.ts:115` | The read-out stays in the accessibility tree behind the fault page; `dusk` can stay too | Hide both there | open |
| R4-9 | nit | `e2e/chapter.spec.ts:53` | The test of "Start screen" passes even if nothing is saved, so R4-1 went unseen | Read the save at once, reload, Continue, expect no page | open |

Checked, nothing found: lost mouse, hidden tab, reload and Esc during and after dying out; broken and blocked storage; Replace; saving around a fight; at most 4 pictures wait for the graphics card, and a hidden page stops drawing; new colonies again and again leave nothing behind; no clock, frame rate or `Math.random` in the rules.

Not reached: anything that needs a browser; sound recipes, tools and comparison pictures; whether the drawn spider is right again when a new colony begins after a win; the balance of the fight.
