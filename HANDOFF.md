# Cadence handoff

**Programme:** B00–B08 Cadence assessment workbench (with CD-RH-001 / B09 preparation)
**Release:** v0.1.0 published; **v0.1.1 hardening prepared locally, not yet published**
**Updated:** 30 December 2026
**Workspace:** source, documentation and release ZIPs. v0.1.0 is published as a GitHub Release and tag (owner-published); v0.1.1 changes exist only in this workspace. Desktop installers are produced by GitHub Actions on native runners and are not committed to the repository.

## v0.1.1 hardening update (CD-RH-001) — supersedes stale statements below

**Baseline:** `main` at `c61def1df1c30ea7ebdcc3d69ec0ab6b82410fd1`; tag and Release `v0.1.0` published 30 December 2026; live web app <https://purysho.github.io/Cadence/>. The earlier "Current state", "Verification evidence", "Not run" and "Suggested next steps" sections below are the historical v0.1.0 record; where they say nothing has been published, run #1 is the latest run, or metadata uses placeholders, they are superseded by this section and `docs/RELEASE_HARDENING.md`.

**Published v0.1.0 (confirmed via GitHub API):** 10 assets — Windows x64 Setup (121,607,058 B) and Portable (110,584,064 B); macOS arm64 DMG (120,362,012 B) and ZIP (116,956,587 B); Linux x64 AppImage (125,657,811 B) and `.deb` (123,540,182 B); source ZIP (1,883,401 B); web ZIP (146,270 B); `SHA256SUMS-desktop.txt` (589 B); `SHA256SUMS.txt` (181 B). **No macOS x64 asset exists**, so v0.1.0 is not an Apple-silicon-and-Intel release. Runs: tagged desktop `52715368884` PASS; manual desktop `52711783261` PASS; Pages `52696074344` PASS; older failed `52691918484` attempt 3 remains.

**v0.1.1 local changes:** version 0.1.1 aligned everywhere; desktop homepage set to the live Pages URL (Linux `.deb` maintainer placeholder retained and documented as build-only); explicit `dist:mac:x64` and `dist:mac:arm64` scripts run in sequence by `dist:mac`; new `scripts/release-assets.mjs`, `scripts/verify-desktop-build.mjs` and `scripts/verify-release-manifest.mjs` with 4 new unit tests; workflow verifies per-platform artifacts before upload, checks tag equals package version, and verifies the complete manifest before publishing; Playwright adds a Firefox project plus no-cross-origin-request, keyboard-only, 640 px reflow and Chromium PDF-print checks; smoke test reads the desktop version dynamically; README/docs reconciled with live demo and explicit `releases/download/v0.1.1/...` links; `docs/RELEASE_HARDENING.md` and `docs/B09_VALIDATION_PACK.md` added; CHANGELOG, traceability and release-candidate notes updated.

| Check (v0.1.1 workspace) | Status | Evidence |
| --- | --- | --- |
| `npm run typecheck` | PASS | Strict `tsc -b --pretty false`, no diagnostics. |
| `npm test` | PASS | 7 files, 81 tests: scoring 32, roster/CSV 11, session transitions 13, rubric properties 4, reports/backup 8, repository 9, release manifest/build verification 4. |
| `npm run build` | PASS | Vite bundle + generated `dist/sw.js` (9 precached URLs); non-fatal mixed-import note for `transitions.ts` remains. |
| `npm run test:e2e` | PASS (1 skipped) | 12 tests in Chromium + Firefox: 11 passed, 1 skipped (Firefox offline service-worker reload explicitly NOT RUN). Chromium 6/6 including report PDF check; Firefox 5 passed + 1 skipped. |
| `npm run test:desktop` | PASS (Linux/Xvfb) | `CADENCE_SMOKE_NO_SANDBOX=1 xvfb-run -a npm run test:desktop`: `cadence://app` secure origin, no Node exposure, menu navigation, install status, IndexedDB persisted across relaunch. Required installing `xvfb xauth libnss3 libgbm1 libgtk-3-0 libasound2 libatk-bridge2.0-0 libcups2 libxss1 libxtst6`. |
| `npm run package` | PASS | Rebuilt `release/Cadence-v0.1.1-source.zip`, `release/Cadence-v0.1.1-web.zip`, `release/SHA256SUMS.txt` after final edits; hashes in that file. |
| `npm run verify:artifacts` | PASS | Run after final packaging; checksums, ZIP CRCs, membership/exclusions, manifest/README checks pass. |
| `npm run check:release` | PASS | Run after final packaging; includes version/lockfile alignment, live demo + v0.1.1 tag links, workflow ordering guards and nested artifact verification. |

