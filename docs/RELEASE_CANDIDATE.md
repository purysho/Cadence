# Release candidate notes — Cadence v0.1.1 (prepared) and published v0.1.0

## v0.1.1 hardening disposition — current

**Status:** technical-preview patch **prepared locally, not yet published**; not a stable or validated assessment product. v0.1.0 remains the published release and is immutable.
**Version:** 0.1.1 (root, desktop, locks, preload fallback, in-app constant, Help, hero). **Schema version:** 1. **Scoring policy:** `cd-score-v1` (unchanged).
**Baseline:** `main` at `c61def1df1c30ea7ebdcc3d69ec0ab6b82410fd1`; tag/Release `v0.1.0` published 30 December 2026 with 10 assets and **no macOS Intel x64 build**. Live web app: <https://purysho.github.io/Cadence/>.
**Licence:** MIT for source and original documentation; starter rubric content licence remains pending owner confirmation.

### What v0.1.1 changes

- Explicit sequential macOS builds (`dist:mac:x64` then `dist:mac:arm64`) to fix the likely host-architecture default that left v0.1.0 without Intel Mac assets. The macOS job now targets GitHub’s `macos-15-intel` runner pool: in the first tagged v0.1.1 runs the `macos-latest` arm64 job never received a runner and GitHub cancelled it after 15 minutes for capacity, so Windows and Linux built but the release step was skipped.
- New release-integrity scripts: per-platform artifact verification before upload (`verify:desktop`), macOS `lipo` architecture check on macOS runners, tag/version guard in the release job, complete release-manifest verification (all 8 desktop assets + both archives + both checksum files) before publish, and 4 new unit tests.
- Playwright Firefox project; new no-cross-origin-request, keyboard-only, 640 px reflow and Chromium PDF-print checks.
- Version/metadata alignment; real desktop homepage; README live demo link, accurate v0.1.0 published status (no Intel macOS), explicit `releases/download/v0.1.1/...` links; reconciled docs plus `docs/RELEASE_HARDENING.md` and `docs/B09_VALIDATION_PACK.md`.

### v0.1.1 verification evidence (observed in the Linux workspace, Node 24.24.0)

| Check | Result | Evidence |
| --- | --- | --- |
| `npm run typecheck` | PASS | Strict `tsc -b --pretty false`, no diagnostics. |
| `npm test` | PASS | 7 files, 81 tests: scoring 32, roster/CSV 11, session transitions 13, rubric properties 4, reports/backup 8, repository integration 9, release manifest/build verification 4. |
| `npm run build` | PASS | Vite emits bundle; `generate-sw.mjs` writes `dist/sw.js` (9 precached URLs). Non-fatal mixed-import note for `src/domain/transitions.ts` remains. |
| `npm run test:e2e` | PASS (1 skipped) | Chromium + Firefox desktop, 12 tests: 11 passed, 1 skipped. Chromium 6/6 (including report print-to-PDF and offline reload); Firefox 5 passed, 1 skipped (offline service-worker reload NOT RUN). |
| `npm run test:desktop` | PASS (Linux/Xvfb) | `CADENCE_SMOKE_NO_SANDBOX=1 xvfb-run -a npm run test:desktop`: secure `cadence://app` origin, no Node exposure, menu navigation, install status, IndexedDB persisted across relaunch. |
| `npm run package` | PASS | Rebuilt `release/Cadence-v0.1.1-source.zip`, `release/Cadence-v0.1.1-web.zip`, `release/SHA256SUMS.txt` after the final documentation edits. Exact hashes are in `release/SHA256SUMS.txt`. |
| `npm run verify:artifacts` | PASS | Checksums, ZIP CRCs/decompression, source/web membership and exclusions, authors/scripts/docs presence, manifest icons, service-worker precache, hero and PNG signatures verified on the final tree. |
| `npm run check:release` | PASS | Version/lockfile alignment, release scripts, desktop homepage and per-architecture scripts, README live demo/explicit v0.1.1 links/no placeholder domains, workflow guards and ordering, no-network rules, docs and nested artifact verification pass. |
| Tagged `v0.1.1` GitHub workflow | **NOT RUN** | Requires the owner to commit/push and push tag `v0.1.1`; this workspace has not published anything. |

