# Requirement traceability matrix

This matrix maps the P0 requirements delivered in the Cadence v0.1.0 technical preview to implementation, evidence and honest status. Row identifiers are the programme’s P0 register keys; descriptions paraphrase the requirement so the matrix can be read without the original specification. P1 features were not authorised and are not included.

## Status definitions

- **PASS** — implemented and covered by the cited automated check(s) on this release candidate, or by a recorded manual artifact where stated.
- **FAIL** — a required check failed; none are recorded as PASS in that state.
- **NOT RUN** — not verified, not available, or outside the authorised release scope.
- **N/A** — deliberately excluded by scope or policy.

## P0 requirements

| ID | Requirement | Implementation | Verification evidence | Status | Limits / follow-up |
| --- | --- | --- | --- | --- | --- |
| P0-01 | Free, local-first, privacy-conscious app with no backend, accounts, AI grading, recording, telemetry, remote runtime assets or automatic marking | `src/App.tsx`, `src/pages/*`, `index.html`, CSP, `src/persistence/db.ts`, `src/pwa.ts` | `scripts/check-release.mjs` scans app source for network APIs, remote asset URLs, analytics/vendor identifiers and required CSP/manifest; `tests/e2e/app.spec.ts` exercises the app without an external service | PASS | Manual security review / penetration test NOT RUN. Host access logs are outside app control. |
| P0-02 | Author rubric revisions as immutable snapshots; old sessions retain their frozen rubric | `src/domain/validate.ts`, `src/domain/invariants.ts`, `src/persistence/repository.ts`, `src/pages/RubricEditorPage.tsx` | `tests/unit/rubric-properties.test.ts` (4 tests), `tests/integration/repository.test.ts` revision tests | PASS | Rubric editors are validated by unit/integration tests; no separate browser editor flow is automated. |
| P0-03 | Seed original starter rubrics once as `draft_review_pending`; require acknowledgement before real use | `src/content/starter-rubrics.json`, `src/persistence/repository.ts`, `src/domain/transitions.ts`, `src/pages/SetupPage.tsx` | `tests/unit/rubric-properties.test.ts` starter test, `tests/integration/repository.test.ts` backup/erase and seed behaviour, browser erase-all flow confirms no silent reseed | PASS (mechanics) | Educator validation of starter content is **NOT RUN**; see `docs/CONTENT_REVIEW.md`. |
| P0-04 | Exact scoring policy `cd-score-v1` with integer ticks, basis-point weights, exact fractions, display-only rounding and exact band matching | `src/domain/score.ts`, `src/domain/types.ts` | `tests/unit/scoring.test.ts`: 32 tests covering CD-G01–G30 plus explicit-zero/unassessed and malformed fraction/tick checks | PASS | Arithmetic exactness does not validate rubric quality or teacher judgements. |
| P0-05 | Session setup for individual or paired mode, roster import (strict CSV or simple list), preview, unique references and limits | `src/domain/roster.ts`, `src/persistence/csv.ts`, `src/pages/SetupPage.tsx` | `tests/unit/roster-csv.test.ts` (11 tests), `tests/unit/session-transitions.test.ts` pairing tests, browser demo setup | PASS | 500 candidates per session; 1 MiB roster input; browser CSV setup UI is not separately automated. |
| P0-06 | Live workbench: active-turn gating, independent paired sheets, step/typed/keyboard marks, explicit zero, clear, notes, snippets and convenience-only timer | `src/pages/SessionPage.tsx`, `src/domain/transitions.ts`, `src/domain/timer.ts` | `tests/unit/session-transitions.test.ts` (13 tests, including timer), browser flow marks five criteria and confirms exact total | PASS | Keyboard shortcuts and timer are verified in source/unit tests; physical touch-device manual test NOT RUN. |
| P0-07 | Explicit finalisation stores an immutable final snapshot; transactional saves, worker isolation not relevant, optimistic concurrency and idempotency protect records | `src/domain/transitions.ts`, `src/persistence/repository.ts`, `src/pages/SessionPage.tsx`, `src/pages/ReviewPage.tsx` | `tests/integration/repository.test.ts` (9 tests: atomic snapshots/audit, idempotency, compare-and-set, rollback, backup, delete), browser finalisation flow | PASS | No multi-device editing exists by design. |
| P0-08 | Reasoned amendments prepare a proposed revision while the current final stays in force; commit appends a new final revision; cancel leaves the final untouched | `src/domain/transitions.ts`, `src/pages/ReviewPage.tsx`, `src/pages/SessionPage.tsx` | `tests/unit/session-transitions.test.ts` amendment tests; browser flow starts amendment with reason, edits mark, commits Rev 2 and observes reason in Review | PASS | UI browser coverage is one representative amendment, not every validation branch. |
| P0-09 | Void final with reason and target state; absent/excused with reasons; status correction; add/remove roster rules; close/reopen with incomplete acknowledgement | `src/domain/transitions.ts`, `src/pages/ReviewPage.tsx` | `tests/unit/session-transitions.test.ts` (void, status, close/reopen, add/remove tests); browser flow voids final to Not started and observes retained history | PASS | Close/reopen and acknowledgement branches are unit-tested; not all have browser automation. |
| P0-10 | Formula-safe class CSV export with final-only default, optional separately labelled draft columns, hidden notes and labels by default | `src/persistence/csv.ts`, `src/domain/reports.ts`, `src/pages/ReviewPage.tsx` | `tests/unit/roster-csv.test.ts` CSV export tests; browser downloads class CSV and asserts header, candidate row and `finalised` state | PASS | Spreadsheet application rendering is not opened in automated tests. |
| P0-11 | Standalone student report HTML using an explicit allowlist, excluding private notes, partner and class data; blank mark sheet HTML | `src/domain/reports.ts`, `src/pages/ReviewPage.tsx`, `src/pages/LibraryPage.tsx` | `tests/unit/reports-backup.test.ts` allowlist, escaping, eligibility, latest-revision and blank-sheet tests; browser downloads and inspects student report | PASS | Visual print/PDF and screen-reader review of generated reports NOT RUN. |
| P0-12 | Full backup export, bounded strict import, conflict preview, merge without overwriting divergent records, explicit destructive replace, readback verification | `src/persistence/backup.ts`, `src/persistence/repository.ts`, `src/pages/DataPage.tsx` | `tests/unit/reports-backup.test.ts` (8 tests), `tests/integration/repository.test.ts` (9 tests), browser backup → integrity → erase → merge restore → malformed rejection flow | PASS | Replace-mode browser confirmation is not separately automated; repository replace/merge is integration-tested. |
| P0-13 | Single-session deletion and scoped erase-all that clears Cadence data without silently re-seeding starters | `src/persistence/repository.ts`, `src/pages/DataPage.tsx` | `tests/integration/repository.test.ts` delete-one-session test; browser erase-all flow confirms session and rubric counts become zero and remain zero | PASS | Erase-all removes only the Cadence IndexedDB database, not unrelated origin caches. |
| P0-14 | Installable PWA with manifest, icons, production service worker, content-hashed cache and offline app-shell reload | `public/manifest.webmanifest`, `public/icons/*`, `src/pwa.ts`, `scripts/generate-icons.mjs`, `scripts/generate-sw.mjs`, `src/main.tsx` | `vite build` + `generate-sw.mjs`; `scripts/verify-artifacts.mjs` checks manifest/icons/precache; browser test confirms service worker control and offline heading reload | PASS (Chromium desktop) | Install prompts, offline behaviour and installation on Firefox, Safari, iOS/Android and physical devices NOT RUN. No native installers. |
| P0-15 | README with hero banner, real screenshots, installation entry points, GitHub Desktop/Pages guidance, help/docs, screenshots and release archives | `README.md`, `docs/*`, `docs/hero-banner.svg`, `docs/screenshots/*.png`, `.github/workflows/pages.yml`, `scripts/package-release.mjs`, `scripts/verify-artifacts.mjs` | `scripts/capture-screenshots.mjs` produced all 8 PNGs from the built app; `npm run verify:artifacts` checks ZIP checksums, CRCs, members, PWA files, hero and PNG signatures; `npm run check:release` checks docs and README terms | PASS | Actual GitHub publication and a live Pages workflow run are **NOT RUN**; native signed installers are **not included**. |
| P0-16 | Strict TypeScript, unit/integration tests, browser tests and reproducible build/package | `tsconfig*.json`, `vitest` config, `playwright.config.ts`, `package.json`, `package-lock.json` | Fresh typecheck PASS; Vitest 6 files / 77 tests PASS; Playwright Chromium 3 tests PASS; production build PASS; artifact and release checks PASS after final edits | PASS | Browser matrix is Chromium desktop only. Independent test-environment reproduction is NOT RUN. |

## Explicitly excluded from v0.1.0

| Area | Decision |
| --- | --- |
| P1 features beyond the frozen scope | Not authorised, not implemented. |
| Cloud sync, accounts, multi-user collaboration | Excluded by local-first decision (ADR 0001). |
| AI marking, speech analysis, audio/video recording | Excluded by privacy and assessment policy. |
| Signed Windows/macOS/Linux native installers | Not built; PWA installation and static bundle only. |
| Public deployment, GitHub release tag and app-store listing | Not performed by this workspace. |
| Statutory reporting, awarding-body submission, moderation or ranking | Outside product scope. |
| Educator validation and content licence confirmation | Pending human gates; cannot be satisfied by code or automated tests. |

## Evidence commands

```bash
npm run typecheck
npm test
npm run build
npm run package
npm run verify:artifacts
npm run check:release
# after installing Playwright Chromium and, on Linux, its system dependencies:
npm run test:e2e
```

Only results actually observed after the final documentation edits are recorded in [HANDOFF.md](../HANDOFF.md) and [RELEASE_CANDIDATE.md](RELEASE_CANDIDATE.md). Unrun areas remain marked NOT RUN.