**Still NOT RUN / BLOCKED:** tagged `v0.1.1` GitHub workflow and macOS x64 confirmation; installed-package launch/install/update/uninstall on any OS; signing/notarisation; Windows/macOS desktop smoke outside CI; Safari/WebKit, mobile, physical devices and Firefox offline; manual keyboard, screen-reader, axe, forced-colours and real-zoom audits; spreadsheet-app CSV rendering; independent security review; educator validation, starter-content licence confirmation and brand clearance. **CD-SRS-001 per-ID mapping (CD-F01–F35, CD-N01–N14, CD-T01–T29) is BLOCKED** — that specification is not in the workspace and must not be invented; see `docs/TRACEABILITY.md`.

**Owner tag-run status (30 Dec 2026, via GitHub API):** tag `v0.1.1` was pushed on `46e5ccc` and run `52767391244` built Windows and Linux successfully, but GitHub cancelled the queued macOS job (`macos-latest`, arm64) twice for capacity before assigning any runner, so the release step was skipped. The macOS matrix now uses `macos-15-intel`; tag `v0.1.1` must be moved to the new `main` commit (see `docs/RELEASE_HARDENING.md` §7) because no release was published from it. v0.1.0 is untouched.

**Next owner actions:** commit the v0.1.1 workspace on `main` and push; push tag `v0.1.1`; watch **Actions → Build Cadence desktop apps**; confirm the release page lists all eight `Cadence-0.1.1-*` installers (including `macOS-x64.dmg`/`.zip`), both archives and both checksum files; then install-test on each OS. Exact PowerShell steps are in `docs/RELEASE_HARDENING.md` §7. v0.1.0 stays untouched. B09 remains preparation only — `docs/B09_VALIDATION_PACK.md`.

## Current state

All P0 product work for the authorised release candidate is implemented: local-first persistence, exact scoring, rubric library and frozen revisions, session setup and roster import, live workbench, explicit finalisation, reasoned amendments, voiding and status corrections, class CSV and student report exports, backup/import/merge/replace, integrity checks, scoped erase-all, PWA assets and offline service worker.

Desktop delivery is also implemented: an Electron shell serves the bundled production build from a stable privileged `cadence://app` origin, keeps IndexedDB in its own local profile, exposes no Node.js capability to the page, denies device permissions, blocks off-origin navigation and skips the web service worker. Packaging is configured for Windows (NSIS installer and portable `.exe`), macOS (Intel and Apple silicon DMG/ZIP) and Linux x64 (AppImage and `.deb`). `.github/workflows/desktop.yml` smoke-tests the shell and builds installers on native GitHub runners, and a `v*` tag publishes them to a GitHub Release with checksums and the source/web ZIPs.

The remaining work is human and external: educator validation of starter content, content-licence confirmation, branding/publication approval, replacing placeholder package metadata URLs, running the desktop and Pages workflows on GitHub, and optional code signing. These are not code defects and must not be quietly marked as done.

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
| Desktop shell and packages | Electron 45.8.3 + electron-builder 26.18.0 in a separate pinned project; custom `cadence://app` protocol; sandboxed, context-isolated renderer with no Node integration; minimal read-only `window.cadenceDesktop` preload; native menu and About dialog; generated ICO/ICNS/Linux PNG icons; Windows NSIS/portable, macOS DMG/ZIP x64/arm64 and Linux AppImage/deb targets | `desktop/*`, `scripts/smoke-desktop.mjs`, `.github/workflows/desktop.yml` |
| Guide and docs | In-app Help; README with hero banner, desktop download badges, real screenshots, desktop build/release steps, GitHub Desktop and Pages instructions; help, install, privacy, accessibility, content review, assessment limits, traceability, release notes, ADR and handoff | `src/pages/HelpPage.tsx`, `README.md`, `docs/*` |
| Release engineering | Deterministic ZIP writer, source/web packaging, checksum manifest, artifact verifier, release checker, screenshot capture, Electron smoke test, Pages and desktop workflows | `scripts/*`, `.github/workflows/*` |