### v0.1.1 release gates

| Gate | Status | Consequence |
| --- | --- | --- |
| Code, unit/integration tests, build, packaging and artifact/release checks | PASS (local) | Patch is ready for owner review and tag. |
| Chromium and Firefox desktop browser flows | PASS (1 skipped) | Offline service-worker reload verified in Chromium only; Firefox offline NOT RUN. |
| Desktop shell smoke on Linux | PASS | Isolation, origin, menu, install status and relaunch persistence verified for v0.1.1. |
| macOS Intel x64 artifact fix | PASS (unit tests); tagged CI **NOT RUN** | Do not claim v0.1.1 ships Intel macOS until the `v0.1.1` release actually lists `Cadence-0.1.1-macOS-x64.dmg` and `.zip`. |
| Installed-package launch/install/update/uninstall on Windows/macOS/Linux | **NOT RUN** | CI build+smoke is not an installed-binary test. |
| Code signing / macOS notarisation | **NOT RUN** | Unsigned unless owner configures secrets; do not describe as signed. |
| Educator review of CD-R001–R003, inclusion/bias review, CC0-1.0 confirmation | **NOT RUN** | Starter rubrics remain `draft_review_pending`; see `B09_VALIDATION_PACK.md`. |
| Branding/name clearance, public contact for `.deb` maintainer, launch approval | **NOT RUN** | Linux `.deb` maintainer placeholder remains; no new public communication. |
| Safari/WebKit, mobile, physical devices, manual keyboard/screen-reader/axe/forced-colours/zoom audits | **NOT RUN** | Technical preview only. |
| CD-SRS-001 per-ID reconciliation (`CD-F/N/T`) | **BLOCKED** | Specification absent from workspace; must not be invented. |

### v0.1.1 artifacts

| Artifact | Contents |
| --- | --- |
| `release/Cadence-v0.1.1-source.zip` | Full source tree, tests, scripts, docs, screenshots, workflows and `desktop/*`; excludes `node_modules` (including `desktop/node_modules`), `dist`, `release`, test output, artifacts and `.git`. |
| `release/Cadence-v0.1.1-web.zip` | Built `dist` only: `index.html`, `assets/*`, `sw.js`, `manifest.webmanifest`, icons and `.nojekyll`; excludes `CNAME`, desktop files and all source/tests. |
| `release/SHA256SUMS.txt` | SHA-256 digests for both archives. |
| Desktop release assets (built by workflow, not committed) | `Cadence-0.1.1-Windows-Setup.exe`, `-Windows-Portable.exe`, `-macOS-arm64.dmg`/`.zip`, `-macOS-x64.dmg`/`.zip`, `-Linux-x86_64.AppImage`, `-Linux-amd64.deb`, and `SHA256SUMS-desktop.txt`, attached with both archives and `SHA256SUMS.txt` only after manifest verification passes. |

### Known limitations and next steps

- The macOS x64 gap is fixed in the build pipeline and unit-tested, not yet confirmed by a tagged workflow run. Publish via tag `v0.1.1` following `docs/RELEASE_HARDENING.md` §7; never modify v0.1.0.
- Linux `.deb` maintainer remains a documented build-only placeholder; real homepage is set.
- No cloud sync, accounts, AI grading, recording or telemetry; local data is unencrypted; manual accessibility, cross-browser (Safari/WebKit), mobile and installer checks remain outstanding.
- Promotion beyond technical preview still requires recorded educator/inclusion/bias review, content-licence confirmation, brand clearance and installed-package verification (including signing if desired).

---

## Historical record — v0.1.0 release candidate notes (superseded above)

**Status:** technical preview release candidate, not a stable or validated assessment product.
**Version:** 0.1.0. **Schema version:** 1. **Scoring policy:** `cd-score-v1`.
**Date:** 30 December 2026.
**Licence:** MIT for source and original documentation; starter rubric content licence remains pending owner confirmation.

## Scope delivered

