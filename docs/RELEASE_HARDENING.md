# Release hardening ledger — CD-RH-001 / v0.1.1

**Directive:** CD-RH-001 Rev 1.0 (CD-B08.1–CD-B08.6, with B09 preparation).
**Baseline:** `main` at commit `c61def1df1c30ea7ebdcc3d69ec0ab6b82410fd1`, tag `v0.1.0` → same commit, GitHub Release `v0.1.0` published 30 December 2026.
**Prepared:** 30 December 2026 in the Freecode Cloud Linux workspace (Node 24.24.0). **v0.1.1 is prepared locally and has not been pushed, tagged or published.**
**Rule applied:** v0.1.0 stays immutable. All new source, binaries, manifests, artifact names and documentation use `v0.1.1`.

The wording of any R01–R10 items in the attached reference is not stored in this workspace, so the ledger below is keyed to the six CD-B08 clauses and to verified claims rather than to unquoted item text.

## 1. Published baseline — v0.1.0 (verified via GitHub API on 30 December 2026)

- Release: <https://github.com/purysho/Cadence/releases/tag/v0.1.0> — not a draft, not a prerelease; tag `v0.1.0` → `c61def1df1c30ea7ebdcc3d69ec0ab6b82410fd1`; default branch `main`; repository homepage `https://purysho.github.io/Cadence/`.
- Live web app: <https://purysho.github.io/Cadence/>.
- Assets (10):

| Asset | Bytes |
| --- | ---: |
| `Cadence-0.1.0-Linux-amd64.deb` | 123,540,182 |
| `Cadence-0.1.0-Linux-x86_64.AppImage` | 125,657,811 |
| `Cadence-0.1.0-macOS-arm64.dmg` | 120,362,012 |
| `Cadence-0.1.0-macOS-arm64.zip` | 116,956,587 |
| `Cadence-0.1.0-Windows-Portable.exe` | 110,584,064 |
| `Cadence-0.1.0-Windows-Setup.exe` | 121,607,058 |
| `Cadence-v0.1.0-source.zip` | 1,883,401 |
| `Cadence-v0.1.0-web.zip` | 146,270 |
| `SHA256SUMS-desktop.txt` | 589 |
| `SHA256SUMS.txt` | 181 |

- **Gap confirmed:** no `Cadence-0.1.0-macOS-x64.dmg` or `.zip` exists, so v0.1.0 cannot be described as supporting both Apple silicon and Intel Macs.
- Workflow history: successful tagged desktop run `52715368884` (v0.1.0); successful manual desktop run `52711783261`; successful Pages run `52696074344`; older failed run `52691918484` (attempt 3) remains in history.

## 2. v0.1.1 changes prepared locally

| Clause | Change | Status |
| --- | --- | --- |
| CD-B08.1 Docs, links, platform labels, metadata | README leads with the live demo, distinguishes **v0.1.0 published (no Intel macOS)** from **v0.1.1 prepared, not yet published**, and uses explicit `releases/download/v0.1.1/...` links for Windows x64, macOS arm64, macOS x64, Linux x64, archives and checksums. Docs/help/accessibility/content review/privacy/changelog reconciled. Desktop `homepage` is the real Pages URL; Linux `.deb` maintainer placeholder retained and documented as build-only. | DONE (local) |
| CD-B08.2 macOS x64 gap and release integrity | `dist:mac:x64` and `dist:mac:arm64` run as separate explicit scripts; `dist:mac` runs both. New `scripts/release-assets.mjs`, `scripts/verify-desktop-build.mjs` (per-platform required/extra/size checks; macOS `lipo` architecture check), `scripts/verify-release-manifest.mjs` (all eight desktop assets, both archives, strict checksum coverage). Workflow verifies artifacts before upload, checks tag = package version, and verifies the full manifest before publishing. Unit tests added. | DONE (local); tagged CI run NOT RUN |
| CD-B08.3 Regression and integrity verification | Typecheck, unit/integration tests, build, deterministic packaging, artifact verification, release checks and Electron smoke re-run (see §4). | PASS (local) |
| CD-B08.4 Broader browser/accessibility/report/privacy checks | Playwright Firefox project added; tests for no cross-origin requests, keyboard-only skip link/dialog focus/Escape/focus restore/ArrowUp/Delete, 640 px reflow on Home/Help/Data, Chromium print-to-PDF of a student report; Chromium-only assertions explicitly gated/skipped in Firefox. | PASS (automated); manual audits NOT RUN |
| CD-B08.5 Traceability, release ledger, cumulative handoff | `docs/TRACEABILITY.md`, this document, `docs/RELEASE_CANDIDATE.md`, `CHANGELOG.md` and `HANDOFF.md` updated. CD-SRS-001 per-ID mapping documented as BLOCKED. | DONE (local) |
| CD-B08.6 Disposition and B09 preparation | v0.1.1 disposition: technical-preview patch prepared, not published; owner publish instructions in §7. `docs/B09_VALIDATION_PACK.md` created. No B09 review is recorded as complete. | DONE (preparation) |