## Verification evidence

Unrun checks are listed separately and are not implied to have passed.

| Check | Status | Recorded evidence |
| --- | --- | --- |
| `npm run typecheck` | PASS | Strict `tsc -b --pretty false` exits 0 after desktop and documentation edits. |
| `npm test` | PASS | 6 files, 77 tests: `scoring.test.ts` 32, `roster-csv.test.ts` 11, `session-transitions.test.ts` 13, `rubric-properties.test.ts` 4, `reports-backup.test.ts` 8, `repository.test.ts` 9. |
| `npm run build` | PASS | Vite production build plus generated `dist/sw.js` with 9 precached URLs. A non-fatal Vite note reports `src/domain/transitions.ts` as both statically and dynamically imported; output is complete. |
| `npm run test:e2e` | PASS | 3 Playwright Chromium tests passed serially against `vite preview`: demo marking/finalisation/CSV/student report/reasoned amendment/Rev 2/void; backup/integrity/erase-all/merge restore/malformed-file rejection; production service worker control and offline reload. |
| `npm run test:desktop` | PASS (Linux, Xvfb, before the CI-only flag) | Electron launched against the built `dist/` bundle: `cadence://app` secure origin, no Node globals, no web service worker, demo session created, Help reported installed/offline-ready, menu navigated to Data, and IndexedDB persisted across relaunch with the same isolated profile. The current script adds `--no-sandbox` only when `CADENCE_SMOKE_NO_SANDBOX=1`; that flag was added afterwards and is exercised by the GitHub Linux job, not by this local run. |
| Linux desktop packaging | PARTIAL | `electron-builder --linux AppImage deb` built the AppImage target in the Linux workspace. The `.deb` stage failed in the minimal container because `ar` was missing; after adding `binutils` and setting Debian gzip compression, the combined package-build and launch job exceeded the workspace's 90-second job limit. In GitHub run #1 the Linux job failed earlier, at `Smoke-test desktop shell`, because GitHub's Ubuntu 24.04 runner restricts unprivileged user namespaces; the CI smoke now passes `--no-sandbox` only when `CADENCE_SMOKE_NO_SANDBOX=1` (set only on the ubuntu-latest job), while the shipped app keeps `sandbox: true`. The `.deb`, packaged AppImage launch and installer install/uninstall checks remain **NOT VERIFIED** pending a GitHub rerun. |
| Windows and macOS desktop installers | PARTIAL (GitHub run #1) | GitHub Actions run #1 (`52691918484`): the Windows job passed smoke, built the Setup/Portable installers and uploaded its artifact (not downloaded or installed in this workspace). The macOS job passed smoke but failed at `Build desktop installers` because the workflow passed an empty `CSC_LINK` secret, which electron-builder treats as a certificate path; the workflow now exports signing secrets to `$GITHUB_ENV` only when non-empty. macOS signing/notarisation, DMG/ZIP creation and installer install checks remain **NOT VERIFIED** pending a GitHub rerun. |
| `npm run package` | PASS | `release/Cadence-v0.1.0-source.zip` (106 files, including `desktop/*` and `.github/workflows/desktop.yml`, excluding `desktop/node_modules` and `release/`), `release/Cadence-v0.1.0-web.zip` (9 files) and `release/SHA256SUMS.txt` regenerated after the final edits. |
| `npm run verify:artifacts` | PASS | 74 checks: checksums, ZIP CRCs/decompression, source/web membership and exclusions, desktop config/targets, README release links, manifest icons, service-worker precache, CSP, hero banner and PNG signatures verified. |
| `npm run check:release` | PASS | 164 checks: package/scripts, desktop config and shell security, README download links, desktop workflow (including conditional signing env and Linux CI smoke sandbox flag), PWA, docs, no-network/traceability and nested artifact verification passed. |

**Environment:** Linux compute jobs with Node v24.24.0 and npm. `package-lock.json` and `desktop/package-lock.json` pin dependencies. Exact release archive hashes are in `release/SHA256SUMS.txt` and are deliberately not copied into this file, because a source archive containing its own hash would be self-referential. Rerun `npm run package && npm run verify:artifacts && npm run check:release` after any source or documentation edit.

## Not run, not included or awaiting human gates

| Item | Status | Notes |
| --- | --- | --- |
| Educator validation of CD-R001, CD-R002 and CD-R003 | NOT RUN | All three remain `draft_review_pending`; qualified educator, inclusion and bias reviews must be recorded before real use. See `docs/CONTENT_REVIEW.md`. |
| Owner confirmation of CC0-1.0 for starter content | NOT RUN | CC0-1.0 is proposed only; repository MIT licence applies to source and original documentation. |
| Branding and public launch approval | NOT RUN | No external publication, release tag, Pages run or store listing. |
| Desktop workflow on GitHub | PARTIAL | Run #1 (`https://github.com/purysho/Cadence/actions/runs/52691918484`): the Windows job passed smoke, built both installers and uploaded its artifact; macOS failed at `Build desktop installers` (empty `CSC_LINK`) and Linux failed at `Smoke-test desktop shell` (Ubuntu 24.04 user-namespace restriction). Both fixes are in this workspace; a rerun and the tagged release job are **NOT RUN**. Detailed job logs need repository admin access (public API returns 403). |
| Signed or notarised installers | NOT RUN | Unsigned builds are produced when optional signing secrets are unset. Code signing and macOS notarisation have not been verified. |
| GitHub Pages workflow execution | NOT RUN | `.github/workflows/pages.yml` is written but has not been executed on GitHub. |
| Firefox, Safari/WebKit, mobile browsers and physical-device install/offline checks | NOT RUN | Automated E2E is Chromium desktop only. |
| Manual keyboard-only audit, screen-reader sessions, axe or forced-colour/zoom audit | NOT RUN | Implemented measures are described in `docs/ACCESSIBILITY.md`; no conformance claim is made. |
| Independent security review / penetration test | NOT RUN | Local data is unencrypted at rest; see `docs/PRIVACY.md`. |
| Spreadsheet application rendering of exported CSV | NOT RUN | CSV escaping and structure are unit-tested and the download content is asserted in Playwright; no spreadsheet app was opened. |
| Native print/PDF review of generated HTML reports | NOT RUN | Report content and allowlisting are unit-tested; visual print output is not automated. |
| Public release download/hash check outside the workspace | NOT RUN | Archives and checksums exist and verify in the workspace only; release assets do not exist until the GitHub workflow runs. |

## Key decisions carried forward

- Exact scoring uses quarter-point integer ticks, integer basis-point weights, BigInt-reduced fractions and display-only half-up rounding.
- State changes are transactional compare-and-set mutations with snapshot, audit and operation writes; UI calls domain commands instead of reimplementing rules.
- Rubric revisions and final records are immutable; amendments append a new final revision; voids retain history and exclude the final from exports.
- Starter rubrics seed once, stay `draft_review_pending`, and acknowledgements are recorded; erase-all does not silently re-seed them.
- The PWA service worker is production-only (`import.meta.env.PROD`) and generated after the Vite build because its precache list embeds hashed asset names. Development mode does not register it.
- Desktop builds use a stable custom `cadence://app` origin so IndexedDB survives launches and stays isolated from browser sites; `src/pwa.ts` treats the desktop shell as installed and skips service-worker registration.
- Desktop renderer security: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, no webviews, denied permission requests, navigation restricted to the app origin, external `http/https` links opened in the system browser, and only `{ isDesktop, platform, version }` exposed through the preload bridge.
- Desktop `main.cjs` honours `CADENCE_USER_DATA_DIR` so smoke tests use a disposable profile; normal launches use Electron’s standard per-user data directory.
- Electron 45 no longer downloads its runtime during `npm install`; `desktop:install`, the smoke test, and the workflow run `node desktop/node_modules/electron/install.js` first.
- Desktop package metadata uses reserved placeholder `https://cadence.invalid` and `maintainers@cadence.invalid` values until the owner supplies real public URLs.
- Release ZIPs are deterministic via the in-repo ZIP writer; the web ZIP excludes `CNAME`, and source excludes generated/dependency/test-output folders including `desktop/node_modules`.
- The desktop workflow release job rebuilds the production bundle, packages and verifies fresh source/web ZIPs (`npm run package`, `npm run verify:artifacts`, `sha256sum -c`), writes `SHA256SUMS-desktop.txt`, and attaches both ZIPs, both checksum files and the installers. It does not depend on committed `release/` outputs. Installers are unsigned unless the owner configures signing secrets.
- Optional signing secrets are written to `$GITHUB_ENV` only when non-empty, because electron-builder treats an empty `CSC_LINK` as a certificate path and fails before signing.
- Linux CI smoke passes `--no-sandbox` only when `CADENCE_SMOKE_NO_SANDBOX=1`, set only on the ubuntu-latest job, because GitHub's Ubuntu 24.04 runners restrict unprivileged user namespaces; the shipped app keeps `sandbox: true`.

## Suggested next steps

1. **Owner/educator review:** use `docs/CONTENT_REVIEW.md` to run and record subject, inclusion and bias review of the three starter rubrics; confirm content licence wording.
2. **Inspect the release locally:** read `README.md`, `docs/INSTALL.md`, `docs/RELEASE_CANDIDATE.md` and `release/SHA256SUMS.txt`; verify both ZIPs with the README checksum commands and try the PWA or `npm run desktop:start` with synthetic data.
3. **Push to GitHub:** upload the source (the contents of `Cadence-v0.1.0-source.zip` are sufficient; no `release/` outputs need to be committed) with GitHub Desktop or git. This includes the updated workflow, smoke script, release check and docs that fix run #1.
4. **Test desktop builds without releasing:** in GitHub, open **Actions → Build Cadence desktop apps → Run workflow**; confirm all three OS jobs pass and download their workflow artifacts to install-test on each platform. If a job still fails, paste the last ~30 lines of that step's log (only the repo admin can read them).
5. **Create the download release:** publish a GitHub Release tagged `v0.1.0`. The tag workflow builds the installers, then rebuilds and verifies fresh source/web ZIPs and both checksum files in CI. Confirm the release holds the Windows Setup/Portable `.exe`, macOS arm64/x64 DMG/ZIP, Linux AppImage/`.deb`, both checksum files and both ZIPs. The README buttons then resolve to real assets.
6. **Optional signing:** add `WIN_CSC_LINK`/`WIN_CSC_KEY_PASSWORD` for Windows and `MAC_CSC_LINK`/`MAC_CSC_KEY_PASSWORD` plus the Apple notarisation secrets for macOS, then rerun the workflow and verify a signed install. Do not describe builds as signed before this passes.
7. **Publish the PWA when authorised:** repository **Settings → Pages → Source: GitHub Actions**; the Pages workflow deploys on pushes to `main`.
8. **Follow-up hardening:** add Firefox/WebKit and mobile automation, run an accessibility audit and screen-reader sessions, verify packaged-app launch/update/uninstall on all three operating systems, and replace placeholder package URLs.

## Continuity notes for the next session

- Use `compute` jobs for npm, tests, build, Playwright, Electron smoke and Linux packaging; Linux jobs start from a fresh copy and need their installs in the same job.
- Desktop smoke on Linux needs `xvfb`, `xauth`, `libnss3`, `libgbm1`, GTK 3 (`libgtk-3-0t64` on Ubuntu 24.04 or `libgtk-3-0` on 22.04) and the ALSA runtime (`libasound2t64` on 24.04 or `libasound2` on 22.04).
- Building the `.deb` target needs `binutils` (`ar`); Debian compression is set to gzip to avoid a separate `xz` dependency.
- `scripts/check-release.mjs` invokes `scripts/verify-artifacts.mjs`, so the release ZIPs must exist before `npm run check:release` can pass.
- If source or docs change, rebuild and repackage before verification so the source ZIP and checksums match the final tree.
- The repository has no git commits or remote; history and publication remain with the owner.
- GitHub Actions run #1 showed Windows passing through upload; macOS requires omitted-as-unset signing variables (never empty `CSC_LINK`) and Linux CI smoke requires `CADENCE_SMOKE_NO_SANDBOX=1` under `xvfb-run`.