Cadence v0.1.0 implements the B00–B08 P0 programme as a free, local-first assessment workbench for Windows, macOS and Linux desktop apps and as an installable PWA for teacher-entered criterion marks:

- strict TypeScript React workbench with local IndexedDB persistence and transactional compare-and-set saves;
- exact rational scoring, frozen rubric revisions, independent paired records and draft-review gating for starter content;
- live marking, notes and feedback, explicit finalisation, reasoned amendments, void revision history, statuses and close/reopen controls;
- formula-safe class CSV, allowlisted standalone student reports and blank mark sheets;
- backup export, strict validated import with merge/replace preview, integrity check, single-session deletion and scoped erase-all;
- production service worker with content-hashed cache and offline app-shell reload; manifest, generated PNG/SVG icons and install status;
- desktop apps built with Electron 45.8.3 and electron-builder 26.18.0: sandboxed, context-isolated shell serving the bundled production build from the stable privileged `cadence://app` origin, with no Node.js access, denied device permissions, blocked off-origin navigation, native menus, minimal read-only preload bridge and generated ICO/ICNS/Linux PNG icons;
- native packaging configuration and GitHub Actions workflow for Windows Setup/Portable `.exe`, macOS Intel and Apple silicon DMG/ZIP, and Linux x64 AppImage/`.deb`; a Playwright Electron smoke test; README download buttons pointing at release assets;
- in-app Help guide, repository docs, real screenshots, hero banner, GitHub Pages workflow and deterministic source/web release archives with SHA-256 checksums.

Cloud sync, automatic marking, AI grading, recording, accounts, telemetry and app-store listings remain outside scope.

## Verification evidence

The release evidence below was observed in Linux compute jobs. Node 24.24.0 satisfies `engines: >=22 <25`. The desktop workflow runs on native GitHub runners and has not been executed from this workspace.

