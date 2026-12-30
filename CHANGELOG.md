# Changelog

All notable changes to Cadence are recorded here. The project follows semantic versioning for its own releases; the backup and rubric schemas currently use version 1.

## [0.1.1] — 2026-12-30 — technical preview hardening

Patch release prepared from the CD-RH-001 hardening directive (CD-B08.1–CD-B08.6, with B09 preparation). It keeps v0.1.0 immutable, fixes the macOS Intel x64 release gap in the build pipeline, and adds release-integrity checks, broader browser coverage and reconciled documentation. **Status: prepared locally, not yet published; publishing requires the owner to push tag `v0.1.1`.**

### Added

- `scripts/release-assets.mjs`: single source of truth for the expected v0.1.1 desktop asset names (Windows Setup/Portable, macOS arm64 and x64 DMG/ZIP, Linux AppImage and `.deb`) and the source/web archive names.
- `scripts/verify-desktop-build.mjs` (`npm run verify:desktop <windows|macos|linux>`): fails a platform build if any required installer is missing, unexpectedly small or unexpected for that platform; on macOS runners it also checks with `lipo` that packaged apps contain both `x86_64` and `arm64` slices. Wired into the desktop workflow before artifact upload.
- `scripts/verify-release-manifest.mjs` (`npm run verify:release-manifest`): verifies the complete release asset set — all eight desktop assets, both archives, and strict parsing and matching of `SHA256SUMS-desktop.txt` and `SHA256SUMS.txt` — before the release job publishes.
- Workflow guards: the release job refuses to publish when the pushed tag does not match the `package.json` version; the desktop matrix runs the per-platform artifact check before upload.
- The macOS matrix job runs on GitHub’s `macos-15-intel` runner pool instead of `macos-latest` (arm64). The first tagged runs on `v0.1.1` built Windows and Linux successfully, but GitHub cancelled the macOS job while it was still queued — no runner was ever assigned — citing hosted-runner capacity constraints. Both architectures are still built explicitly by `dist:mac:x64` then `dist:mac:arm64`.
- Four new Vitest cases in `tests/unit/release-manifest.test.ts` covering a complete manifest, missing/empty/unexpected installers (including an arm64-only macOS build), wrong or omitted checksums, and per-platform build verification.
- Playwright Firefox project alongside Chromium, plus new browser checks: no cross-origin requests during a demo session; keyboard-only skip link, dialog focus, `Escape`, focus restore and `ArrowUp`/`Delete` workbench keys; 640 px (200% zoom equivalent) horizontal-overflow check on Home, Help and Data; and a Chromium-only print-to-PDF check of the student report.
- `docs/RELEASE_HARDENING.md` (baseline, evidence ledger, blockers, owner publish steps) and `docs/B09_VALIDATION_PACK.md` (educator review checklist, sign-off template, synthetic paper-vs-Cadence pilot protocol).

### Changed

- Version 0.1.1 aligned across `package.json`, both lockfiles, `desktop/package.json`, `desktop/preload.cjs`, `src/domain/types.ts`, the in-app header and Help page, and the hero banner; the desktop smoke test now reads the desktop package version instead of hardcoding it.
- Desktop package metadata: `homepage` is now the live site `https://purysho.github.io/Cadence/`. The Linux `.deb` maintainer field retains the documented build-only placeholder until the owner supplies a valid public contact address.
- Desktop macOS scripts are now explicit and sequential: `dist:mac:x64` (`electron-builder --mac dmg zip --x64`) then `dist:mac:arm64` (`--arm64`); `dist:mac` runs both. This addresses the likely cause of the missing Intel macOS assets in v0.1.0, where the CLI `--mac dmg zip` target list overrode config architectures and defaulted to the runner host architecture.
- README now leads with the live demo link, states clearly that v0.1.0 is published (without Intel macOS) and v0.1.1 is prepared but not yet published, and uses explicit `releases/download/v0.1.1/...` links for every platform and architecture instead of ambiguous `releases/latest` links.
- README download links are now badge-button images (static `for-the-badge` shields.io badges wrapped around explicit tagged release URLs, matching the Meridian README style) instead of plain blue text links, with a full button set for v0.1.1 and for the published v0.1.0 assets. The badge images are loaded by GitHub when rendering the README; the app itself still makes no external requests. `scripts/check-release.mjs` verifies that every download appears as a badge button.
- `scripts/check-release.mjs` and `scripts/verify-artifacts.mjs` updated for v0.1.1: version and lockfile consistency, per-architecture macOS scripts, real homepage, live demo and tagged release links, workflow ordering (verify before upload/publish), and the new scripts/tests/docs in the source archive.
- Reconciled docs: README, install guide, help guide, accessibility statement, content review, privacy, traceability, release candidate notes, release hardening ledger and cumulative handoff; `docs/HELP.md` and the in-app Help page describe both macOS architectures.

