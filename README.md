![Cadence hero banner — keep teaching, keep listening](docs/hero-banner.svg)

# Cadence — assessment workbench

**Version 0.1.0 · technical preview · MIT licence**

Cadence is a free, local-first **assessment workbench for Windows, macOS and Linux desktop apps, plus an installable Progressive Web App (PWA)**, for teacher-entered criterion marks. It keeps the teacher in charge: tap or type exact marks while learners talk, save evidence and feedback separately, finalise only when the evidence is complete, and correct later decisions through reasoned amendments rather than silent edits.

There are no accounts, servers, adverts, telemetry, recording, AI grading, automatic marking or external runtime fonts and assets. Records stay in this browser’s IndexedDB on this device.

> **Technical preview — not a validated assessment instrument.** The three starter rubrics are original drafts marked `draft_review_pending`. A qualified educator must review every criterion, descriptor, weight and band before real use. Cadence records professional judgements; it does not moderate them or replace school quality assurance.

<p align="center">
  <a href="../../releases/latest/download/Cadence-0.1.0-Windows-Setup.exe"><img alt="Download Cadence for Windows" src="https://img.shields.io/badge/Windows-Download%20Cadence-0F6B6B?style=for-the-badge"></a>
  <a href="../../releases/latest/download/Cadence-0.1.0-macOS-arm64.dmg"><img alt="Download Cadence for macOS" src="https://img.shields.io/badge/macOS-Download%20Cadence-17323A?style=for-the-badge"></a>
  <a href="../../releases/latest/download/Cadence-0.1.0-Linux-x86_64.AppImage"><img alt="Download Cadence for Linux" src="https://img.shields.io/badge/Linux-Download%20Cadence-D9613E?style=for-the-badge"></a>
</p>