| Check | Result | Evidence |
| --- | --- | --- |
| `npm run typecheck` | PASS | Strict `tsc -b` exits 0 with no diagnostics after desktop and documentation edits. |
| `npm test` | PASS | 6 test files, 77 tests passed: scoring 32, roster/CSV 11, session transitions 13, rubric properties 4, reports/backup 8, repository integration 9. |
| `npm run build` | PASS | Vite emits `dist/index.html`, bundled CSS/JS and assets; `generate-sw.mjs` writes `dist/sw.js` and reports the content-hash cache version. One non-fatal Vite chunking note for `src/domain/transitions.ts` (statically and dynamically imported) does not fail the build. |
| `npm run test:e2e` | PASS | 3 Playwright Chromium flows passed serially against `npm run preview`: demo marking/finalisation/CSV/student report/reasoned amendment/Rev 2/void; backup/integrity/erase-all/merge restore/malformed-file rejection; service-worker control and offline reload. |
| `npm run test:desktop` | PASS (Linux, Xvfb, before the CI-only flag) | Electron launched against the built bundle: secure `cadence://app` origin, no Node globals, no web service worker, demo created, Help reported installed/offline-ready, menu navigation to Data worked, and IndexedDB persisted across relaunch with the same isolated profile. The `--no-sandbox` flag added for `CADENCE_SMOKE_NO_SANDBOX=1` came later and is exercised only by the GitHub Linux job. |
| Linux desktop packaging | PARTIAL | `electron-builder --linux AppImage deb` built the AppImage target. The `.deb` stage first failed in the minimal container because `ar` was missing; after adding `binutils` to the workflow, the combined package-build and launch job exceeded the workspace's 90-second job limit. In GitHub run #1 the Linux job failed at `Smoke-test desktop shell` because Ubuntu 24.04 restricts unprivileged user namespaces; the CI smoke now passes `--no-sandbox` only via `CADENCE_SMOKE_NO_SANDBOX=1`, while the shipped app keeps `sandbox: true`. The `.deb`, packaged AppImage launch and installer install/uninstall checks are **NOT VERIFIED** pending a GitHub rerun. |
| Windows desktop installers | PARTIAL (GitHub run #1) | The `windows-latest` job in run #1 passed smoke, built the Setup/Portable installers and uploaded its artifact; the artifact has not been downloaded or installed in this workspace. |
| macOS desktop installers | **NOT VERIFIED** | In run #1 the `macos-latest` job passed smoke but failed at `Build desktop installers` because the workflow passed an empty `CSC_LINK` secret, which electron-builder treats as a certificate path. The workflow now exports signing secrets to `$GITHUB_ENV` only when non-empty; DMG/ZIP creation, signing/notarisation and install checks await a rerun. |
| `npm run capture:screenshots` | PASS | 8 real PNG captures written to `docs/screenshots/` from the production build with synthetic data (captured before desktop work; the web UI is unchanged). |
| `npm run package` | PASS | Deterministic source ZIP (106 files) and web ZIP (9 files) plus `SHA256SUMS.txt` written to `release/`; the source ZIP includes the desktop project, icons, smoke test and workflow and excludes `desktop/node_modules` and `release/`. |
| `npm run verify:artifacts` | PASS | 74 checks: SHA-256 values match, ZIP CRCs/members decompress cleanly, source and web contents meet inclusion/exclusion rules, desktop version/targets and README download links are present, and manifest/service worker/hero/screenshot checks pass. |
| `npm run check:release` | PASS | 164 checks: package/scripts, desktop config and shell security, README download links, desktop workflow (including conditional signing env and Linux CI smoke sandbox flag), PWA, docs, no-remote-runtime/network and traceability checks pass, including re-running artifact verification. |
| Preview smoke check | PASS | Published web preview returned HTTP 200 for `/`, no page or console errors, no failed resources and no desktop horizontal overflow (checked before desktop work; web runtime behaviour is unchanged). |

The exact archive hashes are in `release/SHA256SUMS.txt`; they are intentionally not duplicated here because embedding a hash of a source archive inside that archive would be self-referential. Re-run the evidence commands after any edit, then rebuild and verify the archives before sharing them.

**GitHub Actions run #1** (`52691918484`, commit `b6cd3f7`) executed the native desktop matrix: Windows passed and uploaded its installers; macOS passed smoke but failed at `Build desktop installers` because an empty `CSC_LINK` secret is treated by electron-builder as a certificate path; Linux failed at `Smoke-test desktop shell` because GitHub's Ubuntu 24.04 runner restricts unprivileged user namespaces; the release job was skipped. The fixes (signing secrets exported via `$GITHUB_ENV` only when non-empty; `--no-sandbox` added only for the Linux CI smoke via `CADENCE_SMOKE_NO_SANDBOX=1`) are in the workspace but have not yet been executed on GitHub. The Windows artifact was not downloaded or installed here, and detailed job logs require repository admin access.

## Release gates

| Gate | Status | Consequence |
| --- | --- | --- |
| Code, tests, build and web packaging | PASS | Candidate can be shared as a technical preview. |
| Service worker/offline reload in Chromium desktop | PASS | Offline use is verified in that browser. Other browsers and devices NOT RUN. |
| Desktop shell smoke test on Linux | PASS | Custom origin, isolation, menu navigation, Help status and IndexedDB relaunch persistence are verified against the built bundle. |
| GitHub desktop workflow, Windows/macOS installers and Linux `.deb` | PARTIAL (run #1), rerun pending | Run #1 (`https://github.com/purysho/Cadence/actions/runs/52691918484`): Windows passed smoke/build/upload; macOS failed at `Build desktop installers` (empty `CSC_LINK`) and Linux failed at `Smoke-test desktop shell` (Ubuntu 24.04 user-namespace restriction). Both fixes are in this workspace. A rerun, the Linux `.deb` and the tagged release job are **NOT RUN**. |
| Code signing and macOS notarisation | **NOT RUN** | Builds are unsigned unless the owner configures the optional secrets; do not describe them as signed before a signed run is verified. |
| Content review of starter rubrics by qualified educators | **NOT RUN** | Starter rubrics remain `draft_review_pending`. They must not be used as validated instruments. |
| Bias, accessibility and age-suitability review of rubric content | **NOT RUN** | Adapt locally and record school review before real assessment. |
| Owner confirmation of CC0-1.0 for starter content | **NOT RUN** | Treat starter content under the repository licence until confirmed. |
| Branding/name/trademark clearance, real package URLs and public communications approval | **NOT RUN** | `desktop/package.json` uses reserved `.invalid` placeholder values; no external launch or promotional publication. |
| GitHub Pages workflow run and public deployment | **NOT RUN** | Workflow and web ZIP are ready, but this workspace has not published or tagged externally. |
| Independent security review, manual screen-reader audit, cross-browser matrix | **NOT RUN** | Treat as technical preview; assess in the intended environment before real learner data. |

## Artifacts

| Artifact | Contents |
| --- | --- |
| `release/Cadence-v0.1.0-source.zip` | Full repository source, tests, scripts, docs, screenshots and workflows, including `desktop/*`; excludes `node_modules` (including `desktop/node_modules`), `dist`, `release`, test output, artifacts and `.git`. |
| `release/Cadence-v0.1.0-web.zip` | Built `dist` only: `index.html`, `assets/*`, `sw.js`, `manifest.webmanifest`, icons and `.nojekyll`; excludes `CNAME`, desktop files and all source/tests. |
| `release/SHA256SUMS.txt` | Two lowercase SHA-256 hex digests with the standard two-space filename format suitable for `sha256sum -c` / `shasum -a 256 -c`. |
| Desktop release assets (built by workflow, not committed) | `Cadence-0.1.0-Windows-Setup.exe`, `Cadence-0.1.0-Windows-Portable.exe`, `Cadence-0.1.0-macOS-arm64.dmg`, `Cadence-0.1.0-macOS-x64.dmg` (plus `.zip` builds), `Cadence-0.1.0-Linux-x86_64.AppImage`, `Cadence-0.1.0-Linux-amd64.deb`, and `SHA256SUMS-desktop.txt`. The same tagged workflow rebuilds and verifies fresh source/web ZIPs and `SHA256SUMS.txt` before attaching them. |

Both ZIPs are built with a deterministic in-repository writer (`scripts/zip-lib.mjs`) using fixed timestamps and sorted entries. Rebuilding from an identical tree and build output yields identical archives.

## Known non-blocking issues and limitations

- Desktop installers are not committed. They are built on native GitHub runners by `.github/workflows/desktop.yml`; unsigned builds are expected unless signing secrets are configured. Windows/macOS package builds, signing, notarisation, install, update and uninstall are not yet verified.
- The Linux AppImage target builds; the `.deb`, packaged AppImage launch and AppImage install/uninstall have not been verified locally because the package-build job exceeded the workspace limit.
- `desktop/package.json` uses `https://cadence.invalid` and `maintainers@cadence.invalid` placeholders until real public project URLs exist.
- README download badges use shields.io presentation images and link to release assets that exist only after the tag workflow runs.
- Playwright end-to-end coverage is Chromium desktop only; install prompt acceptance, Firefox, Safari and mobile manual checks are unverified.
- There is no cloud backup or sync. Local data loss is possible if browser/app data is cleared; backups are the only recovery route.
- No formal accessibility audit or screen-reader session has been performed.
- Vite reports a non-fatal mixed static/dynamic import note for `src/domain/transitions.ts`; output is complete and runtime/unit tests pass. This can be cleaned up in a later refactor without changing behaviour.

## Promotion criteria for a later public/validated release

1. Complete and record qualified-educator, inclusion and bias review of every starter rubric; publish reviewed revisions.
2. Confirm starter-content licence, branding/name clearance and replace placeholder desktop metadata URLs.
3. Run manual accessibility, cross-browser and physical-device/offline checks; fix or document any defects.
4. Run the desktop workflow on GitHub; verify installs, launches, uninstall and data persistence on Windows, macOS and Linux packages; if desired, configure signing/notarisation and verify signed output.
5. Publish the repository, run the Pages workflow, and create the `v0.1.0` tag/release; confirm the release carries both ZIPs, both checksum files and every desktop installer.
6. Re-run the full verification pipeline from a clean checkout and publish the actual archive and installer hashes.
