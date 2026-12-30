![Cadence hero banner — keep teaching, keep listening](docs/hero-banner.svg)

# Cadence — assessment workbench

**Version 0.1.1 · technical preview · MIT licence**

Cadence is a free, local-first **assessment workbench for Windows, macOS and Linux desktop apps, plus an installable Progressive Web App (PWA)**, for teacher-entered criterion marks. It keeps the teacher in charge: tap or type exact marks while learners talk, save evidence and feedback separately, finalise only when the evidence is complete, and correct later decisions through reasoned amendments rather than silent edits.

There are no accounts, servers, adverts, telemetry, recording, AI grading, automatic marking or external runtime fonts and assets. Records stay in this browser’s IndexedDB on this device.

> **Technical preview — not a validated assessment instrument.** The three starter rubrics are original drafts marked `draft_review_pending`. A qualified educator must review every criterion, descriptor, weight and band before real use. Cadence records professional judgements; it does not moderate them or replace school quality assurance.

## Try Cadence now

**[Open Cadence — live demo](https://purysho.github.io/Cadence/)** in a current browser. It is the published web app, served from GitHub Pages from this repository. Choose **Try the live demo** on the Home page to rehearse with synthetic candidates; nothing is uploaded and no account is needed.

## Download status

| Version | Status | Desktop builds |
| --- | --- | --- |
| **v0.1.0** | **Published** — [release page](../../releases/tag/v0.1.0) | Windows x64 · Linux x64 · macOS Apple silicon. **v0.1.0 does not include a 64-bit Intel Mac build.** |
| **v0.1.1** | **Prepared in this source tree — not yet published** | Windows x64 · Linux x64 · macOS Apple silicon **and 64-bit Intel (x64)**. The v0.1.1 links below become live once the owner pushes tag `v0.1.1` and the tagged workflow completes. |

Desktop installers are built on native GitHub runners by [`.github/workflows/desktop.yml`](.github/workflows/desktop.yml) and are **not included** in this repository. Prebuilt, signed or notarised installers are only provided when the release says so; unsigned builds may trigger SmartScreen or Gatekeeper warnings. Prefer the live demo/PWA if you do not want to run an unsigned desktop build.

### v0.1.1 downloads — buttons activate when tag `v0.1.1` is published

**Windows x64**

[![Download Cadence 0.1.1 for Windows x64 — Setup](https://img.shields.io/static/v1?label=Download&message=Windows%20x64%20Setup&color=0078D4&style=for-the-badge&logo=windows&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.1/Cadence-0.1.1-Windows-Setup.exe)
[![Download Cadence 0.1.1 for Windows x64 — Portable](https://img.shields.io/static/v1?label=Portable&message=Windows%20x64&color=0078D4&style=for-the-badge&logo=windows&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.1/Cadence-0.1.1-Windows-Portable.exe)

**macOS Apple silicon (arm64)**

[![Download Cadence 0.1.1 for macOS Apple silicon — DMG](https://img.shields.io/static/v1?label=Download&message=macOS%20Apple%20silicon%20DMG&color=333333&style=for-the-badge&logo=apple&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.1/Cadence-0.1.1-macOS-arm64.dmg)
[![Download Cadence 0.1.1 for macOS Apple silicon — ZIP](https://img.shields.io/static/v1?label=ZIP&message=macOS%20Apple%20silicon&color=333333&style=for-the-badge&logo=apple&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.1/Cadence-0.1.1-macOS-arm64.zip)

**macOS 64-bit Intel (x64)**

[![Download Cadence 0.1.1 for macOS Intel — DMG](https://img.shields.io/static/v1?label=Download&message=macOS%20Intel%20x64%20DMG&color=333333&style=for-the-badge&logo=apple&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.1/Cadence-0.1.1-macOS-x64.dmg)
[![Download Cadence 0.1.1 for macOS Intel — ZIP](https://img.shields.io/static/v1?label=ZIP&message=macOS%20Intel%20x64&color=333333&style=for-the-badge&logo=apple&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.1/Cadence-0.1.1-macOS-x64.zip)

**Linux x64**

[![Download Cadence 0.1.1 for Linux x64 — AppImage](https://img.shields.io/static/v1?label=Download&message=Linux%20x64%20AppImage&color=FCC624&style=for-the-badge&logo=linux&logoColor=black)](https://github.com/purysho/Cadence/releases/download/v0.1.1/Cadence-0.1.1-Linux-x86_64.AppImage)
[![Download Cadence 0.1.1 for Linux x64 — .deb](https://img.shields.io/static/v1?label=.deb&message=Linux%20x64&color=FCC624&style=for-the-badge&logo=linux&logoColor=black)](https://github.com/purysho/Cadence/releases/download/v0.1.1/Cadence-0.1.1-Linux-amd64.deb)

**Archives and checksums**

[![Cadence v0.1.1 source ZIP](https://img.shields.io/static/v1?label=Source%20ZIP&message=v0.1.1&color=6E5494&style=for-the-badge&logo=github&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.1/Cadence-v0.1.1-source.zip)
[![Cadence v0.1.1 web build ZIP](https://img.shields.io/static/v1?label=Web%20build%20ZIP&message=v0.1.1&color=0B7285&style=for-the-badge&logo=html5&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.1/Cadence-v0.1.1-web.zip)
[![Cadence v0.1.1 desktop checksums](https://img.shields.io/static/v1?label=Checksums&message=Desktop%20SHA256SUMS&color=555555&style=for-the-badge)](https://github.com/purysho/Cadence/releases/download/v0.1.1/SHA256SUMS-desktop.txt)
[![Cadence v0.1.1 archive checksums](https://img.shields.io/static/v1?label=Checksums&message=Archive%20SHA256SUMS&color=555555&style=for-the-badge)](https://github.com/purysho/Cadence/releases/download/v0.1.1/SHA256SUMS.txt)

**Until `v0.1.1` is published, these buttons return “Not Found”; that is expected.** The v0.1.1 archives and checksum text are prepared locally and are rebuilt and verified in the tag workflow before publication. Every v0.1.1 desktop build must pass the per-platform artifact check, and the release job refuses to publish unless all eight desktop assets, both archives and both checksum files are present and match. The buttons are static [shields.io](https://shields.io) badge images rendered by GitHub on this page only — the Cadence app itself makes no external requests.

### Currently published: v0.1.0

[![Download Cadence 0.1.0 for Windows x64 — Setup](https://img.shields.io/static/v1?label=v0.1.0&message=Windows%20x64%20Setup&color=6E7781&style=for-the-badge&logo=windows&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.0/Cadence-0.1.0-Windows-Setup.exe)
[![Download Cadence 0.1.0 for Windows x64 — Portable](https://img.shields.io/static/v1?label=v0.1.0&message=Windows%20x64%20Portable&color=6E7781&style=for-the-badge&logo=windows&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.0/Cadence-0.1.0-Windows-Portable.exe)
[![Download Cadence 0.1.0 for macOS Apple silicon — DMG](https://img.shields.io/static/v1?label=v0.1.0&message=macOS%20arm64%20DMG&color=6E7781&style=for-the-badge&logo=apple&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.0/Cadence-0.1.0-macOS-arm64.dmg)
[![Download Cadence 0.1.0 for macOS Apple silicon — ZIP](https://img.shields.io/static/v1?label=v0.1.0&message=macOS%20arm64%20ZIP&color=6E7781&style=for-the-badge&logo=apple&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.0/Cadence-0.1.0-macOS-arm64.zip)
[![Download Cadence 0.1.0 for Linux x64 — AppImage](https://img.shields.io/static/v1?label=v0.1.0&message=Linux%20x64%20AppImage&color=6E7781&style=for-the-badge&logo=linux&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.0/Cadence-0.1.0-Linux-x86_64.AppImage)
[![Download Cadence 0.1.0 for Linux x64 — .deb](https://img.shields.io/static/v1?label=v0.1.0&message=Linux%20x64%20.deb&color=6E7781&style=for-the-badge&logo=linux&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.0/Cadence-0.1.0-Linux-amd64.deb)
[![Cadence v0.1.0 source ZIP](https://img.shields.io/static/v1?label=v0.1.0&message=Source%20ZIP&color=6E7781&style=for-the-badge&logo=github&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.0/Cadence-v0.1.0-source.zip)
[![Cadence v0.1.0 web build ZIP](https://img.shields.io/static/v1?label=v0.1.0&message=Web%20build%20ZIP&color=6E7781&style=for-the-badge&logo=html5&logoColor=white)](https://github.com/purysho/Cadence/releases/download/v0.1.0/Cadence-v0.1.0-web.zip)
[![Cadence v0.1.0 desktop checksums](https://img.shields.io/static/v1?label=v0.1.0&message=Desktop%20SHA256SUMS&color=6E7781&style=for-the-badge)](https://github.com/purysho/Cadence/releases/download/v0.1.0/SHA256SUMS-desktop.txt)
[![Cadence v0.1.0 archive checksums](https://img.shields.io/static/v1?label=v0.1.0&message=Archive%20SHA256SUMS&color=6E7781&style=for-the-badge)](https://github.com/purysho/Cadence/releases/download/v0.1.0/SHA256SUMS.txt)

**No macOS Intel (x64) build exists in v0.1.0.** If you have a 64-bit Intel Mac, use the live demo/PWA for now, build from source, or wait for v0.1.1; the arm64 build is for Apple silicon only. The v0.1.0 release and tag stay immutable. See [docs/RELEASE_HARDENING.md](docs/RELEASE_HARDENING.md) for the verified state of both versions.

## What Cadence does

- **Exact, auditable arithmetic.** Scoring policy `cd-score-v1` stores quarter-point integer ticks, integer basis-point weights and reduced exact fractions. Display rounding to two decimal places happens only at the end. A displayed 80.00% does not reach an 80.00% band unless the exact fraction does.
- **Missing is never zero.** An unrecorded criterion blocks the total; an explicit zero is a deliberate teacher judgement and is stored as zero.
- **Independent paired records.** In paired mode each learner has a separate mark sheet, notes, feedback and final record. Finalising one learner never finalises the partner.
- **Frozen rubric snapshots.** Each saved rubric revision is immutable. Sessions keep the revision they started with, so later edits cannot rewrite an old judgement.
- **Deliberate finalisation.** A candidate can be finalised only when every criterion is recorded and the teacher confirms the marks are their professional judgement.
- **Reasoned amendments and honest voids.** Amendments keep the current final in force while a proposal is prepared, then append a new revision. Voiding requires a reason and a target state; voided finals remain in history and never appear in final exports.
- **Reports the teacher controls.** Export a formula-safe class CSV or a self-contained student HTML report. Reports use an explicit allowlist and exclude private notes, partner data and class tables.
- **Local backup and recovery.** Export a full JSON backup, preview a strict validated import, merge without overwriting divergent records, or explicitly replace all data. Run a read-only integrity check at any time.
- **Works offline.** The production build registers a service worker that precaches the app shell and serves it on reload without a connection.

## Screenshots

<p align="center">
  <img src="docs/screenshots/01-home.png" alt="Cadence home page with the assessment workbench hero and synthetic sample sheet" width="720">
</p>

| Workbench | Review, amend and export |
| --- | --- |
| <img src="docs/screenshots/02-workbench.png" alt="Live workbench with criterion controls, notes and exact total" width="420"> | <img src="docs/screenshots/04-review.png" alt="Review page with candidate statuses, exports and audit history" width="420"> |
| **Backups and integrity** | **Help and installation guide** |
| <img src="docs/screenshots/05-data.png" alt="Data page with backup, import, integrity and erase controls" width="420"> | <img src="docs/screenshots/06-help.png" alt="In-app help guide covering scoring, finalisation, privacy and installation" width="420"> |

<p align="center">
  <img src="docs/screenshots/08-mobile-workbench.png" alt="Cadence workbench on a phone-sized screen" width="280">
</p>

Additional captures: [finalise confirmation](docs/screenshots/03-finalise-dialog.png) and [rubric library](docs/screenshots/07-library.png). All screenshots were captured from the built app using synthetic demo data only.

## Install and use

Cadence can be installed as a PWA in Chrome or Edge on Windows and ChromeOS, Chrome, Edge or Safari on macOS, Chrome or Chromium on Linux, Chrome on Android, and Safari on iPhone or iPad. The app needs a secure HTTPS address (or `localhost` during development) for the service worker and install prompt.

1. Open [the published Cadence site](https://purysho.github.io/Cadence/) in a supported browser. If you are hosting it yourself, see [docs/INSTALL.md](docs/INSTALL.md) for GitHub Pages and static-host instructions.
2. Use the install icon in the address bar or the browser menu’s **Install Cadence** command. Safari on macOS uses **File → Add to Dock**; iPhone and iPad use **Share → Add to Home Screen**.
3. Load Cadence once while online, then reload or reopen it once so the generated service worker can take control. The Help page reports whether the offline cache is ready.
4. Export a full backup from **Data** after every real session. Local storage has no cloud copy and no password recovery.

**Uninstall / erase:** removing the installed app does not necessarily remove its browser storage. To destroy records, use **Data → Erase all data** (double-confirmed), or clear the site’s data in the browser. Export a backup first if you may need the records again.

## Desktop apps

Cadence also builds as real desktop apps using Electron, with the production web bundle inside the app. Each app uses its own local profile on the stable `cadence://app` origin, so records persist between launches and stay separate from any browser-installed PWA. The desktop window has no Node.js access, denies device permissions and blocks navigation away from the app origin.

| Platform | v0.1.1 release assets |
| --- | --- |
| Windows x64 | `Cadence-0.1.1-Windows-Setup.exe` (installer), `Cadence-0.1.1-Windows-Portable.exe` |
| macOS Apple silicon | `Cadence-0.1.1-macOS-arm64.dmg`, `Cadence-0.1.1-macOS-arm64.zip` |
| macOS 64-bit Intel | `Cadence-0.1.1-macOS-x64.dmg`, `Cadence-0.1.1-macOS-x64.zip` |
| Linux x64 | `Cadence-0.1.1-Linux-x86_64.AppImage`, `Cadence-0.1.1-Linux-amd64.deb` |

These assets are produced by `.github/workflows/desktop.yml` on native GitHub runners. **They are not committed to the repository**; pushing tag `v0.1.1` runs the workflow and attaches the installers, `SHA256SUMS-desktop.txt`, freshly built source/web ZIPs and `SHA256SUMS.txt` to the GitHub Release. You do not need to commit `release/`. Builds are unsigned unless signing secrets are configured, and no app-store listing or automatic updater is included.

The macOS job now runs the Intel and Apple silicon builds as separate explicit steps (`dist:mac:x64`, then `dist:mac:arm64`), because passing `--mac dmg zip` on the command line previously let electron-builder build only the runner’s host architecture. That is the likely cause of the missing Intel Mac assets in v0.1.0; the fix is verified by unit tests and by the macOS architecture check in `scripts/verify-desktop-build.mjs`, and awaits a tagged CI run for confirmation. The job runs on GitHub’s `macos-15-intel` runner pool because the arm64 pool left the first tagged run queued until GitHub cancelled it for capacity.

To build locally on your own operating system:

```bash
npm ci
npm ci --prefix desktop
node desktop/node_modules/electron/install.js
npm run desktop:dist:linux   # or desktop:dist:win / desktop:dist:mac
```

`desktop:dist:mac` builds x64 and arm64 in sequence. Run `npm run desktop:start` for a development launch of the desktop shell against the built `dist/` bundle. `desktop/package.json` now uses the real homepage `https://purysho.github.io/Cadence/`; the Linux `.deb` maintainer field still carries a documented build-only placeholder address until the owner supplies a valid public contact. See [docs/INSTALL.md](docs/INSTALL.md) for package-specific steps, the GitHub workflow run instructions and the PWA fallback.

## Run from source

Requirements: Node.js 22, 23 or 24 and npm. The lockfile pins a reproducible dependency tree.

```bash
npm ci
npm run dev          # development server; the service worker is not registered in dev
npm run typecheck
npm test             # 81 unit and integration tests across 7 files
npm run build        # strict TypeScript + Vite build, then generates dist/sw.js
npm run preview      # serves the production build for offline/PWA checks
```

Browser tests use Playwright against the production preview in **Chromium and Firefox** desktop:

```bash
npx playwright install chromium firefox
npx playwright install-deps chromium   # Linux only, if system libraries are missing
npm run test:e2e
```

The browser suite runs the same serial flows in both projects: marking, finalisation, CSV and report downloads, reasoned amendment and voiding; backup, integrity check, erase-all, merge restore and malformed-file rejection; no cross-origin requests during a demo session; keyboard-only skip link, dialog focus, Escape, focus restore and workbench marking keys; and 640 px (200% zoom equivalent) reflow on Home, Help and Data. Chromium additionally renders the student report to PDF and checks it is a real PDF, and checks the service-worker offline reload. The Firefox project skips the offline reload test explicitly, so Firefox offline remains **NOT RUN**. At v0.1.1 the suite reports 11 passed and 1 skipped across the two projects; Chromium passes 6 of 6 and Firefox 5 of 6. Safari/WebKit, mobile browsers and manual screen-reader checks remain NOT RUN.

## Release files and checksums

The `release/` folder contains two deterministic archives and one checksum file for the current tree:

| File | Purpose |
| --- | --- |
| `release/Cadence-v0.1.1-web.zip` | Built static site for GitHub Pages or any static HTTPS host. Contains only `dist` output: HTML, bundled CSS/JS, manifest, icons, `.nojekyll` and generated `sw.js`. No `CNAME` is imposed. |
| `release/Cadence-v0.1.1-source.zip` | Complete source tree without `node_modules` (including `desktop/node_modules`), `dist`, `release`, test output or `.git`. Includes tests, docs, screenshots, scripts, `desktop/*` and both workflows. |
| `release/SHA256SUMS.txt` | SHA-256 checksums for both ZIPs. |

Verify downloads before use:

```bash
# macOS or Linux, from the folder containing SHA256SUMS.txt and both ZIPs
shasum -a 256 -c SHA256SUMS.txt      # macOS
sha256sum -c SHA256SUMS.txt          # Linux

# Windows PowerShell
Get-FileHash .\Cadence-v0.1.1-web.zip -Algorithm SHA256
Get-FileHash .\Cadence-v0.1.1-source.zip -Algorithm SHA256
```

Release gates were run in this order:

```bash
npm run typecheck
npm test
npm run build
npm run package                  # writes both ZIPs and SHA256SUMS.txt
npm run verify:artifacts         # checks checksums, ZIP CRCs, members, desktop files, PWA files and screenshots
npm run verify:release-manifest  # in CI: all 8 desktop assets + both archives, present and checksummed
npm run check:release            # checks docs, desktop config/download links/workflow, privacy/no-network rules and re-runs artifact verification
```

`verify:desktop <windows|macos|linux>` checks one platform’s build output before upload (and `lipo` architectures on macOS runners); `verify:release-manifest` checks the merged release asset set before publishing. Both are wired into `.github/workflows/desktop.yml` and unit-tested. `release/SHA256SUMS.txt` is the authoritative list of archive hashes; it is regenerated whenever the archives are rebuilt. Packaging is deterministic for a fixed source tree and build output. The tag workflow rebuilds and verifies these archives before attaching them to the release, so you do not need to commit `release/` when using the GitHub workflow.

## Upload to GitHub with GitHub Desktop

1. Extract `Cadence-v0.1.1-source.zip` into a new folder, or use your existing clone with these changes.
2. In **GitHub Desktop**, choose **File → Add local repository**, select that folder, and create a repository when prompted (or initialise one first with **File → New repository** and copy the files into it).
3. Enter a short summary such as `Cadence v0.1.1 release hardening` and choose **Commit to main**.
4. Choose **Push origin** (or **Publish repository** for a new repository).
5. To test the native builds without publishing, open **Actions → Build Cadence desktop apps → Run workflow**; each OS verifies and uploads its installers as workflow artifacts. To publish downloads, push a tag `v0.1.1` (or create a GitHub Release for a new tag `v0.1.1`): the tag workflow checks the tag matches `package.json`, smoke-tests and builds the desktop apps, verifies each platform’s artifacts, rebuilds and verifies the source/web ZIPs, checks the complete release manifest, then attaches every installer, both ZIPs and both checksum files to the release. The v0.1.1 download links above then resolve to real assets.
6. Never commit real learner data, school exports or backup files. The repository contains synthetic data only. Commit `release/*.zip` only if you specifically want them in the repository page; the tag workflow does not depend on them.

## Publish with GitHub Pages

A workflow is included at [.github/workflows/pages.yml](.github/workflows/pages.yml). It runs typecheck, unit/integration tests and the production build, then deploys `dist/` with GitHub’s official Pages actions. The published site is already live at <https://purysho.github.io/Cadence/>.

1. Push the repository to GitHub (GitHub Desktop steps above).
2. In the repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
3. Push to `main` or run the **Deploy Cadence to GitHub Pages** workflow manually from the **Actions** tab.
4. Open the Pages URL shown by the workflow. Relative manifest paths, the service worker scope and the generated precache list work from a project subpath such as `https://<user>.github.io/<repo>/`.
5. Load the site twice online: the first load installs the worker, the second puts the page under its control. Then install it from the browser and test one offline reload.

Custom domains are optional. Add your own `CNAME` file to `public/`, configure the domain in **Settings → Pages** and DNS, then rebuild. The supplied web ZIP deliberately excludes `CNAME` so it does not impose someone else’s domain.

## Backup, privacy and data limits

- **Storage:** IndexedDB database `purysho-cadence` on this browser profile and device. It is not encrypted by Cadence.
- **No telemetry:** the app makes no feature network requests and includes no analytics, accounts, advertising or third-party runtime code. Automated browser checks confirm no cross-origin requests during a demo session in Chromium and Firefox.
- **Backups:** backup JSON contains rubrics, sessions, drafts, final revisions, voids, private notes and audit events. Treat every backup as sensitive personal data and store it under your school’s policy.
- **Limits:** 50 sessions, 500 candidates per session, 500 rubric revisions, 10,000 final records and 100,000 audit events; import files are capped at 20 MiB and roster input at 1 MiB.
- **No sync:** clearing site data, switching browser profile or device, or losing the device loses the records unless you have a backup.

See [docs/PRIVACY.md](docs/PRIVACY.md), [docs/ASSESSMENT_LIMITS.md](docs/ASSESSMENT_LIMITS.md) and [docs/HELP.md](docs/HELP.md) for the full explanations.

## Documentation

| Document | Contents |
| --- | --- |
| [Help guide](docs/HELP.md) | Complete workflow: scoring, finalisation, amendments, voiding, reports, backups and installation |
| [Install guide](docs/INSTALL.md) | Desktop packages, PWA installation on Windows, macOS, Linux and mobile; static hosting and GitHub Pages |
| [Release hardening](docs/RELEASE_HARDENING.md) | v0.1.0 published baseline, v0.1.1 changes, evidence ledger, blockers and owner publish steps |
| [B09 validation pack](docs/B09_VALIDATION_PACK.md) | Educator review checklist, sign-off template and synthetic paper-vs-Cadence pilot protocol |
| [Privacy](docs/PRIVACY.md) | Local storage model, what is and is not collected, backups and erasure |
| [Accessibility](docs/ACCESSIBILITY.md) | Implemented accessibility measures and verification limits |
| [Assessment limits](docs/ASSESSMENT_LIMITS.md) | What Cadence does not claim or replace |
| [Content review](docs/CONTENT_REVIEW.md) | Starter rubric provenance, review state and outstanding educator validation |
| [Traceability matrix](docs/TRACEABILITY.md) | P0 requirements mapped to source, tests and honest status, including the blocked CD-SRS-001 reconciliation |
| [Release candidate notes](docs/RELEASE_CANDIDATE.md) | Scope, evidence, gates and remaining blockers for v0.1.1 |
| [Architecture decision record](docs/adr/0001-local-first-architecture.md) | Why Cadence is a browser-local PWA with IndexedDB |
| [Changelog](CHANGELOG.md) | Version history: v0.1.0 published, v0.1.1 hardening |
| [Handoff](HANDOFF.md) | Cumulative programme status, evidence and next steps |

## Licence

Cadence source code and original documentation are released under the [MIT Licence](LICENSE). Starter rubric content is original draft material created for Cadence; a CC0-1.0 dedication for that content is proposed but requires owner confirmation and educator review before it should be treated as final. Third-party names and examination standards remain the property of their respective owners; Cadence is not endorsed by or affiliated with any awarding organisation.