### macOS x64 root-cause note

`dist:mac` previously ran `electron-builder --mac dmg zip`. Command-line targets override the config target list and default to the host architecture; on an arm64 `macos-latest` runner this yields arm64-only assets, matching the published v0.1.0 release. The fix passes `--x64` or `--arm64` explicitly in separate sequential scripts and verifies the build output, including both `lipo` slices on macOS. This is a strong, evidence-consistent diagnosis; confirmation requires a tagged run on GitHub.

### Rollback and patch plan

- No remote history was rewritten. v0.1.0's release, tag and assets are untouched.
- Roll back by reverting the single v0.1.1 commit on `main`; nothing else depends on it.
- To publish: commit locally, push `main`, then push tag `v0.1.1` against the commit whose `package.json` is `0.1.1`. If the workflow fails, fix forward with a new commit and re-run the manual workflow before moving the tag; never delete or overwrite `v0.1.0`.

## 3. What changed in the release pipeline

1. Each desktop job runs `node scripts/verify-desktop-build.mjs <platform>` after building and before uploading. Missing, tiny or unexpected installers fail the job; on macOS the packaged executable must contain both `x86_64` and `arm64` slices.
2. The release job checks that the pushed tag equals `v<package.json version>` before doing any work.
3. After building/verifying archives, writing `SHA256SUMS-desktop.txt` and downloading all artifacts, `npm run verify:release-manifest` requires all eight desktop assets and both archives to be present, non-empty, free of unexpected installers and covered by correct SHA-256 entries in `SHA256SUMS-desktop.txt` / `SHA256SUMS.txt`, before `softprops/action-gh-release` runs.

## 4. Evidence ledger (observed in the local Linux workspace)

| Claim | Result | Evidence |
| --- | --- | --- |
| Version and metadata aligned on 0.1.1 | PASS | `package.json`, both lockfiles, `desktop/package.json`, `desktop/preload.cjs`, `src/domain/types.ts`; enforced by `scripts/check-release.mjs`. |
| Typecheck | PASS | `npm run typecheck` (strict `tsc -b`). |
| Unit/integration tests | PASS | `npm test`: 7 files, 81 tests — scoring 32, roster/CSV 11, session transitions 13, rubric properties 4, reports/backup 8, repository 9, release-manifest/build verification 4. |
| Production build | PASS | `npm run build`; Vite emits bundle and `generate-sw.mjs` writes `dist/sw.js` (9 precached URLs). Non-fatal Vite note about `src/domain/transitions.ts` remains. |
| Browser tests, Chromium | PASS | 6/6 in Chromium desktop, including report print-to-PDF and service-worker offline reload. |
| Browser tests, Firefox | PASS (partial) | 5 passed, 1 skipped: service-worker offline reload is explicitly skipped and remains **NOT RUN** in Firefox. |
| Cross-origin network requests | PASS | Demo session + Help navigation observed with zero cross-origin requests in Chromium and Firefox. |
| Keyboard-only scripted checks | PASS | Skip link first focusable, dialog focus inside, Escape closes and restores focus, ArrowUp/Delete act on selected criterion — Chromium and Firefox. Manual audit NOT RUN. |
| Reflow | PASS (limited) | No horizontal overflow at 640 px width on Home, Help, Data in both projects. Not a real zoom or 400% audit. |
| Desktop shell smoke, Linux | PASS | `CADENCE_SMOKE_NO_SANDBOX=1 xvfb-run -a npm run test:desktop`: `cadence://app`, secure origin, no Node exposure, menu navigation, install status, IndexedDB persists across relaunch. |
| Deterministic archives | PASS | `npm run package` rebuilds `release/Cadence-v0.1.1-source.zip`, `release/Cadence-v0.1.1-web.zip`, `release/SHA256SUMS.txt`. |
| Artifact and release checks | PASS | `npm run verify:artifacts` and `npm run check:release` pass on the final tree; exact counts recorded in `HANDOFF.md` / `RELEASE_CANDIDATE.md`. |

### Remote v0.1.1 tag runs — macOS runner capacity (verified via GitHub API, 30 December 2026)

