# Release candidate notes — Cadence v0.1.0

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
| `npm run test:desktop` | PASS (Linux, Xvfb) | Electron launched against the built bundle: secure `cadence://app` origin, no Node globals, no web service worker, demo created, Help reported installed/offline-ready, menu navigation to Data worked, and IndexedDB persisted across relaunch with the same isolated profile. |
| Linux desktop packaging | PARTIAL | `electron-builder --linux AppImage deb` built the AppImage target. The `.deb` stage first failed in the minimal container because `ar` was missing; after adding `binutils` to the workflow, the combined package-build and launch job exceeded the workspace's 90-second job limit. The `.deb`, packaged AppImage launch and installer install/uninstall checks are **NOT VERIFIED** in this workspace. |
| Windows desktop installers | **NOT RUN** | Produced only by the `windows-latest` job in `.github/workflows/desktop.yml`. |
| macOS desktop installers | **NOT RUN** | Produced only by the `macos-latest` job in `.github/workflows/desktop.yml` for x64 and arm64. |
| `npm run capture:screenshots` | PASS | 8 real PNG captures written to `docs/screenshots/` from the production build with synthetic data (captured before desktop work; the web UI is unchanged). |
| `npm run package` | PASS | Deterministic source ZIP (106 files) and web ZIP (9 files) plus `SHA256SUMS.txt` written to `release/`; the source ZIP includes the desktop project, icons, smoke test and workflow and excludes `desktop/node_modules` and `release/`. |
| `npm run verify:artifacts` | PASS | 74 checks: SHA-256 values match, ZIP CRCs/members decompress cleanly, source and web contents meet inclusion/exclusion rules, desktop version/targets and README download links are present, and manifest/service worker/hero/screenshot checks pass. |
| `npm run check:release` | PASS | 160 checks: package/scripts, desktop config and shell security, README download links, desktop workflow, PWA, docs, no-remote-runtime/network and traceability checks pass, including re-running artifact verification. |
| Preview smoke check | PASS | Published web preview returned HTTP 200 for `/`, no page or console errors, no failed resources and no desktop horizontal overflow (checked before desktop work; web runtime behaviour is unchanged). |

The exact archive hashes are in `release/SHA256SUMS.txt`; they are intentionally not duplicated here because embedding a hash of a source archive inside that archive would be self-referential. Re-run the evidence commands after any edit, then rebuild and verify the archives before sharing them.

## Release gates

| Gate | Status | Consequence |
| --- | --- | --- |
| Code, tests, build and web packaging | PASS | Candidate can be shared as a technical preview. |
| Service worker/offline reload in Chromium desktop | PASS | Offline use is verified in that browser. Other browsers and devices NOT RUN. |
| Desktop shell smoke test on Linux | PASS | Custom origin, isolation, menu navigation, Help status and IndexedDB relaunch persistence are verified against the built bundle. |
| GitHub desktop workflow, Windows/macOS installers and Linux `.deb` | **NOT RUN / READY TO RUN** | `.github/workflows/desktop.yml` is written and the AppImage target built locally, but the GitHub matrix, native installers and `.deb` have not been executed successfully end to end. |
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
