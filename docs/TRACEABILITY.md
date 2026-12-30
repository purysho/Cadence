# Requirement traceability matrix

This matrix maps the P0 requirements delivered in the Cadence technical preview to implementation, evidence and honest status. The main table below was written for v0.1.0; the **v0.1.1 reconciliation** section immediately after the status definitions supersedes its status, evidence and limits for the current workspace. Row identifiers are the programme’s P0 register keys; descriptions paraphrase the requirement so the matrix can be read without the original specification. P1 features were not authorised and are not included.

## v0.1.1 hardening reconciliation (CD-RH-001)

**Version:** 0.1.1 prepared locally; v0.1.0 is the published release (tag `v0.1.0` → `c61def1`, 10 assets, no macOS Intel x64 build). See `RELEASE_HARDENING.md` for the full ledger and `B09_VALIDATION_PACK.md` for human review preparation.

| ID | v0.1.1 status | Updated evidence and limits |
| --- | --- | --- |
| P0-01, P0-06, P0-11, P0-14 | PASS (with limits) | Playwright now runs Chromium **and Firefox** desktop: no cross-origin requests during demo + Help; keyboard-only skip link, dialog focus, Escape, focus restore and ArrowUp/Delete in both; Chromium prints the student report to a real PDF; offline service-worker reload remains Chromium-only (Firefox skipped, NOT RUN). Manual audits, Safari/WebKit, mobile and devices remain NOT RUN. |
| P0-15 | PASS (local) | README leads with the live demo, states v0.1.0 published (no Intel macOS) and v0.1.1 prepared/not yet published, and uses explicit `releases/download/v0.1.1/...` links for Windows x64, macOS arm64, macOS x64, Linux x64, archives and checksums. `check:release` enforces these and forbids ambiguous `releases/latest` links and placeholder domains in README. The live site and v0.1.0 Release are confirmed published; the **v0.1.1 release remains NOT RUN** until the owner pushes tag `v0.1.1`. |
| P0-16 | PASS (local) | Typecheck PASS; Vitest **7 files / 81 tests** PASS (adds 4 release manifest/build-verification tests); Playwright **12 tests: 11 passed, 1 skipped** across Chromium and Firefox; desktop Electron smoke PASS on Linux/Xvfb for v0.1.1; build, deterministic packaging, artifact and release checks PASS. Windows/macOS desktop smoke, installed-package tests and independent reproduction NOT RUN. |
| P0-17 | PARTIAL | v0.1.0 workflow run `52715368884` succeeded and published 10 assets, but **no macOS x64 asset**. Local v0.1.1 fix: explicit `dist:mac:x64`/`dist:mac:arm64`, per-platform `verify-desktop-build.mjs` (with macOS `lipo` architecture check), tag/version guard and complete-manifest check before publish, all unit-tested. Tagged v0.1.1 run, installer install/uninstall and signing/notarisation remain NOT RUN. |
| P0-02–P0-05, P0-07–P0-10, P0-12, P0-13 | PASS | Unchanged behaviour; existing unit/integration/browser evidence still passes. Spreadsheet-app CSV rendering remains NOT RUN. |

### CD-SRS-001 direct mapping — BLOCKED