- The owner pushed `main` at `46e5ccc` (commit message “v0.1.3”; all version fields remain 0.1.1) and tag `v0.1.1` → `46e5ccc`. v0.1.0 is unchanged.
- Run `52767391244` (tag `v0.1.1`, attempt 1): **Windows desktop package** and **Linux desktop package** succeeded and uploaded their installers; the **macOS desktop package** job (`labels: ['macos-latest']`) has zero steps, `runner_id: 0`, started 14:13:00Z and was cancelled at 14:28:00Z. GitHub’s annotations: “The job was not acquired by Runner of type hosted even after multiple attempts” and “Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times.” The release job was skipped, so nothing was published.
- Run attempt 2 (“Re-run failed jobs”): same macOS cancellation, plus a GitHub “Internal server error” annotation (correlation ID `53727691-584b-4edf-a750-d0c881289ff2`).
- **Mitigation:** the macOS matrix entry now uses `os: macos-15-intel` (GitHub’s Intel macOS 15 pool, free for public repositories) instead of `macos-latest` (arm64). `dist:mac` still runs `dist:mac:x64` then `dist:mac:arm64`, so both architectures are produced; the `lipo` check verifies both slices. `scripts/check-release.mjs` requires `macos-15-intel`.
- Because tag `v0.1.1` already exists on `46e5ccc` (without this change) and no release was ever published from it, the tag must be moved: push the workflow fix to `main`, delete remote tag `v0.1.1`, re-create it on the new `main` commit and push. Never touch `v0.1.0`.

## 5. Blockers and NOT RUN items

- **Tagged v0.1.1 workflow / macOS x64 confirmation:** PARTIAL — on tag run `52767391244` Windows and Linux packages built and passed artifact verification, but GitHub cancelled the queued macOS job for runner capacity and the release job was skipped. After switching to `macos-15-intel`, the tagged re-run is NOT YET RUN; the release is not published until it succeeds with all eight installers.
- **Installed-package launch, install, update and uninstall on Windows, macOS and Linux; Linux `.deb`/AppImage install checks:** NOT RUN here; CI build+smoke is not an installed-binary test.
- **Code signing and notarisation:** NOT RUN; builds are unsigned unless owner configures secrets.
- **Windows and macOS desktop shell smoke:** NOT RUN outside GitHub Actions.
- **Safari/WebKit, mobile browsers, physical devices, Firefox offline reload:** NOT RUN.
- **Manual keyboard-only audit, screen-reader sessions, axe/WCAG audit, forced-colours and real zoom audit:** NOT RUN.
- **Spreadsheet application rendering of exported CSV:** NOT RUN.
- **Independent security review:** NOT RUN.
- **Educator validation of CD-R001–R003, starter-content CC0-1.0 confirmation, brand/name clearance:** NOT RUN (human gates).
- **CD-SRS-001 per-ID reconciliation (CD-F01–F35, CD-N01–N14, CD-T01–T29): BLOCKED** — that specification is not present in the workspace or repository. It must not be reconstructed from memory. Provide the document to complete the per-ID matrix; `P0-01–P0-17` and `CD-G01–G30` are mapped in `docs/TRACEABILITY.md`.

## 6. B09 preparation

`docs/B09_VALIDATION_PACK.md` contains the reviewer checklist and sign-off template for CD-R001, CD-R002 and CD-R003, the starter-content licence decision, a synthetic paper-versus-Cadence pilot protocol, data/permission notes and the owner decision list. Nothing in it constitutes recorded educator review.

## 7. Owner publish instructions (not performed by this workspace)

PowerShell in the local clone, on `main`, with the v0.1.1 changes:

```powershell
git checkout main
git pull --ff-only origin main
git status
git add -A
git commit -m "Cadence v0.1.1 release hardening"
git push origin main
node -p "require('./package.json').version"   # must print 0.1.1
git tag -a v0.1.1 -m "Cadence v0.1.1"
git push origin v0.1.1
```

### If tag `v0.1.1` already exists on an older commit (runner-fix case)

The tag `v0.1.1` was pushed on `46e5ccc` before the `macos-15-intel` fix; no release was published from it. After committing and pushing the fixed workflow to `main`, move the tag (this never touches `v0.1.0`):

```powershell
git checkout main
git pull --ff-only origin main
git push origin main
git push origin :refs/tags/v0.1.1
git tag -d v0.1.1
git tag -a v0.1.1 -m "Cadence v0.1.1"
git push origin v0.1.1
```

Then open **Actions → Build Cadence desktop apps** and wait for the run on tag `v0.1.1`. The release appears at <https://github.com/purysho/Cadence/releases/tag/v0.1.1>. Confirm it contains all eight `Cadence-0.1.1-*` installers (including `macOS-x64.dmg` and `macOS-x64.zip`), `Cadence-v0.1.1-source.zip`, `Cadence-v0.1.1-web.zip`, `SHA256SUMS-desktop.txt` and `SHA256SUMS.txt`; only then will the README v0.1.1 links resolve. After confirmation, download and install-test each package on its platform and check the installer hashes against the release checksum files. Do not publish by saving a draft release; the tag push is what starts the workflow.
