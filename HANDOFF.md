# Cadence handoff

**Programme:** B00–B08 Cadence assessment workbench
**Release:** v0.1.0 technical preview
**Updated:** 30 December 2026
**Workspace:** browser-local PWA source, documentation and release artifacts only. Nothing has been published externally, tagged or deployed by this workspace.

## Current state

All P0 product work for the authorised release candidate is implemented: local-first persistence, exact scoring, rubric library and frozen revisions, session setup and roster import, live workbench, explicit finalisation, reasoned amendments, voiding and status corrections, class CSV and student report exports, backup/import/merge/replace, integrity checks, scoped erase-all, PWA assets and offline service worker.

The remaining work is human and external: educator validation of starter content, content-licence confirmation, branding/publication approval, and optional native packaging if ever authorised. These are not code defects and must not be quietly marked as done.

## Delivered surface

| Area | Delivered | Primary locations |
| --- | --- | --- |
| App shell and routing | Home, Library, new rubric, setup, session workbench, Review, Data, Help; error boundary; install and online/offline status; starter seeding | `src/App.tsx`, `src/main.tsx`, `src/pages/HomePage.tsx` |
| Domain rules | Exact `cd-score-v1` arithmetic; validation and limits; roster parsing; session transitions; amendment/void/status/reopen logic; report and backup functions | `src/domain/*`, `src/persistence/*` |
| IndexedDB repository | Stores `rubrics`, `sessions`, `audit`, `operations`, `meta`; transactional snapshot/audit/operation writes; compare-and-set revision guard; idempotent operations; atomic import/readback; integrity verification | `src/persistence/db.ts`, `src/persistence/repository.ts` |
| Workbench | Independent paired panels, active-turn gate, step/typed/keyboard marking, explicit zero, clear, notes, snippets, totals and convenience timer | `src/pages/SessionPage.tsx` |
| Review and corrections | Finalise-ready checks, professional-judgement confirmation, reasoned amendment start/continue/commit/cancel, void with reason and target, absent/excused, status correction, add/remove candidates, close/reopen with incomplete acknowledgement, audit history, CSV/student report/blank sheet exports | `src/pages/ReviewPage.tsx` |
| Data and recovery | Full backup export, bounded strict import, conflict preview, merge/replace, integrity check, storage estimate, last restore, delete-one-session, double-confirmed erase-all | `src/pages/DataPage.tsx` |
| PWA and icons | Relative manifest, SVG and generated 192/512 PNG icons, generated content-hashed service worker, install prompt hook, offline indicator, `.nojekyll` | `public/*`, `src/pwa.ts`, `scripts/generate-icons.mjs`, `scripts/generate-sw.mjs` |
| Guide and docs | In-app Help; README with hero banner, install badges, real screenshots, GitHub Desktop and Pages instructions; help, install, privacy, accessibility, content review, assessment limits, traceability, release notes, ADR and handoff | `src/pages/HelpPage.tsx`, `README.md`, `docs/*` |
| Release engineering | Deterministic ZIP writer, source/web packaging, checksum manifest, artifact verifier, release checker, screenshot capture, Pages workflow | `scripts/*`, `.github/workflows/pages.yml` |

## Verification evidence

These are the checks run for the release candidate after the final product and documentation edits. Unrun checks are listed separately and are not implied to have passed.

| Check | Status | Recorded evidence |
| --- | --- | --- |
| `npm run typecheck` | PASS | Strict `tsc -b --pretty false` exits 0. |
| `npm test` | PASS | 6 files, 77 tests: `scoring.test.ts` 32, `roster-csv.test.ts` 11, `session-transitions.test.ts` 13, `rubric-properties.test.ts` 4, `reports-backup.test.ts` 8, `repository.test.ts` 9. |
| `npm run build` | PASS | Vite production build plus generated `dist/sw.js` with 9 precached URLs. A non-fatal Vite note reports `src/domain/transitions.ts` as both statically and dynamically imported; output is complete. |
| `npm run test:e2e` | PASS | 3 Playwright Chromium tests passed serially against `vite preview`: (1) demo marking, exact total, finalisation, CSV, student report, reasoned amendment, Rev 2, void to Not started; (2) backup, integrity check, erase-all, merge restore, malformed-file rejection; (3) production service worker control and offline reload. |
| Preview smoke check | PASS | Preview `/` returned HTTP 200 with no page errors, console errors, failed resources or desktop horizontal overflow. |
| `npm run capture:screenshots` | PASS | 8 PNG files captured from the built app with synthetic demo data into `docs/screenshots/`. |
| `npm run package` | PASS | `release/Cadence-v0.1.0-source.zip`, `release/Cadence-v0.1.0-web.zip` and `release/SHA256SUMS.txt` generated. |
| `npm run verify:artifacts` | PASS | Checksums, ZIP CRCs/decompression, required/excluded source and web members, manifest icons, service-worker precache, CSP, hero banner and PNG signatures verified. |
| `npm run check:release` | PASS | Package/PWA/README/docs/no-network/traceability checks and nested artifact verification passed. |

