# Release candidate notes — Cadence v0.1.0

**Status:** technical preview release candidate, not a stable or validated assessment product.
**Version:** 0.1.0. **Schema version:** 1. **Scoring policy:** `cd-score-v1`.
**Date:** 30 December 2026.
**Licence:** MIT for source and original documentation; starter rubric content licence remains pending owner confirmation.

## Scope delivered

Cadence v0.1.0 implements the B00–B08 P0 programme as a free, local-first, installable PWA for teacher-entered criterion marks:

- strict TypeScript React workbench with local IndexedDB persistence and transactional compare-and-set saves;
- exact rational scoring, frozen rubric revisions, independent paired records and draft-review gating for starter content;
- live marking, notes and feedback, explicit finalisation, reasoned amendments, void revision history, statuses and close/reopen controls;
- formula-safe class CSV, allowlisted standalone student reports and blank mark sheets;
- backup export, strict validated import with merge/replace preview, integrity check, single-session deletion and scoped erase-all;
- production service worker with content-hashed cache and offline app-shell reload; manifest, generated PNG/SVG icons and install status;
- in-app Help guide, repository docs, real screenshots, hero banner, GitHub Pages workflow and deterministic release archives with SHA-256 checksums.

P1 features, native installers, cloud sync and public publication are not part of this candidate.

## Verification evidence

The release evidence below was observed on a fresh Linux compute runner in the project copy. Node 24.24.0 satisfies `engines: >=22 <25`. Playwright Chromium system dependencies were installed in the same job.

| Check | Result | Evidence |
| --- | --- | --- |
| `npm run typecheck` | PASS | Strict `tsc -b` exits 0 with no diagnostics. |
| `npm test` | PASS | 6 test files, 77 tests passed: scoring 32, roster/CSV 11, session transitions 13, rubric properties 4, reports/backup 8, repository integration 9. |
| `npm run build` | PASS | Vite emits `dist/index.html`, bundled CSS/JS and assets; `generate-sw.mjs` writes `dist/sw.js` and reports the content-hash cache version. One non-fatal Vite chunking note for `src/domain/transitions.ts` (statically and dynamically imported) does not fail the build. |
| `npm run test:e2e` | PASS | 3 Playwright Chromium flows passed serially against `npm run preview`: demo marking/finalisation/CSV/student report/reasoned amendment/Rev 2/void; backup/integrity/erase-all/merge restore/malformed-file rejection; service-worker control and offline reload. |
| `npm run capture:screenshots` | PASS | 8 real PNG captures written to `docs/screenshots/` from the production build with synthetic data. |
| `npm run package` | PASS | Deterministic source and web ZIPs plus `SHA256SUMS.txt` written to `release/`. |
| `npm run verify:artifacts` | PASS | SHA-256 values match, ZIP CRCs/members decompress cleanly, source and web contents meet inclusion/exclusion rules, manifest/service worker/list/hero/screenshot checks pass. |
| `npm run check:release` | PASS | Package, PWA, README, docs, no-remote-runtime/network and traceability/content checks pass, including re-running artifact verification. |
| Preview smoke check | PASS | Published preview returned HTTP 200 for `/`, no page or console errors, no failed resources and no desktop horizontal overflow. |

The exact archive hashes are in `release/SHA256SUMS.txt`; they are intentionally not duplicated here because embedding a hash of a source archive inside that archive would be self-referential. Re-run the evidence commands after any edit, then rebuild and verify the archives before sharing them.

## Release gates

| Gate | Status | Consequence |
| --- | --- | --- |
| Code, tests, build and packaging | PASS | Candidate can be shared as a technical preview. |
| Service worker/offline reload in Chromium desktop | PASS | Offline use is verified in that browser. Other browsers and devices NOT RUN. |
| Content review of starter rubrics by qualified educators | **NOT RUN** | Starter rubrics remain `draft_review_pending`. They must not be used as validated instruments. |
| Bias, accessibility and age-suitability review of rubric content | **NOT RUN** | Adapt locally and record school review before real assessment. |
| Owner confirmation of CC0-1.0 for starter content | **NOT RUN** | Treat starter content under the repository licence until confirmed. |
| Branding/name/trademark clearance and public communications approval | **NOT RUN** | No external launch or promotional publication. |
| Native Windows/macOS/Linux installers | **NOT BUILT / NOT INCLUDED** | Installation is PWA/browser based; README buttons lead to OS-specific PWA steps. |
| GitHub Pages workflow run and public deployment | **NOT RUN** | Workflow and web ZIP are ready, but this workspace has not published or tagged externally. |
| Independent security review, manual screen-reader audit, cross-browser matrix | **NOT RUN** | Treat as technical preview; assess in the intended environment before real learner data. |

## Artifacts

| Artifact | Contents |
| --- | --- |
| `release/Cadence-v0.1.0-source.zip` | Full repository source, tests, scripts, docs, screenshots and workflow; excludes `node_modules`, `dist`, `release`, test output, artifacts and `.git`. |
| `release/Cadence-v0.1.0-web.zip` | Built `dist` only: `index.html`, `assets/*`, `sw.js`, `manifest.webmanifest`, icons and `.nojekyll`; excludes `CNAME` and all source/tests. |
| `release/SHA256SUMS.txt` | Two lowercase SHA-256 hex digests with the standard two-space filename format suitable for `sha256sum -c` / `shasum -a 256 -c`. |

Both ZIPs are built with a deterministic in-repository writer (`scripts/zip-lib.mjs`) using fixed timestamps and sorted entries. Rebuilding from an identical tree and build output yields identical archives.

## Known non-blocking issues and limitations

- No signed native desktop installers; README installation badges open honest PWA/browser installation sections in `docs/INSTALL.md`.
- Playwright end-to-end coverage is Chromium desktop only; install prompt acceptance, Firefox, Safari and mobile manual checks are unverified.
- There is no cloud backup or sync. Local data loss is possible if site data is cleared; backups are the only recovery route.
- No formal accessibility audit or screen-reader session has been performed.
- The README installation badges use shields.io image endpoints for presentation in the repository only; the application itself loads no remote runtime assets.
- Vite reports a non-fatal mixed static/dynamic import note for `src/domain/transitions.ts`; output is complete and runtime/unit tests pass. This can be cleaned up in a later refactor without changing behaviour.

## Promotion criteria for a later public/validated release

1. Complete and record qualified-educator, inclusion and bias review of every starter rubric; publish reviewed revisions.
2. Confirm starter-content licence and branding/name clearance.
3. Run manual accessibility, cross-browser and physical-device/offline checks; fix or document any defects.
4. If native installers are desired, build and sign them on their native platforms and verify installation, update and uninstall—do not imply they exist before then.
5. Publish the repository, run the Pages workflow, create the `v0.1.0` tag/release and attach both ZIPs and `SHA256SUMS.txt` only after owner authorisation.
6. Re-run the full verification pipeline from a clean checkout and publish the actual archive hashes.
