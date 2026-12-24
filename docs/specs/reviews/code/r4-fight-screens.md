# Code review 4: the fight in the game, end of chapter 1, designed screens (F-08)

Reviewer: fresh independent subagent (Codex could not connect), 2026-12-24, commits a6e8823..91ce696, reading only, with short trial runs of its own. No blockers.

| Id | Severity | Where | Fault | Suggested fix | Answer |
|---|---|---|---|---|---|
| R4-1 | should | `ui/shell.ts` leave, `game/save.ts` Autosave.now | "Start screen" on the chapter page does not save: `now()` does not see that `chapterSeen` changed, so the page comes again after a reload. Reproduced. The E2E test plays 20 ticks before it looks and cannot see it | `now()` also goes on when `turns !== known`; unit test, and E2E with a live end and a reload at once | open |
| R4-2 | should | `render/play.ts`, `game/save.ts` write, clear, `ui/shell.ts` bury | A second tab overwrites or deletes a newer save without a word | Remember the text last read or written; if the stored one differs, do not touch it and say so; read again on Continue at the title | open |
| R4-3 | should | `render/play.ts`, `ui/shell.ts` ready, graphicsLost | Graphics lost before picture 4: the menu opens behind the fault and takes the keys; the colony can run unseen. After any loss the loop never ends | A final state in which `ready`, `open` and `play` do nothing; stop the loop; test a loss before picture 4 | open |
| R4-4 | should | `ui/messages.ts`, `ui/hud.ts` speak | After each order in the fight an old message goes to the live region again (reproduced); the line at the win is overwritten and never read out | Raise `turn` only while a message still has time; write once per tick; test U6 with a message and an order | open |
| R4-5 | should | `input/controls.ts` blur, `ui/shell.ts` | Without the mouse lock a window that loses the focus plays on, at full speed: the ant can die unattended, and that is saved | On `blur` in play the same as a lost mouse | open |
| R4-6 | nit | `ui/hud.ts` | A dead Longshadow still counts as an enemy nearby (reproduced) | Use `boss.open` | open |
| R4-7 | nit | `render/stage.ts` loop | An error in a picture uses up one of 4 places for good; after four the game stands still without a message | `try/finally`, count down on rejection too | open |
| R4-8 | nit | `render/play.ts`, `game/hints.ts` TickHint | The hint about ticks uses up its 20 s while it cannot be seen | Count only while it is shown | open |
| R4-9 | nit | `ui/pages.ts` | Notes on the start page are not read out | Fill after insertion, or `aria-describedby` | open |
| R4-10 | nit | `ui/hud.css` | Plates do not fade and danger does not pulse, against screens §3.3 | Build it, or decide in §10 | open |
| R4-11 | nit | `render/play.ts` | How far an ant smells a tick is decided outside the rules | Into `src/game` with a test at 5 and 5.6 | open |

Looked at without a finding: dying out and `bury`, Replace, broken and blocked storage, saving around the fight; keys reaching two pages; hidden pages draw nothing; no clock, frame rate or `Math.random` in the rules; no listeners added by new colonies.
Not reached: anything in a real browser, graphics memory over many colonies, sound recipes, shapes in `spider.ts` and `hollow.ts`.