**These buttons download the matching desktop installer from the latest GitHub Release.** The installers are built on native Windows, macOS and Linux runners by [`.github/workflows/desktop.yml`](.github/workflows/desktop.yml) when a `v*` tag is pushed; until that workflow has run, release assets are **not included** in the repository. Prebuilt, signed or notarised installers are only provided when the release says so; unsigned builds may trigger SmartScreen or Gatekeeper warnings. Prefer the PWA/static option if you do not want to run an unsigned desktop build. See [Desktop apps](#desktop-apps) and [docs/INSTALL.md](docs/INSTALL.md).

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

1. Open the published Cadence site in a supported browser. If you are hosting it yourself, see [docs/INSTALL.md](docs/INSTALL.md) for GitHub Pages and static-host instructions.
2. Use the install icon in the address bar or the browser menu’s **Install Cadence** command. Safari on macOS uses **File → Add to Dock**; iPhone and iPad use **Share → Add to Home Screen**.
3. Load Cadence once while online, then reload or reopen it once so the generated service worker can take control. The Help page reports whether the offline cache is ready.
4. Export a full backup from **Data** after every real session. Local storage has no cloud copy and no password recovery.

**Uninstall / erase:** removing the installed app does not necessarily remove its browser storage. To destroy records, use **Data → Erase all data** (double-confirmed), or clear the site’s data in the browser. Export a backup first if you may need the records again.

## Desktop apps

Cadence also builds as real desktop apps using Electron, with the production web bundle inside the app. Each app uses its own local profile on the stable `cadence://app` origin, so records persist between launches and stay separate from any browser-installed PWA. The desktop window has no Node.js access, denies device permissions and blocks navigation away from the app origin.

| Platform | Release assets |
| --- | --- |
| Windows | `Cadence-0.1.0-Windows-Setup.exe` (installer), `Cadence-0.1.0-Windows-Portable.exe` |
| macOS | `Cadence-0.1.0-macOS-arm64.dmg`, `Cadence-0.1.0-macOS-x64.dmg` (plus `.zip` builds) |
| Linux | `Cadence-0.1.0-Linux-x86_64.AppImage`, `Cadence-0.1.0-Linux-amd64.deb` |

These assets are produced by `.github/workflows/desktop.yml` on native GitHub runners. **They are not committed to the repository**; pushing a `v*` tag runs the workflow and attaches the installers, `SHA256SUMS-desktop.txt`, freshly built source/web ZIPs and `SHA256SUMS.txt` to the GitHub Release. You do not need to commit `release/`. Builds are unsigned unless signing secrets are configured, and no app-store listing or automatic updater is included.

To build locally on your own operating system:

```bash
npm ci
npm ci --prefix desktop
node desktop/node_modules/electron/install.js
npm run desktop:dist:linux   # or desktop:dist:win / desktop:dist:mac
```

Run `npm run desktop:start` for a development launch of the desktop shell against the built `dist/` bundle. Note that `desktop/package.json` uses placeholder `https://cadence.invalid` homepage and maintainer metadata until the owner supplies real public URLs. See [docs/INSTALL.md](docs/INSTALL.md) for package-specific steps, the GitHub workflow run instructions and the PWA fallback.

## Run from source

Requirements: Node.js 22, 23 or 24 and npm. The lockfile pins a reproducible dependency tree.

```bash
npm ci
npm run dev          # development server; the service worker is not registered in dev
npm run typecheck
npm test             # 77 unit and integration tests across 6 files
npm run build        # strict TypeScript + Vite build, then generates dist/sw.js
npm run preview      # serves the production build for offline/PWA checks
```

Browser tests use Playwright Chromium against the production preview:

```bash
npx playwright install chromium
npx playwright install-deps chromium   # Linux only, if system libraries are missing
npm run test:e2e
```

The three browser flows cover marking, finalisation and exports; reasoned amendment, revision history and voiding; backup, integrity check, erase-all, merge restore and malformed-file rejection; and an offline reload through the generated service worker.

## Release files and checksums

The `release/` folder contains two deterministic archives and one checksum file:

| File | Purpose |
| --- | --- |
| `release/Cadence-v0.1.0-web.zip` | Built static site for GitHub Pages or any static HTTPS host. Contains only `dist` output: HTML, bundled CSS/JS, manifest, icons, `.nojekyll` and generated `sw.js`. No `CNAME` is imposed. |
| `release/Cadence-v0.1.0-source.zip` | Complete source tree without `node_modules` (including `desktop/node_modules`), `dist`, `release`, test output or `.git`. Includes tests, docs, screenshots, scripts, `desktop/*` and both workflows. |
| `release/SHA256SUMS.txt` | SHA-256 checksums for both ZIPs. |

Verify downloads before use:

```bash
# macOS or Linux, from the folder containing SHA256SUMS.txt and both ZIPs
shasum -a 256 -c SHA256SUMS.txt      # macOS
sha256sum -c SHA256SUMS.txt          # Linux

# Windows PowerShell
Get-FileHash .\Cadence-v0.1.0-web.zip -Algorithm SHA256
Get-FileHash .\Cadence-v0.1.0-source.zip -Algorithm SHA256
```

Release gates were run in this order:

```bash
npm run typecheck
npm test
npm run build
npm run package             # writes both ZIPs and SHA256SUMS.txt
npm run verify:artifacts    # checks checksums, ZIP CRCs, members, desktop files, PWA files and screenshots
npm run check:release       # checks docs, desktop config/download links/workflow, privacy/no-network rules and re-runs artifact verification
```

`release/SHA256SUMS.txt` is the authoritative list of archive hashes; it is regenerated whenever the archives are rebuilt. Packaging is deterministic for a fixed source tree and build output. The tag workflow rebuilds and verifies these archives before attaching them to the release, so you do not need to commit `release/` when using the GitHub workflow.

## Upload to GitHub with GitHub Desktop

1. Extract `Cadence-v0.1.0-source.zip` into a new folder.
2. In **GitHub Desktop**, choose **File → Add local repository**, select that folder, and create a repository when prompted (or initialise one first with **File → New repository** and copy the files into it).
3. Enter a short summary such as `Cadence v0.1.0 technical preview` and choose **Commit to main**.
4. Choose **Publish repository**. Uncheck **Keep this code private** if you want free GitHub Pages hosting on a public repository.
5. To test the native builds without publishing, open **Actions → Build Cadence desktop apps → Run workflow**; each OS uploads its installers as workflow artifacts. To publish downloads, create a GitHub Release with the tag `v0.1.0`: the tag workflow smoke-tests and builds the desktop apps, rebuilds and verifies the source/web ZIPs, then attaches every installer, both ZIPs and both checksum files to the release. The README download buttons then resolve to the real assets.
6. Never commit real learner data, school exports or backup files. The repository contains synthetic data only. Commit `release/*.zip` only if you specifically want them in the repository page; the tag workflow does not depend on them.

## Publish with GitHub Pages

A workflow is included at [.github/workflows/pages.yml](.github/workflows/pages.yml). It runs typecheck, unit/integration tests and the production build, then deploys `dist/` with GitHub’s official Pages actions.

1. Push the repository to GitHub (GitHub Desktop steps above).
2. In the repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
3. Push to `main` or run the **Deploy Cadence to GitHub Pages** workflow manually from the **Actions** tab.
4. Open the Pages URL shown by the workflow. Relative manifest paths, the service worker scope and the generated precache list work from a project subpath such as `https://<user>.github.io/<repo>/`.
5. Load the site twice online: the first load installs the worker, the second puts the page under its control. Then install it from the browser and test one offline reload.

Custom domains are optional. Add your own `CNAME` file to `public/`, configure the domain in **Settings → Pages** and DNS, then rebuild. The supplied web ZIP deliberately excludes `CNAME` so it does not impose someone else’s domain.

## Backup, privacy and data limits

- **Storage:** IndexedDB database `purysho-cadence` on this browser profile and device. It is not encrypted by Cadence.
- **No telemetry:** the app makes no feature network requests and includes no analytics, accounts, advertising or third-party runtime code.
- **Backups:** backup JSON contains rubrics, sessions, drafts, final revisions, voids, private notes and audit events. Treat every backup as sensitive personal data and store it under your school’s policy.
- **Limits:** 50 sessions, 500 candidates per session, 500 rubric revisions, 10,000 final records and 100,000 audit events; import files are capped at 20 MiB and roster input at 1 MiB.
- **No sync:** clearing site data, switching browser profile or device, or losing the device loses the records unless you have a backup.

See [docs/PRIVACY.md](docs/PRIVACY.md), [docs/ASSESSMENT_LIMITS.md](docs/ASSESSMENT_LIMITS.md) and [docs/HELP.md](docs/HELP.md) for the full explanations.

## Documentation

| Document | Contents |
| --- | --- |
| [Help guide](docs/HELP.md) | Complete workflow: scoring, finalisation, amendments, voiding, reports, backups and installation |
| [Install guide](docs/INSTALL.md) | PWA installation on Windows, macOS, Linux and mobile; static hosting and GitHub Pages |
| [Privacy](docs/PRIVACY.md) | Local storage model, what is and is not collected, backups and erasure |
| [Accessibility](docs/ACCESSIBILITY.md) | Implemented accessibility measures and verification limits |
| [Assessment limits](docs/ASSESSMENT_LIMITS.md) | What Cadence does not claim or replace |
| [Content review](docs/CONTENT_REVIEW.md) | Starter rubric provenance, review state and outstanding educator validation |
| [Traceability matrix](docs/TRACEABILITY.md) | P0 requirements mapped to source, tests and honest status |
| [Release candidate notes](docs/RELEASE_CANDIDATE.md) | Scope, evidence, gates and remaining blockers |
| [Architecture decision record](docs/adr/0001-local-first-architecture.md) | Why Cadence is a browser-local PWA with IndexedDB |
| [Changelog](CHANGELOG.md) | Version 0.1.0 scope |
| [Handoff](HANDOFF.md) | Cumulative programme status, evidence and next steps |

## Licence

Cadence source code and original documentation are released under the [MIT Licence](LICENSE). Starter rubric content is original draft material created for Cadence; a CC0-1.0 dedication for that content is proposed but requires owner confirmation and educator review before it should be treated as final. Third-party names and examination standards remain the property of their respective owners; Cadence is not endorsed by or affiliated with any awarding organisation.