### Fixed

- Release pipeline gap that let v0.1.0 publish without an Intel macOS (x64) build. The explicit per-architecture build scripts, per-platform artifact check, macOS `lipo` architecture check and full release-manifest verification are in place and unit-tested. **The fix is verified only locally so far; confirmation requires a tagged `v0.1.1` workflow run.**

### Verification notes (observer: Linux compute workspace, Node 24.24.0)

- `npm run typecheck`: PASS.
- `npm test`: PASS — 7 files, 81 tests (scoring 32, roster/CSV 11, session transitions 13, rubric properties 4, reports/backup 8, repository integration 9, release manifest/build verification 4).
- `npm run test:e2e`: PASS — 12 tests across Chromium and Firefox desktop: 11 passed, 1 skipped (Firefox offline service-worker reload explicitly NOT RUN). Chromium 6/6 passed including PDF print check; Firefox 5 passed and 1 skipped.
- `npm run test:desktop`: PASS on Linux under Xvfb with `CADENCE_SMOKE_NO_SANDBOX=1` — secure `cadence://app` origin, no Node exposure, menu navigation, install status and IndexedDB persistence across relaunch.
- Build, deterministic packaging, artifact verification and release checks: recorded in `HANDOFF.md` and `docs/RELEASE_CANDIDATE.md`.
- Not verified: tagged `v0.1.1` GitHub workflow, installed-package launch/uninstall on Windows/macOS/Linux, code signing/notarisation, Safari/WebKit, mobile devices, manual screen-reader or axe audits, and desktop shell launch on Windows/macOS. CD-SRS-001 per-ID reconciliation is blocked because that specification is not present in the workspace.

## [0.1.0] — 2026-12-30 — technical preview

**Published** as GitHub Release `v0.1.0` on 30 December 2026 (tag `v0.1.0` → commit `c61def1`): Windows x64 Setup/Portable, Linux x64 AppImage/`.deb`, macOS Apple silicon arm64 DMG/ZIP, source/web ZIPs and checksum files. No macOS Intel x64 build is present. The v0.1.0 text below is the historical entry and is retained unchanged.

First complete release candidate for the B00–B08 programme. This is a technical preview: educator validation of starter rubrics, licence confirmation for starter content and public hosting remain owner/educator gates. Native desktop installers are built by the included GitHub Actions workflow on the three operating systems; they are not committed binaries.

### Added

