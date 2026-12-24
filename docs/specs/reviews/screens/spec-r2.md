# Spec review: designed screens, round 2

Reviewer: a fresh Claude subagent, 2026-12-24, on commit 706e25b (Codex had reached its usage limit). Reading only.
**Round 1:** S1 to S12 all verified. **Verdict: pass** (0 blockers, 2 should, 9 nits).

| Id | Severity | Where | Problem | Suggested fix | Answer |
|---|---|---|---|---|---|
| T1 | should | §4 shade, §3.2, §4.2, U7, U16 | The shade falls from 78% at 40% of the width to 0 at 62%. Over white, `root` needs 62% shade for 4.5:1 (ends at about 44.5% of the width), `straw` 74% (about 41%). "Ant Simulator" in one line at 84 px ends at about 610 to 660 of 1280 px (estimate): contrast there about 2.4 to 3. No greatest width for notes and Settings rows | Shade at 78% until past the longest word, or the name in two lines (loading page too); greatest width for the text column | fixed: name in two lines, text only from 7% to 40% of the width, shade at least 78% up to 42% (§4, §3.2); U8 measures it |
| T2 | should | §5.3 "Talk box", §5.4 | "Only danger may stand above" an open box, but the alert of the fight is a rank of its own: it is open whether "It will jump. Move!" shows. A box opened on the march can still be open when the fight starts | "Only the alert of the fight and danger", or the start of the fight closes the box; case in U1 | fixed: alert and danger may stand above; the start of the fight closes the box (§5.3, §6); U1, `boss.test.ts` |
| T3 | nit | §4.3 | Passed time covers only `dt`; antennae move with the fourth argument `time` (`lived`), which stands still behind pages; alpha too | In `title`, `dt`, `alpha` and `time` all from the menu's own clock | fixed: `dt`, `alpha`, `time` from the menu's clock (§4.3) |
| T4 | nit | §5.3, `game/hints.ts` | `Hints` saves its list whole, while `Shell.report` ('saved') and `TickHint` ('tick') write to the same `ant.hints`: those can be lost | Save the union with what is stored, as `hinted()` does; a case in U1 or U21 | fixed: union with what is stored (§5.3); U1 |
| T5 | nit | U16 | A unit test of `showLoading()` needs a DOM, which Vitest does not have here | Pure function (share to dots) in unit, the page in E2E | fixed: `dots()` in unit, page in E2E (U16) |
| T6 | nit | §5.2, U20 | Playwright counts an element of class `sr` (1 by 1 px) as visible | Say how U20 decides: by the class or a box larger than 1 px | fixed: "seen" defined (U20) |
| T7 | nit | U2 | Litter is known only from a ray into the built forest, so its distance is no unit test | Stones and Old Bark in U2, litter in E2E or by eye in slice 3 | fixed: litter by eye in slice 3 (U2) |
| T8 | nit | §5.5, §6 | "Nearer than 8" has no unit; `names` needs widths of words; `getComputedStyle` gives `--u` as text | Name the unit, pass the widths, scale from the font size of `html` / 16 | fixed: units of the canvas, widths passed in, scale from `html` (§5.5, §6) |
| T9 | nit | §8 | Slice 1 lists U12 and U16 whole, but they need slices 2 and 4 | Split them | fixed: U12 and U16 split over slices 1, 2 and 4 (§8) |
| T10 | nit | §8 Done | chapter-1 §9.2 (deleted "when `Enter` is pressed") and §12 (`chapter-perf.spec.ts`) change too | Add them | fixed: §5, §9.2 and §12 added (§8) |
| T11 | nit | §7, `package.json` | `bench:sound` runs every `*.bench.ts` | One script per file; `package.json` into §6 | fixed: one script per bench file (§6, §7) |
