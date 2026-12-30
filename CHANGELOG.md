# Changelog

All notable changes to Cadence are recorded here. The project follows semantic versioning for its own releases; the backup and rubric schemas currently use version 1.

## [0.1.0] — 2026-12-30 — technical preview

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
