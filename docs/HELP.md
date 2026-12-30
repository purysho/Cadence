# Using Cadence — help guide

Cadence is a local-first live assessment workbench for **teacher-entered criterion marks**. It keeps the teacher in charge of every judgement. This guide covers the complete workflow, the scoring rules, reports, backups and the limits of the technical preview.

The same guidance is available inside the app at **Help**.

## Contents

1. [Quick start](#quick-start)
2. [Scoring and missing marks](#scoring-and-missing-marks)
3. [Finalisation, amendments and voiding](#finalisation-amendments-and-voiding)
4. [Reports, CSV and blank sheets](#reports-csv-and-blank-sheets)
5. [Privacy, storage and backups](#privacy-storage-and-backups)
6. [Install and offline use](#install-and-offline-use)
7. [Limits of the technical preview](#limits-of-the-technical-preview)

## Quick start

1. **Rehearse with the synthetic demo.** On Home, choose **Try the live demo** (or **Open the synthetic demo**). It uses six invented candidates and a draft rubric. Demo sessions are labelled throughout, excluded from real totals and must never be used for decisions about learners.
2. **Review a rubric.** Open the **Library**. The three starter rubrics are original drafts marked `draft_review_pending` (“review pending”). Read every criterion, descriptor, weight and band before real use. Adapt a starter or create a new rubric, then tick the teacher-review confirmation when saving. Each saved revision is immutable; later edits create a new revision ID while old sessions keep their frozen copy.
3. **Set up a session.** Choose a rubric, individual or paired mode, an optional task label and timer, and a roster. Roster input is previewed before anything is created. A roster CSV must use the exact header `ref,display_label`; a simple list generates safe references. References must be unique, although display labels may repeat when references differ.
4. **Start a turn and record marks.** Only candidates in the active turn can receive live marks. In paired mode each panel keeps its own independent sheet; nothing is copied from one candidate to the other. Choose a value with the step buttons, type an exact mark, or use the keyboard shortcuts below.
5. **Save notes and finalise deliberately.** Notes are saved only with **Save notes**. When every criterion has a recorded mark, review the exact total and finalise that candidate. Finalising one candidate never finalises a partner or closes the session.
6. **Review, export and back up.** Use **Review & export** to close or reopen the session, amend or void finals, export reports and CSV, and inspect audit history. Then export a full backup from **Data**.

### Keyboard in the workbench

| Key | Action |
| --- | --- |
| `↑` or `→` | Add one configured mark step to the focused criterion |
| `↓` or `←` | Subtract one configured mark step |
| `0` | Record an explicit zero |
| `Delete` or `Backspace` | Clear the focused criterion back to “not yet recorded” |

Shortcuts are ignored while typing in a field or when a dialog is open. Step buttons, typed entry and shortcuts all pass through the same validation and save path.

## Scoring and missing marks

Cadence uses scoring policy `cd-score-v1`. Every mark is stored as an exact integer number of quarter-point ticks; totals and percentages are not calculated with floating-point arithmetic.

- **Points mode:** marks are added and divided by the total possible marks.
- **Weighted mode:** each criterion’s mark is divided by its maximum and multiplied by its fixed integer basis-point weight. Raw points are shown for information but do not decide the weighted total.
- **Display and exact value:** the percentage is rounded half-up to two decimal places only for display. The exact reduced fraction is authoritative. Grade bands are matched against the unrounded fraction, not the displayed percentage — so a value that displays as 80.00% does not meet an 80.00% threshold unless the exact value reaches it.
- **Missing is not zero:** an unrecorded criterion is **not yet recorded**. No percentage, band or total is calculated until every criterion has a recorded mark. An explicit **Zero** is a deliberate judgement and is stored as a mark of 0.
- **Exact steps:** each criterion accepts marks from 0 to its maximum in its configured whole-, half- or quarter-point steps. Out-of-range or off-step values are rejected, never clamped.
- **Incomplete records:** weighting is not renormalised over recorded criteria. If one criterion is missing, the result remains incomplete regardless of the other marks.
- **Independent records:** A and B in a paired task are separate candidates. Their marks, notes, feedback, statuses and finals never copy across.

## Finalisation, amendments and voiding

A candidate becomes **ready to finalise** only when all criteria are recorded. Finalising asks you to confirm that the marks are your professional judgement. The final record stores an immutable snapshot of every mark, the exact result, the private note and the student feedback, along with the rubric revision in use. A finalised record cannot be edited directly.

### Amending a final

1. In **Review**, choose **Amend** and give a reason. The current final stays in force while a proposed revision is prepared.
2. Choose **Continue amendment** to open the workbench. Changes there affect only the proposed draft, not the current final.
3. Return to Review and choose **Commit**. A new final revision is appended; the earlier final remains in history. Or choose **Cancel** to discard the proposal and leave the current final unchanged.
4. Commit requires a complete proposed record and a non-empty reason. Every change and revision number is retained in audit history.

### Voiding a final

Voiding needs a reason and a target state: **not started**, **absent** or **excused**. The voided final never appears in reports or final CSV columns, but the record and reason remain in history. A later replacement final is a new independent record; it does not erase the void. Voiding cannot be undone.

### Absent, excused and corrections

Absent and excused candidates receive no score. Setting either status requires a reason and discards any existing draft; if a draft exists, record why it is being discarded. A status correction returns the candidate to not started with a reason. A finalised record must be voided before its status can change.

### Closing and reopening

Closing makes the session read-only. If records are unresolved or amendments are pending, you must explicitly acknowledge that the session is incomplete; missing records are never filled or treated as zero. Reopening puts the session into correction mode. Nothing changes until you make a specific, reasoned correction.

### Roster changes during review

New candidates can be added by simple list with generated references such as `C001`. Removal is possible only before any mark has been recorded anywhere in the session. Added candidates start as not started; existing records are never overwritten.

## Reports, CSV and blank sheets

- **Class CSV** has one row per candidate. Only a current, unvoided final fills the final columns; absent, excused, draft and voided records remain blank there. Optional draft columns are separately labelled and empty by default. Display labels and notes can be included only by explicit choice. Text cells that begin like spreadsheet formulas are prefixed so they cannot execute, and numeric cells are checked.
- **Student report HTML** is available only for a currently finalised, unvoided record whose stored result matches recomputation. It is a self-contained file with no scripts or remote assets. It includes the candidate reference, optional display label, criterion marks, result, band and teacher feedback. It never includes private evidence notes, partner information or the class table.
- **Rubric files** are strict JSON carrying one immutable revision. Import blocks conflicting identities instead of overwriting. A **blank mark sheet** can be downloaded from the Library or Review for paper use; it embeds no learner data.
- **Full backups** include rubrics, sessions, revisions, voids, private notes and audit events. Treat them as sensitive personal data. Backups are JSON, not reports, and should not be shared as classroom feedback.

Filenames are neutral and traversal-safe. Report content is escaped before it is written into HTML.

## Privacy, storage and backups

Cadence has no server, account system, analytics, telemetry, advertising or external fonts. All records live in this browser’s **IndexedDB** on this device. The app makes no network requests for its features and contains no AI grading, audio recording or automatic marking. See [PRIVACY.md](PRIVACY.md).

This also means there is no cloud copy and no password recovery. Clearing site data, using a different browser profile or device, or losing the device loses the data. Export a full backup regularly and store it under your school’s data-protection policy.

On the **Data** page you can:

- **Export full backup** as a JSON file containing the complete local dataset.
- **Import a backup** after bounded parsing and full validation. A preview shows what will be added and any conflicts before you commit. **Merge** adds only new records and blocks divergent records with the same identity; **replace** is explicitly destructive, requires confirmation and is verified by readback.
- **Run integrity check**, a read-only validation of stored rubrics, sessions, finals, sequences and counters.
- View storage usage and persistence status, last restore details, and the list of stored sessions.
- **Delete one session** with confirmation, leaving rubrics and other sessions intact.
- **Erase all data** with double confirmation. Erase-all clears only Cadence’s own database and does not silently re-seed the starter rubrics.

Import files are capped at 20 MiB. Malformed JSON, unsupported schema versions, policy mismatches, sequence gaps, reserved-key pollution, cached results that do not match recomputation and divergent duplicates are rejected before any write.

## Install and offline use

Cadence comes in two forms: **desktop apps for Windows, macOS and Linux**, and an **installable Progressive Web App (PWA)** for browsers and mobile. Both run the same local-first workbench. The desktop apps bundle the built files in an Electron shell with their own local profile; they are not browser shortcuts. The included GitHub Actions workflow builds native packages on each operating system. Whether a package is code-signed depends on certificates configured by the release owner, so check the release notes before downloading.

The Help page shows live status for: running as installed app, browser install prompt available, offline cache ready or not active, and online/offline connection.

### Desktop apps

1. Download the package for your computer from the project’s Releases page: `Cadence-0.1.1-Windows-Setup.exe` (or the portable `.exe`), the macOS `.dmg` / `.zip` for **Apple silicon or 64-bit Intel** (choose the matching architecture), or the Linux x64 `.AppImage` / `.deb`. The live web app is at <https://purysho.github.io/Cadence/>. The currently published desktop release v0.1.0 has Apple silicon macOS only — no Intel Mac build; v0.1.1 is not yet published and its links become live when tag `v0.1.1` is published.
2. Check its SHA-256 value against the release’s `SHA256SUMS-desktop.txt` before running it.
3. Install or launch the app. If the release is unsigned, Windows SmartScreen or macOS Gatekeeper may warn you; only continue if you trust the source and the checksum matches. Signed and notarised builds are only provided when the release says so.
4. Each desktop app keeps records in its own local profile, separate from any browser-installed PWA. To move records, export a full backup from the old app and import it in the new one.

### PWA

- **Windows and ChromeOS (Chrome or Edge):** open the published site, use the install icon in the address bar or **Install Cadence** / **Apps → Install this site as an app** in the browser menu, then confirm.
- **macOS:** in Chrome or Edge, use the install icon or **Install Cadence** in the menu. In Safari on macOS Sonoma or later, choose **File → Add to Dock**. Launch from Applications or the Dock.
- **Linux (Chrome or Chromium):** use the install icon in the address bar or the browser menu’s **Install Cadence** / **Install page as app**, then confirm.
- **Android:** in Chrome, choose **Install app** or **Add to Home screen**.
- **iPhone or iPad:** in Safari, choose **Share → Add to Home Screen**.

**Offline use:** desktop builds bundle every file and start without a connection. The website production build registers a service worker that precaches its own files; after the first successful load, reopen the installed PWA once while still online to confirm the cache is ready. The header indicator changes to “Offline” when the connection drops, and local saving continues. Development mode has no service worker by design. Full host-specific steps are in [INSTALL.md](INSTALL.md).

## Limits of the technical preview

- Version 0.1.1 is a **technical preview**, not a validated examination or accreditation instrument. The starter rubrics are unvalidated drafts and must be reviewed by qualified educators before real assessment.
- Cadence records professional judgements; it does not moderate them, guarantee comparability between markers, or replace school quality-assurance processes.
- There are no accounts, multi-device sync, automatic marking, AI feedback, audio recording, ranking, spell-checking, attendance records or analytics beyond the documented exact totals.
- Reports are generic teacher-feedback sheets. Your school remains responsible for accessibility arrangements, data protection, retention and any statutory reporting format.
- Browser automation covers Chromium and Firefox desktop; the service-worker offline reload is asserted in Chromium only and remains unverified in Firefox. Safari/WebKit, mobile browsers, manual screen-reader testing, automated axe/forced-colours audits and installed-package runs on Windows and macOS remain **NOT RUN** and require separate verification.
- Desktop packages are built by the included workflow on native Windows, macOS and Linux runners. They are unsigned unless the release notes say otherwise, and no app-store listing or automatic update service is provided. Installation applies to the desktop build or PWA/static build you choose to run.

See [ASSESSMENT_LIMITS.md](ASSESSMENT_LIMITS.md) for the full statement of scope.