The parent specification **CD-SRS-001**, including the numbered requirements `CD-F01–CD-F35`, `CD-N01–CD-N14` and `CD-T01–T29`, is **not present in this workspace or repository**. A per-ID mapping would therefore require inventing requirement text, which is not acceptable. Status: **BLOCKED — awaiting the owner supplying CD-SRS-001**. What can be mapped honestly today is the programme register `P0-01–P0-17` above, the scoring requirements `CD-G01–G30` (covered by `tests/unit/scoring.test.ts`), and the starter rubrics `CD-R001–CD-R003` (see `CONTENT_REVIEW.md` and `B09_VALIDATION_PACK.md`). When CD-SRS-001 is supplied, add a requirement-by-requirement table with implementation, test/evidence and PASS/FAIL/NOT RUN/BLOCKED status.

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
| P0-14 | Installable PWA with manifest, icons, production service worker, content-hashed cache and offline app-shell reload | `public/manifest.webmanifest`, `public/icons/*`, `src/pwa.ts`, `scripts/generate-icons.mjs`, `scripts/generate-sw.mjs`, `src/main.tsx` | `vite build` + `generate-sw.mjs`; `scripts/verify-artifacts.mjs` checks manifest/icons/precache; browser test confirms service worker control and offline heading reload | PASS (Chromium desktop) | Install prompts, offline behaviour and installation on Firefox, Safari, iOS/Android and physical devices NOT RUN. Desktop packaging is tracked in P0-17. |
| P0-15 | README with hero banner, real screenshots, desktop download buttons and installation entry points, GitHub Desktop/Pages guidance, help/docs and release archives | `README.md`, `docs/*`, `docs/hero-banner.svg`, `docs/screenshots/*.png`, `.github/workflows/pages.yml`, `.github/workflows/desktop.yml`, `scripts/package-release.mjs`, `scripts/verify-artifacts.mjs` | `scripts/capture-screenshots.mjs` produced all 8 PNGs from the built app; `npm run verify:artifacts` checks ZIP checksums, CRCs, members, desktop inclusion/targets, README release links, PWA files, hero and PNG signatures; `npm run check:release` checks docs, README terms, download buttons and workflows | PASS | Actual GitHub publication, a live Pages workflow run and a live desktop release run are **NOT RUN**; installer assets exist only after the tag workflow succeeds. |
| P0-16 | Strict TypeScript, unit/integration tests, browser tests, desktop smoke test and reproducible build/package | `tsconfig*.json`, `vitest` config, `playwright.config.ts`, `scripts/smoke-desktop.mjs`, `package.json`, `package-lock.json`, `desktop/package-lock.json` | Typecheck PASS; Vitest 6 files / 77 tests PASS; Playwright Chromium 3 tests PASS; desktop Electron smoke PASS on Linux/Xvfb (secure `cadence://app` origin, isolation, menu, Help status, IndexedDB relaunch persistence); production build and artifact/release checks PASS | PASS | Browser matrix is Chromium desktop only. Windows/macOS desktop smoke and installer execution NOT RUN outside the GitHub workflow. Independent test-environment reproduction NOT RUN. |
| P0-17 | Real desktop apps for Windows, macOS and Linux with native packaging and a tag-driven release pipeline | `desktop/package.json`, `desktop/main.cjs`, `desktop/preload.cjs`, `desktop/build/*`, `src/pwa.ts`, `scripts/smoke-desktop.mjs`, `.github/workflows/desktop.yml` | Desktop smoke PASS; `electron-builder --linux AppImage deb` built the AppImage target; GitHub run #1 (`52691918484`) passed Windows smoke/build/upload; macOS and Linux failures diagnosed and fixed (conditional signing env, Linux CI smoke no-sandbox); `check:release` verifies pinned Electron/electron-builder, targets, artifact names, security flags and workflow matrix; `verify:artifacts` checks desktop files in the source ZIP | PARTIAL | Run #1: Windows job passed and uploaded installers (not downloaded/installed here); macOS failed at installer build (empty `CSC_LINK`) and Linux failed at smoke (Ubuntu 24.04 user-namespace restriction); fixes applied in workspace, GitHub rerun and tag release job **NOT RUN**. `.deb`, packaged-app launch and install/uninstall checks are NOT VERIFIED. Unsigned unless optional secrets are configured; signing/notarisation NOT RUN. |

## Explicitly excluded from v0.1.0

| Area | Decision |
| --- | --- |
| P1 features beyond the frozen scope | Not authorised, not implemented. |
| Cloud sync, accounts, multi-user collaboration | Excluded by local-first decision (ADR 0001). |
| AI marking, speech analysis, audio/video recording | Excluded by privacy and assessment policy. |
| Desktop installer binaries committed to the repository | Not committed; built on native GitHub runners by `.github/workflows/desktop.yml`. The Linux AppImage target was built in a disposable workspace job. In GitHub run #1 the Windows job passed and uploaded its installers (not downloaded or installed here); the macOS and Linux failures were fixed in the workspace and await a rerun. Windows/macOS and `.deb` outputs remain unverified here. |
| Signed/notarised installers | Not verified. Unsigned builds result when optional signing secrets are unset; do not claim signed output before a signed run is tested. |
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
# desktop smoke (needs npm ci --prefix desktop and the Electron runtime):
npm run test:desktop
# Linux CI runs the smoke under Xvfb with sandbox disabled only for the CI launch:
# CADENCE_SMOKE_NO_SANDBOX=1 xvfb-run -a npm run test:desktop
```

Only results actually observed after the final documentation edits are recorded in [HANDOFF.md](../HANDOFF.md) and [RELEASE_CANDIDATE.md](RELEASE_CANDIDATE.md). Unrun areas remain marked NOT RUN.
