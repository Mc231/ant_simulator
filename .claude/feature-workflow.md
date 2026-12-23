# Feature workflow config: antsimulator

Read by the global `feature` skill.

## Project
- Platforms: web (desktop Chrome with WebGPU). No parity rule.
- Rule files: `CLAUDE.md`, `docs/architecture.md`, this file.

## Spec
- Spec folder: docs/specs/ ; review folder: docs/specs/reviews/<feature>/
- Template: the sections of docs/specs/mvp-forager.md

## Owner approval
- Given in advance for everything on `docs/roadmap.md` (2026-12-23): after a passed review go on, do not wait. See `CLAUDE.md`, "Decisions without waiting".

## Reviewer
- Preferred: codex (fallback: fresh general-purpose subagent). Extra local reviewer: none.

## Design
- Tool: the real renderer. The design artifact is a look-dev scene (`/?scene=lookdev`) plus HUD screens as
  static HTML, because a flat mock-up cannot show whether the realism target is met.
- How a reviewer reads it: PNG screenshots in docs/specs/reviews/<feature>/design/.

## Implementation
- Per-slice gates (repo root): `npm run typecheck`, `npm run lint`, `npm run test:coverage`
- Coverage: 90% lines and branches, total and per file, for `src/sim` and `src/game` (pure logic).
  `src/render`, `src/ui` and `src/main.ts` are verified by E2E and screenshots instead.
- Git: local repository, one commit per slice (owner approved 2026-12-23). Never push without the owner's go-ahead.
- CI: none yet.

## E2E
- `npm run e2e` (Playwright, installed Google Chrome, headed so that WebGPU uses the real GPU); new tests run twice.
- Analytics check: none; the run summary in localStorage is checked instead.

## Beta and submission
- None for the MVP. Publishing anywhere needs the owner's go-ahead.

## Metrics
- Owner play-test, read from the local run summaries.