- Local-first React and strict TypeScript PWA shell with hash routing for Home, Library, rubric editor, session setup, live workbench, Review and export, Data and Help.
- Native IndexedDB repository (`purysho-cadence`) with transactional session snapshot, audit-event and operation writes; compare-and-set revision control; idempotent operation IDs; and bounded storage counters.
- Exact scoring policy `cd-score-v1`: quarter-point integer ticks, integer basis-point weights, BigInt-reduced fractions, half-up display rounding only, and band matching against the exact unrounded result.
- Three original starter rubrics, seeded once as `draft_review_pending`, with review acknowledgement before real use.
- Roster import from strict CSV (`ref,display_label`) or a simple list, preview, duplicate-reference and formula guards, paired and individual modes, and active-turn gating.
- Live workbench with step controls, exact mark entry, explicit zero, clear-to-unrecorded, keyboard shortcuts, optional convenience timer, independent paired sheets, manual feedback snippets and private notes.
- Explicit finalisation with professional-judgement confirmation, frozen final snapshots and optimistic concurrency handling.
- Review page: candidate status table, ready-to-finalise checks, add/remove candidates under the documented rules, absent/excused statuses with reasons, status correction, and close/reopen with incomplete-session acknowledgement.
- Reasoned amendment workflow: start with reason, edit a proposed revision while the current final stays in force, commit as a new final revision or cancel, with full history.
- Voiding of a final with reason and target state; voided finals remain in audit history and are excluded from final report data.
- Formula-safe class CSV export, standalone allowlisted student HTML report export, and blank mark-sheet HTML export.
- Data page: full backup export, bounded and strictly validated import, pre-import merge preview, merge or explicit destructive replace with readback, read-only integrity check, storage estimate and last-restore metadata, single-session deletion and scoped erase-all.
- Installable PWA: web manifest, generated 192 px and 512 px PNG icons, SVG icon, production service worker generated with a content-hash cache version and precache list, offline app-shell reload, install prompt handling and online/offline indicator.
- Desktop apps for Windows, macOS and Linux: Electron shell serving the bundled production build from a stable privileged `cadence://app` origin; context isolation, sandboxing, no Node.js integration, denied device permissions, blocked off-origin navigation, system-browser external links, native application menu, minimal read-only preload bridge and bundled files instead of a web service worker. Generated ICO, ICNS and Linux PNG launcher icons.
- Desktop packaging with electron-builder 26.18.0 and pinned Electron 45.8.3: Windows NSIS installer and portable build, macOS Intel and Apple silicon DMG/ZIP targets, and Linux x64 AppImage and `.deb` targets. A Playwright Electron smoke test checks the secure origin, isolation, Help install status, menu navigation and IndexedDB persistence across relaunch.
- GitHub Actions desktop workflow `.github/workflows/desktop.yml` smoke-tests and builds installers on `windows-latest`, `macos-latest` and `ubuntu-latest`; tag pushes attach installers, `SHA256SUMS-desktop.txt`, the source/web ZIPs and `SHA256SUMS.txt` to the GitHub Release. README download buttons point to those release assets.
- In-app Help guide and repository documentation covering desktop and PWA installation, privacy, accessibility, assessment limits, content review, traceability, architecture and handoff.
- Automated verification: 77 Vitest unit/integration tests across six files, three Playwright Chromium end-to-end flows, a desktop Electron smoke test, and release packaging with deterministic ZIPs, SHA-256 checksums and artifact/release checks.

### Verification notes

- TypeScript typecheck, unit/integration tests, production build, Playwright Chromium flows, `verify:artifacts`, `check:release` and the desktop Electron smoke test are recorded in `HANDOFF.md`.
- Playwright uses the built site served by `vite preview`; the development server does not register the service worker. The desktop smoke test runs against the built `dist/` bundle in an isolated desktop profile.
- Browser automation is Chromium desktop only. Firefox, Safari and mobile-device manual testing are not verified. The Linux AppImage target built in the Linux workspace; the `.deb` stage and the Windows/macOS installers require the native GitHub runners and are verified only when that workflow is run.

### Known limitations

- No backend, accounts, cloud sync, multi-device merge, automatic marking, AI feedback, audio recording, ranking or telemetry.
- Desktop installers are not committed to the repository. They are built by the desktop workflow, are unsigned unless signing secrets are configured, and have no automatic updater or app-store listing. In GitHub run #1 the Windows job passed and uploaded its installers; macOS and Linux failed on an empty signing variable and the Ubuntu 24.04 sandbox restriction respectively. Both fixes are included, but a successful all-platform rerun and the tagged release job have not yet been observed.
- Desktop package metadata uses placeholder `https://cadence.invalid` and `maintainers@cadence.invalid` values until the owner supplies real public URLs.
- The three starter rubrics are unvalidated drafts, not examination-board or CEFR standards.
- Backup format version 1 is exact; no migration from future schema versions is assumed.

Release links are created by the repository owner when the project is published; no release tag or public URL is asserted by this changelog.