**Environment:** Linux compute job with Node v24.24.0 and npm; Playwright 1.55.1 Chromium installed with system dependencies in the same job. `package-lock.json` pins dependencies. Exact release archive hashes are in `release/SHA256SUMS.txt` and are deliberately not copied into this file or the release notes, because a source archive containing its own hash would be self-referential. Rerun `npm run package && npm run verify:artifacts && npm run check:release` after any source or documentation edit.

## Not run, not included or awaiting human gates

| Item | Status | Notes |
| --- | --- | --- |
| Educator validation of CD-R001, CD-R002 and CD-R003 | NOT RUN | All three remain `draft_review_pending`; qualified educator, inclusion and bias reviews must be recorded before real use. See `docs/CONTENT_REVIEW.md`. |
| Owner confirmation of CC0-1.0 for starter content | NOT RUN | CC0-1.0 is proposed only; repository MIT licence applies to source and original documentation. |
| Branding and public launch approval | NOT RUN | No external publication, release tag, Pages run or store listing. |
| Signed native Windows/macOS/Linux installers | NOT BUILT / NOT INCLUDED | README install buttons lead to browser/PWA installation steps in `docs/INSTALL.md`. Do not describe them as native installers. |
| GitHub Pages workflow execution | NOT RUN | `.github/workflows/pages.yml` is written but has not been executed on GitHub. |
| Firefox, Safari/WebKit, mobile browsers and physical-device install/offline checks | NOT RUN | Automated E2E is Chromium desktop only. |
| Manual keyboard-only audit, screen-reader sessions, axe or forced-colour/zoom audit | NOT RUN | Implemented measures are described in `docs/ACCESSIBILITY.md`; no conformance claim is made. |
| Independent security review / penetration test | NOT RUN | Local data is unencrypted at rest; see `docs/PRIVACY.md`. |
| Spreadsheet application rendering of exported CSV | NOT RUN | CSV escaping and structure are unit-tested and the download content is asserted in Playwright; no spreadsheet app was opened. |
| Native print/PDF review of generated HTML reports | NOT RUN | Report content and allowlisting are unit-tested; visual print output is not automated. |
| Public release ZIP download/hash check outside the workspace | NOT RUN | Archives and checksums exist and verify in the workspace only. |

## Key decisions carried forward

- Exact scoring uses quarter-point integer ticks, integer basis-point weights, BigInt-reduced fractions and display-only half-up rounding.
- State changes are transactional compare-and-set mutations with snapshot, audit and operation writes; UI calls domain commands instead of reimplementing rules.
- Rubric revisions and final records are immutable; amendments append a new final revision; voids retain history and exclude the final from exports.
- Starter rubrics seed once, stay `draft_review_pending`, and acknowledgements are recorded; erase-all does not silently re-seed them.
- The PWA service worker is production-only (`import.meta.env.PROD`) and generated after the Vite build because its precache list embeds hashed asset names. Development mode does not register it.
- Release ZIPs are deterministic via the in-repo ZIP writer; the web ZIP excludes `CNAME`, and source excludes generated/dependency/test-output folders.
- All product claims and install instructions are honest about PWA-only installation and technical-preview status.

## Suggested next steps

1. **Owner/educator review:** use `docs/CONTENT_REVIEW.md` to run and record subject, inclusion and bias review of the three starter rubrics; confirm content licence wording.
2. **Inspect the release:** read `README.md`, `docs/INSTALL.md`, `docs/RELEASE_CANDIDATE.md` and `release/SHA256SUMS.txt`; verify both ZIPs with the README checksum commands.
3. **Try the PWA locally:** extract `Cadence-v0.1.0-web.zip` or run `npm ci && npm run build && npm run preview`, load twice online, install from the browser and confirm an offline reopen. Use synthetic data only.
4. **Publish when authorised:** upload the source with GitHub Desktop, set Pages source to GitHub Actions, run the workflow, then create a `v0.1.0` release attaching both ZIPs and `SHA256SUMS.txt`. Do not publish as a validated assessment instrument.
5. **Follow-up hardening (not part of this candidate):** add Firefox/WebKit and mobile automation, run an accessibility audit and screen-reader sessions, decide whether to clean up the Vite mixed-import note, and only then consider a stable tag or native packaging.

## Continuity notes for the next session

- Use `compute` jobs for npm, tests, build, Playwright and packaging; Linux runners start from a fresh copy and need `npm ci` in the same job.
- Playwright needs Chromium and system libraries installed in the same job on the Linux runner.
- `scripts/check-release.mjs` invokes `scripts/verify-artifacts.mjs`, so the release ZIPs must exist before `npm run check:release` can pass.
- If source or docs change, rebuild and repackage before verification so the source ZIP and checksums match the final tree.
- The repository has no git commits or remote; history and publication remain with the owner.
